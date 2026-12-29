const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { history } = require('../monitor/history');
const { collector } = require('../monitor/collector');
const { readSession } = require('../monitor/sessions');
const { dashboard } = require('../monitor/server');
const { options } = require('../monitor/start');
const { once } = require('node:events');

const timestamp = '2026-12-26T14:00:00Z';
const meta = JSON.stringify({ type: 'session_meta', payload: { id: 'secret-session' } });
const event = (input, output, day = timestamp) => JSON.stringify({
  type: 'event_msg', timestamp: day, payload: { type: 'token_count', info: {
    total_token_usage: { input_tokens: input, output_tokens: output, cached_input_tokens: 2 }
  } }
});
const assistant = output => JSON.stringify({
  timestamp, type: 'assistant', requestId: 'secret-request', message: {
    id: 'secret-message', content: 'sensitive content', usage: {
      input_tokens: 3, cache_read_input_tokens: 7, cache_creation_input_tokens: 1, output_tokens: output
    }
  }
});
const message = { type: 'gemini', id: 'secret-id', timestamp,
  tokens: { input: 15, output: 5, cached: 4, thoughts: 3, tool: 1, total: 24 } };

function temp(t) {
  const root = fs.mkdtempSync(path.join(process.cwd(), '.test-history-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('only requested roots are scanned', () => {
  assert.deepEqual(options([]).roots, []);
  assert.throws(() => options(['--codex']));
  assert.throws(() => options(['--other', '.']));
  assert.equal(options(['--claude', '.']).roots[0][0], 'claude');
});

test('daily Codex deltas survive appends, partial writes, rotation, deletion and restart', async t => {
  const root = temp(t);
  const filename = path.join(root, 'usage.sqlite');
  let db = history(filename);
  const file = path.join(root, 'rollout-test.jsonl');
  const roots = [['codex', root]];
  let scan = collector(db, roots);
  fs.writeFileSync(file, [meta, event(5, 3), event(12, 4), event(12, 4)].join('\n'));
  await scan();
  await scan();
  assert.equal(db.daily()[0].input, 12);
  const update = event(20, 10, '2026-12-27T09:00:00Z');
  fs.appendFileSync(file, '\n' + update.slice(0, 20));
  assert.equal((await scan()).rejected, 1);
  fs.appendFileSync(file, update.slice(20));
  assert.equal((await scan()).rejected, 0);
  assert.deepEqual(db.daily().map(r => [r.input, r.output, r.cached]), [[8, 6, 0], [12, 4, 2]]);
  db.close();
  db = history(filename);
  scan = collector(db, roots);
  fs.renameSync(file, path.join(root, 'rollout-rotated.jsonl'));
  fs.writeFileSync(file, meta + '\n' + update);
  await scan();
  assert.equal(db.daily()[0].input, 8);
  fs.unlinkSync(file);
  fs.unlinkSync(path.join(root, 'rollout-rotated.jsonl'));
  assert.equal((await scan()).files, 0);
  assert.equal(db.daily().length, 2);
  db.close();
  assert.ok(!fs.readFileSync(filename).includes('secret-session'));
});

test('stream updates and duplicate messages count once without recording content', t => {
  const filename = path.join(temp(t), 'usage.sqlite');
  const db = history(filename);
  db.save(readSession('claude', [assistant(1), assistant(12), assistant(2)].join('\n')).rows);
  assert.equal(db.daily()[0].output, 12);
  assert.equal(db.daily()[0].input, 11);
  db.close();
  assert.doesNotMatch(fs.readFileSync(filename, 'utf8'), /secret-|sensitive content/);
});

test('Gemini JSON and JSONL deduplicate, and corrupt totals are rejected', () => {
  const db = history(':memory:');
  db.save(readSession('gemini', JSON.stringify({ messages: [message] })).rows);
  db.save(readSession('gemini', JSON.stringify(message)).rows);
  assert.deepEqual(db.daily().map(r => [r.input, r.output]), [[16, 8]]);
  assert.equal(readSession('gemini', JSON.stringify({ ...message, tokens: {} })).rejected, 1);
  db.close();
});

test('discovery ignores symlinks and unrelated files and flags missing directories', async t => {
  const root = temp(t);
  const folder = path.join(root, 'chats');
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, 'session-test.jsonl'), JSON.stringify(message));
  fs.writeFileSync(path.join(folder, 'other.json'), '{}');
  fs.symlinkSync(folder, path.join(root, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
  const db = history(':memory:');
  const scan = collector(db, [['gemini',root], ['codex',path.join(root, 'missing')]]);
  const stats = await scan();
  assert.equal(stats.files, 1);
  assert.equal(stats.unavailable, 1);
  assert.equal(db.daily()[0].output, 8);
  db.close();
});

test('local dashboard only serves its own assets and aggregates', async t => {
  const { server, url } = dashboard(() => ({ rows: [] }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  assert.equal(server.address().address, '127.0.0.1');
  assert.match(await (await fetch(url())).text(), /Overview · Tallyspoke/);
  assert.deepEqual(await (await fetch(url() + 'daily')).json(), { rows: [] });
  assert.equal((await fetch(url() + 'usage.sqlite')).status, 404);
  assert.equal((await fetch(new URL('/', url()))).status, 403);
  assert.equal((await fetch(url(), { method: 'POST' })).status, 403);
  assert.equal((await fetch(url(), { headers: { Origin: 'https://example.org' } })).status, 403);
});

test('context uses the latest request, independent of cumulative tokens', async t => {
  const root = temp(t);
  const db = history(':memory:');
  t.after(() => db.close());
  const scan = collector(db, [['codex', root]]);
  const sample = (used, limit, time) => {
    const item = JSON.parse(event(500000, 40000, time));
    item.payload.info.last_token_usage = { total_tokens: used };
    item.payload.info.model_context_window = limit;
    return JSON.stringify(item);
  };
  const file = path.join(root, 'rollout-a.jsonl');
  fs.writeFileSync(file, [meta, sample(48000, 128000, timestamp),
    sample(30000, 128000, '2026-12-26T14:15:00Z')].join('\n'));
  const expected = { time: Date.parse('2026-12-26T14:15:00Z'), used: 30000, limit: 128000 };
  assert.deepEqual((await scan()).context, expected);
  assert.deepEqual((await scan()).context, expected);
  fs.unlinkSync(file);
  assert.equal((await scan()).context, undefined);
  assert.equal(db.daily()[0].input, 500000);
  for (const invalid of [sample(1,0,timestamp), sample(-4,128000,timestamp), event(12,4)]) {
    assert.equal(readSession('codex', meta + '\n' + invalid).context, undefined);
  }
});
