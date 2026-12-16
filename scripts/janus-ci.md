# Check a reviewed commit on Janus

GitHub runs `npm test` on Ubuntu for pushes and pull requests. The CI workflow
also accepts manual dispatch after it lands on the default branch. Public
workflows have no access to Janus.

Run the private check from a trusted checkout of
`semantic-craft/pstack-for-codex-latest`. Keep both Python scripts on a trusted
revision. Fetch the branch without checking it out. Review the changes and copy
the full SHA you approved. The local checkout needs that Git object.

```bash
python3 scripts/janus-ci.py BRANCH REVIEWED_SHA
```

The dispatcher checks the origin and matches the approved SHA against the live
branch tip. It streams an archive of the commit over SSH. Janus needs Python 3,
Node 24, npm, Git, and Codex on its PATH. A busy Janus rejects a second run.
Each run has up to 30 seconds to unpack and 870 seconds to run the tests.

Janus runs `test:offline`, `compatibility:check`, and `test:installed` with a
temporary home and no forwarded SSH agent. The account can still read files
accessible to that user. Only dispatch trusted code. Never set the approved
SHA from a pull request event.

For automatic status updates, have your private review process invoke
`python3 scripts/janus-ci.py BRANCH REVIEWED_SHA --publish` after approval.
Only the local process needs `gh` with commit status write access. It posts
`pending` and then `success` or `failure` to the reviewed SHA under
`Janus / Codex smoke`. Omit the flag to keep all results local.

The Janus check excludes Bun and Statechart. GitHub runs both. Live Lean and
TLC tests require the [optional toolchains](../README.md#develop-and-verify).
Check the skip counts before release.
