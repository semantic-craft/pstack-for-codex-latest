# changes

Read a saved Git numstat file with `node changes.mjs stats.tsv`, or pipe the
output of `git diff --numstat` into `node changes.mjs -`. Use newline-delimited
input. Each valid row produces one line of output in the original order.
Malformed rows produce diagnostics on stderr. The command still prints valid
rows and exits with status 1. Usage errors exit with status 2.
