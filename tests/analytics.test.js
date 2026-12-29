const test = require('node:test');
const assert = require('node:assert/strict');
const { period, summaries, monthProjection, sessions, DAY } = require('../monitor/analytics');
const { readSession } = require('../monitor/sessions');
const { history } = require('../monitor/history');
const { monthBudget } = require('../monitor/pricing');
const now = Date.parse('2026-12-29T12:00:00Z');
const example = time => ({ time, day: new Date(time).toISOString().slice(0,10),
  provider:'Codex',sid:'session',model:'gpt-5.4',input:100,output:20,cached:30 });

test('rolling 24 hours excludes untimed history and the opening boundary', () => {
  const rows = [now, now-DAY+1, now-DAY, now+1].map(example);
  rows.push({...example(now),time:null});
  const data = period(rows,now,'24h');
  assert.equal(data.undated,true);
  assert.equal(data.series.length,24);
  assert.equal(data.series[0].rows.length,1);
  assert.equal(data.series.at(-1).rows.length,1);
  assert.deepEqual(summaries(data.current),[240,200,40,2]);
});

test('custom range includes its last day, zero-fills gaps and rejects reversed dates',()=>{
  const rows=[example(now),example(now-2*DAY),example(now-5*DAY)];
  const data=period(rows,now,'custom','2026-12-27','2026-12-29');
  assert.deepEqual(data.series.map(b=>b.rows.length),[1,0,1]);
  assert.equal(data.comparable,true);
  assert.throws(()=>period(rows,now,'custom','2026-12-29','2026-12-25'));
  assert.equal(period(rows,now,'7').comparable,false);
});

test('the UTC month projection respects leap years and waits for one day',()=>{
  assert.equal(monthProjection(Date.parse('2024-02-01T21:00:00Z'),50),null);
  assert.equal(monthProjection(Date.parse('2024-02-11T00:00:00Z'),100),290);
  const rows=[example(now),example(now-10*DAY)];
  assert.equal(period(rows,now,'7').current.length,1);
  assert.equal(monthBudget(rows,now,10).cost,2*monthBudget([rows[0]],now,10).cost);
});

test('session identifiers are hashed and independent of multiple messages',()=>{
  const db=history(':memory:');
  const source=['one','two'].map(id=>JSON.stringify({type:'assistant',timestamp:new Date(now).toISOString(),
    sessionId:'sensitive-source',message:{id,usage:{input_tokens:4,output_tokens:3}}})).join('\n');
  const rows=readSession('claude',source).rows;
  db.save(rows);db.save(rows);
  const output=db.activity();
  assert.equal(sessions(output).size,1);
  assert.equal(summaries(output)[0],14);
  assert.doesNotMatch(JSON.stringify(output),/sensitive-source/);
  db.close();
});

test('rescanning Codex replaces a legacy daily high-water mark without duplicates',()=>{
  const db=history(':memory:');
  const saved={...example(now),key:'k',time:null};
  db.save([saved]);
  const a={...saved,input:50,output:10,cached:15,time:now-3600000};
  const b={...saved,time:now};
  db.save([a,b]);db.save([a,b]);
  assert.deepEqual(db.activity().map(r=>r.input),[50,50]);
  assert.equal(db.daily()[0].input,100);
  db.close();
});
