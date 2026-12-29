'use strict';

const { mkdirSync, lstatSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { homedir } = require('node:os');
const { history } = require('./history');
const { collector } = require('./collector');
const { dashboard } = require('./server');

function options(args, home = homedir()) {
  const roots = [];
  let budget = 0;
  let dir = join(home, '.tallyspoke');
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--auto') {
      for (const [agent,folder,sub] of [['codex','.codex','sessions'],['claude','.claude','projects'],['gemini','.gemini','tmp']]) {
        const base = join(home,folder);
        const root = join(base,sub);
        if (lstatSync(base,{throwIfNoEntry:false})?.isDirectory() &&
            lstatSync(root,{throwIfNoEntry:false})?.isDirectory()) roots.push([agent,root]);
      }
      continue;
    }
    if (!['--budget','--data','--codex','--claude','--gemini'].includes(flag)) {
      throw new Error('Unknown option. Run tallyspoke --help for supported flags.');
    }
    const path = args[++i];
    if (!path || path.startsWith('--')) throw new Error('Expected a directory after ' + flag);
    if (flag === '--budget') {
      if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(path) || Number(path) <= 0) throw new Error('Expected a positive USD amount up to 999999.99');
      budget = Number(path);
    } else if (flag === '--data') dir = resolve(path);
    else roots.push([flag.slice(2), resolve(path)]);
  }
  const unique = new Map(roots.map(root => [JSON.stringify(root),root]));
  return { roots:[...unique.values()], dir, budget };
}

// Reject redirected storage before SQLite opens or creates any files.
function storageFile(dir) {
  mkdirSync(dir, { recursive:true, mode:0o700 });
  return inspectStorage(dir);
}

function inspectStorage(dir) {
  if (!lstatSync(dir).isDirectory()) throw new Error('Choose a local data directory without a symbolic link.');
  const file = join(dir,'usage.sqlite');
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    const stat = lstatSync(file+suffix,{throwIfNoEntry:false});
    if (stat && (!stat.isFile() || stat.nlink > 1)) throw new Error('Use regular database files without symbolic or hard links.');
  }
  return file;
}

async function start(args, onReady) {
  const { roots, dir, budget } = options(args);
  if (!roots.length) {
    if (args.includes('--auto')) {
      console.error('No supported session folders found. Run a coding CLI first or specify --codex DIR, --claude DIR or --gemini DIR.');
      console.error('For a local setup check, run tallyspoke doctor or npm run doctor from source.');
      process.exitCode = 1;
      return;
    }
    console.log('node monitor/start.js [--auto] [--codex DIR] [--claude DIR] [--gemini DIR] [--data DIR] [--budget USD]');
    console.log('Select at least one transcript directory. No directories scanned.');
    return;
  }
  process.umask(0o077);
  const db = history(storageFile(dir));
  const scan = collector(db, roots);
  let latest;
  let timer;
  let stopping = false;
  async function refresh() {
    timer = undefined;
    const stats = await scan();
    latest = { budget, stats, ...db.snapshot(), updated: Date.now() };
    if (!stopping) timer = setTimeout(() => refresh().catch(fail), 5000);
    else db.close();
  }
  await refresh();
  const { server, url } = dashboard(() => latest);
  server.on('error', fail);
  server.listen(0, '127.0.0.1', () => {
    const address = url();
    console.log('Local dashboard:', address);
    if (onReady) onReady(address);
  });
  function stop() {
    if (stopping) return;
    stopping = true;
    if (timer) {
      clearTimeout(timer);
      db.close();
    }
    server.close();
    // A scan already in flight finishes before the process exits.
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

function fail(error) {
  console.error('Monitor stopped:', error.code || error.message);
  process.exit(1);
}

if (require.main === module) start(process.argv.slice(2)).catch(fail);
module.exports = { options, start, storageFile, inspectStorage };
