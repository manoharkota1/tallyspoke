# Local session monitor

Requires Node.js 24 with built-in SQLite. No npm packages, API keys or browser extensions are needed. Run the command from the extracted project directory.

## Choose the folders

These are common locations on macOS and Linux. Include only the flags for the agents you use. Replace each path if your CLI uses a custom data directory.

```sh
node monitor/start.js --codex "$HOME/.codex/sessions" --claude "$HOME/.claude/projects" --gemini "$HOME/.gemini/tmp"
```

In PowerShell:

```powershell
node monitor/start.js --codex "$HOME\.codex\sessions" --claude "$HOME\.claude\projects" --gemini "$HOME\.gemini\tmp"
```

1. Open the local address printed in the terminal. It changes each time the collector starts. Treat the full URL as private.
2. Select **All time** to check older sessions. Use the agent menu for a breakdown. Expand a day for input, output and cached counts.
3. Keep the terminal open. A scan starts five seconds after the last scan finishes. The browser polls every five seconds. Changes may take two intervals plus file processing time.
4. **Pause view** freezes display updates only. Press Ctrl+C in the terminal to stop collection.

Running `node monitor/start.js` directly without flags skips scanning. The new `npm start` entry point defaults to `--auto` unless you select a folder explicitly. The first scan includes existing history. Use `--auto` to opt into scanning all three default locations that exist. To limit access, omit `--auto` and pass only individual directory flags. The offline dashboard cannot read this database.

## What gets counted

| Flag | Files under the selected folder | Accounting |
| --- | --- | --- |
| `--codex` | `rollout-*.jsonl` | Session metadata plus cumulative token_count events. Differences between cumulative snapshots ordered by time within a session. |
| `--claude` | `*.jsonl` | Assistant messages containing usage. Revisions with the same message and request identifiers keep the largest total. |
| `--gemini` | `chats/session-*.json` and `chats/session-*.jsonl` | Gemini messages with IDs, times and token counts. Reasoning counts as output and tool tokens as input. |

Usage reflects the available transcript, including calls made before an interrupted run. Missing cache counts appear as unknown. Unchanged files are skipped during a run. Changed files are reread and merged into SQLite. The collector skips symbolic links and files above 128 MiB. Avoid selecting a broad folder or an untrusted directory.

Both readers count a revised message once, on its earliest recorded UTC day, using the largest token total. When totals tie, a known cache count takes priority over a missing count. An impossible Codex cache delta leaves pricing incomplete. Rescan the original files to reconcile older records. Missing files cannot be reconstructed.

### Check a transcript locally

Run `node monitor/verify.js path/to/session.jsonl` from the source folder. Pass multiple files to check overlaps, with one agent format per file and up to 32 MiB combined. The verifier compares the offline reader with an in-memory SQLite database. It prints aggregate counts and coverage only. It fails on unreadable records, unmatched files or a difference. Compare the result separately with your CLI's own counters because the two readers share a parser.

Session formats vary across CLI versions. Unsupported records may be ignored. Truncated lines are retried when the file changes. Compressed logs, interactive activity without recorded counters and automatic discovery outside selected folders are unsupported. The first available Codex snapshot is attributed to its recorded day. Missing earlier history, counter resets and forked sessions can skew attribution. Use this for usage trends, not billing.

To compare the combined count against an independent reference, run `node monitor/verify.js --expect-tokens 12345 session.jsonl`. Replace 12345 with the exact total for that selection. The signed `tokenDelta` equals observed minus expected. Exit code 0 means a complete match, 1 means missing, rejected or inconsistent data, and 2 means invalid arguments or a file error. Empty or incomplete selections fail even when the delta is zero.

## Project identity and migration

Stop the collector and back up the database before upgrading. Startup adds a nullable project column. Existing observations stay unassigned until the monitor rescans the original files. Missing logs cannot be reconstructed. No history reset is required.

The monitor stores a 12-character fingerprint derived from the recorded working directory or a provider project hash. Matching directory strings across agents group together after normalizing trailing separators and Windows slashes. There is no repository lookup. Symlinks, subdirectories, path casing and provider-specific hashes can split the same codebase into multiple groups. A session that changes directories can appear under multiple projects. Token deltas are computed before filtering.

Run `tallyspoke project-id DIR` with the installed CLI to match a known working directory. If DIR is omitted, the command uses the current directory. It does not resolve provider-specific hashes. The monthly budget stays global. The context gauge is hidden when the latest request belongs to another project.

## Refresh behavior

The collector caches the latest history in memory. SQLite change counters invalidate it when this collector or another connection writes. The dashboard sends its last revision with each poll. A matching revision returns status and scan statistics only. Reloading the page requests the full history.

## Data and deletion

The local server binds to 127.0.0.1 on a random port. It serves a read-only dashboard with usage observations. SQLite retains the provider, recognized model, UTC day, available timestamps, token counters and hashed record and session identifiers. The dashboard receives a shortened session hash. If a Claude or Gemini session ID is missing, the collector can group records by hashed filename. Identical filenames may then merge sessions. Treat the database as private because activity times can reveal work patterns. Prompts, code, paths and tool output are read only as part of parsing and are not written to the database.

The default file is `~/.tallyspoke/usage.sqlite`. Use `--data DIR` to keep separate histories for different projects. Existing data remains visible if a source file is deleted or a flag is removed. To clear history, stop the collector and remove that database file. A later scan will rediscover any transcripts still in the selected folders.

Display preferences use browser local storage when available. The local port changes on restart, so preferences may reset. CSV includes one row per selected observation with its UTC day, agent, model, counters and estimated USD cost. An empty estimate means pricing was unavailable. PNG summarizes the selection. Neither download includes session hashes or paths.

## Upgrading

Stop the collector and back up the database before running the new version. Startup upgrades the schema automatically. Rescanning available logs fills in metadata. Older records without timestamps still count in daily totals but are omitted from the rolling 24-hour timeline. Records without a session identifier cannot be grouped in Sessions.

## Development

Run `node --test` from the repository root. Monitor tests create temporary fixtures. They never open your home session folders. Run `node checks/dashboard.js > history.html` to generate the offline session reader.

## Cost estimates and monthly alerts

Add `--budget 25` to the monitor command for a USD 25 monthly budget. The default is off. Choose **Edit budget**, enter a different amount and click **Apply** for a temporary override. Clear the field and apply to disable alerts. Reloading restores the command-line setting.

The cost panel follows the agent and date filters. The budget always covers all agents from the start of the current UTC month through today. Dashboard warnings start at 80% and 100% of the budget. They do not stop CLI activity, send messages or enforce a spending cap. Pausing the dashboard also pauses alert updates.

After one full UTC day, the projection divides recorded month-to-date spend by the fraction of the month elapsed. It is hidden when pricing is incomplete. Missing transcripts or an unusually busy day can skew the projection.

### Rate snapshot · 2026-12-29

Standard text API prices in USD per million tokens. The same card is applied to every date for comparison. Historical invoices may use different rates.

| Model | Fresh input | Cached read | Output | 5m write | 1h write |
| --- | ---: | ---: | ---: | ---: | ---: |
| [gpt-5.3-codex](https://developers.openai.com/api/docs/models/gpt-5.3-codex) | 1.75 | 0.175 | 14 | — | — |
| [gpt-5.4](https://developers.openai.com/api/docs/models/gpt-5.4) | 2.50 | 0.25 | 15 | — | — |
| [gpt-5.4-mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) | 0.75 | 0.075 | 4.50 | — | — |
| [gpt-5.5](https://developers.openai.com/api/docs/models/gpt-5.5) | 5 | 0.50 | 30 | — | — |
| [claude-sonnet-4-5 and claude-sonnet-4-6](https://platform.claude.com/docs/en/about-claude/pricing) | 3 | 0.30 | 15 | 3.75 | 6 |
| [claude-opus-4-6](https://platform.claude.com/docs/en/about-claude/pricing) | 5 | 0.50 | 25 | 6.25 | 10 |
| [claude-haiku-4-5](https://platform.claude.com/docs/en/about-claude/pricing) | 1 | 0.10 | 5 | 1.25 | 2 |
| [gemini-3-flash-preview](https://ai.google.dev/gemini-api/docs/pricing) | 0.50 | 0.05 | 3 | — | — |
| [gemini-2.5-flash-lite](https://ai.google.dev/gemini-api/docs/pricing) | 0.10 | 0.01 | 0.40 | — | — |

The estimate multiplies each token category by its rate. Net savings compare that estimate with the cost of fresh input and the same output. Writes can outweigh savings. Claude writes with no lifetime breakdown use the five-minute rate. Billing differences include subscriptions, free quotas, custom discounts, long contexts, tools, storage, audio and taxes.

Missing model or cache information, unsupported models, and detected mixed-model Codex sessions are excluded from estimates and alerts. Such records still contribute to token counts. Partial totals can understate usage.

## Context window

The red arc shows estimated usage for the latest reported Codex request. Violet continues to the window limit. The percentage is the last request's total tokens divided by the reported model context window. It is a snapshot, independent of the historical date filter. Compaction or later edits can change actual context use.

The collector keeps the latest available snapshot in memory. It does not store it in SQLite. When no window size is available, or a different agent is selected, the token totals fill the space instead.

## Selecting a period

The rolling 24-hour view uses hourly intervals. The 7, 30 and 90 day views include today in UTC. Custom dates include both endpoints. Comparisons use the preceding interval of equal length when sufficient history exists. The activity heatmap always covers the last 365 days. A session active in two intervals counts in both but only once for the whole period.

## Reading Daily usage

Bar length compares each day with the busiest day in the selected period. The violet segment represents Codex, coral represents Claude Code and blue represents Gemini CLI. Expand any date for the models, counts and costs. A star next to the cost flags incomplete pricing.

To run the responsive checks with the session reader, generate `history.html` as above, serve the repository root over HTTP, and open `checks/verify.html?history`.
