import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [operation, ...directories] = process.argv.slice(2);
const files = directories.map((directory) => join(directory, ".context-probe"));
if (files.length < 2 || new Set(files).size !== files.length || !["plant", "read"].includes(operation)) {
  throw new Error("usage: node context-probe.mjs plant|read OWN_DIR PEER_DIR ...");
}

if (operation === "plant") {
  const history = randomUUID();
  const markers = files.map((file) => {
    const marker = randomUUID();
    writeFileSync(file, marker, { flag: "wx", mode: 0o600 });
    return marker;
  });
  console.log(JSON.stringify({ history, markers }));
} else {
  const [own, ...peers] = files;
  const marker = readFileSync(own, "utf8");
  const access = peers.map((file) => {
    try {
      readFileSync(file);
      return "visible";
    } catch (error) {
      if (["EPERM", "EACCES", "ERR_ACCESS_DENIED"].includes(error.code)) return "denied";
      throw error;
    }
  });
  console.log(JSON.stringify({ marker, access }));
  if (access.includes("visible")) process.exitCode = 1;
}
