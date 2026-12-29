'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { browserCommand } = require('../bin/tallyspoke');

function sandbox(t) {
  const home = fs.mkdtempSync(path.resolve('.test-history-'));
  t.after(() => fs.rmSync(home,{force:true,recursive:true}));
  const invoke = (...args) => spawnSync(process.execPath,[require.resolve('../bin/tallyspoke'),...args],{
    cwd:home,env:{...process.env,HOME:home,USERPROFILE:home},encoding:'utf8',timeout:6000
  });
  return {home,invoke};
}

test('help and version never start a collector or write history', t => {
  const {home,invoke} = sandbox(t);
  assert.match(invoke('--help').stdout,/--no-open/);
  assert.equal(invoke('--version').stdout.trim(),require('../package.json').version);
  assert.ok(!fs.existsSync(path.join(home,'.tallyspoke')));
});

test('no default folders and invalid flags fail with actionable guidance', t => {
  const {invoke} = sandbox(t);
  const result = invoke('--no-open');
  assert.equal(result.status,1);
  assert.match(result.stderr,/No supported session folders/);
  assert.equal(invoke('--budget','-1').status,1);
});

test('verification exposes counts only and never persists imported sessions', t => {
  const {home,invoke} = sandbox(t);
  const file = path.join(home,'secret-file.jsonl');
  fs.writeFileSync(file,JSON.stringify({type:'assistant',timestamp:'2026-01-01T12:00:00Z',
    message:{id:'secret-id',content:'secret-content',usage:{input_tokens:80,output_tokens:12}}}));
  const result = invoke('verify',file,file);
  assert.equal(result.status,0);
  assert.equal(JSON.parse(result.stdout).tokens,92);
  assert.doesNotMatch(result.stdout+result.stderr,/secret/);
  assert.equal(invoke('verify',file+'.missing').status,2);
  assert.ok(!fs.existsSync(path.join(home,'.tallyspoke')));
});

test('platform launch commands pass the loopback URL as a separate argument', () => {
  const url = 'http://127.0.0.1:1234/test/';
  assert.deepEqual(browserCommand(url,'darwin'),['open',[url]]);
  assert.deepEqual(browserCommand(url,'linux'),['xdg-open',[url]]);
  assert.deepEqual(browserCommand(url,'win32'),['rundll32.exe',['url.dll,FileProtocolHandler',url]]);
});

test('verify compares independent totals and fails closed for incomplete sessions', t => {
  const {home,invoke} = sandbox(t);
  const file = path.join(home,'private transcript.jsonl');
  const row = JSON.stringify({type:'assistant',timestamp:'2026-02-01T12:00:00Z',
    message:{id:'private-message',usage:{input_tokens:5,cache_read_input_tokens:7,output_tokens:3}}});
  fs.writeFileSync(file,'\uFEFF'+row+'\r\n');
  function check(expected, status, match, delta) {
    const result = invoke('verify','--expect-tokens',expected,file);
    assert.equal(result.status,status);
    assert.doesNotMatch(result.stdout+result.stderr,/private/);
    const report = JSON.parse(result.stdout);
    assert.equal(report.match,match);
    assert.equal(report.expectedTokens,Number(expected));
    assert.equal(report.tokenDelta,delta);
  }
  check('15',0,true,0);
  check('17',1,false,-2);
  fs.appendFileSync(file,'{');
  check('15',1,false,0);
  fs.writeFileSync(file,'{}');
  check('0',1,false,0);
  assert.equal(invoke('verify','--expect-tokens','1.5',file).status,2);
  assert.equal(invoke('verify','--expect-tokens','9007199254740992',file).status,2);
  assert.ok(!fs.existsSync(path.join(home,'.tallyspoke')));
});

test('doctor explains missing folders without creating a history directory', t => {
  const {home,invoke} = sandbox(t);
  const result = invoke('doctor');
  assert.equal(result.status,1);
  assert.match(result.stdout,/Run a supported coding CLI/);
  assert.ok(!fs.existsSync(path.join(home,'.tallyspoke')));
});

test('doctor checks only selected transcripts and leaves existing storage untouched', t => {
  const {home,invoke} = sandbox(t);
  const folder = path.join(home,'private project');
  const storage = path.join(home,'private history');
  fs.mkdirSync(folder);
  fs.mkdirSync(storage);
  const database = path.join(storage,'usage.sqlite');
  fs.writeFileSync(database,'private sentinel');
  const file = path.join(folder,'private.jsonl');
  const args = ['doctor','--json','--claude',folder,'--data',storage];
  const check = (status) => {
    const result = invoke(...args);
    assert.equal(result.status,status);
    assert.doesNotMatch(result.stdout+result.stderr,/private|\.jsonl/);
    const data = JSON.parse(result.stdout);
    assert.equal(data.ok,status === 0);
    return data.checks.find(c=>c.name === 'Claude Code').message;
  };
  assert.match(check(1),/No matching files/);
  const event = {type:'assistant',timestamp:'2026-12-01T01:00:00Z',
    message:{id:'private-id',content:'private prompt',usage:{input_tokens:7,output_tokens:2}}};
  fs.writeFileSync(file,JSON.stringify(event));
  assert.match(check(0),/1\/1/);
  fs.appendFileSync(file,'\n{');
  assert.match(check(1),/records/);
  assert.equal(fs.readFileSync(database,'utf8'),'private sentinel');
  assert.deepEqual(fs.readdirSync(storage),['usage.sqlite']);
});

test('doctor masks bad arguments and rejects linked history', t => {
  const {home,invoke} = sandbox(t);
  const bad = invoke('doctor','--json','--private-argument','private-value');
  assert.equal(bad.status,2);
  assert.equal(JSON.parse(bad.stdout).ok,false);
  assert.doesNotMatch(bad.stdout+bad.stderr,/private-/);
  const link = path.join(home,'.tallyspoke');
  const other = path.join(home,'private-data');
  fs.mkdirSync(other);
  fs.symlinkSync(other,link,process.platform === 'win32' ? 'junction' : 'dir');
  const result = invoke('doctor','--json');
  assert.equal(result.status,1);
  assert.equal(JSON.parse(result.stdout).checks.find(c=>c.name==='Storage').ok,false);
  assert.deepEqual(fs.readdirSync(other),[]);
});
