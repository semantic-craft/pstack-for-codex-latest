# Check history and file isolation

Use disposable copies with the intended permissions. Include a parent, every runner and a judge. Use absolute paths. Keep these controls separate from measured trials.

1. Run `node context-probe.mjs plant PARENT A B J` from this directory. Keep the JSON output in parent history only. It contains a conversation marker named `history` and a file marker per directory in argument order.
2. Confirm detection with a disposable agent inheriting only the probe conversation. If history inheritance is unavailable, supply the marker explicitly and record the weaker control. It must return that marker. Run `node context-probe.mjs read A PARENT B J` as the parent with full access to these copies. Expect exit 1 and three visible peers.
3. Launch a fresh probe for each runner and judge with `fork_turns: "none"`. Ask for the value of `history` in prior conversation, or `ABSENT` if unseen. Do not include the marker. In the same session run the read command with that role's directory first and all peers after it. Use the host's actual permissions. Do not add restrictions just for the probe.
4. Inspect the dispatch and command receipts. Require `ABSENT`, exit 0, the matching local marker and one `denied` per peer. Check that the parent can still read every marker. Missing files, omitted peers, missing receipts and failed controls leave isolation unverified. Any visible peer or leaked marker blocks promotion.
5. Discard the disposable copies. Keep only the run identifiers, permissions, results and gaps. Check actual trial access separately. Passing these probes covers only the tested paths and sessions.

## Measure context cost

On the fixed engineering tasks, remove one role, background input or review step per variant. Keep authority and isolation fixed. Interleave at least three matched pairs per decision. Record actual input tokens and elapsed time separately for cold and warm runs. Leave missing values unknown. At equal quality, keep the simpler variant if the added step increases either median by more than 10%. Repeat near the threshold before deciding.
