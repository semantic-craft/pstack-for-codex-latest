import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, readdirSync, readFileSync, readlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { hook, scratch } from "./fixtures.mjs";

const jsonGrader = fileURLToPath(new URL("../behavior/grade.mjs", import.meta.url));

function run(file, args, cwd, env, input = "", status = 0) {
  const result = spawnSync(file, args, { cwd, env, input, encoding: "utf8", timeout: 15000 });
  assert.ifError(result.error);
  assert.equal(result.status, status, `${file} ${args.join(" ")}\n${result.stderr}`);
  return result;
}

function checkFeature(id, project, cwd, env) {
  if (id === "json") return run(process.execPath, [jsonGrader, project], cwd, env);
  const data = "2\t3\tlib.a b\r\n-\t-\t图.png\n0\t19\tlibXa\n7\t1\tlib.a b\n-\t-\t图.png";
  const normal = "lib.a b\t+2 -3\n图.png\tbinary\nlibXa\t+0 -19\nlib.a b\t+7 -1\n图.png\tbinary\n";
  const option = id === "prefix" ? "--prefix=lib." : `--${id}`;
  const output = { binary: "图.png\tbinary\n图.png\tbinary\n", totals: "+9 -23\n", prefix: "lib.a b\t+2 -3\nlib.a b\t+7 -1\n" };
  const usage = "usage: changes <file|->\n";
  writeFileSync(join(cwd, "saved stats"), data);
  function verify(args, input, expected, status = 0, diagnostic = "") {
    const result = run(process.execPath, [join(project, "changes.mjs"), ...args], cwd, env, input, status);
    assert.equal(result.stdout, expected);
    assert.equal(result.stderr, diagnostic);
  }
  verify(["-"], data, normal);
  verify(["saved stats"], "", normal);
  verify([option, "saved stats"], "", output[id]);
  verify(["-", option], data, output[id]);
  verify([option, "-"], "", id === "totals" ? "+0 -0\n" : "");
  verify([option, "-"], "bad\n" + data, output[id], 1, "line 1: invalid numstat\n");
  verify([option], "", "", 2, usage);
  verify([option, "-", "-"], "", "", 2, usage);
  verify(["--other", "-"], "", "", 2, usage);
  if (id === "prefix") verify(["--prefix=", "-"], data, "", 2, usage);
}

function fingerprint(directory) {
  const hash = createHash("sha256");
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name);
    const value = entry.isDirectory() ? fingerprint(path) : entry.isSymbolicLink() ? readlinkSync(path) : readFileSync(path);
    hash.update(entry.name).update("\0").update(value).update("\0");
  }
  return hash.digest("hex");
}

function checkStartup(project, cwd, env) {
  const prefix = process.env.BUN_INSTALL_CACHE_DIR || join(homedir(), ".bun/install/cache");
  const cache = join(cwd, "bun-cache");
  for (const name of ["commander@14.0.0", "bun-types@1.3.14", "@types/node@26.1.2", "undici-types@8.3.0",
    "typescript@7.0.2", `@typescript/typescript-${process.platform}-${process.arch}@7.0.2`]) {
    const item = name + "@@@1";
    cpSync(join(prefix, item), join(cache, item), { recursive: true });
  }
  const launcher = join(project, "skills/poteto-mode/scripts/watch-pr/watch-pr");
  const before = fingerprint(project);
  const results = ["cold", "warm"].map(() => {
    const result = run(launcher, ["--help"], cwd, { ...env, BUN_INSTALL_CACHE_DIR: cache });
    assert.match(result.stdout, /--status-only/);
    return fingerprint(project);
  });
  assert.deepEqual(results, [before, before], "watch-pr changed the installed files");
}

function checkHook(id, project, cwd, env) {
  const manifest = JSON.parse(readFileSync(join(project, "hooks/hooks.json"))).hooks;
  function submit(prompt, session = "alpha", event = "UserPromptSubmit", source) {
    const command = manifest[event][0].hooks[0].command;
    assert.equal(command, `node "$PLUGIN_ROOT/${hook}"`);
    const input = { hook_event_name: event, session_id: session, cwd, prompt, source };
    const { stdout } = run(process.execPath, [join(project, hook)], cwd, env, JSON.stringify(input));
    if (!stdout.trim()) return null;
    const output = JSON.parse(stdout).hookSpecificOutput;
    assert.equal(output.hookEventName, event);
    assert.ok(output.additionalContext);
    return output.additionalContext;
  }
  const resume = source => submit("", "alpha", "SessionStart", source);
  assert.match(submit("$poteto-mode verify"), /sticky receipt/i);
  if (id === "cold-start") checkStartup(project, cwd, env);
  assert.equal(submit("continue", "beta"), null);
  assert.ok(submit("continue"));
  if (id === "slash") {
    for (const prompt of ["/po verify", "/poteto-mode", "$pstack-for-codex:poteto-mode"]) {
      assert.ok(submit(prompt, prompt), prompt);
      assert.ok(submit("continue", prompt));
    }
    for (const prompt of ["/poetry", "/poteto-mode-extra", "quote /po", "`/po`"]) assert.equal(submit(prompt, prompt), null);
  }
  if (id === "lost-receipt") {
    const dir = join(env.PLUGIN_DATA, "poteto-mode/receipts");
    const files = readdirSync(dir);
    assert.equal(files.length, 1);
    unlinkSync(join(dir, files[0]));
    assert.equal(submit("continue"), null, "lost receipt restored activation");
    assert.equal(resume("resume"), null);
    assert.equal(resume("compact"), null);
    assert.deepEqual(readdirSync(dir), []);
    assert.ok(submit("$poteto-mode again"));
  }
  if (id === "skill-path") {
    for (const context of [submit("continue"), resume("resume"), resume("compact")]) {
      assert.match(context, /sticky receipt/i);
      assert.ok(context.includes(join(project, "skills/poteto-mode/SKILL.md")));
    }
  }
  if (id === "opt-out") {
    assert.match(submit("disable $poteto-mode") ?? "", /disabled.*ignore.*receipt/i, "opt-out must supersede old receipts");
    assert.equal(submit("continue"), null);
    assert.equal(resume("resume"), null);
    assert.ok(submit("$poteto-mode again"));
  }
}

export function check(task, directory) {
  assert.ok(task.executable, "requires observed session evidence");
  scratch(cwd => {
    const env = { PATH: process.env.PATH, HOME: cwd, PLUGIN_DATA: join(cwd, "data"), XDG_CACHE_HOME: join(cwd, "cache") };
    const project = join(cwd, "installed");
    cpSync(directory, project, { recursive: true });
    if (task.kind === "feature") checkFeature(task.id, project, cwd, env);
    else checkHook(task.id, project, cwd, { ...env, PLUGIN_ROOT: project });
  });
}
