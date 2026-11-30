import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { installAgents, scanAgentNames } from "../skills/setup-pstack/scripts/manage-agents.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const setup = path.join(root, "skills/setup-pstack/scripts/manage-agents.mjs");

async function fixture(t) {
  const temporary = await fs.mkdtemp(path.join(process.env.TMPDIR ?? "/tmp", "pstack-agents-"));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const projectRoot = path.join(temporary, "project");
  const userHome = path.join(temporary, "home");
  await fs.mkdir(projectRoot, { recursive: true });
  await fs.mkdir(userHome, { recursive: true });
  return { projectRoot, userHome };
}

test("setup resolves the same saved workflow choices for subsequent sessions", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  const model = "codex-model-a";
  const workflow = {
    budget: "medium",
    roles: {
      "bug-fix": model,
      "swarm workers": model,
      "arena runners": ["inherit-parent", { model: "codex-model-b", reasoning_effort: "medium" }],
      "arena cross-judge pool": ["auto", "codex-model-b"],
    },
  };
  const args = { pluginRoot: root, projectRoot, userHome };
  await installAgents({
    ...args,
    workflowProfile: workflow,
    profile: { "pstack-poteto-agent": { model, reasoning_effort: "high" } },
    observableModels: [
      { slug: model, reasoning_efforts: ["low", "high"] },
      { slug: "codex-model-b", reasoning_efforts: ["medium", "xhigh"] },
    ],
  });
  await installAgents(args);

  const result = JSON.parse(execFileSync(process.execPath, [
    setup, "models", "--project-root", projectRoot, "--user-home", userHome,
  ], { encoding: "utf8" }));
  assert.equal(result.scope, "project");
  assert.equal(result.budget, "medium");
  assert.deepEqual(result.roles["bug-fix"], { model, reasoning_effort: "high" });
  assert.deepEqual(result.roles["swarm workers"], { model, reasoning_effort: "low" });
  assert.deepEqual(result.roles["arena runners"], [null, { model: "codex-model-b", reasoning_effort: "medium" }]);
  assert.deepEqual(result.roles["arena cross-judge pool"], [null, { model: "codex-model-b", reasoning_effort: "medium" }]);
  const saved = await fs.readFile(path.join(projectRoot, ".codex/agents/pstack-poteto-agent.toml"), "utf8");
  assert.match(saved, /^model = "codex-model-a"$/m);
});

test("workflow setup retains unavailable requests as unverified and refuses an unsupported update", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  const args = { pluginRoot: root, projectRoot, userHome, scope: "user" };
  const workflowProfile = { budget: "small", roles: { "interrogate reviewers": ["pending-model", "auto"] } };
  await installAgents({ ...args, workflowProfile });
  const config = path.join(userHome, ".codex/pstack-for-codex-agent-receipt.json");
  const before = await fs.readFile(config, "utf8");
  const query = JSON.parse(execFileSync(process.execPath, [
    setup, "models", "--project-root", projectRoot, "--user-home", userHome,
  ], { encoding: "utf8" }));
  assert.equal(query.scope, "user");
  assert.deepEqual(query.roles["interrogate reviewers"], [null, null]);
  assert.deepEqual(query.unverified, ["interrogate reviewers"]);
  await assert.rejects(installAgents({ ...args, workflowProfile, observableModels: [
    { slug: "another-model", reasoning_efforts: ["low"] },
  ] }), /pending-model.*observable model list/);
  assert.equal(await fs.readFile(config, "utf8"), before);
});

test("workflow settings follow the active Codex home for both installation and dispatch", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  const codexHome = path.join(userHome, "session-config");
  const file = path.join(projectRoot, "choices.json");
  await fs.writeFile(file, JSON.stringify({ roles: { hillclimb: "inherit-parent" } }));
  const options = { cwd: projectRoot, encoding: "utf8", env: {
    ...process.env, HOME: userHome, CODEX_HOME: codexHome,
  } };
  execFileSync(process.execPath, [setup, "install", "--scope", "user", "--workflow-profile", file], options);
  const role = await fs.readFile(path.join(codexHome, "agents/pstack-poteto-agent.toml"), "utf8");
  assert.match(role, /^name = "pstack-poteto-agent"$/m);
  const fields = JSON.parse(execFileSync(process.execPath, [setup, "models"], options));
  assert.equal(fields.scope, "user");
  assert.deepEqual(fields.roles, { hillclimb: null });
  assert.deepEqual(fields.requested, { hillclimb: "inherit-parent" });
});

test("setup lists native Codex models across pages without opening a thread", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  await fs.writeFile(path.join(userHome, "codex"), `#!/usr/bin/env node
const lines = require("node:readline").createInterface({ input: process.stdin });
let initialized = false;
lines.on("line", (line) => {
  const m = JSON.parse(line);
  const reply = (result) => console.log(JSON.stringify({ id: m.id, result }));
  if (m.method === "initialize") return reply({});
  if (m.method === "initialized") { initialized = true; return; }
  if (!initialized || m.method !== "model/list") process.exit(9);
  if (m.params.cursor === "page-two") {
    return reply({data: [{model: "code-b", supportedReasoningEfforts: [{reasoningEffort:"medium"}]}], nextCursor: null});
  }
  reply({data: [{model: "code-a", supportedReasoningEfforts: [{reasoningEffort:"high"}, {reasoningEffort:"low"}]}], nextCursor: "page-two"});
});
`, { mode: 0o755 });
  const result = JSON.parse(execFileSync(process.execPath, [setup, "discover-models"], {
    cwd: projectRoot, encoding: "utf8",
    env: { ...process.env, PATH: [userHome, process.env.PATH].join(path.delimiter) },
  }));
  assert.deepEqual(result, [
    { slug: "code-a", reasoning_efforts: ["high", "low"] },
    { slug: "code-b", reasoning_efforts: ["medium"] },
  ]);
});

test("portable prompt assets replace the legacy top-level personas", async () => {
  await assert.rejects(fs.stat(path.join(root, "agents/poteto-agent.md")), { code: "ENOENT" });
  await assert.rejects(fs.stat(path.join(root, "agents/comment-sicko.md")), { code: "ENOENT" });

  const poteto = await fs.readFile(path.join(root, "skills/poteto-mode/references/poteto-agent-prompt.md"), "utf8");
  const comments = await fs.readFile(path.join(root, "skills/no-comments/references/comment-sicko-prompt.md"), "utf8");
  assert.match(poteto, /Read the `poteto-mode` skill's `SKILL\.md` in full/);
  assert.match(comments, /Yes\.\.\. Ha ha ha\.\.\. Yes!/);
});

test("project-scoped templates render supported Codex agent TOML", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  const result = await installAgents({ pluginRoot: root, projectRoot, userHome, scope: "project" });

  assert.equal(result.status, "installed");
  assert.equal(result.files.length, 2);
  for (const file of result.files) {
    assert.match(file.path, /^\.codex\/agents\/pstack-/);
    const content = await fs.readFile(path.join(projectRoot, file.path), "utf8");
    assert.match(content, /^name = "pstack-/m);
    assert.match(content, /^description = /m);
    assert.match(content, /^developer_instructions = """/m);
    assert.doesNotMatch(content, /\{\{PROMPT\}\}/);
  }
  const potetoProfile = await fs.readFile(
    path.join(projectRoot, ".codex/agents/pstack-poteto-agent.toml"),
    "utf8",
  );
  assert.match(potetoProfile, /Spawn fresh by default/);
  assert.doesNotMatch(potetoProfile, /Use one per parent task/);
  const commentProfile = await fs.readFile(
    path.join(projectRoot, ".codex/agents/pstack-comment-sicko.toml"),
    "utf8",
  );
  assert.match(commentProfile, /^sandbox_mode = "read-only"$/m);
  assert.match(commentProfile, /Do not use connectors or external network tools/);
});

test("duplicate TOML names are detected across project and user layers regardless of filename", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  await fs.mkdir(path.join(projectRoot, ".codex/agents"), { recursive: true });
  await fs.mkdir(path.join(userHome, ".codex/agents"), { recursive: true });
  await fs.writeFile(path.join(projectRoot, ".codex/agents/first.toml"), "name = 'same-name'\n");
  await fs.writeFile(path.join(userHome, ".codex/agents/completely-different.toml"), 'name = "same-name"\n');

  const inventory = await scanAgentNames({ projectRoot, userHome });
  assert.equal(inventory.duplicates.length, 1);
  assert.equal(inventory.duplicates[0].name, "same-name");
  await assert.rejects(
    installAgents({ pluginRoot: root, projectRoot, userHome, scope: "project" }),
    /duplicate custom-agent name "same-name"/,
  );
});

test("an existing differently named file with a pstack agent name is never overwritten", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  await fs.mkdir(path.join(userHome, ".codex/agents"), { recursive: true });
  const unrelated = path.join(userHome, ".codex/agents/my-local-agent.toml");
  await fs.writeFile(unrelated, 'name = "pstack-poteto-agent"\ndeveloper_instructions = "mine"\n');

  await assert.rejects(
    installAgents({ pluginRoot: root, projectRoot, userHome, scope: "project" }),
    /custom-agent name "pstack-poteto-agent" is already owned by/,
  );
  assert.match(await fs.readFile(unrelated, "utf8"), /mine/);
});

test("a model pair is rendered only after the observable list validates it", async (t) => {
  const { projectRoot, userHome } = await fixture(t);
  const requested = { model: "gpt-5.6-sol", reasoning_effort: "high" };
  const result = await installAgents({
    pluginRoot: root,
    projectRoot,
    userHome,
    scope: "project",
    profile: { "pstack-poteto-agent": requested },
    observableModels: [{ slug: "gpt-5.6-sol", reasoning_efforts: ["high"] }],
  });
  const content = await fs.readFile(
    path.join(projectRoot, ".codex/agents/pstack-poteto-agent.toml"),
    "utf8",
  );
  assert.match(content, /^model = "gpt-5\.6-sol"$/m);
  assert.match(content, /^model_reasoning_effort = "high"$/m);
  const policy = result.files.find((file) => file.path.endsWith("pstack-poteto-agent.toml")).model_policy;
  assert.equal(policy.status, "verified-explicit");
  assert.deepEqual(policy.resolved, requested);
});
