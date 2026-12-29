# Release checklist

## Stage 14 presentation checks

Build both offline pages using the [developer guide](docs/DEVELOPMENT.md#demo-and-visual-identity). Check that the regular page starts empty, the generated demo is labeled and its CSV and card identify demo data. Follow the [screenshot brief](docs/LAUNCH.md#demo-and-screenshot-brief) after the browser checks.

## Stage 13 local beta candidate

Version `0.1.0-beta.1` is a local build. Run the checks below from a fresh extraction. Run `npm run doctor` before starting the monitor. In a disposable home, confirm a missing folder produces guidance, an empty folder displays first-run instructions, and a completed turn replaces those instructions with real totals. Check that adding `--json` produces no paths, raw session IDs or messages.

Before publishing, finish native Windows and macOS runs, browser and accessibility checks, and fresh provider comparisons. For costs, compare only the same models, date range, currency and cache categories. Record discrepancies separately from subscription charges. Keep the candidate private until the checklist is complete.

## Stage 12 validation

Use a clean checkout with Node.js 24, npm, npx and Python 3.12. Run `python3 checks/release.py` on each target operating system. On Windows use `py -3.12 checks/release.py`. The runner stops at the first failure. It runs unit tests, public summary fixtures, loopback checks, offline package installation and a 50,000-record benchmark. It never publishes a package.

The package test uses generated sessions in a temporary home with spaces and Unicode. It checks automatic discovery, UTF-8 byte order marks, Windows line endings, 139 combined tokens across three providers, private identifier exclusion and headless startup. POSIX launchers are stubbed.

| Check | Evidence for this alpha |
| --- | --- |
| Linux x86-64, Node 24 | Local suite passed |
| Windows and macOS | Native runs pending |
| Chromium and Firefox | Install as described in the [developer guide](docs/DEVELOPMENT.md#browser-checks) and run `python3 checks/release.py --browsers` |
| Provider accuracy | Public summary fixtures and generated sessions passed. Fresh CLI transcripts pending |

For each fresh transcript, record the CLI version and exact total independently. Run `node bin/tallyspoke.js verify --expect-tokens N FILE` with that count. Require exit code 0 and investigate discrepancies before publishing. Keep paths, prompts and session identifiers out of release notes. Complete the manual checklist below before tagging a candidate.

## Stage 11 local alpha

On Linux with Node.js 24, run `node --test`, `python3 checks/local-smoke.py` and `python3 checks/package-smoke.py`. The package check exercises offline installation and uses a launcher stub. Dashboard simulations cover keyboard focus and loading more days. Before release, test real browsers, screen readers, touch input, Windows and macOS startup, and fresh transcripts from supported CLI versions.

### Large histories

Run `node checks/large-history.js 50000`. The check uses an in-memory database with 25 projects and measures loopback requests including JSON parsing. These results come from one Linux run. Timings vary by machine.

| Metric | Stage 10 | Stage 11 |
| --- | ---: | ---: |
| Initial response body (bytes) | 9,019,108 | 9,019,129 |
| Unchanged response body (bytes) | 9,019,108 | 120 |
| Median unchanged poll over five requests (ms) | 1,024.71 | 18.81 |

The first request and changes to stored observations still transfer full history. The benchmark excludes file scanning, disk I/O and browser rendering.

## Local validation

Open the packaged `history.html`. Confirm there is no usage displayed. Choose a supported transcript with permission to inspect it. Start with Overview and expand a daily row. Switch to Analytics, choose a day in the heatmap and inspect the timeline. Return to seven days and select Costs to show monthly spending across all agents. Open Export, toggle Agent names and inspect the preview locally. Reopen Export to verify the privacy defaults. Use generated data for public demonstrations.

## Package checks

Run `npm pack --dry-run` and inspect the manifest. On Linux run `python3 checks/package-smoke.py`. Test the packaged CLI on macOS and Windows, confirm browser launch and use `--no-open` on a headless machine. Confirm package name ownership and version before publishing. The local tarball needs no registry account.

## Maintainer checklist

- Run `node --test` and the Chromium and Firefox suite described in the [developer guide](docs/DEVELOPMENT.md#browser-checks). Serve a clean development checkout on loopback and open `checks/verify.html?history` after building the dashboard. Never serve a directory containing personal exports.
- At 360 and 1280 pixels, verify the preview and all controls are visible or reachable by scrolling. Check keyboard focus, Escape, arrow keys in the calendar, disabled shortcuts, contrast, reduced motion and screen reader announcements. Test a touch device.
- Compare fresh CLI captures locally against each provider. Record versions and totals only. Check a backup before upgrading an existing collector database.
- Follow the [privacy review](PRIVACY.md#review-before-release). Inspect the archive for credentials, local histories and sample provenance. Retain the MIT and font licenses.
- Confirm the repository owner, public visibility, release tag and sponsorship destination with the maintainer before publishing. Add verified repository and funding links only after the destinations exist.

No public release or sponsorship account is configured by this package.
