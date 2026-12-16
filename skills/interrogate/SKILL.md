---
name: interrogate
description: "Use for \"interrogate\", \"adversarial review\", \"multi-model review\", \"challenge this\", \"stress test this code\", \"find blind spots\", or \"tear this apart\". Adversaries try to break a change or design, and only findings proven by a run survive."
---

# Interrogate

Follow [the runtime contract](../poteto-mode/references/codex-agent-runtime.md).

Adversaries try to break a change or a design. A finding survives only when a run proves it. Report the findings. Do not apply fixes.

## Frame

The scope is what the user names. Otherwise it is the branch diff from its merge base with the base branch, through the working tree. State the intent with the **in-your-own-words** skill, from the user's message, the commits, and the PR description. Ask the user when the intent is unclear.

## Fan out

Use `interrogate reviewers` or the [arena runner selection](../arena/SKILL.md) when unset. Freeze the same base SHA and in-scope staged, unstaged and untracked changes for each reviewer. Give each a separate scratch checkout. Dispatch fresh generic agents with `fork_turns: "none"`. Keep the author's diagnosis and other reviews private. Include the scope, intent and this assignment.

> Break this change. Prove each finding with a run against the real code, such as a failing test, a repro script, or command output that shows the wrong behavior. For a design or plan, run a prototype or probe the current tree. Keep repros in your own worktree. Report each finding with a title, the exact command, the output it printed, and the output the intent requires. Leave out anything you did not run. That covers style, naming, structure, and risks that need a future change to matter. No findings is a valid result.

Limit commands and repro files to the assigned scratch checkout. Do not push, merge or write externally. If agents are unavailable, disclose a sequential parent review. Leave any required independent review blocked.

## Verify

Inspect each command for scope and side effects before rerunning it on a fresh copy of the same snapshot. Keep a finding when the output shows the failure and the failure breaks the intent. Drop the rest. Merge findings that share a root cause.

Keep every verified failure across reviewers. Report missing reviewers separately.

## Output

- **Intent**: the restatement.
- **Findings**: for each verified finding, the command, its output, how it breaks the intent, and the adversaries that found it. Say "no verified findings" when none survive.
- **Dropped**: for each adversary, the count of dropped findings and why.
