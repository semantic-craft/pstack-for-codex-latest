#!/usr/bin/env node

import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withAppServer } from "../../../scripts/app-server.mjs";

const ROLE_SPECS = [
  {
    name: "pstack-poteto-agent",
    template: "templates/codex-agents/pstack-poteto-agent.toml",
    prompt: "skills/poteto-mode/references/poteto-agent-prompt.md",
    capability: {
      sandbox: "inherited-unverified-at-setup",
      writable_scope: "parent-request-only",
      connectors: "inherited-parent-authority",
      skills: ["poteto-mode"],
      fallback: "generic-agent-with-portable-prompt-or-sequential-parent",
    },
  },
  {
    name: "pstack-comment-sicko",
    template: "templates/codex-agents/pstack-comment-sicko.toml",
    prompt: "skills/no-comments/references/comment-sicko-prompt.md",
    capability: {
      sandbox: "requested-read-only-unverified-until-runtime",
      writable_scope: "none",
      connectors: "prohibited-fail-closed-if-not-constrained",
      skills: ["why"],
      fallback: "constrained-generic-agent-or-skip",
    },
  },
];

const WORKFLOW_ROLES = {
  "feature, refactoring": { effort: "xhigh" },
  "bug-fix": { effort: "xhigh" },
  "perf-issue": { effort: "xhigh" },
  hillclimb: { effort: "xhigh" },
  "judgment and prose": { effort: "xhigh" },
  "swarm workers": { effort: "high" },
  "arena runners": { effort: "high", panel: true },
  "arena cross-judge pool": { effort: "high", panel: true },
  "interrogate reviewers": { effort: "high", panel: true },
};
const WORKFLOW_EFFORTS = ["xhigh", "high", "medium", "low"];
const BUDGET_STEPS = ["large", "medium", "small"];

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function layer(scope, projectRoot, codexHome) {
  if (scope === "project") {
    return {
      root: projectRoot,
      agentsDir: path.join(projectRoot, ".codex/agents"),
      receipt: path.join(projectRoot, ".codex/pstack-for-codex-agent-receipt.json"),
      relative: (file) => path.relative(projectRoot, file),
    };
  }
  if (scope === "user") {
    return {
      root: codexHome,
      agentsDir: path.join(codexHome, "agents"),
      receipt: path.join(codexHome, "pstack-for-codex-agent-receipt.json"),
      relative: (file) => path.relative(codexHome, file),
    };
  }
  throw new Error(`unsupported scope "${scope}"; expected project or user`);
}

async function listToml(directory, scope) {
  let filenames;
  try {
    filenames = await fs.readdir(directory);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const records = [];
  for (const filename of filenames.sort()) {
    if (!filename.endsWith(".toml")) continue;
    const file = path.join(directory, filename);
    const content = await fs.readFile(file, "utf8");
    const match = content.match(/^\s*name\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)')\s*(?:#.*)?$/m);
    if (!match) continue;
    records.push({ name: match[1] === undefined ? match[2] : JSON.parse(`"${match[1]}"`), file, scope });
  }
  return records;
}

export async function scanAgentNames({
  projectRoot = process.cwd(), userHome = os.homedir(), codexHome = path.join(userHome, ".codex"),
} = {}) {
  const records = [
    ...(await listToml(path.join(projectRoot, ".codex/agents"), "project")),
    ...(await listToml(path.join(codexHome, "agents"), "user")),
  ];
  const byName = new Map();
  for (const record of records) {
    const matches = byName.get(record.name) ?? [];
    matches.push(record);
    byName.set(record.name, matches);
  }
  return {
    records,
    duplicates: [...byName.entries()]
      .filter(([, matches]) => matches.length > 1)
      .map(([name, matches]) => ({ name, files: matches.map((record) => record.file) })),
  };
}

export function resolveModelPolicy({ requested = null, observableModels = null } = {}) {
  if (!requested) return { status: "inherited", requested: null, resolved: null, toml: {} };
  if (!requested.model || !requested.reasoning_effort) {
    throw new Error("a model request must include both model and reasoning_effort");
  }
  if (observableModels === null) {
    return { status: "unverified-inheritance", requested, resolved: null, toml: {} };
  }
  const model = observableModels.find((candidate) => candidate.slug === requested.model);
  if (!model) throw new Error(`model "${requested.model}" is not in the observable model list`);
  const efforts = model.reasoning_efforts ?? [];
  if (!efforts.includes(requested.reasoning_effort)) {
    throw new Error(`model "${requested.model}" does not support reasoning effort "${requested.reasoning_effort}"`);
  }
  return {
    status: "verified-explicit",
    requested,
    resolved: { ...requested },
    toml: { model: requested.model, model_reasoning_effort: requested.reasoning_effort },
  };
}

function resolveWorkflowModels(settings, observableModels) {
  if (settings === null) return null;
  const { budget = "large", roles } = settings ?? {};
  const steps = BUDGET_STEPS.indexOf(budget);
  if (steps < 0 || !roles || typeof roles !== "object" || Array.isArray(roles)) {
    throw new Error("workflow profile requires a large, medium or small budget and a roles object");
  }
  const unverified = [];
  const resolved = Object.fromEntries(Object.entries(roles).map(([name, choice]) => {
    if (!Object.hasOwn(WORKFLOW_ROLES, name)) throw new Error(`unknown pstack workflow role "${name}"`);
    const { effort, panel } = WORKFLOW_ROLES[name];
    if (Boolean(panel) !== Array.isArray(choice) || (panel && !choice.length)) {
      throw new Error(`workflow role "${name}" requires ${panel ? "a nonempty model list" : "one model"}`);
    }
    const ladder = WORKFLOW_EFFORTS.slice(WORKFLOW_EFFORTS.indexOf(effort) + steps);
    const selections = (panel ? choice : [choice]).map((entry) => {
      if (entry === "inherit-parent" || entry === "auto") return null;
      let requested = entry;
      if (typeof entry === "string") {
        const model = observableModels?.find(({ slug }) => slug === entry);
        const level = model ? ladder.find((value) => model.reasoning_efforts?.includes(value)) : ladder[0];
        if (!level) throw new Error(`model "${entry}" supports no effort within the "${name}" budget`);
        requested = { model: entry, reasoning_effort: level };
      }
      if (typeof requested?.model !== "string" || !requested.model ||
          !WORKFLOW_EFFORTS.includes(requested.reasoning_effort)) {
        throw new Error(`invalid model choice for "${name}"; use a model and effort at or below xhigh, or inherit-parent`);
      }
      const policy = resolveModelPolicy({ requested, observableModels });
      if (policy.status === "unverified-inheritance" && !unverified.includes(name)) unverified.push(name);
      return policy.resolved && { model: policy.resolved.model, reasoning_effort: policy.resolved.reasoning_effort };
    });
    return [name, panel ? selections : selections[0]];
  }));
  return { settings: { budget, roles }, roles: resolved, unverified };
}

async function readReceipt(file) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function expectedRolePaths(target) {
  return ROLE_SPECS.map((role) => target.relative(path.join(target.agentsDir, `${role.name}.toml`)));
}

function validateReceipt(receipt, scope, target) {
  if (!receipt) return;
  if (receipt.schema_version !== 1 || receipt.owner !== "pstack-for-codex/setup-pstack" || receipt.scope !== scope) {
    throw new Error("setup receipt has an unknown owner, schema, or scope; review it before continuing");
  }
  if (!Array.isArray(receipt.files)) throw new Error("setup receipt files must be an array");
  const expected = new Set(expectedRolePaths(target));
  const seen = new Set();
  for (const record of receipt.files) {
    if (!record || typeof record !== "object" || typeof record.path !== "string" || !/^[a-f0-9]{64}$/.test(record.sha256 ?? "")) {
      throw new Error("setup receipt contains an invalid path or SHA-256");
    }
    if (seen.has(record.path)) throw new Error(`setup receipt contains duplicate path "${record.path}"`);
    if (!expected.has(record.path)) throw new Error(`setup receipt contains unexpected path "${record.path}"`);
    seen.add(record.path);
  }
  const missing = [...expected].filter((expectedPath) => !seen.has(expectedPath));
  if (missing.length) throw new Error(`setup receipt is missing expected path(s): ${missing.join(", ")}`);
}

async function inspectOwnedFiles(receipt, target) {
  if (!receipt) return [];
  const recordsByPath = new Map((receipt?.files ?? []).map((record) => [record.path, record]));
  const diagnostics = [];
  for (const role of ROLE_SPECS) {
    const absolute = path.join(target.agentsDir, `${role.name}.toml`);
    const relativePath = target.relative(absolute);
    const record = recordsByPath.get(relativePath);
    try {
      const content = await fs.readFile(absolute);
      const actual = sha256(content);
      if (actual !== record.sha256) {
        diagnostics.push({ path: relativePath, status: "modified", expected_sha256: record.sha256, actual_sha256: actual });
      }
    } catch (error) {
      if (error.code === "ENOENT") {
        diagnostics.push({ path: relativePath, status: "missing", expected_sha256: record.sha256, actual_sha256: null });
      }
      else throw error;
    }
  }
  return diagnostics;
}

function renderTemplate(template, prompt, modelPolicy) {
  if (prompt.includes('"""')) throw new Error("portable prompt cannot contain a TOML multiline-string terminator");
  const modelLines = Object.entries(modelPolicy.toml)
    .map(([key, value]) => `${key} = ${JSON.stringify(value)}`)
    .join("\n");
  return template.replace("{{MODEL_CONFIG}}", modelLines).replace("{{PROMPT}}", prompt.trim());
}

export async function installAgents({
  pluginRoot,
  projectRoot = process.cwd(),
  userHome = os.homedir(),
  codexHome = path.join(userHome, ".codex"),
  scope = "project",
  profile = {},
  workflowProfile,
  observableModels = null,
} = {}) {
  if (!pluginRoot) throw new Error("pluginRoot is required");
  const target = layer(scope, projectRoot, codexHome);
  const currentReceipt = await readReceipt(target.receipt);
  validateReceipt(currentReceipt, scope, target);
  const divergence = await inspectOwnedFiles(currentReceipt, target);
  if (divergence.length) {
    const summary = divergence.map(({ path: file, status }) => `${file} (${status})`).join(", ");
    throw new Error(
      `review required for divergent pstack-owned files: ${summary}; run uninstall to preserve changed files and archive the receipt`,
    );
  }

  const inventory = await scanAgentNames({ projectRoot, codexHome });
  if (inventory.duplicates.length) {
    const duplicate = inventory.duplicates[0];
    throw new Error(`duplicate custom-agent name "${duplicate.name}" across: ${duplicate.files.join(", ")}`);
  }
  const ownedPaths = new Set((currentReceipt?.files ?? []).map((record) => path.resolve(target.root, record.path)));
  for (const role of ROLE_SPECS) {
    const collision = inventory.records.find(
      (record) => record.name === role.name && !ownedPaths.has(path.resolve(record.file)),
    );
    if (collision) throw new Error(`custom-agent name "${role.name}" is already owned by ${collision.file}`);
  }

  const previousWorkflow = currentReceipt?.workflow_models;
  const workflow = workflowProfile === undefined && observableModels === null
    ? previousWorkflow ?? null
    : resolveWorkflowModels(workflowProfile === undefined ? previousWorkflow?.settings ?? null : workflowProfile,
      observableModels);
  const rendered = [];
  for (const role of ROLE_SPECS) {
    const file = path.join(target.agentsDir, `${role.name}.toml`);
    const previous = currentReceipt?.files.find((record) => record.path === target.relative(file))?.model_policy;
    const explicit = Object.hasOwn(profile, role.name);
    const modelPolicy = !explicit && previous && observableModels === null ? previous : resolveModelPolicy({
      requested: explicit ? profile[role.name] : previous?.requested,
      observableModels,
    });
    const [template, prompt] = await Promise.all([
      fs.readFile(path.join(pluginRoot, role.template), "utf8"),
      fs.readFile(path.join(pluginRoot, role.prompt), "utf8"),
    ]);
    const content = `${renderTemplate(template, prompt, modelPolicy).trim()}\n`;
    rendered.push({ role, modelPolicy, content, file, path: target.relative(file), sha256: sha256(content) });
  }

  await fs.mkdir(target.agentsDir, { recursive: true });
  for (const record of rendered) await fs.writeFile(record.file, record.content, { mode: 0o600 });
  const receipt = {
    schema_version: 1,
    owner: "pstack-for-codex/setup-pstack",
    scope,
    created_at: new Date().toISOString(),
    ...(workflow && { workflow_models: workflow }),
    files: rendered.map(({ role, modelPolicy, path: relativePath, sha256: hash }) => ({
      path: relativePath,
      sha256: hash,
      template: role.template,
      prompt: role.prompt,
      capability: role.capability,
      model_policy: modelPolicy,
    })),
  };
  await fs.mkdir(path.dirname(target.receipt), { recursive: true });
  await fs.writeFile(target.receipt, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
  return { status: "installed", scope, receiptPath: target.relative(target.receipt), files: receipt.files,
    ...(workflow && { workflowModels: workflow }) };
}

async function readWorkflowModels({ projectRoot, codexHome }) {
  for (const scope of ["project", "user"]) {
    const target = layer(scope, projectRoot, codexHome);
    const receipt = await readReceipt(target.receipt);
    validateReceipt(receipt, scope, target);
    if (receipt?.workflow_models) {
      const { settings, roles, unverified } = receipt.workflow_models;
      return { scope, budget: settings.budget, roles, requested: settings.roles, unverified };
    }
  }
  return { scope: null, budget: null, roles: {}, requested: {}, unverified: [] };
}

async function discoverModels({ projectRoot, codexHome }) {
  return withAppServer({ projectRoot, codexHome }, async (query) => {
    const models = [];
    const cursors = new Set();
    let cursor = null;
    do {
      const { data, nextCursor } = await query("model/list", { limit: 100, cursor });
      if (!Array.isArray(data)) throw new Error("invalid Codex model list");
      for (const { model, supportedReasoningEfforts } of data) {
        if (typeof model !== "string" || !Array.isArray(supportedReasoningEfforts) ||
            supportedReasoningEfforts.some((entry) => typeof entry?.reasoningEffort !== "string")) {
          throw new Error("invalid Codex model or reasoning effort");
        }
        models.push({ slug: model, reasoning_efforts: supportedReasoningEfforts.map((entry) => entry.reasoningEffort) });
      }
      cursor = nextCursor;
      if (cursors.has(cursor)) throw new Error("Codex model discovery repeated a page");
      cursors.add(cursor);
    } while (cursor);
    return models;
  });
}

export async function uninstallAgents({
  projectRoot = process.cwd(), userHome = os.homedir(), codexHome = path.join(userHome, ".codex"), scope = "project",
} = {}) {
  const target = layer(scope, projectRoot, codexHome);
  const receipt = await readReceipt(target.receipt);
  if (!receipt) return { status: "not-installed", scope, modified: [] };
  validateReceipt(receipt, scope, target);
  const divergence = await inspectOwnedFiles(receipt, target);
  const divergentPaths = new Set(divergence.map((record) => record.path));
  for (const role of ROLE_SPECS) {
    const absolute = path.join(target.agentsDir, `${role.name}.toml`);
    if (!divergentPaths.has(target.relative(absolute))) await fs.rm(absolute);
  }
  if (!divergence.length) {
    await fs.rm(target.receipt);
    return { status: "uninstalled", scope, modified: [] };
  }

  const archive = `${target.receipt}.preserved-${Date.now()}`;
  await fs.rename(target.receipt, archive);
  return {
    status: "uninstalled-with-preserved-files",
    scope,
    modified: divergence.map((record) => record.path),
    diagnostics: divergence,
    archivedReceipt: target.relative(archive),
    recovery: "Changed files were preserved and are no longer managed. Move or remove them before reinstalling, then delete the archived receipt after review.",
  };
}

async function main(argv) {
  const action = argv[0];
  const options = {};
  for (let index = 1; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!flag?.startsWith("--") || value === undefined) throw new Error(`invalid argument near "${flag ?? ""}"`);
    options[flag.slice(2)] = value;
  }
  const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const userHome = path.resolve(options["user-home"] ?? os.homedir());
  const common = {
    pluginRoot,
    scope: options.scope ?? "project",
    projectRoot: path.resolve(options["project-root"] ?? process.cwd()),
    codexHome: options["user-home"] || !process.env.CODEX_HOME
      ? path.join(userHome, ".codex")
      : path.resolve(process.env.CODEX_HOME),
  };
  if (options.profile) common.profile = JSON.parse(await fs.readFile(options.profile, "utf8"));
  if (options.models) common.observableModels = JSON.parse(await fs.readFile(options.models, "utf8"));
  if (options["workflow-profile"]) {
    common.workflowProfile = JSON.parse(await fs.readFile(options["workflow-profile"], "utf8"));
  }
  let result;
  if (action === "install") result = await installAgents(common);
  else if (action === "uninstall") result = await uninstallAgents(common);
  else if (action === "scan") result = await scanAgentNames(common);
  else if (action === "models") result = await readWorkflowModels(common);
  else if (action === "discover-models") result = await discoverModels(common);
  else throw new Error("usage: manage-agents.mjs <install|uninstall|scan|models|discover-models> [--scope project|user] [--profile file] [--workflow-profile file] [--models file]");
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
