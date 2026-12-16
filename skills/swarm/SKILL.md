---
name: swarm
description: "Fan out N parallel workers, drain them, and return one report. Use for $swarm, 'swarm this', or parallel coverage, races, gauntlets, and exploration."
---

# Swarm

Follow [the runtime contract](../poteto-mode/references/codex-agent-runtime.md).

## Start

Open a todolist with one entry per phase before launching anything.

1. Frame
2. Fan out
3. Aggregate
4. Report

## Phase A: Frame

1. State the done predicate and the artifact or report the swarm must return.
2. Choose the shape. Partition into slices, race N workers on identical briefs, or mix both. For a race or mixed shape, declare `first pass`, `rank all`, or `best-of` before spawning.
3. Use `swarm workers`. For a model race, declare each requested pair up front. Mark comparisons with unknown or identical served pairs inconclusive.
4. Give each writer its own writable output under the runtime contract. When a worker verifies or measures commits, name the exact SHAs in its brief. Measurement briefs also name the sample count, what one sample means, and run order. The worker records the SHAs and method in its result.

## Phase B: Fan out

Prepare each checkout at its named base. Dispatch ready slices to fresh generic agents with `fork_turns: "none"`. Queue excess workers at the observed capacity. Keep device work on a host with verified access. For blind races apply [the isolation checks](../poteto-mode/references/blind-runs.md).

Include the assigned slice or race arm in each standalone brief. Ask for `PASS`, `ISSUES` or `BLOCKED` with evidence for every proven issue. Give verification to a fresh reader after the writer stops.

## Phase C: Aggregate

Read the terminal results. For a dropout or missing required SHA or method, reconcile partial work and retry once when safe. After a second miss, record a gap. A gap does not count as a pass. For coverage, every required slice needs a result. For a race, apply the selection rule declared up front. Use first pass, rank all, or best-of. Do not paste raw worker dumps.

## Phase D: Report

Return one consolidated in-chat report with a result table, issue one-liners, gaps or dropouts, and the race rule when used.
