'use strict';

const { accessSync, constants, lstatSync } = require('node:fs');
const { dirname } = require('node:path');
const { collector } = require('./collector');

const providers = { codex:'Codex', claude:'Claude Code', gemini:'Gemini CLI' };

function checkStorage(dir, inspectStorage) {
  // Check the closest existing parent without creating the directory or opening SQLite.
  let parent = dir;
  while (!lstatSync(parent, { throwIfNoEntry:false })) {
    if (parent === dirname(parent)) throw new Error('Missing parent');
    parent = dirname(parent);
  }
  if (!lstatSync(parent).isDirectory()) throw new Error('Invalid directory');
  accessSync(parent, constants.W_OK | constants.X_OK);
  if (parent !== dir) return 'new';
  const file = inspectStorage(dir);
  if (!lstatSync(file, { throwIfNoEntry:false })) return 'new';
  accessSync(file, constants.R_OK | constants.W_OK);
  return 'existing';
}

async function diagnose(flags) {
  // Load SQLite inside the diagnostic boundary to handle unsupported Node builds.
  const { options, inspectStorage } = require('./start');
  const { history } = require('./history');
  const { roots, dir } = options(flags);
  const checks = [];
  function add(name, ok, message) {
    checks.push({ name, ok, message });
  }
  try {
    const storage = checkStorage(dir, inspectStorage);
    add('Storage', true, storage === 'new' ? 'Parent folder permissions look usable for new history.' : 'History file permissions look usable.');
  } catch {
    add('Storage', false, 'Choose a private writable folder with --data DIR. Avoid linked files.');
  }
  const db = history(':memory:');
  try {
    add('SQLite', true, 'In-memory database opened.');
    if (!roots.length) add('Sessions', false,
      'Run a supported coding CLI once or select --codex DIR, --claude DIR or --gemini DIR.');
    for (const [agent, name] of Object.entries(providers)) {
      const selected = roots.filter(([type]) => type === agent);
      if (!selected.length) continue;
      const { files, rejected, unavailable, unmatched } = await collector(db, selected)();
      const usable = files - unmatched;
      const hints = [];
      if (unavailable) hints.push('Check permissions, folder location and the 128 MiB file limit.');
      if (!files && !unavailable) hints.push('No matching files. Complete a session or check the selected folder.');
      if (files && !usable) hints.push('Use session transcripts with usage counts instead of summary exports.');
      if (rejected) hints.push('Some records could not be read. Retry after the session finishes.');
      add(name, !hints.length, [`${usable}/${files} files with usage.`, ...hints].join(' '));
    }
    if (roots.length && !db.activity().length && checks.every(c => c.ok)) {
      add('Usage', false, 'No positive usage recorded. Complete a turn and try again.');
    }
  } finally {
    db.close();
  }
  return { ok:checks.every(c => c.ok), checks };
}

async function doctor(args) {
  const json = args.includes('--json');
  const flags = args.filter(arg => arg !== '--json');
  if (!flags.some(flag => ['--auto','--codex','--claude','--gemini'].includes(flag))) flags.unshift('--auto');
  let result;
  try {
    if (flags.includes('--budget')) throw new Error();
    result = await diagnose(flags);
  } catch {
    // Never echo arguments, filesystem errors or raw session data in diagnostics.
    result = { ok:false, checks:[{ name:'Setup', ok:false,
      message:'Check folder flags, read permissions and Node.js 24 SQLite support. See tallyspoke --help.' }] };
    process.exitCode = 2;
  }
  if (json) console.log(JSON.stringify(result));
  else {
    console.log('Tallyspoke doctor · Node ' + process.version);
    for (const check of result.checks) console.log(check.ok ? 'OK' : 'CHECK', check.name, '—', check.message);
    console.log(result.ok ? 'Checks passed. Start the monitor with the same folder options.' : 'Resolve the checks above and run doctor again.');
  }
  if (!result.ok && !process.exitCode) process.exitCode = 1;
}

module.exports = { doctor };
