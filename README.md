# Tallyspoke

See how many tokens your coding agents use, which projects account for them, and what that usage might cost at API rates. Tallyspoke reads local sessions from **Codex, Claude Code and Gemini CLI**. It requires no API keys or cloud account.

[Installation](#installation) · [Demo](#try-the-demo) · [User guide](docs/GUIDE.md) · [Architecture](docs/ARCHITECTURE.md) · [Privacy](PRIVACY.md) · [Contributing](CONTRIBUTING.md)

![Illustration of seven days of generated usage. Codex accounts for 422,400 of 838,200 tokens.](docs/assets/overview.svg)

**Local beta candidate · 0.1.0-beta.1** · [MIT](LICENSE) · [Validation status](RELEASE.md)

## Installation

### Run from the source ZIP

Install [Node.js 24](https://nodejs.org/en/download). Extract the ZIP and open a terminal in the folder containing `package.json`. No dependency installation is needed.

```sh
npm run doctor
npm start
```

The optional setup check reads matching sessions in memory. The monitor scans standard session folders, writes usage history under `~/.tallyspoke` and opens the dashboard on loopback. Keep its URL private. If the browser stays closed, open the address printed in the terminal. Stop the monitor with **Ctrl+C**.

To limit access to one folder, replace the example path and run these commands instead. Use `--claude`, `--codex` or `--gemini`.

```sh
npm run doctor -- --claude "path/to/projects"
npm start -- --claude "path/to/projects"
```

### Run from the local package

In the directory containing the downloaded tarball, run the following command with Node.js 24 and npm installed.

```sh
npx --offline --yes --package ./tallyspoke-0.1.0-beta.1.tgz tallyspoke
```

Append `doctor` for diagnostics or `--no-open` for a headless launch. The beta package has not been published to the npm registry.

## Try the demo

Open `tallyspoke-demo.html` from the source ZIP. It uses generated activity and works offline. From a checkout, build it with `node checks/dashboard.js --demo > tallyspoke-demo.html`.

1. In **Overview**, select **Codex**. The seven-day total drops from 838,200 to 422,400 tokens.
2. Choose **All agents** and open **Analytics**. Select a project to focus the timeline.
3. Open **Costs** to compare models. Choose **Reset demo** to restore the starting filters.

## Use your own data

| Goal | Where to start |
| --- | --- |
| Monitor new sessions | Run `npm start`. Add `-- --budget 25` for a monthly USD 25 alert. |
| Inspect transcripts without saving history | Open `history.html` from the ZIP and select up to 32 MiB of session files. |
| Read CLI summary exports | Open `index.html`. Summaries without timestamps stay separate from the daily report. |
| Check a count against the provider | [Compare an exact session total](docs/GUIDE.md#check-a-session-total). |

**No data yet?** Complete a turn in your coding CLI, check **All time**, then run `npm run doctor`. See [folder locations and Windows commands](monitor/README.md#choose-the-folders).

Estimates use [bundled rates](monitor/README.md#cost-estimates-and-monthly-alerts). Subscription charges can differ. Missing rates or cache details can leave usage unpriced. Check [what gets stored and shared](PRIVACY.md) before exporting a report.

## Contribute

Run `node --test` from the source directory. Start with the [contribution guide](CONTRIBUTING.md), [architecture](docs/ARCHITECTURE.md) and [developer checks](docs/DEVELOPMENT.md). Use generated examples in public reports. Follow [private reporting guidance](SECURITY.md) for possible data exposure.

[Roadmap](ROADMAP.md) · [Development stages](docs/STAGES.md) · [Font license](fonts/OFL.txt)
