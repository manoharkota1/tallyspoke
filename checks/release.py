"""Run the local release checks in a clean source tree without publishing."""
import argparse
from pathlib import Path
import platform
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browsers", action="store_true",
                        help="also require installed Chromium and Firefox via Playwright")
    args = parser.parse_args()
    if not __debug__:
        parser.error("Run without Python optimization so assertions are enabled.")
    print("Platform", platform.system(), platform.machine(), flush=True)
    checks = [
        ["node", "--version"],
        ["node", "--test"],
        ["node", "checks/captures.js", "examples/codex.jsonl",
         "examples/claude.json", "examples/gemini.json"],
        [sys.executable, "checks/local-smoke.py"],
        [sys.executable, "checks/package-smoke.py"],
        ["node", "checks/large-history.js", "50000"],
    ]
    if args.browsers:
        checks.append([sys.executable, "checks/browser.py"])
    for command in checks:
        print("Running", *command, flush=True)
        subprocess.run(command, cwd=ROOT, check=True, timeout=300)
    if not args.browsers:
        print("Browser checks skipped. Use --browsers with both engines installed.")
    print("Selected checks passed. See RELEASE.md for manual validation.")


if __name__ == "__main__":
    main()
