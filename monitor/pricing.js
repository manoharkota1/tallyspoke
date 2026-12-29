'use strict';

// Standard text rates in USD per million tokens, reviewed 2026-12-29.
// Order: fresh input, cache read, output, 5-minute write, 1-hour write.
const rates = {
  Codex: {
    'gpt-5.3-codex': [1.75, 0.175, 14],
    'gpt-5.4': [2.5, 0.25, 15],
    'gpt-5.4-mini': [0.75, 0.075, 4.5],
    'gpt-5.5': [5, 0.5, 30]
  },
  'Claude Code': {
    'claude-sonnet-4-6': [3, 0.3, 15, 3.75, 6],
    'claude-sonnet-4-5': [3, 0.3, 15, 3.75, 6],
    'claude-opus-4-6': [5, 0.5, 25, 6.25, 10],
    'claude-haiku-4-5': [1, 0.1, 5, 1.25, 2]
  },
  'Gemini CLI': {
    'gemini-3-flash-preview': [0.5, 0.05, 3],
    'gemini-2.5-flash-lite': [0.1, 0.01, 0.4]
  }
};

function knownModel(provider, name) {
  if (typeof name !== 'string' || !Object.hasOwn(rates, provider)) return null;
  const id = name.replace(/-(?:20\d{6}|20\d\d-\d\d-\d\d)$/, '');
  return Object.hasOwn(rates[provider], id) ? id : null;
}

// Keep nano-USD integers until display so sub-cent events add up correctly.
function estimate(row) {
  const id = knownModel(row.provider, row.model);
  if (!id) return null;
  const [fresh, hit, generated, short, long] = rates[row.provider][id].map(n => Math.round(n * 1000));
  const { input, output, cached, write5 = 0, write60 = 0 } = row;
  if (![input, output, cached, write5, write60].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  const plain = input - cached - write5 - write60;
  if (plain < 0 || (!short && (write5 || write60))) return null;
  const cost = plain * fresh + cached * hit + output * generated +
    write5 * (short || 0) + write60 * (long || 0);
  const saved = input * fresh + output * generated - cost;
  return Number.isSafeInteger(cost) && Number.isSafeInteger(saved) ? { cost, saved } : null;
}

function spending(rows) {
  let cost = 0, saved = 0, excluded = 0, priced = 0;
  for (const row of rows) {
    const value = estimate(row);
    if (!value) {
      excluded += row.input + row.output;
      continue;
    }
    cost += value.cost;
    saved += value.saved;
    priced += row.input + row.output;
  }
  return { cost, saved, excluded, priced };
}

function monthBudget(rows, now, dollars) {
  const today = new Date(now).toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const current = spending(rows.filter(row => row.day.startsWith(month) && row.day <= today));
  const limit = Math.round(dollars * 1e9);
  const ratio = limit > 0 ? current.cost / limit : 0;
  const level = ratio >= 1 ? 'reached' : ratio >= 0.8 ? 'warning' : 'normal';
  return { ...current, ratio, level, month };
}

if (typeof module !== 'undefined') module.exports = { estimate, spending, monthBudget, knownModel };
