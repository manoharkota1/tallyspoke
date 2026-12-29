const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { estimate, spending, monthBudget, knownModel } = require('../monitor/pricing');
const { options } = require('../monitor/start');
const { readSession } = require('../monitor/sessions');
const { history } = require('../monitor/history');

const day = '2026-12-29';
const timestamp = day + 'T12:00:00Z';
const row = { provider: 'Codex', model: 'gpt-5.4', day, input: 1000000, output: 0, cached: 0 };

test('dated model names use exact base IDs, never fuzzy matches', () => {
  assert.equal(knownModel('Codex','gpt-5.4-2026-03-05'), 'gpt-5.4');
  assert.equal(knownModel('Claude Code','claude-haiku-4-5-20251001'), 'claude-haiku-4-5');
  for (const model of ['gpt-5.4-pro', 'constructor', 'secret', null]) {
    assert.equal(estimate({ ...row, model }), null);
  }
  assert.equal(estimate({ ...row, provider: 'Gemini CLI' }), null);
});

test('price cache hits once, retaining fractional cents', () => {
  assert.deepEqual(estimate({ ...row, input: 2, cached: 1, output: 1 }), { cost: 17750, saved: 2250 });
  assert.equal(estimate({ ...row, provider: 'Gemini CLI', model: 'gemini-3-flash-preview',
    input: 200, cached: 100, output: 10 }).cost, 85000);
});

test('Claude mixed cache lifetimes are preserved in SQLite and billed separately', () => {
  const usage = { input_tokens: 4, output_tokens: 1, cache_creation_input_tokens: 5,
    cache_read_input_tokens: 1, cache_creation: { ephemeral_1h_input_tokens: 3, ephemeral_5m_input_tokens: 2 } };
  const source = JSON.stringify({ type: 'assistant', timestamp,
    message: { id: 'a', model: 'claude-sonnet-4-6', usage } });
  const db = history(':memory:');
  db.save(readSession('claude', source).rows);
  const [result] = db.daily();
  assert.deepEqual(estimate(result), { cost: 52800, saved: -7800 });
  db.close();
});

test('coverage excludes missing metadata and impossible cached counts', () => {
  const stats = spending([row, { ...row, cached: null }, { ...row, cached: 1000001 }]);
  assert.deepEqual(stats, { priced: 1000000, excluded: 2000000, saved: 0, cost: 2500000000 });
});

test('monthly limits use UTC, exclude future days and handle boundary values', () => {
  const period = [row, { ...row, day: '2026-11-30' }, { ...row, day: '2026-12-30' }];
  const now = Date.parse(timestamp);
  assert.equal(monthBudget(period, now, 2.50).level, 'reached');
  assert.equal(monthBudget([{ ...row, input: 800000 }], now, 2.50).level, 'warning');
  assert.equal(monthBudget([{ ...row, input: 799999 }], now, 2.50).level, 'normal');
  assert.equal(monthBudget(period, now, 0).ratio, 0);
  assert.equal(monthBudget(period, now, 2.50).cost, 2500000000);
  assert.equal(monthBudget(period, Date.parse('2027-01-01'), 2.50).cost, 0);
});

test('rejects invalid terminal budget amounts', () => {
  for (const amount of ['-1','0','Infinity','1.111','9999999']) {
    assert.throws(() => options(['--budget', amount]));
  }
  assert.equal(options(['--budget','17.99']).budget, 17.99);
});

test('mixed model Codex sessions retain token counts without a misleading price', () => {
  const context = model => ({ type: 'turn_context', payload: { model } });
  const usage = input_tokens => ({ timestamp, type: 'event_msg', payload: {
    type: 'token_count', info: { total_token_usage: { input_tokens, cached_input_tokens: 0, output_tokens: 1 } }
  } });
  const lines = [{ type: 'session_meta', payload: { id: 'test' } }, context('gpt-5.4'), usage(2)];
  const parse = () => readSession('codex', lines.map(e => JSON.stringify(e)).join('\n')).rows;
  assert.equal(parse()[0].model, 'gpt-5.4');
  lines.push(context('gpt-5.5'), usage(4));
  assert.deepEqual(parse().map(estimate), [null,null]);
});

test('Stage 4 migration preserves totals and rescanning restores model information', t => {
  const dir = mkdtempSync(join(process.cwd(), '.test-history-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'old.sqlite');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE observations(provider TEXT,key TEXT,bucket TEXT,day TEXT,input INTEGER,
    output INTEGER,cached INTEGER, PRIMARY KEY(provider,key,bucket)) STRICT;
    INSERT INTO observations VALUES ('Codex','a','2026-12-29','2026-12-29',1000000,0,0);`);
  old.close();
  const db = history(file);
  assert.equal(spending(db.daily()).excluded, 1000000);
  db.save([{ ...row, key: 'a' }]);
  assert.equal(spending(db.daily()).priced, 1000000);
  db.close();
});
