"""Run from any directory after installing Playwright and its browsers."""
import json
from datetime import date, timedelta
from pathlib import Path

from playwright.sync_api import sync_playwright
from subprocess import run
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / "index.html").as_uri()
EVENT = b'{"type":"turn.completed","usage":{"input_tokens":100,"output_tokens":20}}\n'


def check(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 900})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: errors.append(req.url)
            if req.url.startswith(("http:", "https:")) else None)
    page.set_default_timeout(5000)
    page.goto(URL)
    rows = page.locator("details")
    assert rows.count() == 0
    assert page.locator("#chart").is_hidden()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    examples = ROOT / "examples"
    files = [examples / name for name in ("codex.jsonl", "claude.json", "gemini.json")]
    page.set_input_files("#file", files + [files[0]])
    page.get_by_text("200,032", exact=True).wait_for()
    assert rows.count() == 3
    assert "Duplicate files ignored: 1" in page.inner_text("#status")
    page.select_option("#order", index=1)
    rows.first.locator("summary").focus()
    page.keyboard.press("Enter")
    assert "142,748" in rows.first.inner_text()
    for agent, expected in (("Claude Code", "33,879"), ("Gemini CLI", "146,538"),
                            ("Codex", "19,615")):
        page.select_option("#provider", value=agent)
        assert rows.count() == 1
        assert page.locator("#metrics strong").first.inner_text() == expected

    def load(data):
        page.set_input_files("#file", {"name": "example.jsonl",
                                      "mimeType": "text/plain", "buffer": data})

    load(EVENT * 51 + b'{')
    page.get_by_text("1 invalid record", exact=False).wait_for()
    assert rows.count() == 50
    assert page.locator("#unknown").is_visible()
    page.click("#more")
    assert rows.count() == 51
    load(b'{}')
    page.locator("#notice").wait_for()
    assert rows.count() == 51
    page.click("#clear")
    assert rows.count() == 0
    assert not errors, errors
    page.close()


def check_sharing(browser, width):
    with TemporaryDirectory() as directory:
        output = Path(directory) / "history.html"
        with output.open("wb") as target:
            run(["node", "checks/dashboard.js"], cwd=ROOT, stdout=target, check=True)
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.set_default_timeout(5000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda req: errors.append(req.url)
                if req.url.startswith(("http:", "https:")) else None)
        page.goto(output.as_uri())
        assert page.locator("#report").is_hidden()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        session = b'{"type":"session_meta","payload":{"id":"test"}}\n' \
                  b'{"type":"turn_context","payload":{"model":"gpt-5.4"}}\n' \
                  b'{"type":"event_msg","timestamp":"2026-01-02T10:00:00Z","payload":{"type":"token_count","info":{"total_token_usage":{"input_tokens":100,"output_tokens":10,"cached_input_tokens":5}}}}'
        page.set_input_files("#transcripts", {"name": "session.jsonl",
                                              "mimeType": "text/plain", "buffer": session})
        page.locator("#report").wait_for()
        assert page.locator("#metrics strong").first.inner_text() == "110"
        page.locator("#skip").focus()
        page.keyboard.press("Enter")
        assert page.locator("#title").evaluate("el => document.activeElement === el")
        page.click("#commands")
        page.locator("#query").focus()
        page.keyboard.press("ArrowDown")
        assert page.locator("#matches button").first.evaluate("el => document.activeElement === el")
        page.keyboard.press("ArrowUp")
        assert page.locator("#query").evaluate("el => document.activeElement === el")
        page.keyboard.press("Escape")
        page.click("#export")
        initial = page.inner_text("#scope")
        assert "FILE IMPORT" in initial and "UTC" not in initial
        for option in ("shareDates", "shareCost", "shareAgents"):
            page.check("#" + option)
        assert "Codex" in page.inner_text("#scope")
        assert "UTC" in page.inner_text("#scope")
        assert "$" in page.inner_text("#scope")
        with page.expect_download() as saved:
            page.click("#png")
        png = saved.value.path().read_bytes()
        assert png[:8] == bytes.fromhex("89504e470d0a1a0a")
        assert png[16:24] == bytes.fromhex("000004b000000276")
        page.click("#export")
        assert page.inner_text("#scope") == initial
        page.keyboard.press("Escape")
        assert page.locator("#export").evaluate("el => document.activeElement === el")
        page.click("#reset")
        page.locator("#choose").wait_for()
        events = [{"type": "assistant",
                   "timestamp": (date(2026, 1, 1) + timedelta(days=i)).isoformat() + "T12:00:00Z",
                   "message": {"id": str(i), "usage": {"input_tokens": 2, "output_tokens": 1}}}
                  for i in range(61)]
        data = "\r\n".join(map(json.dumps, events)).encode("utf-8-sig")
        page.set_input_files("#transcripts", {"name": "history.jsonl",
                                              "mimeType": "text/plain", "buffer": data})
        page.locator("#moreDays").wait_for()
        days = page.locator("#days details")
        assert days.count() == 60
        assert page.locator("#metrics strong").first.inner_text() == "183"
        page.click("#moreDays")
        assert days.count() == 61 and page.locator("#moreDays").is_hidden()
        assert days.last.locator("summary").evaluate("el => document.activeElement === el")
        page.keyboard.press("Enter")
        assert "Unpriced" in days.last.inner_text()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            instance = engine.launch()
            for size in (360, 1280):
                check(instance, size)
                check_sharing(instance, size)
                print(engine.name, size, "passed")
            instance.close()
