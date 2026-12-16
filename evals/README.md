# Release evaluation evidence

This directory is the release ledger for `pstack-for-codex` version `1.0.0`, derived from upstream pstack `0.15.51` at `aa9d1dfec8a1e0a24e6cd71fb4f85d8ce66e75cb`. The immutable upstream file inventory is [`../upstream.lock.json`](../upstream.lock.json); [`cases/coverage.yaml`](cases/coverage.yaml) maps all 60 upstream skills and all 22 bundled playbooks, while [`cases/representative.yaml`](cases/representative.yaml) covers direct, indirect, incomplete-input, negative-trigger, unsupported-capability, setup, hook, and connector boundaries.

## Recorded environment

| Evidence | Verdict |
|---|---|
| Codex | The installed smoke records the executing CLI version in TAP and queries a fresh App Server. |
| Models | The installed release smoke has no account configuration. It checks inherited settings; authenticated model enumeration and dispatch require separate native tests. Setup tests cover workflow budgets, preserved choices, and rejection of unsupported pairs. |
| Permissions | Offline verification used the host's observable local process permissions. No live connector permission or model-generated write was exercised. Installed smoke uses only a temporary `CODEX_HOME` and temporary marketplace. |
| Offline tests | `npm run verify:offline` checks the baseline, static plugin, lifecycle, tooling, Benny fake adapters, and documentation without installing into a Codex profile. `npm run verify` remains an alias for this offline-only target. |
| Installed behavior | `npm run test:installed` requires the `codex` CLI, installs into a fresh temporary profile, verifies the exact native skill catalog and initial hook trust, exercises setup and hook boundaries, then proves that both the installed files and native catalog entries disappear on removal. |
| Benny canaries | `not-run`: both automation descriptors remain `PAUSED`. Read-only, test-channel triage, repro-only, bounded-fix, concurrent-race, and ambiguous-write canaries require operator-owned real adapters before activation. |

## Release disposition

All 61 registered skills are explicit-only. All 60 upstream skills and 22 playbooks have positive offline-contract outcomes and applicable authority, capability, and negative-trigger boundaries. Connector- and trust-dependent live activation is deferred, with the automation tasks paused. Polling latency, hook trust, connector availability, model diversity, and Bun availability remain declared limitations; none is presented as verified when it was not observable.

Run `npm test` (or `npm run verify:release`) for the mandatory release gate. It runs offline verification followed by the installed-profile smoke and fails closed when the `codex` prerequisite is unavailable. A release is blocked by any failed test, missing coverage row, stale compatibility report, residual temporary profile/cache, unpaused Benny descriptor, or an unverified live-activation claim.

See [behavioral release trials](release/README.md) for 24 assignments, fixture calibration, isolation and independent grading. Run these from a full checkout. The installed smoke does not grade model answers.
