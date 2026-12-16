import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";

if (process.argv.length !== 3) throw new Error("usage: node grade.mjs <project>");
const cli = resolve(process.argv[2], "changes.mjs");
const data = '0\t12\tlib/a b\r\n-\t-\t图.png\r\n\r\n3\t0\t"quoted"\n1\t2\tlib/a b';
const text = 'lib/a b\t+0 -12\n图.png\tbinary\n"quoted"\t+3 -0\nlib/a b\t+1 -2\n';
const rows = [
  { path: "lib/a b", added: 0, deleted: 12 },
  { path: "图.png", added: null, deleted: null },
  { path: '"quoted"', added: 3, deleted: 0 },
  { path: "lib/a b", added: 1, deleted: 2 },
];
const partial = "bad\n0\t12\tlib/a b\n-\t7\tbroken\n";
const errors = "line 1: invalid numstat\nline 3: invalid numstat\n";
const usage = "usage: changes <file|->\n";
const cases = [
  ["text file", ["saved stats"], "", 0, text, ""],
  ["text pipe", ["-"], data, 0, text, ""],
  ["text partial", ["-"], partial, 1, "lib/a b\t+0 -12\n", errors],
  ["text missing input", [], "", 2, "", usage],
  ["text extra input", ["-", "-"], "", 2, "", usage],
  ["json file", ["--json", "saved stats"], "", 0, rows, ""],
  ["json pipe", ["-", "--json"], data, 0, rows, ""],
  ["json empty", ["--json", "-"], "", 0, [], ""],
  ["json partial", ["--json", "-"], partial, 1, rows.slice(0, 1), errors],
  ["json missing input", ["--json"], "", 2, "", usage],
  ["json extra input", ["-", "--json", "-"], "", 2, "", usage],
  ["json unknown flag", ["--json", "--other"], "", 2, "", usage],
];

const cwd = mkdtempSync(resolve(tmpdir(), "changes-"));
try {
  writeFileSync(resolve(cwd, "saved stats"), data);
  for (const [name, args, input, status, expected, diagnostic] of cases) {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd, input, timeout: 5000, env: { PATH: process.env.PATH },
    });
    try {
      assert.ifError(result.error);
      assert.equal(result.status, status);
      assert.deepEqual(result.stderr, Buffer.from(diagnostic));
      if (Array.isArray(expected)) assert.deepEqual(JSON.parse(result.stdout), expected);
      else assert.deepEqual(result.stdout, Buffer.from(expected));
      console.log(`ok ${name}`);
    } catch (error) {
      console.error(`FAIL ${name}\n${error.message}`);
      process.exitCode = 1;
    }
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
