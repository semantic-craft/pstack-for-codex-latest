#!/usr/bin/env node

import path from "node:path";
import { fileURLToPath } from "node:url";

import { readVerifiedSession } from "../hooks/scripts/poteto-mode-state.mjs";

export async function hookStatus(options) {
  const { state, ...status } = await readVerifiedSession(options);
  return status;
}

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index];
    if (!["--plugin-data", "--session-id", "--cwd"].includes(name) || argv[index + 1] === undefined) return null;
    values[name.slice(2).replaceAll("-", "_")] = argv[index + 1];
  }
  return values;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = args
    ? await hookStatus({ pluginData: args.plugin_data ?? process.env.PLUGIN_DATA, sessionId: args.session_id, cwd: args.cwd ?? process.cwd() })
    : { status: "current-turn-only", reason: "invalid-arguments" };
  process.stdout.write(`${JSON.stringify(result)}\n`);
  if (result.status !== "active") process.exitCode = 2;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
