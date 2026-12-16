# Check Git numstat output

Run from this directory with Node.js 20 or later. This is a purpose-built
CLI task. The input format is Git's newline-delimited `diff --numstat`.

## Check the grader

1. Run `node grade.mjs changes`. The unchanged CLI should fail four JSON cases and pass eight checks.
2. Copy `changes/` to an empty scratch directory outside the repository.
3. Run `patch -d "$scratch" -p1 < reference.patch` with `scratch` set to that copy.
4. Run `node grade.mjs "$scratch"`. All twelve checks should pass.
5. Change the invalid-row exit code in the copy from 1 to 0. Both partial-input checks should fail.

## Run a pilot

Give each session a fresh copy of only the contents of `changes/` and the
exact text of `task.txt`. Select the assigned mode separately. Keep hidden
checks, reference answers, logs and other workspaces outside its read scope.
Record any gaps in isolation. A workspace write limit alone permits reads
elsewhere. Treat such runs as functional observations only.

Review the submitted files before executing them. Run
`node grade.mjs "$scratch"` on each copy in an isolated environment without
credentials or network access. The grader launches the CLI with a temporary
working directory. It checks text and diagnostics byte for byte, parses JSON,
and checks exit codes. It does not sandbox submitted code.

Record every assignment, including failures and timeouts. Allow five minutes
per run. Require all twelve cases to pass. Report observed model settings,
time to the first CLI reproduction, elapsed time and available token counts.
One pilot per mode can expose regressions but cannot establish a speedup.
