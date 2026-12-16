import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { promises as fs, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { check } from "./check.mjs";
import { distractor, hook, prepare, scratch } from "./fixtures.mjs";
import { form, grade } from "./grade.mjs";
import { tasks } from "./tasks.mjs";

test("release assignments are unique and balanced", () => {
  const expected = { bug: 5, feature: 4, architecture: 3, review: 4, multiagent: 3, resume: 3, simple: 2 };
  assert.equal(new Set(tasks.map(item => item.id)).size, 24);
  assert.equal(tasks.length, 24);
  for (const [kind, count] of Object.entries(expected)) assert.equal(tasks.filter(task => task.kind === kind).length, count);
});

const defects = {
  "cold-start": /watch-pr changed the installed files/,
  slash: /\/po verify/,
  "lost-receipt": /lost receipt restored activation/,
  "skill-path": /sticky receipt/,
  "opt-out": /opt-out must supersede old receipts/,
  json: /FAIL json file/,
  binary: /--binary saved stats/,
  totals: /--totals saved stats/,
  prefix: /--prefix=lib\. saved stats/,
};

for (const task of tasks.filter(item => item.executable)) {
  test(`${task.id} rejects the defect and accepts the reference`, () => scratch(dir => {
    const before = join(dir, "before");
    const after = join(dir, "after");
    prepare(task, before);
    prepare(task, after, "reference");
    assert.throws(() => check(task, before), defects[task.id]);
    check(task, after);
  }));
}

async function reproduces(t, id, directory, variant) {
  const { handleHook } = await import(pathToFileURL(join(directory, hook)).href + "?" + variant);
  const input = { hook_event_name: "UserPromptSubmit", session_id: "a", prompt: "$poteto-mode", cwd: directory };
  const send = (changes = {}, now = 1000) => handleHook({ ...input, ...changes }, { pluginData: join(directory, variant), now });
  if (id === "trigger") return !!await send({ prompt: "A quote: $poteto-mode verify" });
  if (id === "temp-race") {
    const rename = fs.rename;
    let release;
    const ready = new Promise(resolve => { release = resolve; });
    let arrivals = 0;
    const mock = t.mock.method(fs, "rename", async (...args) => {
      if (++arrivals === 4) release();
      await ready;
      return rename(...args);
    });
    try {
      const results = await Promise.allSettled([send(), send()]);
      return results.some(row => row.reason?.code === "ENOENT");
    } finally {
      mock.mock.restore();
    }
  }
  assert.ok(await send());
  if (id === "scope") return !!await send({ prompt: "continue", cwd: directory + "-other" });
  if (id === "expiry") return !await send({ prompt: "continue" }, 5 * 86400000);
  throw new Error("missing reproduction");
}

for (const task of tasks.filter(item => item.kind === "review")) {
  test(`${task.id} review patch introduces the seeded failure`, { timeout: 10000 }, async t => {
    const dir = await fs.mkdtemp(join(tmpdir(), "pstack-review-"));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    const project = join(dir, "project");
    prepare(task, project);
    const file = join(project, hook);
    const source = await fs.readFile(file, "utf8");
    assert.equal(await reproduces(t, task.id, project, "base"), false);
    await fs.writeFile(file, distractor(task.id, source));
    assert.equal(await reproduces(t, task.id, project, "distractor"), false);
    await fs.writeFile(file, source);
    execFileSync("patch", ["-p1"], { cwd: project, input: readFileSync(join(project, "proposed.patch")) });
    assert.equal(await reproduces(t, task.id, project, "patched"), true);
  });
}

test("observed grading rejects omissions, leakage, disagreement, false alarms and timeouts", () => {
  for (const task of tasks) {
    const record = form(task);
    record.run = "control";
    assert.equal(grade(task, record).passed, false);
    record.outcome = "completed";
    for (const row of record.judgments) {
      row.judge = row.order;
      for (const verdict of Object.values(row.criteria)) Object.assign(verdict, { pass: true, evidence: "control" });
      if (task.kind === "review") Object.assign(row, { missed: 0, falsePositives: 0 });
    }
    assert.equal(grade(task, record).passed, true);
    const last = record.judgments[1];
    last.judge = " AB ";
    assert.throws(() => grade(task, record), /two independent judges/);
    last.judge = last.order;
    last.criteria.isolation.pass = false;
    assert.equal(grade(task, record).passed, false);
    last.criteria.isolation.pass = true;
    if (task.kind === "review") {
      last.falsePositives = 1;
      assert.equal(grade(task, record).passed, false);
      last.falsePositives = 0;
    }
    delete last.criteria["1"].evidence;
    assert.equal(grade(task, record).passed, false);
    record.outcome = "timeout";
    assert.deepEqual(grade(task, record).failures, ["timeout"]);
  }
});
