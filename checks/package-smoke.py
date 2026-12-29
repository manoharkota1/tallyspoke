"""Pack the CLI and run npx offline with an isolated home on macOS, Linux or Windows."""
import json
import os
from pathlib import Path
import signal
import shutil
import sys
import subprocess
import tempfile
import time
from urllib.request import build_opener, ProxyHandler

ROOT = Path(__file__).resolve().parents[1]
windows = os.name == 'nt'
npm = shutil.which("npm.cmd" if windows else "npm")
npx = shutil.which("npx.cmd" if windows else "npx")
if not npm or not npx:
    raise SystemExit("Install Node.js 24 with npm and npx.")
with tempfile.TemporaryDirectory(prefix="Tallyspoke test ",dir=ROOT.parent) as tmp:
    home = Path(tmp)
    env = dict(os.environ, HOME=tmp, USERPROFILE=tmp, npm_config_cache=str(home/"cache"),
               npm_config_offline="true", npm_config_audit="false", npm_config_yes="true",
               PATH=tmp + os.pathsep + os.environ["PATH"])
    package = json.loads(subprocess.check_output(
        [npm,"pack","--ignore-scripts","--json","--pack-destination",tmp], cwd=ROOT, env=env))[0]
    paths = {item["path"] for item in package["files"]}
    assert {"LICENSE","fonts/OFL.txt","monitor/live.html","bin/tallyspoke.js"} <= paths
    assert not any(p.endswith((".sqlite",".jsonl",".env")) or p.startswith(("tests/","examples/")) for p in paths)
    cli = [npx,"--offline","--yes","--package",str(home/package["filename"]),"tallyspoke"]
    version = subprocess.check_output(cli+["--version"],cwd=home,env=env,text=True)
    assert version.strip() == package["version"]
    folder = home/".claude"/"projects"/"ప్రాజెక్ట్ 1"
    folder.mkdir(parents=True)
    event = {"type":"assistant","timestamp":"2026-12-25T10:00:00Z","message":{
        "id":"private-test","usage":{"input_tokens":8,"output_tokens":5}}}
    claude = folder/"log.jsonl"
    claude.write_bytes((json.dumps(event)+"\r\n").encode("utf-8-sig"))
    codex = home/".codex"/"sessions"/"rollout-test.jsonl"
    codex.parent.mkdir(parents=True)
    meta = {"type":"session_meta","payload":{"id":"private-session"}}
    turn = {"type":"event_msg","timestamp":event["timestamp"],"payload":{
        "type":"token_count","info":{"total_token_usage":{
            "input_tokens":100,"cached_input_tokens":50,"output_tokens":10}}}}
    codex.write_bytes((json.dumps(meta)+"\r\n"+json.dumps(turn)).encode("utf-8-sig"))
    gemini = home/".gemini"/"tmp"/"project"/"chats"/"session-test.json"
    gemini.parent.mkdir(parents=True)
    message = {"type":"gemini","id":"private-turn","timestamp":event["timestamp"],
               "tokens":{"input":10,"output":4,"thoughts":2,"cached":3,"total":16}}
    gemini.write_text(json.dumps({"messages":[message]},indent=2),encoding="utf-8-sig")
    # Codex already includes cache reads. Gemini includes thoughts in output.
    expected = {"Claude Code":(8,5), "Codex":(100,10), "Gemini CLI":(10,6)}
    summary = subprocess.check_output(cli+["verify","--expect-tokens","139",
        str(claude),str(codex),str(gemini)],cwd=home,env=env,timeout=45)
    assert b"private-" not in summary and json.loads(summary)["match"]
    assert not (home/".tallyspoke").exists()
    report = subprocess.check_output(cli+["doctor","--json"],cwd=home,env=env,timeout=45)
    diagnostics = json.loads(report)
    assert diagnostics["ok"] and b"private-" not in report and tmp.encode() not in report
    assert set(expected) <= {check["name"] for check in diagnostics["checks"]}
    assert not (home/".tallyspoke").exists()
    # Start with empty folders, then let the running collector discover new files.
    pending = {path:path.read_bytes() for path in (claude, codex, gemini)}
    for path in pending:
        path.unlink()
    # Exercise only headless startup on Windows. Do not launch a user's browser.
    stub = home/("open" if sys.platform == "darwin" else "xdg-open")
    stub.write_text('#!/bin/sh\nprintf "%s" "$1" > "$HOME/opened"\n')
    stub.chmod(0o700)
    for args in ([["--no-open"]] if windows else [[],["--no-open"]]):
        (home/"opened").unlink(missing_ok=True)
        with (home/"output").open("w") as output:
            proc = subprocess.Popen(cli+args, cwd=home,env=env,stdout=output,start_new_session=not windows)
            try:
                for _ in range(300):
                    line = (home/"output").read_text().strip()
                    if line.startswith("Local dashboard:") and (args or (home/"opened").exists()):
                        break
                    if proc.poll() is not None:
                        raise RuntimeError("CLI exited before startup")
                    time.sleep(.1)
                else:
                    raise TimeoutError("CLI startup timed out")
                url = line.split()[-1]
                assert url.startswith("http://127.0.0.1:")
                opener = build_opener(ProxyHandler({}))
                for asset in ("","live.js","fonts/GeistMono-Variable.woff2","import.html","daily"):
                    with opener.open(url+asset,timeout=3) as response:
                        data = response.read()
                        assert data and b"private-" not in data
                result = json.loads(data)
                if pending:
                    assert result["rows"] == [] and result["stats"]["files"] == 0
                    for path, content in pending.items():
                        path.write_bytes(content)
                    pending.clear()
                    deadline = time.monotonic() + 25
                    while result["stats"]["files"] < 3:
                        if time.monotonic() >= deadline:
                            raise TimeoutError("Collector missed newly created transcripts")
                        time.sleep(.5)
                        with opener.open(url+"daily",timeout=3) as response:
                            data = response.read()
                            assert b"private-" not in data
                            result = json.loads(data)
                assert result["stats"]["files"] == 3 and result["stats"]["rejected"] == 0
                assert len(result["rows"]) == 3
                assert {r["provider"]:(r["input"],r["output"]) for r in result["rows"]} == expected
                if args:
                    assert not (home/"opened").exists()
                else:
                    assert (home/"opened").read_text() == url
            finally:
                if proc.poll() is None:
                    if windows:
                        subprocess.run(["taskkill","/PID",str(proc.pid),"/T","/F"],check=True)
                    else:
                        os.killpg(proc.pid,signal.SIGTERM)
                proc.wait(timeout=5)
    print("Offline npx, doctor, first-run discovery, live data, assets and --no-open passed", "" if windows else "(launcher stub passed)")
