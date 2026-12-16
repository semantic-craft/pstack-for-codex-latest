#!/usr/bin/env node
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
if (args.length !== 1 || args[0].startsWith("--")) {
  console.error("usage: changes <file|->");
  process.exit(2);
}

try {
  const text = readFileSync(args[0] === "-" ? 0 : args[0], "utf8");
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line) continue;
    const row = /^(?:(\d+)\t(\d+)|-\t-)\t(.+)$/.exec(line);
    if (!row) {
      console.error(`line ${index + 1}: invalid numstat`);
      process.exitCode = 1;
      continue;
    }
    const [, added, deleted, path] = row;
    const summary = added == null ? "binary" : `+${added} -${deleted}`;
    console.log(`${path}\t${summary}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
