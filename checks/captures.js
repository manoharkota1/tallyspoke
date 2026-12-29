'use strict';

// Inspect existing captures locally. Never print file paths or raw events.
const { readFileSync, statSync } = require('node:fs');
const { parseUsage } = require('../usage');
const agents = ['Codex', 'Claude Code', 'Gemini CLI'];
const paths = process.argv.slice(2);
if (paths.length !== agents.length) {
  console.error('Usage: node checks/captures.js CODEX_JSONL CLAUDE_JSON GEMINI_JSON');
  process.exitCode = 2;
} else {
  agents.forEach((agent, i) => {
    try {
      const info = statSync(paths[i]);
      if (!info.isFile() || info.size > 10 * 1024 ** 2) throw new Error();
      const report = parseUsage(readFileSync(paths[i], 'utf8'));
      if (!report.turns.length || report.failed || report.skipped ||
          report.turns.some(row => row.provider !== agent)) throw new Error();
      console.log(agent, report.turns.length, 'records,', report.total, 'tokens');
    } catch {
      console.error(agent, 'check failed. Verify file order, size and export format.');
      process.exitCode = 1;
    }
  });
}
