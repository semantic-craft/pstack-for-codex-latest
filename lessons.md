# Project lessons

## Run package tests through their own entry point

A release wrapper excluded every filename containing `render.test.ts`, which
omitted both the TLA+ and Lean render checks. The root gate now invokes the
Statechart package's test command directly. Check `npm run test:statechart`
with Lean and TLC configured when updating the upstream port.
