# Contributing to Tallyspoke

Use Node.js 24 and a clean checkout. Run `node --test` before and after each change. The runtime uses built-in modules and browser APIs. Keep local fonts and their license together.

## First contribution

Read the [architecture](docs/ARCHITECTURE.md) and run the [developer checks](docs/DEVELOPMENT.md). For a small first change, reproduce one missing field with a generated record and write a failing test before changing the parser. To report a count mismatch, include your arithmetic and the period you selected.

## Branches and commits

Start from an up-to-date `main`. Create a short-lived branch such as `fix/codex-duplicate-counts`, `feat/project-filter` or `docs/windows-setup`. Keep each pull request focused on one problem. Use a descriptive commit subject and explain changes to accounting or privacy in the commit body. Leave the historical stage tags unchanged.

The [development stages](docs/STAGES.md) include prompts, acceptance checks and the next suggested test. Run `python3 checks/local-smoke.py` for collector changes. It uses an isolated home directory.

## Choose the right layer

- For exported CLI results, add a small synthetic example in a parser test and update `usage.js`. Show how you handle missing fields and cached input.
- For local transcripts, exercise `monitor/sessions.js` and SQLite replay. Test duplicate messages and restart behavior. Explain any change in persisted fields.
- For dashboard work, generate `history.html` with `node checks/dashboard.js > history.html`. Test narrow and wide layouts, keyboard navigation, empty periods and reduced motion.
- For sharing changes, test the default card and every opt-in field. The preview and clipboard derive from the same aggregate data. Keep the CSV disclosure accurate.

## Submit a change

Explain what broke, how to reproduce it and what you verified. Include CLI versions and expected numeric totals for parser changes. Use generated data for screenshots. Do not include real transcripts, database files, local dashboard URLs, access tokens or private paths. Follow the [browser check instructions](docs/DEVELOPMENT.md#browser-checks) for interface changes.

Report privacy issues privately to the maintainer. If private reporting is unavailable, ask for a private contact without describing the exposure publicly.
