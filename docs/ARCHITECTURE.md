# How Tallyspoke counts usage

The live monitor and session importer share a transcript parser. Summary exports use a separate reader because an entire run may have only one total and no reliable date.

```mermaid
flowchart TD
  A[Session folders] --> B[Collector]
  C[Selected transcripts] --> D[File importer]
  B --> E[Session parser]
  D --> E
  E -->|Monitor| F[(Local SQLite)]
  E -->|File import| G[In-memory history]
  F --> H[Loopback server]
  H --> I[Session dashboard]
  G --> I
  J[Summary exports] --> K[Export reader]
```

## From events to a day

1. [Discovery](../monitor/start.js) selects standard folders or explicit roots. The [collector](../monitor/collector.js) checks file metadata and reads changed transcripts. [Parsing](../monitor/parser.js) keeps usage counters, recognized model information, timestamps and identifiers needed for grouping.
2. [SQLite history](../monitor/history.js) and the [file importer](../monitor/files.js) reconcile observations. A cumulative reading of 1,200 tokens after 900 adds 300 tokens if both counters are monotonic. Repeated readings add zero. A revised message retains its earliest observed time.
3. The [server](../monitor/server.js) returns the latest history on a new revision and status only on unchanged polls. The dashboard filters rows by agent, project and UTC period. [Pricing](../monitor/pricing.js) applies model and cache rates to individual observations before aggregation.
4. The [report views](../monitor/views.js) build summaries, CSV and image exports. CSV contains more detail than the default share card. See [retention and sharing](../PRIVACY.md).

## Checking correctness

Run `node --test tests/parity.test.js tests/pricing.test.js` when changing counters. Reader agreement catches differences in replay and deduplication. Both readers can share a parser bug, so [check an independent provider total](GUIDE.md#check-a-session-total) before claiming support for a new CLI version.

## Build boundaries

The [dashboard build](../checks/dashboard.js) embeds scripts, fonts and a policy that blocks network connections. Its default output opens with an empty file picker. Only the explicit `--demo` build includes [generated observations](../checks/demo.js). That build bypasses transcript parsing and SQLite. Use it to explore the interface. Use the [release suite](../RELEASE.md) for data validation.
