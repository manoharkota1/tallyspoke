'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { execFileSync } = require('node:child_process');
const { history } = require('../monitor/history');
const { readSession, directoryId } = require('../monitor/sessions');
const sessionParser = require('../monitor/parser');
const fileSnapshot = require('../monitor/files');
const { projectOf, breakdown, spendReview, shareCard } = require('../monitor/analytics');
const { spending, knownModel } = require('../monitor/pricing');

const timestamp = '2026-12-21T10:00:00Z';
const cwd = '/private/customer-one/web';
const text = (...events) => events.map(e => JSON.stringify(e)).join('\n');
const message = (id,path) => ({type:'assistant',sessionId:id,cwd:path,timestamp,
  message:{id,model:'claude-sonnet-4-6',usage:{input_tokens:10,cache_read_input_tokens:5,output_tokens:2}}});
const count = (n,stamp) => ({type:'event_msg',timestamp:stamp,payload:{type:'token_count',info:{
  total_token_usage:{input_tokens:n,output_tokens:2,cached_input_tokens:1}}}});
const parse = identifier => sessionParser({identifier,knownModel,...require('../usage')});

test('directory matching across agents avoids basename collisions and ignores relative paths', () => {
  const id = directoryId(cwd);
  const [row] = readSession('claude',text(message('1',cwd+'/'))).rows;
  assert.equal(row.project,id);
  assert.equal(directoryId('D:\\Dev\\app'),directoryId('D:/Dev/app/'));
  assert.notEqual(directoryId('/private/customer-two/web'),id);
  assert.equal(directoryId('../web'),null);
  const local = execFileSync(process.execPath,['bin/tallyspoke.js','project-id'],{encoding:'utf8'});
  assert.equal(local.trim(),directoryId(process.cwd()));
  assert.match(id,/^[a-f0-9]{12}$/);
});

test('project changes split cumulative usage after deduplication and preserve the global total', () => {
  const log = text({type:'session_meta',payload:{id:'a',cwd}},count(20,timestamp),
    {type:'turn_context',payload:{cwd:'/another'}},count(32,'2026-12-21T11:00:00Z'));
  const files = [{name:'a',text:log},{name:'b',text:text(message('m',cwd))}];
  const {rows} = fileSnapshot([...files,...files],parse);
  const projects = breakdown({current:rows,previous:[]},'project',spending,'tokens');
  assert.deepEqual(projects.map(p=>p.tokens),[39,12]);
  assert.equal(projects[0].sessions,2);
  assert.doesNotMatch(JSON.stringify(rows),/private|customer|another/);
  const db = history(':memory:');
  try {
    db.save(readSession('codex',log).rows);
    db.save(readSession('claude',files[1].text).rows);
    const live = breakdown({current:db.activity(),previous:[]},'project',spending,'tokens');
    assert.equal(live[0].name,directoryId(cwd));
    assert.deepEqual(live.map(p=>p.tokens),[39,12]);
  } finally { db.close(); }
});

test('project hashes are opaque and do not carry over to different sessions', () => {
  const event = {id:'a',timestamp,type:'gemini',tokens:{input:5,output:1,total:6}};
  const {rows} = readSession('gemini',JSON.stringify({projectHash:'private-origin',messages:[event]}));
  assert.ok(rows[0].project);
  assert.doesNotMatch(JSON.stringify(rows),/private-origin/);
  const {rows:other} = readSession('claude',text(message('1',cwd),message('2')));
  assert.equal(projectOf(other[1]),'unassigned');
});

test('old database migrates and a rescan fills project metadata without duplicating counts', t => {
  const root = fs.mkdtempSync('.test-history-');
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file = root+'/history.sqlite';
  const old = new DatabaseSync(file);
  old.exec('CREATE TABLE observations(provider TEXT,key TEXT,bucket TEXT,day TEXT,input INTEGER,output INTEGER,cached INTEGER,model TEXT,write5 INTEGER,write60 INTEGER,stamp INTEGER,sid TEXT,PRIMARY KEY(provider,key,bucket)) STRICT');
  const [row] = readSession('claude',text(message('1',cwd))).rows;
  old.prepare("INSERT INTO observations VALUES ('Claude Code',?,'',?,?,?,?,?,0,0,?,?)")
    .run(row.key,row.day,row.input,row.output,row.cached,row.model,row.time,row.sid);
  old.close();
  const db = history(file);
  try {
    assert.equal(projectOf(db.activity()[0]),'unassigned');
    db.save([row,row]);
    assert.equal(db.activity().length,1);
    assert.equal(db.activity()[0].project,directoryId(cwd));
  } finally { db.close(); }
  assert.ok(!fs.readFileSync(file).includes(cwd));
});

test('model unit costs are weighted, exclude incomplete comparisons and retain signed deltas', () => {
  const row = {provider:'Codex',model:'gpt-5.4',input:100,output:0,cached:0,day:'2026-12-20'};
  const data = {current:[row,{...row,input:300,cached:300}],previous:[row],comparable:true};
  const [model] = breakdown(data,'model',spending);
  assert.equal(model.cacheRate,0.75);
  assert.equal(model.delta,300);
  assert.equal(model.perMillion,812500000);
  assert.equal(spendReview(data,spending).difference,75000);
  data.current.push({...row,cached:null});
  const [incomplete] = breakdown(data,'model',spending);
  assert.equal(incomplete.perMillion,null);
  assert.equal(incomplete.cacheRate,null);
  assert.equal(spendReview(data,spending).difference,null);
});

test('peak day ignores unpriced usage, and sharing excludes project IDs', () => {
  const row = {provider:'Codex',model:'gpt-5.4',input:50,output:4,cached:0,project:'private-id',day:'2026-12-20'};
  const data = {current:[row,{...row,input:9999,model:null,day:'2026-12-21'}],previous:[]};
  assert.equal(spendReview(data,spending).peak.day,row.day);
  assert.equal(spendReview({current:[]},spending).peak,null);
  assert.doesNotMatch(JSON.stringify(shareCard(data,false,{agents:true},'',true)),/private-id/);
});
