'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { history } = require('../monitor/history');
const { readSession } = require('../monitor/sessions');
const fileSnapshot = require('../monitor/files');
const sessionParser = require('../monitor/parser');
const { spending, monthBudget, knownModel } = require('../monitor/pricing');
const parse = identifier => sessionParser({ identifier, knownModel, ...require('../usage') });
const before = '2026-11-30T23:59:59Z';
const after = '2026-12-01T00:00:01Z';
const claude = (timestamp, output) => ({type:'assistant', timestamp, sessionId:'s',
  message:{id:'m', model:'claude-sonnet-4-6', usage:{input_tokens:10, output_tokens:output, cache_read_input_tokens:0}}});
const gemini = (timestamp, output) => ({type:'gemini', timestamp, id:'g', sessionId:'t',
  model:'gemini-3-flash-preview', tokens:{input:5, output, cached:1, total:5+output}});
const meta = {type:'session_meta', payload:{id:'c'}};
const model = {type:'turn_context', payload:{model:'gpt-5.4'}};
const codex = (timestamp, input_tokens, cached_input_tokens) => ({type:'event_msg', timestamp,
  payload:{type:'token_count',info:{total_token_usage:{input_tokens,cached_input_tokens,output_tokens:3}}}});
const file = (agent,...events) => ({agent,name:agent+'.jsonl',text:events.map(e=>JSON.stringify(e)).join('\n')});
function normalized(rows) {
  return rows.map(r=>[r.provider,r.day,r.time,r.input,r.output,r.cached ?? null,r.model]).sort();
}

test('overlapping three-agent sessions reconcile after restart in either file order', t => {
  const root = fs.mkdtempSync('.test-history-');
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const files = [
    file('claude',claude(before,1)),file('claude',claude(after,4)),
    file('gemini',gemini(before,2)),file('gemini',gemini(after,6)),
    file('codex',meta,model,codex(before,8,2)),
    file('codex',meta,model,codex(before,8,2),codex(after,13,3))
  ];
  for (const reverse of [false,true]) {
    const ordered = reverse ? [...files].reverse() : files;
    const path = root+'/'+reverse+'.sqlite';
    const browser = fileSnapshot(ordered,parse).rows;
    for (const part of [ordered,ordered.slice(0,3)]) {
      const db = history(path);
      try {
        for (const f of part) db.save(readSession(f.agent,f.text,f.name).rows);
        const live = db.activity();
        assert.deepEqual(normalized(browser),normalized(live));
        assert.equal(live.length,4);
        assert.equal(live.filter(r=>r.day===before.slice(0,10)).length,3);
        assert.equal(live.reduce((n,r)=>n+r.input+r.output,0),41);
        assert.deepEqual(spending(browser),spending(live));
        assert.equal(monthBudget(live,Date.parse(after),1).cost,10250);
      } finally { db.close(); }
    }
  }
});

test('an impossible cumulative cache delta keeps usage but excludes the price', () => {
  const f = file('codex',meta,model,codex(before,8,6),codex(after,9,3));
  const db = history(':memory:');
  try {
    db.save(readSession(f.agent,f.text).rows);
    assert.deepEqual(normalized(db.activity()),normalized(fileSnapshot([f],parse).rows));
    assert.equal(db.daily()[0].cached,null);
    assert.equal(spending(db.activity()).excluded,1);
  } finally { db.close(); }
});

test('equal totals with known and missing cache data prefer known coverage', () => {
  const missing = file('codex',meta,model,codex(before,8));
  const known = file('codex',meta,model,codex(before,8,2));
  for (const pair of [[missing,known],[known,missing]]) {
    assert.equal(fileSnapshot(pair,parse).rows[0].cached,2);
  }
});

test('local verifier cross-checks 10,000 messages without retaining duplicate counts', t => {
  const { verify } = require('../monitor/verify');
  const dir = fs.mkdtempSync('.test-history-');
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const path = dir+'/private.jsonl';
  const lines = Array.from({length:10000},(_,i)=>JSON.stringify({...gemini(before,6),id:String(i)}));
  fs.writeFileSync(path,lines.join('\n'));
  assert.deepEqual(verify([path,path]),{match:true,records:10000,tokens:110000,
    unpricedTokens:0,rejected:0,unmatched:0});
  fs.writeFileSync(path,'{}');
  assert.equal(verify([path]).unmatched,1);
});
