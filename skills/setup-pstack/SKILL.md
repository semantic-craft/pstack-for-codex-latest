---
name: setup-pstack
description: "Install, update, remove, or inspect optional Codex agent profiles for pstack, including explicit model-role configuration. Use for setup-pstack or requests to configure pstack agents and models."
---

# Setup pstack for Codex

Install optional custom-agent profiles without making them part of the plugin manifest. Codex loads project profiles from `.codex/agents/*.toml` and user profiles from `~/.codex/agents/*.toml`. This skill's `agents/openai.yaml` is UI metadata only.

Read `references/model-profile.md` before changing configuration. The portable prompts in the owning skills remain authoritative and work without installed profiles.

## Safety contract

- Require explicit user intent for install, upgrade, or uninstall.
- Ask for `project` or `user` scope when it is not clear. Project scope is the safer default only when the user says to configure the current repository.
- Use the host's approved write surface for the selected Codex configuration directory. If the sandbox protects it and approval is unavailable or declined, report the intended configuration and leave the project and user profiles untouched.
- Scan both project and user agent directories before a write. Stop on duplicate TOML `name` fields regardless of filename or layer.
- Never overwrite another owner. Update or remove only files whose current SHA-256 matches this setup's receipt.
- A modified, missing, or relocated receipted file requires review; leave profiles and receipt untouched.
- Configuration is not runtime proof. Never claim the served model, effort, effective permissions, connector set, or skill availability unless a supported live surface reports it.

## Model policy

Offer large (`xhigh` target), medium (`high`), and small (`medium`) for workflow roles. A budget is a requested effort, not an entitlement. Show the detected choices, the proposed workflow roles and any retained choices before installing. Validate each model and effort. Existing receipted choices remain the starting point.

Run `node scripts/manage-agents.mjs discover-models --project-root <repo>` to read Codex's authenticated model list without opening a thread. Save the resulting JSON for `--models`. When a supported model list is already observable in the host, use records shaped like:

```json
[{"slug":"gpt-5.6-sol","reasoning_efforts":["low","medium","high","xhigh","max","ultra"]}]
```

Validate both values before writing them. If no supported model list is observable, do not guess or accept pasted entitlement claims as proof: omit both TOML fields, inherit the parent, and record `unverified-inheritance` with the requested pair in the receipt. A missing model or unsupported effort is a hard stop; let the user choose another pair or inheritance.

Profiles are a JSON object keyed by namespaced agent name:

```json
{
  "pstack-poteto-agent": {"model":"gpt-5.6-sol","reasoning_effort":"high"},
  "pstack-comment-sicko": {"model":"gpt-5.6-terra","reasoning_effort":"medium"}
}
```

Workflow choices use a separate JSON input. Use the supported model list for selection:

```json
{
  "budget": "medium",
  "roles": {
    "bug-fix": "inherit-parent",
    "interrogate reviewers": ["gpt-5.6-sol", {"model": "gpt-5.6-terra", "reasoning_effort": "medium"}]
  }
}
```

The single-seat roles are `feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`, and `swarm workers`. The ordered lists are `arena runners`, `arena cross-judge pool`, and `interrogate reviewers`. Each value can inherit, request a model at the budget's effort, or supply an exact model and effort at or below `xhigh`. An omitted role keeps its skill's default. To change existing workflow choices, read the active settings and preserve every role the user did not ask to change.

## Execute

The helper is `scripts/manage-agents.mjs` relative to this skill.

```text
node scripts/manage-agents.mjs scan --project-root <repo> --user-home <home>
node scripts/manage-agents.mjs models --project-root <repo> --user-home <home>
node scripts/manage-agents.mjs install --scope project --project-root <repo> --user-home <home>
node scripts/manage-agents.mjs install --scope user --project-root <repo> --user-home <home>
node scripts/manage-agents.mjs uninstall --scope project --project-root <repo> --user-home <home>
```

Add `--profile <json-file>` for custom-agent pairs, `--workflow-profile <json-file>` for workflow choices, and `--models <json-file>` only when the list came from an observable supported surface. These inputs contain model identifiers and efforts only. `models` reports effective choices plus the saved request when present.

On success, report the scope, written paths, receipt path, and each role's configuration status. Say that new profiles apply to newly spawned agents. When a panel inherits or loses distinct profiles, report reduced model diversity instead of claiming which model served it.

On `review-required` or any collision, stop. Show the exact paths and do not suggest force deletion.

## Offer verification skills (optional)

After setup finishes, check whether the project already has a way to drive the real app for proof, such as a `verify-*` project skill or an existing harness. If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with `$create-verification-skill`."

Then check whether the project already has a formal verification skill, a project skill that runs a model checker, a proof, or another verifier against the code. If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with `$create-formal-verification-skill`."

Run a generator only on an explicit yes. On no, move on without pushing. Profile setup does not authorize either generator.
