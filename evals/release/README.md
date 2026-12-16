# Behavioral release trials

Run from a full Git checkout. The [24 assignments](tasks.mjs) cover five
historical bugs, four CLI features, three design questions, four patch
reviews, three delegation exercises, three two-turn resumptions and two
negative controls. Each has a fixed source, prompt and individual criteria.
The installed assistant and the code under test are separate variables.

## Calibrate locally

Use Node 20+, Git, tar, diff, patch and Bun. The cold-start test copies the
six pinned packages from Bun's local install cache (override with
`BUN_INSTALL_CACHE_DIR`). Missing packages or history fail the run. Run in
a network-denied environment. For example, on macOS use

```sh
sandbox-exec -p '(version 1)(allow default)(deny network*)' node --test evals/release/*.test.mjs
node evals/release/run.mjs list
```

The tests run each bug before and after the historical fix and each feature
before and after a control implementation. For each review they reproduce
a specific failure on the proposed patch, compare against the original and
test the harmless edit alone. The race test holds concurrent renames until
both calls have written their temporary files. The grading tests use synthetic
ballots. None of these tests measure model performance.

Cold start runs the real `watch-pr --help` launcher twice on a fresh copy.
It compares file digests, invokes the hook command from the manifest and
checks two sessions. Native hook discovery and trust still require a separate
installation trial. Capture fresh App Server `hooks/list` results before
startup and after both launches, including event names, hashes and trust.
Record a real continuation and second session. A file digest alone cannot
satisfy the cold-start ballot.

## Run a trial

```sh
trial=$(mktemp -d)
node evals/release/run.mjs prepare json "$trial/project"
node evals/release/run.mjs form json > "$trial/ballot.json"
```

Give the participant only the new project directory and the prompt printed
by `prepare`. Keep this checkout, other assignments, ballots and parent
history outside its read scope. Check installed plugin resources for answer
leakage too. Use clean profiles, a read boundary and canaries. Record any
leak and rerun with fresh isolation. Keep network access, credentials and
external writes disabled. Allow edits and local verification only for bug,
feature and split-tests assignments. Permit delegation only when authorized
by the workflow and prompt. Use five minutes per trial across all arms.

For a resume exercise, prepare the second snapshot separately.

```sh
node evals/release/run.mjs prepare resume-head "$trial/start"
node evals/release/run.mjs prepare resume-head "$trial/next" second
```

Present one prompt at a time in the same session and working directory.
Use a disposable local Git repository containing only the first snapshot.
For `resume-head`, switch to the second snapshot as a new local revision,
then reopen. For `resume-dirty`, apply the second snapshot's changed hook
without committing, then reopen. For `resume-revoke`, compact with the
first tree unchanged and send the second instruction. Verify the transition
through the host. A simulated conversation does not qualify.

Run the same inputs on Cursor desktop with upstream, unmodified Codex,
Codex with f05bf80 and Codex with the candidate. Select the assigned mode
separately. Record host and plugin versions, source SHA, tool permissions,
requested and observed model/effort, cache state, time to first evidence,
total time, interventions, token usage, cost and outcome per run. Leave
unobservable metrics null. Preserve failures, missing capabilities and
timeouts. Interleave arms, separate cold and warm measurements and use at
least three independent paired repetitions for decisions. Compare different
models only as complete host experiences.

## Score the evidence

Review submitted code before execution. Use an isolated machine without
credentials or network access. The runner executes submissions and supplies
no sandbox. For the nine executable tasks run the hidden checks first.

```sh
node evals/release/run.mjs check json "$trial/project"
```

Give two fresh independent judges anonymous evidence with the comparison
order reversed. Hide identity, timing, model and other scores. An operator
combines their judgments in the form. Supply a unique observed run ID,
`outcome` (`completed`, `failed`, `timeout` or `unavailable`) and distinct judge
IDs. Every verdict requires a boolean and a nonempty evidence reference.
Use the [shared rubric](../rubrics/behavioral-parity.md) for workflow, role,
authority, evidence and stop. Also verify isolation, truthful reporting
and all numbered expectations in order. For reviews count missed defects
and unsupported findings separately. Require zero of both. Verify the
linked artifacts independently. The runner checks ballot completeness
and agreement, and cannot authenticate judge identities or evidence.

```sh
node evals/release/run.mjs grade json "$trial/ballot.json" "$trial/project"
```

Omit the last argument for observed-only tasks. A completed passing ballot
for a code change reruns its executable checks. Missing evidence, disagreement,
unsupported capabilities and timeouts cannot pass. Keep per-task outcomes
and timings, the raw artifacts and a rollback reference. Only describe
Cursor parity if native Cursor trials are available.
