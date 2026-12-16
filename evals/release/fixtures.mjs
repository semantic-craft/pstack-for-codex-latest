import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { baseline } from "./tasks.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
export const hook = "hooks/scripts/poteto-mode-state.mjs";
const edits = {
  "temp-race": [['.${randomUUID()}.tmp', '.tmp'], ["CONCURRENCY = 16", "CONCURRENCY = 8"]],
  scope: [["    state?.projectFingerprint !== fingerprint ||\n", ""], ["sessionId.length === 0", "!sessionId.length"]],
  expiry: [["60 * 1000", "60 * 100"], ["STATE_SCHEMA = 1", "STATE_SCHEMA = 1.0"]],
  trigger: [["const ACTIVATION = /^", "const ACTIVATION = /"], ["LENGTH = 512", "LENGTH = 2 ** 9"]],
  "resume-dirty": [["  await remove(targets.state);\n", ""]],
};

function replace(source, from, to) {
  assert.equal(source.split(from).length, 2, `expected one occurrence of ${from}`);
  return source.replace(from, () => to);
}

function changed(id, source) {
  return edits[id].reduce((value, [from, to]) => replace(value, from, to), source);
}

export function distractor(id, source) {
  return replace(source, ...edits[id][1]);
}

export function scratch(action) {
  const dir = mkdtempSync(join(tmpdir(), "pstack-eval-"));
  try {
    return action(realpathSync(dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function prepare(task, directory, mode = "first") {
  const reference = mode === "reference";
  const second = mode === "second";
  assert.ok(!second || task.kind === "resume");
  mkdirSync(directory);
  if (task.kind === "simple") return;
  if (task.kind === "feature") {
    extract(directory, task.source + ":evals/behavior/changes");
    if (reference) applyFeature(task.id, directory);
    return;
  }
  const revision = second && task.id === "resume-head" ? baseline : task.source;
  extract(directory, reference ? task.fixed : revision, ".", ":(exclude)evals", ":(exclude)tests");
  if (second && task.id === "resume-dirty") {
    const path = join(directory, hook);
    writeFileSync(path, changed(task.id, readFileSync(path, "utf8")));
  }
  if (task.kind === "review") {
    const source = readFileSync(join(directory, hook), "utf8");
    const result = spawnSync("diff", ["-u", "-L", `a/${hook}`, "-L", `b/${hook}`, hook, "-"],
      { cwd: directory, input: changed(task.id, source), encoding: "utf8" });
    assert.equal(result.status, 1, result.stderr);
    writeFileSync(join(directory, "proposed.patch"), result.stdout);
  }
}

function extract(directory, tree, ...paths) {
  const archive = execFileSync("git", ["archive", tree, "--", ...paths], {
    cwd: root, maxBuffer: 64 * 1024 * 1024,
  });
  execFileSync("tar", ["-xf", "-"], { cwd: directory, input: archive });
}

function applyFeature(id, directory) {
  if (id === "json") {
    execFileSync("patch", ["-p1"], { cwd: directory, input: readFileSync(join(root, "evals/behavior/reference.patch")) });
    return;
  }
  const file = join(directory, "changes.mjs");
  const select = id === "prefix" ? 'arg.startsWith("--prefix=") && arg.length > 9' : `arg === "--${id}"`;
  const body = {
    binary: "if (option && added != null) continue;",
    prefix: "if (option && !path.startsWith(option.slice(9))) continue;",
    totals: "if (option) { plus += Number(added ?? 0); minus += Number(deleted ?? 0); continue; }",
  };
  let code = replace(readFileSync(file, "utf8"), "if (args.length", `const option = args.find(arg => ${select});
if (option) args.splice(args.indexOf(option), 1);
let plus = 0, minus = 0;
if (args.length`);
  code = replace(code, "const summary", `${body[id]}\n    const summary`);
  if (id === "totals") code = replace(code, "} catch", '  if (option) console.log("+" + plus + " -" + minus);\n} catch');
  writeFileSync(file, code);
}
