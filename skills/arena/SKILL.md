---
name: arena
description: "Spawn N parallel candidates at the same task, pick a base, graft the strongest parts of the losers into it. Use for $arena, 'arena this', 'throw it in the arena', or when one attempt at a non-trivial artifact would lock in the wrong shape."
---

# Arena

Follow [the runtime contract](../poteto-mode/references/codex-agent-runtime.md). Open a todo for each phase before launch.

## Phase A: Frame

1. Freeze the task, artifact, common inputs and base SHA.
2. Define 3 to 6 gradeable criteria. Keep the rubric with the parent until judging.
3. Use the ordered `arena runners` seats. Without a list, use the requested count or two generic runners. Prefer distinct validated models when authorized. Repeat an inherited model for independent attempts if necessary and report reduced diversity. Preserve an explicit single seat as a single attempt.
4. Give each runner a separate output. Apply [blind isolation](../poteto-mode/references/blind-runs.md) for blinded comparisons.

## Phase B: Fan out

Dispatch fresh generic agents with `fork_turns: "none"` up to available capacity. Give each the same task, its own input and output paths, and a request for a short design note covering alternatives. Keep notes separate from artifacts. Record dropouts. With fewer than two outputs, report the gap and skip comparative claims.

## Phase C: Cross-judge

Freeze the outputs and run objective checks. Remove identity, timing and model cues from the artifacts. Assign neutral labels. Keep runners' notes and prior verdicts private. Only claim blinding if the isolation checks passed.

Choose one fresh read-only judge from `arena cross-judge pool` or available judgment profiles. Skip inheritance and the parent's model. Prefer a verified different provider, then a different model with the reduced scope disclosed. Respect pool order within each preference. If the parent's identity is unknown, use an explicit seat and mark independence unverified. Without an eligible judge, record parent-only review unless independence is required.

Use `fork_turns: "none"`. Give the judge only the task, rubric and labeled artifacts. Request scores per criterion and a recommended base with reasons. Score independently in parallel.

## Phase D: Pick a base

Read every output end to end. Compare scores against the evidence, then inspect design notes to resolve disagreements. Prefer the smallest maintainable boundary that preserves the required behavior.

## Phase E: Graft

Fold useful parts of other outputs into the base by hand. Skip grafts when the designs converge. If they solve different tasks, clarify the prompt and rerun.

## Phase F: Verify

Run the acceptance checks on the synthesized artifact. Revisit the framing or a missed graft on failure. Return the artifact and a short note naming the base, judge verdict or gap, grafts and their sources, rejections, dropouts and verification.
