'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { once } = require('node:events');
const { join, resolve } = require('node:path');
const { history } = require('../monitor/history');
const { collector } = require('../monitor/collector');
const { dashboard } = require('../monitor/server');
const { options, storageFile } = require('../monitor/start');

function temp(t) {
  const path = fs.mkdtempSync(resolve('.test-history-'));
  t.after(()=>fs.rmSync(path,{recursive:true,force:true}));
  return path;
}
const item = output => ({provider:'Claude Code',key:'m',day:'2026-12-29',input:80,output,
  cached:0,time:Date.UTC(2026,11,29),sid:'session',model:'claude-sonnet-4-6'});

test('idle data reuse detects same-connection, replay and external changes', t => {
  const file = join(temp(t),'history.sqlite');
  const first = history(file);
  const second = history(file);
  try {
    const empty = first.snapshot();
    first.save([item(1)]);
    const latest = first.snapshot();
    assert.notEqual(latest.revision,empty.revision);
    first.save([item(1)]);
    assert.strictEqual(first.snapshot(),latest);
    second.save([item(9)]);
    const external = first.snapshot();
    assert.notEqual(external.revision,latest.revision);
    assert.equal(external.rows[0].output,9);
    assert.equal(latest.rows[0].output,1);
  } finally { first.close(); second.close(); }
});

test('only a matching revision skips rows, preserving status and privacy headers', async t => {
  let state = {revision:'1-1',rows:[item(1)],stats:{files:1},updated:1};
  const {server,url} = dashboard(()=>state);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const poll = revision => fetch(url()+'daily',{headers:{'X-Tallyspoke-Revision':revision}});
  const initial = await fetch(url()+'daily');
  assert.equal(initial.headers.get('cache-control'),'no-store');
  assert.equal(initial.headers.get('cross-origin-resource-policy'),'same-origin');
  assert.equal(initial.headers.get('x-frame-options'),'DENY');
  assert.equal(initial.headers.get('referrer-policy'),'no-referrer');
  assert.deepEqual(await initial.json(),state);
  state = {...state,stats:{files:2,unmatched:1},updated:2};
  assert.deepEqual(await (await poll('1-1')).json(),{revision:'1-1',stats:state.stats,updated:2});
  state = {...state,revision:'2-1',rows:[item(4)]};
  assert.deepEqual(await (await poll('1-1')).json(),state);
  assert.deepEqual(await (await poll('invalid')).json(),state);
  assert.equal((await fetch(url()+'daily',{headers:{Origin:'https://invalid.example','X-Tallyspoke-Revision':'2-1'}})).status,403);
});

test('overlapping roots, spaces and Unicode paths do not duplicate usage or expose paths', async t => {
  const root = temp(t);
  const folder = join(root,'.claude','projects','My app 日本語');
  fs.mkdirSync(folder,{recursive:true});
  const {roots} = options(['--auto','--claude',folder,'--auto'],root);
  assert.equal(roots.length,2);
  const event = {type:'assistant',sessionId:'private-session',cwd:folder,timestamp:'2026-12-29T00:00:00Z',
    message:{id:'private-message',content:'private-content',usage:{input_tokens:80,output_tokens:1}}};
  fs.writeFileSync(join(folder,'usage.jsonl'),JSON.stringify(event));
  const db = history(':memory:');
  try {
    const scan = collector(db,roots);
    assert.equal((await scan()).files,1);
    assert.equal((await scan()).files,1);
    const data = db.snapshot();
    assert.equal(data.rows.length,1);
    assert.doesNotMatch(JSON.stringify(data),/private-|日本語/);
  } finally { db.close(); }
});

test('redirected local storage is rejected before writing any usage', t => {
  const root = temp(t);
  const folder = join(root,'data');
  fs.mkdirSync(folder);
  const link = join(root,'redirect');
  fs.symlinkSync(folder,link,process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(()=>storageFile(link), /symbolic link/);
  const regular = join(root,'original');
  fs.writeFileSync(regular,'preserve');
  fs.linkSync(regular,join(folder,'usage.sqlite'));
  assert.throws(()=>storageFile(folder),/regular/);
  assert.equal(fs.readFileSync(regular,'utf8'),'preserve');
});
