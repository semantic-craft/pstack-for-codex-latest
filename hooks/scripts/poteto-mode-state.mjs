#!/usr/bin/env node

import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

export const STATE_SCHEMA = 1;
export const DEFAULT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const DISABLE_PHRASE = "disable $poteto-mode";
export const CLEANUP_CONCURRENCY = 16;

const ACTIVATION = /^\s*(?:\$(?:pstack-for-codex:)?poteto-mode|\/(?:po|poteto-mode))(?:\s|$)/u;
const LINKED_ACTIVATION = /^\s*\[\$(?:pstack-for-codex:)?poteto-mode\]\((\/[^()\\\x00-\x1f]+\/skills\/poteto-mode\/SKILL\.md)\)(?:\s|$)/u;
const MODE_SKILL = fileURLToPath(new URL("../../skills/poteto-mode/SKILL.md", import.meta.url));
const MODE_CONTEXT = `Read and apply $poteto-mode from ${MODE_SKILL}. Stay within the current user request.`;
const DISABLE = /^\s*disable \$poteto-mode[.!]?\s*$/iu;
const MAX_SESSION_ID_LENGTH = 512;

export function hashValue(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function sessionKey(sessionId) {
  if (typeof sessionId !== "string" || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_LENGTH) {
    return null;
  }
  return hashValue(sessionId);
}

export function projectFingerprint(cwd) {
  if (typeof cwd !== "string" || cwd.length === 0 || cwd.length > 4096 || cwd.includes("\0")) {
    return null;
  }
  return hashValue(path.resolve(cwd));
}

export function classifyPrompt(prompt) {
  if (typeof prompt !== "string") return "inactive";
  if (DISABLE.test(prompt)) return "disable";
  if (ACTIVATION.test(prompt)) return "activate";
  const skillPath = LINKED_ACTIVATION.exec(prompt)?.[1];
  if (skillPath && path.posix.normalize(skillPath) === skillPath) return "activate";
  return "inactive";
}

export function statePaths(pluginData, sessionId) {
  const key = sessionKey(sessionId);
  if (!key || typeof pluginData !== "string" || pluginData.length === 0) return null;
  const root = path.join(pluginData, "poteto-mode");
  return {
    root,
    state: path.join(root, "sessions", `${key}.json`),
    receipt: path.join(root, "receipts", `${key}.json`),
  };
}

async function releaseLock(directory, owner) {
  // Another contender can replace an empty directory, never a nonempty one.
  try {
    if (owner) await fs.rmdir(path.join(directory, owner));
    await fs.rmdir(directory);
  } catch (error) {
    if (!["ENOENT", "ENOTEMPTY", "EEXIST"].includes(error.code)) throw error;
  }
}

async function recoverLock(lock) {
  let owners;
  try {
    owners = await fs.readdir(lock);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  if (owners.length === 0) return releaseLock(lock);
  const [owner] = owners;
  const pid = /^(\d+)\.[a-f0-9-]{36}$/.exec(owner)?.[1];
  if (!pid || owners.length !== 1) return;
  try {
    process.kill(Number(pid), 0);
  } catch (error) {
    if (error.code === "ESRCH") await releaseLock(lock, owner);
  }
}

async function withSessionLock(target, operation) {
  const name = path.basename(target);
  const lock = path.join(path.dirname(path.dirname(target)), `${name}.lock`);
  const owner = `${process.pid}.${randomUUID()}`;
  const staged = `${lock}.${owner}`;
  // Publish the owner with the lock so a crash never leaves an anonymous lease.
  await fs.mkdir(path.join(staged, owner), { recursive: true, mode: 0o700 });
  let acquired = false;
  try {
    const deadline = performance.now() + 1_000;
    while (!acquired) {
      try {
        await fs.rename(staged, lock);
        acquired = true;
      } catch (error) {
        if (!["ENOTEMPTY", "EEXIST", "EPERM"].includes(error.code) || performance.now() >= deadline) throw error;
        await recoverLock(lock);
        await delay(5);
      }
    }
    return await operation();
  } finally {
    await releaseLock(acquired ? lock : staged, owner);
  }
}

async function atomicWrite(target, value) {
  await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(value)}\n`, { mode: 0o600 });
  await fs.rename(temporary, target);
}

async function writeStateAndReceipt(targets, state, receipt, previous) {
  return withSessionLock(targets.state, async () => {
    // A continuation cannot restore a session disabled or replaced since its read.
    if (previous) {
      const [current, proof] = await Promise.all([readJson(targets.state), readJson(targets.receipt)]);
      if (
        !isDeepStrictEqual(current, previous) ||
        proof?.schema !== STATE_SCHEMA ||
        proof.projectFingerprint !== previous.projectFingerprint ||
        proof.lastHookAt !== previous.updatedAt
      ) return false;
    }
    const results = await Promise.allSettled([
      atomicWrite(targets.state, state),
      atomicWrite(targets.receipt, receipt),
    ]);
    const failure = results.find((result) => result.status === "rejected");
    if (failure) throw failure.reason;
    return true;
  });
}

async function removeFile(target, fileSystem = fs) {
  await fileSystem.rm(target, { force: true });
}

async function readJson(target, fileSystem = fs) {
  let source;
  try {
    source = await fileSystem.readFile(target, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return undefined;
    throw error;
  }
  try {
    return JSON.parse(source);
  } catch {
    return null;
  }
}

async function readCurrent(target, field, now, ttlMs, fileSystem = fs) {
  function expired(value) {
    const timestamp = Date.parse(value?.[field] ?? "");
    return value?.schema !== STATE_SCHEMA || !Number.isFinite(timestamp) || now - timestamp > ttlMs;
  }

  const value = await readJson(target, fileSystem);
  if (value === undefined || !expired(value)) return value;
  // Only hashed session names can be republished by a hook.
  if (!/^[a-f0-9]{64}\.json$/.test(path.basename(target))) {
    await removeFile(target, fileSystem);
    return null;
  }
  return withSessionLock(target, async () => {
    const current = await readJson(target, fileSystem);
    if (current === undefined || !expired(current)) return current;
    await removeFile(target, fileSystem);
    return null;
  });
}

async function runBounded(items, concurrency, operation) {
  let nextIndex = 0;
  const workers = Array.from(
    { length: Math.min(items.length, Math.max(1, concurrency)) },
    async () => {
      while (nextIndex < items.length) {
        const item = items[nextIndex];
        nextIndex += 1;
        await operation(item);
      }
    },
  );
  await Promise.all(workers);
}

export async function collectExpired(
  pluginData,
  now = Date.now(),
  ttlMs = DEFAULT_TTL_MS,
  options = {},
) {
  if (typeof pluginData !== "string" || pluginData.length === 0) return;
  const fileSystem = options.fileSystem ?? fs;
  const concurrency = options.concurrency ?? CLEANUP_CONCURRENCY;
  const root = path.join(pluginData, "poteto-mode");
  for (const directory of [path.join(root, "sessions"), path.join(root, "receipts")]) {
    let entries;
    try {
      entries = await fileSystem.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      throw error;
    }
    const candidates = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".json"));
    await runBounded(candidates, concurrency, async (entry) => {
      const target = path.join(directory, entry.name);
      const field = path.basename(directory) === "sessions" ? "updatedAt" : "lastHookAt";
      await readCurrent(target, field, now, ttlMs, fileSystem);
    });
  }
}

export async function removeStateAndReceipt(targets, remove = removeFile) {
  await remove(targets.state);
  await remove(targets.receipt);
}

export async function readActiveState({ pluginData, sessionId, cwd, now = Date.now(), ttlMs = DEFAULT_TTL_MS }) {
  const targets = statePaths(pluginData, sessionId);
  const fingerprint = projectFingerprint(cwd);
  if (!targets || !fingerprint) return null;
  const state = await readCurrent(targets.state, "updatedAt", now, ttlMs);
  return state?.active === true && state.projectFingerprint === fingerprint ? state : null;
}

export async function readVerifiedSession({ pluginData, sessionId, cwd, now = Date.now(), ttlMs = DEFAULT_TTL_MS }) {
  const targets = statePaths(pluginData, sessionId);
  const fingerprint = projectFingerprint(cwd);
  if (!targets || !fingerprint) return { status: "current-turn-only", reason: "stable-session-context-unavailable" };
  const state = await readActiveState({ pluginData, sessionId, cwd, now, ttlMs });
  if (!state) return { status: "current-turn-only", reason: "inactive-or-invalid-state" };
  let receipt;
  try {
    receipt = JSON.parse(await fs.readFile(targets.receipt, "utf8"));
  } catch {
    return { status: "current-turn-only", reason: "trusted-hook-receipt-missing" };
  }
  const timestamp = Date.parse(receipt?.lastHookAt ?? "");
  if (
    receipt?.schema !== STATE_SCHEMA ||
    receipt?.projectFingerprint !== fingerprint ||
    receipt?.lastHookAt !== state.updatedAt ||
    !Number.isFinite(timestamp) ||
    now - timestamp > ttlMs
  ) {
    return { status: "current-turn-only", reason: "trusted-hook-receipt-invalid" };
  }
  return { state, status: "active", reason: "trusted-hook-receipt-present", lastHookAt: receipt.lastHookAt };
}

function stateValue(fingerprint, now, createdAt) {
  const timestamp = new Date(now).toISOString();
  return {
    schema: STATE_SCHEMA,
    active: true,
    createdAt: createdAt ?? timestamp,
    updatedAt: timestamp,
    projectFingerprint: fingerprint,
  };
}

function receiptValue(fingerprint, event, now) {
  return {
    schema: STATE_SCHEMA,
    event,
    lastHookAt: new Date(now).toISOString(),
    projectFingerprint: fingerprint,
  };
}

export async function handleHook(input, options = {}) {
  const pluginData = options.pluginData ?? process.env.PLUGIN_DATA;
  const now = options.now ?? Date.now();
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const targets = statePaths(pluginData, input?.session_id);
  const fingerprint = projectFingerprint(input?.cwd);
  if (!targets || !fingerprint) return null;

  const event = input?.hook_event_name;
  if (!["SessionEnd", "SessionStart", "UserPromptSubmit"].includes(event)) return null;
  if (event === "SessionStart" && !["resume", "compact"].includes(input?.source)) return null;
  const action = event === "UserPromptSubmit" ? classifyPrompt(input.prompt) : "inactive";
  if (action === "disable") {
    await withSessionLock(targets.state, () => removeStateAndReceipt(targets));
    return {
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext: "Poteto Mode disabled. Ignore earlier activation receipts until a new explicit invocation.",
      },
    };
  }
  const activate = action === "activate";
  if (activate || event === "SessionEnd") await collectExpired(pluginData, now, ttlMs);
  const { state: current } = await readVerifiedSession({ pluginData, sessionId: input.session_id, cwd: input.cwd, now, ttlMs });
  if (!current && !activate) return null;
  const written = await writeStateAndReceipt(
    targets,
    stateValue(fingerprint, now, current?.createdAt),
    receiptValue(fingerprint, event, now),
    activate ? undefined : current,
  );
  if (!written || event === "SessionEnd") return null;

  let message = "Poteto Mode is active for this session.";
  if (event === "SessionStart") message = "Poteto Mode remains active for this resumed or compacted session.";
  if (activate) message = "trusted session hook persisted this mode.";
  return {
    hookSpecificOutput: {
      hookEventName: event,
      additionalContext: `Poteto sticky receipt: ${message} ${MODE_CONTEXT}`,
    },
  };
}

export async function readHookInput(stream = process.stdin) {
  let source = "";
  for await (const chunk of stream) source += chunk;
  if (!source.trim()) return null;
  try {
    return JSON.parse(source);
  } catch {
    return null;
  }
}

async function main() {
  const input = await readHookInput();
  if (!input) return;
  const output = await handleHook(input);
  if (output) process.stdout.write(`${JSON.stringify(output)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch(() => {
    process.exitCode = 1;
  });
}
