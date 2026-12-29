'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { demoHistory } = require('../checks/demo');
const { period } = require('../monitor/analytics');
const { spending } = require('../monitor/pricing');

test('demo weekly totals agree with the illustration across a UTC year boundary', () => {
  const now = Date.UTC(2027, 0, 1);
  const { rows } = demoHistory(now);
  assert.equal(rows.length, 84);
  const week = period(rows,now,'7').current;
  const picture = readFileSync(require.resolve('../docs/assets/overview.svg'),'utf8');
  const amounts = ['Codex','Claude Code','Gemini CLI'].map(agent =>
    week.filter(row => row.provider === agent).reduce((sum,row) => sum + row.input + row.output,0));
  assert.deepEqual(amounts,[422400,267960,147840]);
  const { priced, cost, excluded } = spending(week);
  assert.equal(excluded,0);
  for (const value of [...amounts, priced]) assert.ok(picture.includes(value.toLocaleString('en-US')));
  assert.ok(picture.includes('$'+(cost/1e9).toFixed(2)));
});

test('only the demo build embeds generated data and labels its exports', () => {
  for (const demo of [false,true]) {
    const page = execFileSync(process.execPath,[require.resolve('../checks/dashboard.js'),...(demo ? ['--demo'] : [])],{encoding:'utf8'});
    assert.equal(page.includes('demoHistory('),demo);
    assert.equal(page.includes('INTERACTIVE DEMO'),demo);
    assert.equal(page.includes('DEMO DATA'),demo);
    assert.equal(page.includes("portable?'demo':'local'"),demo);
    assert.equal(page.includes('id="transcripts"'),!demo);
    assert.ok(page.includes("connect-src 'none'"));
    const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length);
    for (const [,source] of scripts) {
      const hash = createHash('sha256').update(source).digest('base64');
      assert.ok(page.includes("'sha256-"+hash+"'"));
    }
  }
});
