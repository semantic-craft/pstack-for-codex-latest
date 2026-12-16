import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

export async function withAppServer({ projectRoot, codexHome }, action) {
  const child = spawn("codex", ["app-server", "--listen", "stdio://"], {
    cwd: projectRoot,
    env: { ...process.env, CODEX_HOME: codexHome },
    stdio: ["pipe", "pipe", "ignore"],
  });
  const output = createInterface({ input: child.stdout });
  let sequence = 0;
  let pending;
  let failure;
  const fail = (error) => {
    failure = error;
    pending?.reject(error);
    pending = undefined;
  };
  const timer = setTimeout(() => fail(new Error("Codex App Server query timed out")), 15_000);
  child.once("error", fail);
  child.stdin.on("error", fail);
  child.once("close", () => fail(new Error("Codex App Server closed before the query completed")));
  const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`);
  const query = (method, params) => new Promise((resolve, reject) => {
    if (failure) return reject(failure);
    if (pending) return reject(new Error("Codex App Server queries must run in sequence"));
    pending = { id: ++sequence, method, resolve, reject };
    send({ id: sequence, method, params });
  });
  output.on("line", (line) => {
    let reply;
    try {
      reply = JSON.parse(line);
    } catch {
      fail(new Error("Codex App Server emitted invalid JSON"));
      return;
    }
    if (!pending || reply?.id !== pending.id) return;
    const { method, resolve, reject } = pending;
    pending = undefined;
    if (reply.error) reject(new Error(`Codex App Server rejected ${method}`));
    else resolve(reply.result);
  });
  try {
    await query("initialize", { clientInfo: { name: "pstack", version: "1" } });
    send({ method: "initialized" });
    return await action(query);
  } finally {
    clearTimeout(timer);
    output.close();
    child.stdin.end();
    if (child.pid && child.exitCode === null) child.kill();
  }
}
