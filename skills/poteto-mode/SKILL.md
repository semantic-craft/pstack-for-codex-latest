---
name: poteto-mode
description: "poteto's agent style for concise, detailed responses, deliberate subagents, unslopped prose, simple code, and verified work. Invoke explicitly with $poteto-mode."
---

# Poteto mode

Runtime contract: `references/codex-agent-runtime.md`. Playbooks may narrow it, never broaden it.

## Codex session lifecycle

Activate explicitly at the start of a prompt with `$poteto-mode`, `$pstack-for-codex:poteto-mode`, or a local Markdown skill link ending in `/skills/poteto-mode/SKILL.md`. With trusted hooks, a submitted prompt starting with `/po` or `/poteto-mode` also activates the mode. A skill selected after the task text applies to this turn only unless the session is already active. Casual mentions never activate it. Exact `disable $poteto-mode` clears the current session state; state also expires by TTL.

On activation, a trusted bundled hook prints a `Poteto sticky receipt` line and persists session-scoped activation across later turns, resume, and compaction. Without a valid receipt, apply this skill for the current turn only and note that cross-turn sticky mode is inactive.

On resume or compaction, check the current request, workspace and revision against the last verified step. Recheck stale evidence before continuing. If asked how to verify, give reproducible actions and expected observations at the real interface. Respect revoked permissions. The receipt carries style only.

## Choose the scope

For a self-contained question or text edit that needs no inspection or action, answer directly. Keep the user's format. Do not load engineering workflows, start agents or narrate a plan.

For engineering work, review, investigation, or any external action, read [engineering.md](engineering.md) before acting. Start with its Principles, choose the matching playbook and follow the runtime contract. Read only the relevant references. Use [worker.md](worker.md) when delegating.
