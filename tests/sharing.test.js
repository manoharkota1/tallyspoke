'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { shareCard, period } = require('../monitor/analytics');
const now = Date.parse('2026-12-29T10:05:00Z');
const data = period([{provider:'Codex', model:'private-model', sid:'private-id',
  day:'2026-12-29', time:now, input:80, output:25, cached:30, path:'private-path'}], now, '7');
const all = {dates:true, cost:true, agents:true};

test('share defaults exclude dates, provider, cost and private metadata', () => {
  const card = shareCard(data,false,{},'$1.23',true);
  assert.doesNotMatch(JSON.stringify(card), /private|Codex|2026|UTC|\$|USD/);
  assert.equal(card.headline,'105 tokens');
  assert.deepEqual(card.bars.map(bar => bar.value),[80,25]);
});

test('full card includes only opted-in fields and warns on partial pricing', () => {
  const card = shareCard(data,true,all,'$1.23',true);
  assert.match(card.text,/FILE IMPORT.*2026-12-23.*2026-12-29.*\$1.23 partial estimate.*Codex 105/);
  assert.doesNotMatch(JSON.stringify(card), /private/);
  assert.match(card.footer,/Unpriced/);
});

test('unpriced observations and empty reports never claim zero cost', () => {
  const card = shareCard(data,false,{cost:true},'',true);
  assert.match(card.text,/Cost unavailable/);
  assert.doesNotMatch(card.text,/Codex|UTC|\$/);
  assert.equal(shareCard(period([],now,'7'),false,all,'',false).footer,'No recorded usage');
});

test('rolling date disclosure includes time without a raw event timestamp', () => {
  const card = shareCard(period(data.current,now,'24h'),false,{dates:true},'$1',false);
  assert.equal(card.caption,'2026-12-28 10:05 – 2026-12-29 10:05 UTC');
  assert.doesNotMatch(card.text,/Codex|\$/);
});
