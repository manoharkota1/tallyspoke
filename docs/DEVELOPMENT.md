# Developer checks

## Develop

Run `node checks/large-history.js 50000` to benchmark unchanged refreshes with generated records. See [release checks and measurement limits](../RELEASE.md).

Run `npm pack --ignore-scripts` to build a local tarball. On Linux, `python3 checks/package-smoke.py` packs a clean copy, tests npx offline with a temporary home and checks browser launch behavior with a stub. No npm publication is required.

To create a portable offline copy, run `node checks/standalone.js > tallyspoke.html` from the repository root.

Run `python3 checks/local-smoke.py` for an isolated collector check. Run `node --test` with Node.js 24 from this directory. No npm install needed.
`usage.js` validates and summarizes records. `app.js` handles file selection and rendering. Tests cover parsing and UI handlers using a minimal DOM substitute.

Run `python3 checks/release.py` for the local suite with Node.js 24, npm, npx and Python 3.12. Add `--browsers` after installing the engines below. See [release validation](../RELEASE.md) for manual checks.

### Browser checks

Use Python 3.12 in a virtual environment for the optional browser suite. These commands download test dependencies. The dashboard itself has no dependencies.

```sh
python -m pip install -r checks/requirements.txt
python -m playwright install chromium firefox
python checks/browser.py
```

The suite opens the local file at 360 and 1280 pixels in both browsers. It checks keyboard expansion, sorting, import recovery, pagination, share controls, PNG dimensions, keyboard focus and unexpected HTTP requests. Before a release, also check the layout visually and test touch controls on a phone.

### Developer regression fixtures

Select all three files from `examples/` together. They contain only event labels and token counts transcribed from public CLI reports. The dashboard should show 200,032 tokens.

| Agent | Input | Cached subset | Output | Total | Source |
| --- | ---: | ---: | ---: | ---: | --- |
| Codex | 19,610 | 12,288 | 5 | 19,615 | [OpenAI #55877](https://github.com/openai/codex/issues/55877) |
| Claude Code | 33,529 | 13,389 | 350 | 33,879 | [Anthropic #3286](https://github.com/anthropics/claude-code/issues/3286) |
| Gemini CLI | 142,748 | 105,046 | 3,790 | 146,538 | [Google #11344](https://github.com/google-gemini/gemini-cli/issues/11344) |

When serving this project over HTTP or HTTPS, open `checks/verify.html` to run the same import in 360 and 1280 pixel dashboard frames. This test page fetches only the three public examples from the same site. It also checks sorting, filtering, duplicate detection, invalid input recovery, pagination and reset. The main dashboard reads selected files locally.

### Check new exports locally

Run the following from the repository root. Replace the three example paths with your own exports in the same order. No account credentials are needed to read existing files.

```sh
node checks/captures.js examples/codex.jsonl examples/claude.json examples/gemini.json
```

The check prints provider names, record counts and totals only. It exits with an error for unreadable files, unexpected agents, failed runs or invalid records. Compare the totals against the original CLI output to check the installed versions. Keep raw exports outside the repository.

## Demo and visual identity

Build the separate demo with `node checks/dashboard.js --demo > tallyspoke-demo.html`. Build the regular file picker with `node checks/dashboard.js > history.html`. Keep the two outputs separate. Both embed the local fonts. The demo uses its own preference keys.

The [square mark](assets/mark.svg) uses the dashboard’s slanted tally motif. Keep the four strokes distinct at small sizes. The [weekly illustration](assets/overview.svg) uses titanium on black, violet for Codex, coral for Claude Code and blue for Gemini CLI. Keep provider names next to colors. The illustration depicts generated totals and is separate from product screenshots.
