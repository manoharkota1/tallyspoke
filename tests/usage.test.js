const test = require('node:test');
const assert = require('node:assert/strict');
const { parseUsage } = require('../usage');
const turn = usage => JSON.stringify({ type: 'turn.completed', usage });
const base = { input_tokens: 100, output_tokens: 20 };

test('cache and reasoning subsets do not inflate totals', () => {
  const report = parseUsage(turn({ ...base, cached_input_tokens: 80, reasoning_output_tokens: 7 }));
  assert.equal(report.total, 120);
  assert.equal(report.turns[0].cached, 80);
});

test('missing cache is unknown, not a reported zero', () => {
  assert.equal(parseUsage(turn(base)).turns[0].cached, undefined);
});

test('counts failed turns and recovers after truncated records', () => {
  const source = [turn(base), '{"type":"turn.failed"}', '{', '', turn(base)].join('\r\n');
  const { total, skipped, failed } = parseUsage(source);
  assert.deepEqual([total, skipped, failed], [240, 1, 1]);
});

test('rejects invalid counters and malformed events', () => {
  const lines = [-1, 0.1, '3', null, 101].map(cached_input_tokens => turn({ ...base, cached_input_tokens }));
  lines.push(turn({}), 'null', turn({ ...base, output_tokens: -1 }));
  assert.equal(parseUsage(lines.join('\n')).skipped, lines.length);
});

test('does not retain prompt or tool content', () => {
  const source = '{"type":"item.completed","text":"secret"}\n' + turn({ ...base, text: 'secret' });
  assert.doesNotMatch(JSON.stringify(parseUsage(source)), /secret/);
});

test('rejects unsafe sums', () => {
  assert.throws(() => parseUsage(turn({ ...base, input_tokens: Number.MAX_SAFE_INTEGER })), RangeError);
});

test('Codex CLI 0.121.0 and 0.162.1 public captures (see ROADMAP.md)', () => {
  const first = turn({ input_tokens: 32161, cached_input_tokens: 1920, output_tokens: 47 });
  const second = turn({ input_tokens: 19610, cached_input_tokens: 12288,
    cache_write_input_tokens: 0, output_tokens: 5, reasoning_output_tokens: 0 });
  const report = parseUsage(first + '\n' + second);
  assert.deepEqual(report.turns.map(t => t.total), [32208, 19615]);
  assert.equal(report.total, 51823);
  assert.equal(report.skipped, 0);
});
