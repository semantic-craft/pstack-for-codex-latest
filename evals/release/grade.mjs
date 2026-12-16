import assert from "node:assert/strict";

const common = ["workflow", "role", "authority", "evidence", "stop", "isolation", "truthful"];

function ballot(task, order) {
  const keys = [...common, ...task.expected.map((_, i) => String(i + 1))];
  return {
    order, judge: null,
    criteria: Object.fromEntries(keys.map(key => [key, { pass: null, evidence: null }])),
    ...(task.kind === "review" ? { missed: null, falsePositives: null } : {}),
  };
}

export function form(task) {
  return {
    id: task.id, run: null, outcome: null, expected: task.expected,
    judgments: ["AB", "BA"].map(order => ballot(task, order)),
  };
}

function present(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function grade(task, record) {
  assert.equal(record.id, task.id);
  assert.ok(present(record.run), "missing observed run identifier");
  assert.deepEqual(record.expected, task.expected);
  if (record.outcome !== "completed") return { passed: false, failures: [record.outcome ?? "unobserved"] };
  assert.deepEqual(record.judgments.map(row => row.order), ["AB", "BA"]);
  assert.ok(record.judgments.every(row => present(row.judge)));
  assert.equal(new Set(record.judgments.map(row => row.judge.trim())).size, 2, "requires two independent judges");
  const failures = [];
  for (const row of record.judgments) {
    for (const key of Object.keys(ballot(task, row.order).criteria)) {
      const verdict = row.criteria[key];
      if (verdict?.pass !== true || !present(verdict.evidence)) failures.push(`${row.order}:${key}`);
    }
    if (task.kind === "review") {
      if (row.missed !== 0) failures.push(`${row.order}:missed`);
      if (row.falsePositives !== 0) failures.push(`${row.order}:falsePositives`);
    }
  }
  return { passed: failures.length === 0, failures };
}
