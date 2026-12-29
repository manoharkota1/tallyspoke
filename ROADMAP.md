# Tallyspoke roadmap

## Scope

Tallyspoke starts with one question. Which turn used the most tokens? The first version reads an export so you can inspect a run without granting access to your session directory.

The [Codex non-interactive guide](https://developers.openai.com/codex/noninteractive/) documents newline-delimited events. The [upstream event definitions](https://github.com/openai/codex/blob/main/codex-rs/exec/src/exec_events.rs) expose usage on turn completion. The handler test uses the guide's example counts.

See the [stage history and engineering prompts](docs/STAGES.md) for the implementation checkpoints.

## Milestones and acceptance checks

1. **Offline explorer.** Parse Codex exec captures, rank turns, handle bad input and test numeric totals. Implemented and covered by Node tests.
2. **Validate and harden.** Public capture regression tests pass. The Stage 6 build passed 56 Chrome checks across 360 px and 1280 px layouts. Keyboard expansion and both layouts were inspected manually. Firefox and fresh local exports remain unverified. Developer interviews are planned separately.
3. **Multi-agent imports.** Implemented for Codex JSONL, Claude Code result JSON and Gemini CLI model statistics. Published token counters and synthetic fixtures cover all three providers. Check fresh captures against each CLI before declaring compatibility across versions.
4. **Live monitoring.** Implemented an opt-in local collector, timestamped SQLite history, session grouping, hourly and daily analytics and a loopback dashboard. Synthetic tests cover append, restart, rotation and deletion. Verify current CLI recordings before a stable release.
5. **Costs and budgets.** Implemented a dated standard API rate snapshot, net cache savings and monthly budget warnings. Historical tariff selection and billing reconciliation are outside the current estimate.
6. **Sharing and launch.** Release candidate includes a full PNG preview, optional disclosures, text and CSV exports, keyboard controls, privacy notes, contribution guide and demo walkthrough. See [remaining release checks](RELEASE.md) before requesting public launch approval.
7. **Real usage.** File-only session dashboard, empty startup and opt-in local discovery implemented. Public release is on hold. Validate current CLI versions with permission before claiming compatibility.
8. **Usage accuracy.** Align message revision timestamps and cache coverage across both readers. Regression checks cover UTC boundaries, replay, duplicate files and 10,000 messages. Fresh provider recordings are still needed.
9. **Command-line installation.** The local npm package supports automatic discovery, browser opening and a headless mode. Test the packaged command on real Windows and macOS systems before a registry release.
10. **Project analytics.** Local build with directory-based grouping, temporary names, model comparisons and spending insights. Check provider metadata on real sessions and verify narrow-screen layouts before release.
11. **Local release checks.** Reuse unchanged history, page daily rows, label unknown costs, improve keyboard navigation and guard database paths. Linux checks passed. Native platform and browser checks remain open.
12. **Release validation.** Added reference token checks, all-provider package tests and a local validation runner. Complete native, browser and fresh transcript checks before tagging a candidate.
13. **Beta preparation.** Local beta package, in-memory doctor command and first-run guidance. Native platform, browser and fresh transcript validation remain open.
14. **Presentation.** Local demo, visual identity, guides, contributor templates and launch drafts. Native screenshots remain pending.

## Capture checks

The regression test in `tests/usage.test.js` uses only counters from two public issue reports. These examples cover different field sets. Neither is a fresh run in this workspace.

| CLI version | Source | Input | Cached subset | Output | Expected total |
| --- | --- | ---: | ---: | ---: | ---: |
| 0.121.0 | [Issue 19022](https://github.com/openai/codex/issues/19022) | 32,161 | 1,920 | 47 | 32,208 |
| 0.162.1 | [Issue 55877](https://github.com/openai/codex/issues/55877) | 19,610 | 12,288 | 5 | 19,615 |
