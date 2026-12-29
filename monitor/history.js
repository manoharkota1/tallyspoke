'use strict';

const { mergeObservation } = require('./files');
const { DatabaseSync } = require('node:sqlite');

function history(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS observations (
      provider TEXT NOT NULL, key TEXT NOT NULL, bucket TEXT NOT NULL,
      day TEXT NOT NULL, input INTEGER NOT NULL, output INTEGER NOT NULL,
      cached INTEGER, PRIMARY KEY (provider, key, bucket)
    ) STRICT;
  `);
  // A Stage 4 database has no model metadata. A rescan fills it in.
  if (!db.prepare('PRAGMA table_info(observations)').all().some(c => c.name === 'model')) {
    db.exec(`
      BEGIN IMMEDIATE;
      ALTER TABLE observations ADD COLUMN model TEXT;
      ALTER TABLE observations ADD COLUMN write5 INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE observations ADD COLUMN write60 INTEGER NOT NULL DEFAULT 0;
      COMMIT;
    `);
  }
  if (!db.prepare('PRAGMA table_info(observations)').all().some(c => c.name === 'stamp')) {
    db.exec(`
      BEGIN IMMEDIATE;
      ALTER TABLE observations ADD COLUMN stamp INTEGER;
      ALTER TABLE observations ADD COLUMN sid TEXT;
      COMMIT;
    `);
  }
  if (!db.prepare('PRAGMA table_info(observations)').all().some(c => c.name === 'project')) {
    db.exec('ALTER TABLE observations ADD COLUMN project TEXT');
  }
  // Old daily high-water marks stay at the end of the day until the
  // original transcript has been rescanned up to that same reading.
  const dropLegacy = db.prepare(`
    DELETE FROM observations WHERE provider='Codex' AND key=? AND bucket=?
      AND stamp IS NULL AND input+output<=?
  `);
  const existing = db.prepare(`
    SELECT day, stamp AS time, input, output, cached, model, write5, write60, sid, project
    FROM observations WHERE provider=? AND key=? AND bucket=?
  `);
  const save = db.prepare(`
    INSERT OR REPLACE INTO observations
      (provider,key,bucket,day,input,output,cached,model,write5,write60,stamp,sid,project)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const deltas = `
    WITH changes AS (
      SELECT provider, day, model, write5, write60, stamp, sid, project,
        input - lag(input,1,0) OVER session AS input_delta,
        output - lag(output,1,0) OVER session AS output_delta,
        cached - lag(cached,1,0) OVER session AS cache_change
      FROM observations
      WINDOW session AS (PARTITION BY provider, key ORDER BY day, stamp IS NULL, stamp)
    ), deltas AS (
      SELECT *, CASE WHEN cache_change BETWEEN 0 AND input_delta THEN cache_change END AS cache_delta
      FROM changes
    )
  `;
  const activity = db.prepare(`${deltas}
    SELECT day, provider, model, write5, write60, project, stamp AS time, substr(sid,1,12) AS sid,
      input_delta AS input, output_delta AS output, cache_delta AS cached
    FROM deltas WHERE input_delta>=0 AND output_delta>=0 AND input_delta+output_delta>0
    ORDER BY day DESC, stamp DESC
  `);
  const daily = db.prepare(`${deltas}
    SELECT day, provider, model, sum(write5) AS write5, sum(write60) AS write60,
      sum(input_delta) AS input, sum(output_delta) AS output,
      CASE WHEN count(cache_delta)=count(*) THEN sum(cache_delta) END AS cached
    FROM deltas WHERE input_delta >= 0 AND output_delta >= 0
    GROUP BY day, provider, model, cache_delta IS NULL HAVING sum(input_delta + output_delta)>0
    ORDER BY day DESC, provider, model
  `);
  // total_changes covers this connection. data_version catches other collectors.
  const changes = db.prepare('SELECT total_changes() AS count');
  const version = db.prepare('PRAGMA data_version');
  let cached;
  function snapshot() {
    const revision = changes.get().count + '-' + version.get().data_version;
    if (revision !== cached?.revision) cached = { revision, rows:activity.all() };
    return cached;
  }

  return {
    snapshot,
    save(rows) {
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const row of rows) {
          const codex = row.provider === 'Codex';
          if (codex && row.time != null) dropLegacy.run(row.key, row.day, row.input + row.output);
          const bucket = codex ? String(row.time ?? row.day) : '';
          const old = existing.get(row.provider, row.key, bucket);
          const next = mergeObservation(old, row);
          if (old && (next === old || (next.time === old.time && next.day === old.day &&
              next.input === old.input && next.output === old.output &&
              (next.cached ?? null) === old.cached && (next.model ?? null) === old.model &&
              (next.write5 ?? 0) === old.write5 && (next.write60 ?? 0) === old.write60 &&
              (next.project ?? null) === old.project && (next.sid ?? old.sid) === old.sid))) continue;
          save.run(row.provider, row.key, bucket, next.day, next.input, next.output,
            next.cached ?? null, next.model ?? null, next.write5 ?? 0, next.write60 ?? 0,
            next.time ?? null, next.sid ?? old?.sid ?? null, next.project ?? null);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    activity: () => activity.all(),
    daily: () => daily.all(),
    close: () => db.close()
  };
}

module.exports = { history };
