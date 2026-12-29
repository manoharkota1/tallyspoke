'use strict';

// Reproduce a full read followed by unchanged dashboard polls. No user files.
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { once } = require('node:events');
const { history } = require('../monitor/history');
const { dashboard } = require('../monitor/server');
const { period, summaries } = require('../monitor/analytics');

async function measure(count) {
  assert.ok(Number.isInteger(count) && count >= 1 && count <= 250000);
  const db = history(':memory:');
  const updated = Date.UTC(2026,11,29,12);
  let latest;
  const { server, url } = dashboard(() => latest);
  const stats = {files:1,unmatched:0,rejected:0,unavailable:0};
  function refresh() {
    latest = { budget:0, updated, stats, ...db.snapshot() };
  }
  const results = { observations:count };
  try {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    let start = performance.now();
    for (let offset=0; offset<count; offset+=1000) {
      const batch = Array.from({length:Math.min(count-offset,1000)},(_,i) => {
        const n = offset+i;
        const time = updated - n*60000;
        return {provider:'Claude Code',key:String(n),sid:String(n%500),time,
          project:String(n%25),day:new Date(time).toISOString().slice(0,10),
          model:'claude-sonnet-4-6',input:100,cached:60,output:20};
      });
      db.save(batch);
    }
    results.insertMs = Math.round(performance.now()-start);
    start = performance.now();
    refresh();
    const first = await (await fetch(url()+'daily')).text();
    const full = JSON.parse(first);
    results.fullReadMs = Math.round(performance.now()-start);
    results.fullBytes = Buffer.byteLength(first);
    assert.equal(full.rows.length,count);
    assert.equal(summaries(period(full.rows,updated,'0').current)[0],120*count);
    const times = [];
    for (let i=0;i<5;i++) {
      start = performance.now();
      refresh();
      const body = await (await fetch(url()+'daily',{
        headers:{'X-Tallyspoke-Revision':String(full.revision ?? '')}
      })).text();
      const poll = JSON.parse(body);
      times.push(performance.now()-start);
      assert.equal(poll.updated,updated);
      assert.equal(poll.revision,full.revision);
      assert.ok(!('rows' in poll));
      assert.equal(latest.rows.length,count);
      results.idleBytes = Buffer.byteLength(body);
    }
    results.idleMedianMs = Number(times.sort((a,b)=>a-b)[2].toFixed(2));
    console.log(JSON.stringify(results));
  } finally {
    server.close();
    db.close();
  }
}
measure(Number(process.argv[2] || 50000)).catch(error => { console.error(error); process.exitCode=1; });
