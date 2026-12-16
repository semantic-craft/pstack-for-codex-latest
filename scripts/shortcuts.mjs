#!/usr/bin/env node

import { lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { listSkillRecords } from "./validate-plugin.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

async function shortcuts() {
  const prompts = new Map();
  for (const { name, metadata } of await listSkillRecords(root)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || ["po", "p-o"].includes(name) || prompts.has(name)) {
      throw new Error(`Invalid or duplicate shortcut: ${name}`);
    }
    prompts.set(name, `---\ndescription: ${metadata.interface.display_name}\n---\n$pstack-for-codex:${name}\n`);
  }
  if (!prompts.has("poteto-mode")) throw new Error("Missing poteto-mode skill for po shortcut");
  prompts.set("po", prompts.get("poteto-mode"));
  // Desktop fuzzy search rewards initials across word boundaries.
  prompts.set("p-o", "---\ndescription: PO Poteto Mode\n---\n$pstack-for-codex:poteto-mode\n");
  return prompts;
}

async function main([command, ...extra]) {
  if (!["install", "status", "remove"].includes(command) || extra.length) {
    throw new Error("Usage: node scripts/shortcuts.mjs install|status|remove");
  }
  const prompts = await shortcuts();
  const directory = resolve(process.env.CODEX_HOME || join(homedir(), ".codex"), "prompts");
  const dir = lstatSync(directory, { throwIfNoEntry: false });
  if (dir && !dir.isDirectory()) throw new Error(`Expected a non-symlink directory: ${directory}`);
  if (command === "install") mkdirSync(directory, { recursive: true });

  const result = { directory, installed: [], missing: [], conflicts: [], removed: [] };
  for (const [name, content] of prompts) {
    const file = join(directory, `${name}.md`);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat) {
      if (command === "install") {
        writeFileSync(file, content, { flag: "wx", mode: 0o600 });
        result.installed.push(name);
      } else {
        result.missing.push(name);
      }
    } else if (!stat.isFile() || stat.size !== Buffer.byteLength(content) || readFileSync(file, "utf8") !== content) {
      result.conflicts.push(name);
    } else if (command === "remove") {
      unlinkSync(file);
      result.removed.push(name);
    } else {
      result.installed.push(name);
    }
  }
  console.log(JSON.stringify(result, null, 2));
  if (command === "install" && result.conflicts.length) process.exitCode = 1;
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
