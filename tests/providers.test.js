const test = require('node:test');
const assert = require('node:assert/strict');
const { parseUsage, parseBatch } = require('../usage');

const claude = JSON.stringify({
  type: 'result', subtype: 'success', is_error: false, result: 'private',
  usage: { input_tokens: 10, cache_creation_input_tokens: 50,
    cache_read_input_tokens: 100, output_tokens: 9 }
}, null, 2);
const tokens = { input: 15, prompt: 25, cached: 10, candidates: 6, thoughts: 7, tool: 2, total: 40 };
const gemini = models => JSON.stringify({ response: 'private', stats: { models } });
const codex = '{"type":"turn.completed","usage":{"input_tokens":4,"output_tokens":3}}';

test('Claude counts reads and creation once, ignoring intermediate messages', () => {
  const stream = '{"type":"assistant","message":{"usage":{"input_tokens":50}}}\n'
    + JSON.stringify(JSON.parse(claude));
  assert.deepEqual(parseUsage(stream).turns, [
    { provider: 'Claude Code', input: 160, output: 9, cached: 100, total: 169 }
  ]);
});

test('Gemini adds models, tools and thinking without recounting cache or input', () => {
  const source = gemini({ first: { tokens }, second: { tokens } });
  assert.deepEqual(parseUsage(source).turns, [
    { provider: 'Gemini CLI', input: 54, output: 26, cached: 20, total: 80 }
  ]);
});

test('unknown model cache makes combined cache unknown', () => {
  const source = gemini({ a: { tokens }, b: { tokens: { ...tokens, cached: undefined } } });
  assert.equal(parseUsage(source).turns[0].cached, undefined);
});

test('rejects partial Gemini totals and malformed Claude counters', () => {
  for (const patch of [{ cached: 26 }, { total: 41 }, { prompt: null }, { thoughts: -1 }]) {
    const report = parseUsage(gemini({ a: { tokens }, b: { tokens: { ...tokens, ...patch } } }));
    assert.equal(report.skipped, 1);
    assert.equal(report.total, 0);
  }
  assert.equal(parseUsage(claude.replace('100', '-1')).skipped, 1);
});

test('mixed imports ignore repeated files, report errors and retain no text', () => {
  const report = parseBatch([claude, codex, gemini({ a: { tokens } }), claude + '\n',
    '{"type":"result","is_error":true}', '{']);
  assert.equal(report.total, 216);
  assert.equal(report.turns.length, 3);
  assert.equal(report.duplicates, 1);
  assert.equal(report.failed, 1);
  assert.equal(report.skipped, 1);
  assert.equal(report.empty, 2);
  assert.doesNotMatch(JSON.stringify(report), /private/);
});

const { readFileSync } = require('node:fs');
const example = name => readFileSync(require.resolve('../examples/' + name), 'utf8');

test('published usage counters reconcile across three providers', () => {
  const batch = parseBatch(['codex.jsonl', 'claude.json', 'gemini.json'].map(example));
  assert.deepEqual(batch.turns.map(row => row.total), [19615, 33879, 146538]);
  assert.equal(batch.total, 200032);
  assert.equal(batch.skipped, 0);
});

test('Claude max-turn failure takes precedence over is_error false', () => {
  const failed = example('claude.json').replace('success', 'error_max_turns');
  assert.equal(parseUsage(failed).failed, 1);
  assert.equal(parseUsage(failed).total, 0);
});

test('Gemini startup notice followed by a formatted report', () => {
  const result = parseUsage('Loaded cached credentials.\n' + example('gemini.json'));
  assert.equal(result.total, 146538);
  assert.equal(result.skipped, 0);
});

test('Gemini prompt already includes the cached count', () => {
  const result = parseUsage(gemini({ model: { tokens: {
    input: 1261, prompt: 7460, candidates: 1, total: 7603, cached: 6199, thoughts: 142, tool: 0
  } } }));
  assert.equal(result.total, 7603);
});
