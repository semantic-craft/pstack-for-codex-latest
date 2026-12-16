import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const skills = fileURLToPath(new URL("../skills/", import.meta.url));
const prompts = join(process.env.CODEX_HOME || join(homedir(), ".codex"), "prompts");
await mkdir(prompts, { recursive: true });

for (const entry of await readdir(skills, { withFileTypes: true })) {
  if (!entry.isDirectory() || !/^[a-z][a-z0-9-]*$/.test(entry.name)) continue;
  const name = entry.name;
  const label = name.split("-").map(word => word[0].toUpperCase() + word.slice(1)).join(" ");
  const content = `---\ndescription: ${label}\n---\n$pstack-for-codex:${name}\n`;
  const aliases = name === "poteto-mode" ? ["po", name] : [name];
  for (const alias of aliases) {
    const target = join(prompts, alias + ".md");
    try {
      await writeFile(target, content, { flag: "wx" });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (await readFile(target, "utf8") !== content) {
        console.warn(`Kept existing prompt: ${target}`);
      }
    }
  }
}
