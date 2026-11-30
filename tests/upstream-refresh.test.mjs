import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("decision log initializes an empty file and preserves prior rows on append", async (context) => {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "pstack-log-refresh-"));
  context.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const log = path.join(temporary, "decisions.tsv");
  const script = path.join(root, "skills/show-me-your-work/scripts/log.sh");
  await fs.writeFile(log, "");
  const first = spawnSync(script, [log, "start", "first", "reason", "artifact", "passed"], { encoding: "utf8" });
  assert.equal(first.status, 0, first.stderr);
  const original = await fs.readFile(log, "utf8");
  assert.equal(original.split("\n").filter(Boolean).length, 2);
  assert.equal(original.split("\n")[0], "ts\tphase\tdecision\twhy\tevidence\tresult");
  const next = spawnSync(script, [log, "check", "=unsafe\tcell", "line\nbreak", "artifact", "passed"], { encoding: "utf8" });
  assert.equal(next.status, 0, next.stderr);
  const current = await fs.readFile(log, "utf8");
  assert.equal(current.startsWith(original), true);
  assert.equal(current.split("\n").filter(Boolean).length, 3);
  assert.match(current, /'\=unsafe cell\tline break\tartifact\tpassed/);
});

test("refresh ledger pins every source delta, addition, and deletion", async () => {
  const map = JSON.parse(await fs.readFile(path.join(root, "compatibility/pstack-map.json"), "utf8"));
  const previous = new Map(map.refresh.fromFiles.map((entry) => [entry.path, entry.sha256]));
  const lock = JSON.parse(await fs.readFile(path.join(root, "upstream.lock.json"), "utf8"));
  const current = new Map(lock.files.map((entry) => [entry.path, entry.sha256]));
  const changed = [...current].filter(([name, hash]) => previous.get(name) !== hash);
  const deleted = [...previous.keys()].filter((name) => !current.has(name));
  assert.equal(changed.length, 160);
  assert.equal(deleted.length, 10);
  assert.deepEqual(
    new Set(map.refreshDecisions.map((entry) => entry.path)),
    new Set([...changed.map(([name]) => name), ...deleted]),
  );
  const added = map.refreshDecisions.filter((entry) => entry.kind === "added").map((entry) => entry.path);
  assert.deepEqual(added.filter((name) => !name.startsWith("skills/statechart/")).sort(), [
    "skills/poteto-mode/worker.md",
    "skills/reframe/SKILL.md",
  ]);
  assert.equal(added.filter((name) => name.startsWith("skills/statechart/")).length, 90);
  assert.ok(deleted.every((name) => !map.entries.some((entry) => entry.upstreamPath === name)));
  for (const decision of map.refreshDecisions) {
    assert.equal(decision.oldSha256, previous.get(decision.path) ?? null);
    assert.equal(decision.newSha256, current.get(decision.path) ?? null);
  }
});
