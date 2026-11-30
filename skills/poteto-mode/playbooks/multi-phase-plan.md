Runtime contract: `../references/codex-agent-runtime.md`.

### Multi-phase or multi-PR plan

**You own the plan, not the code. The plan is a checklist an owner runs box by box and the operator audits from the evidence.** The plan is the deliverable. Do not implement.

1. When the change is one or two files with an obvious approach, skip the plan. Say so and stop.
2. Settle open questions by prototype before you write, per `playbooks/prototype.md`. Ask the operator only about a product or preference call that no run can settle.
3. Write the plan file in the repository's documented plan directory or an operator-named path. Open with what changes, the PR ids in landing order, the execution playbook (`playbooks/autopilot-full.md` when authorized to merge, or `playbooks/autopilot-stack.md` when the operator lands PRs), and the dependency graph (which PRs branch independently from trunk, which wait for which, and the files each may touch). Then add one section per PR (the **sequence-verifiable-units** principle skill) with checkboxes for dependencies, edited files, the change built, the observable result, and verification.
4. Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Each live box drives the real surface through a detected live-control capability with a concrete scenario and a pass predicate (fail closed if live control is unavailable). The perf box names the metric, the probe, the trunk baseline measured first, and the number that fails. A PR that changes an interaction waits for the operator's review before merge.
5. Hand back the plan path and stop. Execution starts only on the operator's explicit go.

**Reply:** the plan path, the PR ids with their dependencies and the review-gated set, and what stays unproven.
