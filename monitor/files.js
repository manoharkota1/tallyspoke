'use strict';

// A revision changes counts, but the message belongs to its first recorded instant.
// SQLite and file imports must agree even when the newer file is read first.
function mergeObservation(old, row) {
  if (!old) return row;
  const delta = row.input + row.output - old.input - old.output;
  let winner = delta < 0 ? old : row;
  if (delta === 0 && old.cached != null && row.cached == null) winner = old;
  const first = old.time != null && (row.time == null || old.time <= row.time) ? old : row;
  const project = first.project || old.project || row.project;
  if (winner.time === first.time && winner.day === first.day && winner.project === project) return winner;
  return { ...winner, day:first.day, time:first.time, project };
}

// A fresh identifier map for each selection keeps source identifiers out of the report.
function fileSnapshot(files, parse, now = Date.now()) {
  const ids = new Map();
  const reader = parse((...parts) => {
    if (parts.some(part => typeof part !== 'string' || !part.trim())) throw new TypeError();
    const key = JSON.stringify(parts);
    if (!ids.has(key)) ids.set(key, String(ids.size + 1).padStart(6, '0'));
    return ids.get(key);
  });
  const stats = { files:files.length, unmatched:0, rejected:0, unavailable:0 };
  const events = new Map();
  for (const {name, text} of files) {
    let matched = false;
    let invalid = 0;
    for (const agent of ['codex','claude','gemini']) {
      const {rows,context,rejected} = reader(agent,text,name);
      invalid = Math.max(invalid,rejected);
      if (!rows.length) continue;
      matched = true;
      if (context && (!stats.context || context.time > stats.context.time)) stats.context = context;
      for (const row of rows) {
        const key = [row.provider,row.key,agent === 'codex' ? row.time : ''].join('/');
        events.set(key,mergeObservation(events.get(key),row));
      }
      stats.rejected += rejected;
      break;
    }
    if (!matched) {
      stats.unmatched++;
      stats.rejected += invalid;
    }
  }
  const previous = new Map();
  const rows = [];
  let totalTokens = 0;
  for (const event of [...events.values()].sort((a,b) => a.time - b.time)) {
    const {key,total,...row} = event;
    if (row.provider === 'Codex') {
      const last = previous.get(key);
      previous.set(key,event);
      if (last) {
        row.input -= last.input;
        row.output -= last.output;
        row.cached = last.cached == null || row.cached == null ? undefined : row.cached - last.cached;
      }
    }
    if (row.input < 0 || row.output < 0) { stats.rejected++; continue; }
    if (!row.input && !row.output) continue;
    if (row.cached < 0 || row.cached > row.input) row.cached = undefined;
    totalTokens += row.input + row.output;
    if (!Number.isSafeInteger(totalTokens)) throw new RangeError();
    rows.push(row);
  }
  return { rows:rows.reverse(), stats, updated:now, budget:0 };
}

if (typeof module !== 'undefined') {
  module.exports = fileSnapshot;
  module.exports.mergeObservation = mergeObservation;
}
