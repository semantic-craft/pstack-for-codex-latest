"""Dispatch a reviewed branch tip from a trusted local checkout."""

import argparse
from pathlib import Path
import re
import shlex
import subprocess
import sys

REPO = "semantic-craft/pstack-for-codex-latest"
URL = f"https://github.com/{REPO}.git"


def publish(sha, state):
    subprocess.run([
        "gh", "api", "--hostname", "github.com", f"repos/{REPO}/statuses/{sha}",
        "--silent", "-f", f"state={state}", "-f", "context=Janus / Codex smoke",
        "-f", "description=Node offline tests, compatibility and installed Codex",
    ], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("branch")
    parser.add_argument("reviewed_sha")
    parser.add_argument("--publish", action="store_true", help="post a GitHub commit status")
    args = parser.parse_args()
    sha = args.reviewed_sha
    if not re.fullmatch("[0-9a-f]{40}", sha):
        parser.error("supply the full reviewed commit SHA")
    origin = subprocess.check_output(["git", "remote", "get-url", "origin"], text=True).strip()
    if origin not in (URL, f"git@github.com:{REPO}.git"):
        parser.error(f"origin must be {REPO}")
    ref = f"refs/heads/{args.branch}"
    subprocess.run(["git", "check-ref-format", ref], check=True)
    tip = subprocess.check_output(["git", "ls-remote", "--refs", URL, ref], text=True)
    if tip.strip() != f"{sha}\t{ref}":
        parser.error(f"reviewed SHA does not match {REPO} {ref}")

    archive = subprocess.check_output(["git", "--no-replace-objects", "archive", "--format=tar.gz", sha])
    runner = Path(__file__).with_name("janus-run.py").read_text()
    print(f"Janus: {REPO} {ref} {sha}", flush=True)
    if args.publish:
        publish(sha, "pending")
    try:
        result = subprocess.run([
            "ssh", "-aT", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "janus",
            "python3 -c " + shlex.quote(runner),
        ], input=archive, timeout=960)
        exit_code = result.returncode
    except (OSError, subprocess.TimeoutExpired) as error:
        print(f"Janus dispatch failed: {error}", file=sys.stderr)
        exit_code = 1
    if args.publish:
        publish(sha, "success" if exit_code == 0 else "failure")
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
