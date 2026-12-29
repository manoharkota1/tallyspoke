# Using Tallyspoke

[Installation](../README.md#installation) · [Monitor setup](../monitor/README.md)

## Check your setup

Run `tallyspoke doctor` with an installed CLI or append `doctor` to the [local package command](../README.md#run-from-the-local-package). It reads matching session transcripts locally into an in-memory database. It checks storage permissions without opening or creating your history file. It does not check database integrity, browser launch or billing accuracy.

By default it checks detected providers. To limit scanning, pass the same folder flags to both commands. Replace the example path with your own.

```sh
npm run doctor -- --claude "path/to/projects"
npm start -- --claude "path/to/projects"
```

For automation, run `node bin/tallyspoke.js doctor --json`. Exit code 0 means the checks passed, 1 means a check needs attention, and 2 indicates invalid doctor arguments or a setup error. Reports include provider names, file counts and fixed messages. They omit paths and transcript text.

### If you see no data

`--auto` scans the default session folders for Codex, Claude Code and Gemini CLI. If none exists, the monitor prints usage instructions and exits. Run a supported CLI first or [specify a custom session folder](../monitor/README.md#choose-the-folders). If the dashboard opens but looks empty, select **All time** to check older sessions.

## Check a session total

From the source folder, replace the example count and path with the total shown by your provider and the matching session transcript. Use an exact token count for the same session, including input and output.

```sh
node bin/tallyspoke.js verify --expect-tokens 12345 "path/to/session.jsonl"
```

The verifier prints aggregate JSON and keeps the session in memory. A positive `tokenDelta` means Tallyspoke counted more tokens than expected. Without `--expect-tokens`, the check only compares the two local readers. Use the offline export reader for summary reports.

## Choose a workflow

| What you have | How to start |
| --- | --- |
| Session transcripts | Run `node checks/dashboard.js > history.html` with Node.js 24 if needed, then open `history.html`. Select **Open session files** and choose up to 32 MiB of JSON or JSONL. |
| CLI summary exports | Open `index.html` and choose **Open files**. Summaries can lack timestamps, so they stay separate from session history. |
| A working CLI and Node.js 24 | From the project folder, run `node monitor/start.js --auto` and open the printed local URL. |

## Explore the dashboard

Daily usage shows 60 days at a time. Load more days to inspect older entries. Totals and exports include the entire selected period.

From a source checkout, first run `node checks/dashboard.js > history.html`. Keep the folder together. The dashboard reads one agent format per file. Start with a small selection. It opens All time to include older logs. **Clear** reloads the dashboard without retaining your report. Manual imports never modify the monitor database. Large selections can take time to parse.

| View | What you can do |
| --- | --- |
| Overview | Read the latest Codex context snapshot, compare period totals with the previous period and expand daily rows. |
| Sessions | Review usage grouped by session within the selected dates. |
| Analytics | Compare tokens, estimated costs or active sessions on a timeline and a 365-day heatmap. |
| Costs | Inspect pricing coverage, cache savings, monthly spending and projected spend. |
| Settings | Choose compact rows or reduced motion. |

Press **Ctrl+K** or **Cmd+K** for commands. Use **Export** to review the selected period and agent before copying totals, downloading CSV or saving a PNG summary. Review downloaded data before sharing it.

## Project analytics

Open **Analytics** or **Costs**. Select a project row to filter the dashboard. The project menu also works from Overview and Sessions. Select **All projects** to clear it. A selected project can have a temporary name until you reload the tab.

- **Project grouping** uses the recorded working directory when available. Different subfolders are separate groups. Provider project hashes form their own groups. Records with no project metadata appear under **Unassigned**.
- **Model comparison** ranks models by spend, token count or the estimated cost of one million tokens at the observed input, output and cache mix. Incomplete estimates have an asterisk and no per-million figure.
- **Spending insights** flags missing prices, shows cache savings or overhead and compares periods with complete pricing. Select a peak UTC date to inspect that day's sessions. The monthly budget always covers all projects and agents.

Match a working directory to its local monitor ID by running this command from the source folder. Replace the quoted directory with the path recorded in the session.

```sh
node bin/tallyspoke.js project-id "/path/to/project"
```

Offline file imports use temporary numbers. They do not match the monitor IDs. See [project identity and migration](../monitor/README.md#project-identity-and-migration) before upgrading.

## Share a report

1. Choose an agent and time range, then open **Export**. The selection stays fixed while the dialog is open.
2. Review the 1200 × 630 preview. By default it shows token totals split by input and output. **Agent names** replaces that split with provider totals. Dates and estimated cost are independent choices. Each new export starts with all three options off.
3. Choose **Save PNG** for the preview image or **Copy totals** for its text equivalent. Both stay on your device until you share them. File imports are labeled. A filtered total can still disclose how much you used a particular agent.
4. Use **Download CSV** for analysis. The CSV always includes dates, agent and model details regardless of the preview settings. Review it before sharing.

See the [privacy notes](../PRIVACY.md) and [release checklist](../RELEASE.md). To disable single-character shortcuts, open **Settings**. Ctrl+K or Cmd+K still opens commands.

## Live session history

With Node.js 24, run the following from the extracted folder to monitor Codex transcripts on macOS or Linux.

```sh
node monitor/start.js --codex "$HOME/.codex/sessions"
```

Add `--budget 25` for a USD 25 monthly alert. See [supported models and rate assumptions](../monitor/README.md#cost-estimates-and-monthly-alerts).

Open the local URL printed in the terminal. See [monitor setup](../monitor/README.md) for Claude Code, Gemini CLI, Windows, data retention and limitations. The monitor is separate from the offline importer.

## Try the offline importer

1. Open `index.html` and select one or more files from the supported commands below.
2. Choose an agent and sort by **Largest first**. Expand any result to see the token breakdown.
3. Use **Clear** to discard the report. Unsupported data leaves the previous valid report intact.

## Supported exports

| CLI | Export command | One row represents |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/noninteractive/) | `codex exec --json "Summarize the README"` | A completed turn |
| [Claude Code](https://code.claude.com/docs/en/headless) | `claude -p "Summarize the README" --output-format json` | A successful final result |
| [Gemini CLI](https://geminicli.com/docs/cli/headless/) | `gemini -p "Summarize the README" --output-format json` | A run summed across models |

These commands start real tasks and may consume quota. Run only in a trusted project. Redirect stdout to a new private file outside the repository. For example, in a Unix shell:

```sh
capture=$(mktemp) && codex exec --json "Summarize the README" > "$capture"
echo "$capture"
```

Select the printed path, using All files if necessary. Exports can contain prompts, source code and tool results. Delete them when finished. For session transcripts, use `history.html` or the local collector.

## Reading the numbers

A run can include several model calls. Different agents can tokenize the same text differently. Compare totals for similar tasks. A larger row alone does not indicate higher cost.

- **Codex** includes cached input in input and reasoning in output.
- **Claude Code** reports [cache reads and writes separately](https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Both count as input. Only reads contribute to the cache hit percentage.
- **Gemini CLI** uses the `stats.models` JSON format. Input includes prompt and tool tokens. Output includes candidates and thoughts. A contradictory model total invalidates the whole record.
- A dash indicates missing cache data or zero input. Bars scale to the largest visible record. Row numbers follow import order.
- Failed runs are excluded, even if they consumed tokens. Invalid records are counted. The totals describe supported successful results only.

## Privacy and limits

Each selection replaces the previous report if at least one record is valid. The combined limit is 10 MiB. Identical file contents after trimming outer whitespace count once per selection. Repeated events within a file or overlapping exports can still count twice.

The offline importer reads files in memory and keeps numeric counters and fixed provider labels in the report. It makes no uploads, uses no persistent storage and loads no external assets.
