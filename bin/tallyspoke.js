#!/usr/bin/env node
'use strict';

const { spawn } = require('node:child_process');

const help = `Tallyspoke — local usage monitor

  tallyspoke [--auto] [--no-open] [--budget USD] [--data DIR]
  tallyspoke [--codex DIR] [--claude DIR] [--gemini DIR]
  tallyspoke doctor [--json]         Check session files in memory and storage permissions
  tallyspoke project-id [DIR]         Find the local project ID for a directory
  tallyspoke verify [--expect-tokens N] FILE [FILE ...]
                                     Compare session files without saving history

With no folder flags, scan standard Codex, Claude Code and Gemini CLI folders.
Use explicit folders to limit scanning. The dashboard opens on loopback.
--no-open      Print the local URL without launching a browser
--budget USD   Show monthly estimated spend warnings for all agents
--data DIR     Store history here instead of ~/.tallyspoke
--expect-tokens N  Check the combined total against your CLI report (verify only)
--version      Print the package version
--help         Show this message

Press Ctrl+C to stop. Keep the full dashboard URL private.`;

function browserCommand(url, platform = process.platform) {
  if (platform === 'win32') return ['rundll32.exe', ['url.dll,FileProtocolHandler', url]];
  if (platform === 'darwin') return ['open', [url]];
  return ['xdg-open', [url]];
}

function openBrowser(url) {
  const [command, args] = browserCommand(url);
  const warn = () => console.error('Open the printed dashboard URL in your browser.');
  const child = spawn(command, args, { stdio:'ignore', detached:true, windowsHide:true });
  child.once('error', warn);
  child.once('exit', code => { if (code) warn(); });
  child.unref();
}

async function run(args) {
  if (args.includes('--help') || args.includes('-h')) return console.log(help);
  if (args.includes('--version') || args.includes('-v')) return console.log(require('../package.json').version);
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Install Node.js 24 or newer.');
  if (args[0] === 'doctor') return require('../monitor/doctor').doctor(args.slice(1));
  if (args[0] === 'project-id') {
    if (args.length > 2) throw new Error('Expected one directory.');
    const path = require('node:path').resolve(args[1] || '.');
    console.log(require('../monitor/sessions').directoryId(path));
    return;
  }
  if (args[0] === 'verify') return require('../monitor/verify').report(args.slice(1));
  const flags = args.filter(arg => arg !== '--no-open');
  if (!flags.some(arg => ['--auto','--codex','--claude','--gemini'].includes(arg))) {
    flags.unshift('--auto');
  }
  const { start } = require('../monitor/start');
  await start(flags, args.includes('--no-open') ? undefined : openBrowser);
}

if (require.main === module) {
  run(process.argv.slice(2)).catch(error => {
    console.error('Tallyspoke:', error.code || error.message);
    process.exitCode = 1;
  });
}

module.exports = { browserCommand };
