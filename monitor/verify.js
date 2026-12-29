'use strict';

const { lstatSync, readFileSync } = require('node:fs');
const { basename } = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { history } = require('./history');
const { readSession } = require('./sessions');
const fileSnapshot = require('./files');
const sessionParser = require('./parser');
const { spending, knownModel } = require('./pricing');
const usage = require('../usage');

function summarize(rows) {
  const counts = rows.map(r => JSON.stringify([r.provider, r.time, r.day, r.input, r.output,
    r.cached, r.model, r.write5 ?? 0, r.write60 ?? 0])).sort();
  return { counts, ...spending(rows) };
}

function verify(paths) {
  if (!paths.length) throw new Error('Specify one or more session files.');
  let bytes = 0;
  const files = paths.map(path => {
    const stat = lstatSync(path);
    bytes += stat.size;
    if (!stat.isFile() || bytes > 32 * 1024 ** 2) throw new Error('Unsupported selection');
    return { name:basename(path), text:readFileSync(path,'utf8') };
  });
  const browser = fileSnapshot(files, identifier => sessionParser({identifier, knownModel, ...usage}));
  const db = history(':memory:');
  try {
    for (const file of files) {
      for (const agent of ['codex','claude','gemini']) {
        const { rows } = readSession(agent,file.text,file.name);
        if (rows.length) {
          db.save(rows);
          break;
        }
      }
    }
    const live = summarize(db.activity());
    const { rejected, unmatched } = browser.stats;
    const match = live.counts.length > 0 && !rejected && !unmatched &&
      isDeepStrictEqual(live, summarize(browser.rows));
    return { match, records:live.counts.length, tokens:live.priced + live.excluded,
      unpricedTokens:live.excluded, rejected, unmatched };
  } finally { db.close(); }
}

function report(args) {
  let expected;
  let paths = args;
  if (args[0] === '--expect-tokens') {
    if (!/^(0|[1-9][0-9]*)$/.test(args[1]) || !Number.isSafeInteger(Number(args[1]))) {
      console.error('Expected a non-negative whole token count after --expect-tokens.');
      process.exitCode = 2;
      return;
    }
    expected = Number(args[1]);
    paths = args.slice(2);
  }
  if (paths.some(path => path.startsWith('--'))) {
    console.error('Usage: tallyspoke verify [--expect-tokens N] FILE [FILE ...]');
    process.exitCode = 2;
    return;
  }
  try {
    const result = verify(paths);
    if (expected !== undefined) {
      result.expectedTokens = expected;
      result.tokenDelta = result.tokens - expected;
      result.match = result.match && result.tokenDelta === 0;
    }
    console.log(JSON.stringify(result));
    if (!result.match) process.exitCode = 1;
  } catch {
    console.error('Choose readable JSON or JSONL session files up to 32 MiB combined.');
    process.exitCode = 2;
  }
}
if (require.main === module) report(process.argv.slice(2));
module.exports = { verify, report };
