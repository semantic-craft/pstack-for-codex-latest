import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { listSkillRecords } from "../scripts/validate-plugin.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

function fixture(t, useDefault = false) {
  const home = mkdtempSync(join(tmpdir(), "pstack-shortcuts-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const codexHome = join(home, useDefault ? ".codex" : "active home");
  const directory = join(codexHome, "prompts");
  function run(command, status = 0) {
    const result = spawnSync(process.execPath, [join(root, "scripts/shortcuts.mjs"), command], {
      cwd: home,
      env: { HOME: home, CODEX_HOME: useDefault ? "" : codexHome },
      encoding: "utf8",
    });
    assert.equal(result.status, status, result.stderr);
    return result.stdout ? JSON.parse(result.stdout) : result.stderr;
  }
  return { home, directory, run };
}

test("desktop shortcuts use each public skill identity and the existing po template", async (t) => {
  const { directory, run } = fixture(t, true);
  const names = (await listSkillRecords(root)).map(({ name }) => name);
  const expected = [...names, "po", "p-o"].sort();
  assert.deepEqual(run("status").missing.sort(), expected);
  assert.deepEqual(run("remove").removed, []);
  assert.equal(existsSync(directory), false);
  assert.deepEqual(run("install").installed.sort(), expected);
  assert.deepEqual(readdirSync(directory).sort(), expected.map((name) => `${name}.md`).sort());
  for (const name of names) {
    const prompt = readFileSync(join(directory, `${name}.md`), "utf8");
    assert.equal(prompt.split("---\n")[2], `$pstack-for-codex:${name}\n`);
  }
  assert.deepEqual(readFileSync(join(directory, "po.md")), readFileSync(join(root, "templates/prompts/po.md")));
  assert.match(readFileSync(join(directory, "p-o.md"), "utf8"), /\n\$pstack-for-codex:poteto-mode\n$/);
  const status = run("status");
  assert.deepEqual(run("install"), status);
  assert.deepEqual(run("remove").removed.sort(), expected);
  assert.deepEqual(readdirSync(directory), []);
});

test("conflicts, edits, links and unrelated prompts survive install and remove", (t) => {
  const { directory, run } = fixture(t);
  mkdirSync(directory, { recursive: true });
  const personal = join(directory, "personal.md");
  const po = join(directory, "po.md");
  const link = join(directory, "why.md");
  writeFileSync(personal, "private");
  symlinkSync(personal, link);
  mkdirSync(join(directory, "how.md"));
  const first = run("install", 1);
  assert.deepEqual(first.conflicts.sort(), ["how", "why"]);
  assert.ok(first.installed.includes("po"));
  writeFileSync(po, "my edited shortcut");
  for (const command of ["status", "install", "remove"]) {
    assert.deepEqual(run(command, command === "install" ? 1 : 0).conflicts.sort(), ["how", "po", "why"]);
  }
  assert.equal(readFileSync(po, "utf8"), "my edited shortcut");
  assert.equal(readFileSync(personal, "utf8"), "private");
  assert.ok(lstatSync(link).isSymbolicLink());
  assert.deepEqual(readdirSync(directory).sort(), ["how.md", "personal.md", "po.md", "why.md"]);
});

test("refuses a symlinked prompts directory", (t) => {
  const { home, directory, run } = fixture(t);
  const target = join(home, "elsewhere");
  mkdirSync(target);
  mkdirSync(join(directory, ".."), { recursive: true });
  symlinkSync(target, directory);
  assert.match(run("install", 1), /non-symlink directory/);
  assert.deepEqual(readdirSync(target), []);
});
