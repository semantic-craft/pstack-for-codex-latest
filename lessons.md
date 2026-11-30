# Project lessons

## Run package tests through their own entry point

A release wrapper excluded every filename containing `render.test.ts`, which
omitted both the TLA+ and Lean render checks. The root gate now invokes the
Statechart package's test command directly. Check `npm run test:statechart`
with Lean and TLC configured when updating the upstream port.

Live TLC tests compile the Java configuration oracle. Provide a JDK for
the release gate. Run `npm run pretest` from the Statechart package to check
that `JAVA` can load the compiler before starting the suite.

## Give one-shot PR checks a one-attempt budget

A real `--status-only` run received an empty GitHub check rollup and entered
the shared watcher's retry loop. The one-shot command now reports the query
failure immediately. Its CLI regression fails if the check waits or emits a
progress event, while the watcher tests still cover retry and recovery.
