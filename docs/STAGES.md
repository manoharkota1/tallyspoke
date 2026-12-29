# Tallyspoke development stages

The project started as a Codex turn explorer. It now supports two types of offline reports and an optional local collector. The seven tags below identify historical checkpoints. The prompts are reusable engineering briefs reconstructed from the changes, not a transcript of private conversations.

| Checkpoint | What changed | Git commit |
| --- | --- | --- |
| `stage-01` | First offline report, parser tests and rename to Tallyspoke | `c60e318` |
| `stage-02` | Accessible turn details, invalid import recovery and Codex regression checks | `f82902e` |
| `stage-03` | Claude Code and Gemini CLI imports, mixed reports and browser checks | `96726e0` |
| `stage-04` | Opt-in directory scanning, SQLite history and local HTTP dashboard | `80fd891` |
| `stage-05` | Model-specific estimates, cache savings and monthly budget alerts | `78d44a7` |
| `stage-06` | Titanium dashboard, analytics, card privacy controls and release checks | `154e9af` |
| `stage-07` | Empty startup, real file imports and optional directory discovery | `cb424b0` |

Use `git diff --stat stage-06..stage-07` to inspect a transition. Earlier versions may display simulated usage. Use the current branch for real data. These tags document development milestones and carry no compatibility guarantees.

## Working with the prompts

Apply one brief at a time to a focused branch. Inspect the current implementation first. Preserve existing behavior where the acceptance checks already pass. Use synthetic fixtures, keep real session files outside the repository and run `node --test`. Report changes, commands run, failures and remaining uncertainty. Avoid publishing artifacts or making network calls with session data.

### 1. Offline explorer

> Build a local reader for Codex exec JSONL. Extract completed turns and their input, cached input and output. Keep cached input within the input total. Display the totals, original turn numbers and largest-first sorting. Make the report usable by opening an HTML file directly. Verify a two-turn transcript by hand, including a tie, and check that no prompt text appears in the output.

### 2. Import reliability

> Review malformed JSON, missing cache counters, failed turns, oversized selections and unsafe integer sums. Preserve a previous valid report when the next import fails. Ensure clearing the report cancels pending reads. Test keyboard expansion, visible errors and a 360-pixel viewport. Add a regression test that fails before the fix.

### 3. Multiple providers

> Compare the summary formats for Codex, Claude Code and Gemini CLI in usage.js. Normalize cache reads and writes, reasoning and tool tokens using each provider's definitions. Verify the three public fixtures together produce 200,032 tokens. Confirm an identical repeated file contributes once, each agent filter reconciles to its subtotal and invalid Gemini totals are rejected.

### 4. Local collector

> Build a read-only monitor for explicitly selected directories. Keep only counters, recognized models, times and pseudonymous identifiers in SQLite. Bind the dashboard to loopback. Test append, duplicate observations, restart, rotation, deleted files and symbolic links in a temporary directory. Compare cumulative Codex observations with the expected per-event deltas. Verify the response and database exclude raw messages and file paths.

### 5. Costs and budgets

> Review monitor/pricing.js and the dated rates in monitor/README.md. Reconcile fresh input, cached reads, cache writes and output against a small hand-calculated fixture. Flag missing price coverage and never silently treat unknown rates as free. Check both monthly warning thresholds and a UTC month boundary. Confirm dashboard filters cannot change the all-agent monthly budget.

### 6. Analytics and sharing

> Keep the square black and titanium panels and the red and violet context gauge. Test navigation, hourly bins, the 365-day heatmap, daily sorting and keyboard shortcuts. Make copied totals and the 1200 × 630 PNG use the same summary. Keep agents, dates and spend opt-in. Reopen the dialog and confirm defaults reset. Verify CSV explains its separate disclosure and all controls are clickable at 360 and 1280 pixels.

### 7. Real session data

> Start both readers empty. Parse manually selected JSON and JSONL session transcripts in memory using the same provider rules as the collector. Keep summary exports separate. Ensure unsupported files produce an actionable error. Discover standard CLI directories only with --auto. Run the isolated collector check and compare imported and monitored counts for the same synthetic session. Verify the offline build makes no network requests.

## 8. Usage accuracy

> Add a parity test comparing the browser reader with SQLite for overlapping transcripts from all three agents. Include a duplicate event, a UTC day change, missing cache information and a revised message. Compare numeric totals and pricing coverage. Use a temporary home directory. Document any unsupported edge case before changing accounting rules.

## 9. One-command startup

> Build a dependency-free Node.js CLI with explicit folder overrides and automatic discovery when no folders are selected. Open the generated loopback URL without invoking a shell. Keep a terminal-only option and a read-only verification command. Prove the tarball works in an empty directory with offline npx and a temporary home. Check the packaged assets and exclude session data. Leave publication to the maintainer.

## 10. Project analytics

> Group recorded usage by a pseudonymous directory or provider project ID. Leave missing metadata unassigned. Compute cumulative deltas before filtering. Keep alias names in memory and out of downloads. Provide cost, volume and effective unit cost comparisons with clear warnings for missing prices. Link the highest priced day to session details. Check migration, replay, project switches, partial coverage and the all-project budget.

## 11. Local release checks

Measure a full load and five unchanged polls with 50,000 generated records. Preserve current collector status and detect writes from other connections. Keep totals and exports independent of visible rows. Verify keyboard focus, unknown prices, overlapping folders and linked database paths. Test the offline package in a temporary home and record which platforms still need validation.

## 12. Release validation

Provide one local command for the test suite, isolated installation and performance checks. Compare transcript totals against an optional independent reference. Reject empty or incomplete matches. Exercise all three providers with Windows line endings and UTF-8 byte order marks. Check pagination and focus at two browser widths. Document untested platforms and keep the build private.

## 13. Beta preparation

Add a local diagnostic command with machine-readable results for session discovery, SQLite and storage permissions. Reuse collector rules and avoid opening the stored history. Explain empty and inaccessible folders in the dashboard, recover when counts arrive, and test for private information in diagnostics. Package a local beta for evaluation.

## 14. Open-source presentation

Lead with installation, the data boundary and an example project comparison. Separate the generated offline demo from normal imports. Test its counters, export labels and script hashes. Provide architecture notes, a usage issue template and [launch drafts](LAUNCH.md). Capture browser screenshots only from the labeled demo.

Fresh recordings from installed CLI versions and a complete cross-browser pass on the current build remain open. Track launch work separately in the [release checklist](../RELEASE.md).
