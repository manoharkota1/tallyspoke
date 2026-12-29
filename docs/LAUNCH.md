# Beta launch drafts

These drafts are for maintainer review. Finish [release validation](../RELEASE.md) before announcing a release. Add a tested download link and the verified repository address to each post. Test the commands from the exact archive being shared.

## Repository description

Track Codex, Claude Code and Gemini CLI tokens, cache usage and estimated API costs by project. Run locally or inspect files offline.

Suggested topics include `token-usage`, `developer-tools`, `cost-tracking`, `sqlite`, `claude-code` and `gemini-cli`.

## Show HN

**Show HN: Tallyspoke – local token and cost reports for coding CLIs**

I wanted to see which project used the most tokens across my coding tools. Tallyspoke reads local sessions from Codex, Claude Code and Gemini CLI and groups them by project, day and model.

The source ZIP includes an offline demo. Select a project in Analytics and open Costs to see how the model mix changes. For your own sessions, use Node.js 24 and run `npm run doctor`, then `npm start`. The live monitor stores history in local SQLite.

The hardest part is reconciling repeated events and different cache conventions. If a count looks wrong, I’d appreciate the CLI version and a small invented example. Please keep real transcripts private.

## Short post

Which project used the most coding tokens this week? I built Tallyspoke to compare Codex, Claude Code and Gemini CLI sessions locally. Try the offline demo, filter by project and check which usage has a price estimate. I’d love feedback on the first-run experience.

## Demo and screenshot brief

Use only the generated demo. Close unrelated windows and hide bookmarks and filesystem paths. Keep the generated-data label visible. Capture Overview at 1280 pixels and Analytics at 360 pixels after verifying layout in a browser. Include text alternatives describing the selected period and metric.

For a 30-second walkthrough, start on the weekly total, filter to Codex, restore all agents and open Analytics. Pick a project and show Costs. End on the pricing coverage explanation. Keep real session data out of recordings and public issues.

## Sponsorship preparation

Publish a funding link only after confirming the destination with the maintainer and testing it while signed out. Keep financial details out of the repository. Publish the following copy only when sponsorship is active.

> Sponsorship helps maintain Tallyspoke’s CLI parsers, test releases on more operating systems and review changes to model pricing. You can also help by reporting a reproducible discrepancy or testing a release on your platform.

Track first-run failures, verified CLI versions, reproducible reports and sponsor feedback alongside stars. Avoid promising support response times or paid features without a maintenance plan.
