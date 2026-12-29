"""Run the real loopback collector against an isolated temporary home."""
import json
import os
from pathlib import Path
from subprocess import Popen, PIPE, check_output
from tempfile import TemporaryDirectory
from urllib.request import build_opener, ProxyHandler

ROOT = Path(__file__).resolve().parents[1]
with TemporaryDirectory(dir=ROOT) as folder:
    home = Path(folder)
    target = home / ".claude" / "projects" / "test"
    target.mkdir(parents=True)
    event = {
        "cwd": str(home),
        "type": "assistant", "sessionId": "private-session", "timestamp": "2026-12-21T10:00:00Z",
        "message": {"id": "private-id", "model": "claude-sonnet-4-6", "content": "private-text",
                    "usage": {"input_tokens": 50, "output_tokens": 20, "cache_read_input_tokens": 3}},
    }
    (target / "log.jsonl").write_text(json.dumps(event) + "\n", encoding="utf-8")
    env = dict(os.environ, HOME=folder, USERPROFILE=folder)
    with Popen(["node", "monitor/start.js", "--auto", "--data", str(home / "db")],
               cwd=ROOT, env=env, stdout=PIPE, text=True) as process:
        try:
            address = process.stdout.readline().strip().split()[-1]
            assert address.startswith("http://127.0.0.1:")
            opener = build_opener(ProxyHandler({}))
            with opener.open(address + "daily", timeout=4) as response:
                data = response.read()
            assert b"private-" not in data
            expected = check_output(["node", "bin/tallyspoke.js", "project-id", str(home)],
                                               cwd=ROOT, env=env, text=True).strip()
            assert str(home).encode() not in data
            result = json.loads(data)
            assert result["stats"]["files"] == 1
            row, = result["rows"]
            assert row["project"] == expected
            assert (row["input"], row["output"], row["cached"]) == (53, 20, 3)
            for asset in ("", "live.js", "views.js", "analytics.js", "import.html", "app.js"):
                with opener.open(address + asset, timeout=4) as response:
                    assert response.status == 200 and response.read()
            print("Local discovery, storage, dashboard and counters passed")
        finally:
            process.terminate()
            process.wait(timeout=10)
