# Privacy and sharing

The session reader processes selected transcripts locally and replaces identifiers with temporary numbers for each selection. Reloading discards the report. The offline importer reads files you select into memory. The local collector scans supported session directories by default or the folders you specify, writes a SQLite history and serves a read-only snapshot on loopback. Keep its random URL private. See [retention and deletion](monitor/README.md#data-and-deletion).

| Destination | Information available |
| --- | --- |
| SQLite and local monitor | Recorded times, recognized models, providers, counters and hashed identifiers. Activity patterns can identify people or projects. |
| Browser preferences | Row spacing, motion, session visibility and shortcut preferences when local storage is available. |
| PNG and clipboard | Usage totals and input/output counts by default. Optional dates, estimated spend and provider breakdown. |
| CSV | Source type, UTC day, agent, recognized model, input, cache, output and available estimated cost per observation. |

Project grouping uses a shortened, deterministic fingerprint in the monitor. Someone who knows a likely path can check whether it matches. Keep your database private. Offline imports use temporary identifiers instead. A project name you enter is held in tab memory and disappears on reload. The project filter narrows exports. CSV, PNG and copied totals omit the project identifier and the custom name. A small selection may still reveal a project's usage.

The card renderer receives a summary. Raw messages, paths, session hashes and model names are excluded. The CSV includes model names. Hiding session IDs in Settings affects the display only. Neither exporting nor copying sends a report to a public service. Your operating system may sync the clipboard or downloads.

Use a private local data directory. The monitor rejects a symbolic link at the data directory itself and linked database or journal files at startup. Keep parent directories under your control. Stop all collectors before backing up the data directory.

The doctor command follows the same session discovery rules and processes matching files in memory. It checks history file metadata and permissions without opening the database. Its output reveals which providers were found and how many files matched. Review that information before sharing a report.

## Review before release

Use synthetic records containing distinctive test strings in private fields. Check that none appears in the card object, copied summary or CSV. Confirm a second export clears every opt-in. Inspect partial pricing and empty periods. Verify the session reader makes no external data requests when opened offline. Review changes to file access, SQLite migrations, storage and exported fields together.
