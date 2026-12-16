Follow [the runtime contract](../references/codex-agent-runtime.md).

### Eval

Use controls that can change the decision. Skip a full eval for a mechanical edit.

1. **Preregister.** Freeze the task, snapshot, tools, permissions, budget, variants, exclusions and promotion rule. Pair each variant with an unmodified control on the same task, model and effort. Separate cross-host results when these differ. Keep deterministic checks and any subjective rubric private. Add a negative control for over-triggering.
2. **Blind.** Apply [the isolation checks](../references/blind-runs.md). Use ordinary project names and user prompts. Keep experiment labels, other variants and grading cues out of candidate inputs. Preserve real project files and natural skill discovery. Never ask candidates which principles they followed.
3. **Pilot and run.** Pilot the control to detect floor or ceiling effects. Launch each trial in a fresh session with `fork_turns: "none"`. Interleave matched trials and separate cold and warm runs. If variance can change the verdict, run at least two independent pairs. Report the spread and mark differences inside noise inconclusive. Keep every assigned trial in the totals, including failures and timeouts.
4. **Grade.** Run hidden checks first. Verify that the grader rejects a known bad output. If subjective criteria remain, follow [arena Phase C](../../arena/SKILL.md) with a verified different provider. Without one, mark subjective results inconclusive. Score both outputs together, then reverse their order with a fresh blind judge. Count order flips as ties and check for verbosity bias.
5. **Audit.** Use supported run history, tool receipts and access records. Check which skills the treatment opened and whether control saw the variant. Never scrape private history. Block promotion on leaks, excess authority, missed known failures or missing required evidence. Report invalid runs before any clean reruns.
6. **Decide.** Read every output. Resolve disagreements against the evidence and show blinded pairs for human judgment. For multi-part edits, remove one change at a time and repeat matched trials. Compare quality, elapsed time and input use against the preregistered rule.

Report the control and variants, checks, per-run results, exclusions, judge verdicts, uncertainty and recommendation to promote, trim or reject.
