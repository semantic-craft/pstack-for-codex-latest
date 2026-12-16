"""Run the archive on Janus. Only the local dispatcher can publish a status."""

import fcntl
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time


def run_checks(root):
    for name in ("src", "home", "tmp"):
        (root / name).mkdir()
    env = {
        "PATH": os.environ["PATH"],
        "HOME": str(root / "home"),
        "TMPDIR": str(root / "tmp"),
        "CI": "true",
    }
    subprocess.run(["tar", "-xzf", "-"], cwd=root / "src", check=True, timeout=30)
    print("Janus scope excludes Bun, Lean and TLC. Run extended checks separately.", flush=True)
    start = time.monotonic()
    for check in ("test:offline", "compatibility:check", "test:installed"):
        child = subprocess.Popen(
            ["npm", "run", check], cwd=root / "src", env=env,
            stdin=subprocess.DEVNULL, start_new_session=True,
        )
        try:
            status = child.wait(timeout=870 - (time.monotonic() - start))
        except BaseException:
            os.killpg(child.pid, signal.SIGKILL)
            child.wait()
            raise
        if status:
            sys.exit(f"{check} failed ({status})")
    print(f"Janus test time: {time.monotonic() - start:.2f}s")


lock_path = Path(tempfile.gettempdir()) / "pstack-janus-ci.lock"
with lock_path.open("a") as lock:
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        sys.exit("Janus is busy. Retry after the current check exits.")
    # A previous owner may have unlinked its lock between open and flock.
    if not os.path.samefile(lock.fileno(), lock_path):
        sys.exit("Janus lock changed. Retry the check.")
    try:
        with tempfile.TemporaryDirectory(prefix="pstack-janus-") as directory:
            run_checks(Path(directory))
    finally:
        lock_path.unlink()
