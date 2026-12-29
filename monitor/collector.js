'use strict';

const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const { join, basename } = require('node:path');
const { readSession } = require('./sessions');

const patterns = {
  codex: /^rollout-.*\.jsonl$/,
  claude: /\.jsonl$/,
  gemini: /^session-.*\.jsonl?$/
};

function collector(db, roots) {
  let previous = new Map();
  return async function scan() {
    const current = new Map();
    const stats = { files: 0, rejected: 0, unavailable: 0, unmatched: 0 };
    async function walk(agent, path) {
      let entries;
      try {
        if (!(await fs.lstat(path)).isDirectory()) throw new Error('Invalid directory');
        entries = await fs.readdir(path, { withFileTypes: true });
      } catch {
        stats.unavailable++;
        return;
      }
      for (const entry of entries) {
        const file = join(path, entry.name);
        if (entry.isDirectory()) {
          await walk(agent, file);
          continue;
        }
        if (!entry.isFile() || !patterns[agent].test(entry.name)) continue;
        if (agent === 'gemini' && basename(path) !== 'chats') continue;
        const key = agent + ':' + file;
        if (current.has(key)) continue;
        let result;
        try {
          const info = await fs.lstat(file, { bigint: true });
          if (!info.isFile() || info.size > 128n * 1024n ** 2n) throw new Error('Invalid file');
          const version = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join('/');
          result = previous.get(key);
          if (result?.version !== version) {
            const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
            let source;
            try {
              const opened = await handle.stat({bigint:true});
              if (!opened.isFile() || opened.dev !== info.dev || opened.ino !== info.ino ||
                  opened.size !== info.size || opened.mtimeNs !== info.mtimeNs) {
                throw new Error('File changed during scan');
              }
              source = await handle.readFile('utf8');
            } finally { await handle.close(); }
            const { rows, rejected, context } = readSession(agent, source, entry.name);
            db.save(rows);
            result = { version, rejected, context, matched: rows.length > 0 };
          }
        } catch {
          stats.unavailable++;
          continue;
        }
        if (result.context && (!stats.context || result.context.time > stats.context.time)) {
          stats.context = result.context;
        }
        current.set(key, result);
        stats.files++;
        stats.rejected += result.rejected;
        if (!result.matched) stats.unmatched++;
      }
    }
    for (const [agent, path] of roots) await walk(agent, path);
    previous = current;
    return stats;
  };
}

module.exports = { collector };
