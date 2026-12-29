'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { resolve, join } = require('node:path');
const fileSnapshot = require('../monitor/files');
const parser = require('../monitor/parser');
const { options } = require('../monitor/start');
const parse = identifier => parser({identifier,...require('../usage'),...require('../monitor/pricing')});
const timestamp = '2026-12-20T12:00:00Z';
const file = events => ({name:'private.jsonl',text:events.map(event=>JSON.stringify(event)).join('\n')});

test('browser importer removes duplicates and private fields and computes Codex deltas', () => {
  const entry = (time,n) => ({type:'event_msg',timestamp:time,payload:{type:'token_count',info:{
    total_token_usage:{input_tokens:n,output_tokens:10,cached_input_tokens:4},
    last_token_usage:{total_tokens:40},model_context_window:100
  }}});
  const log = file([{type:'session_meta',payload:{id:'private'}},entry(timestamp,20),
    entry('2026-12-21T12:00:00Z',30)]);
  const result = fileSnapshot([log,log],parse);
  assert.deepEqual(result.rows.map(r=>r.input),[10,20]);
  assert.equal(result.stats.context.used,40);
  assert.doesNotMatch(JSON.stringify(result),/private/);
});

test('browser importer recognizes Claude and Gemini, skips unsupported files', () => {
  const result = fileSnapshot([file([{type:'assistant',timestamp,message:{id:'private-message',
    content:'private prompt',usage:{input_tokens:1,output_tokens:2}}}]),
    file([{messages:[{type:'gemini',id:'private-id',timestamp,tokens:{input:3,output:4,total:7}}]}]),
    file([{}])],parse);
  assert.equal(result.stats.unmatched,1);
  assert.deepEqual(result.rows.map(r=>r.provider).sort(),['Claude Code','Gemini CLI']);
  assert.doesNotMatch(JSON.stringify(result),/private/);
});

test('automatic discovery is opt-in and only scans recognized directories', t => {
  const home = fs.mkdtempSync('.test-history-');
  t.after(()=>fs.rmSync(home,{force:true,recursive:true}));
  fs.mkdirSync(home+'/.codex/sessions',{recursive:true});
  fs.mkdirSync(home+'/.gemini');
  fs.symlinkSync(resolve(home,'.codex','sessions'), join(home,'.gemini','tmp'),
    process.platform === 'win32' ? 'junction' : 'dir');
  assert.deepEqual(options([],home).roots,[]);
  const result = options(['--auto','--budget','30'],home);
  assert.equal(result.budget,30);
  assert.deepEqual(result.roots,[['codex',join(home,'.codex','sessions')]]);
});
