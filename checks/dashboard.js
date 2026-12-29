'use strict';

// Assemble the file-only dashboard without the monitor's network permissions.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const { embedFonts } = require('./embed');
const read = file => readFileSync(join(__dirname,'..',file),'utf8').replaceAll('\r\n','\n');
const demo = process.argv.includes('--demo');
const rings = Array.from({length:44},(_,i) =>
  '<ellipse rx="170" ry="82" transform="rotate('+ (i*3.6) +') translate(14 0)"/>').join('');
const landing = demo ? '<p class="eyebrow">INTERACTIVE DEMO · GENERATED DATA</p>' : read('monitor/landing.html').replace('<!-- rings -->', rings);
const scripts = ['usage.js','gauge.js','monitor/pricing.js','monitor/analytics.js','monitor/parser.js',
  'monitor/files.js',demo ? 'checks/demo.js' : 'monitor/portable.js','monitor/views.js','monitor/live.js'].map(file => {
  const source = read(file);
  if (!demo) return source;
  return source.replace("'FILE IMPORT'", "'DEMO DATA'")
    .replace("portable?'import':'local'", "portable?'demo':'local'")
    .replace("'Import files'", "'Reset demo'")
    .replaceAll("'tallyspoke.'", "'tallyspoke.demo.'");
});
const hashes = scripts.map(s => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'").join(' ');
const policy = "default-src 'none'; connect-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'; script-src " + hashes;
const html = read('monitor/live.html')
  .replace('<html lang="en">','<html lang="en" data-portable>')
  .replace('<title>Overview · Tallyspoke</title>', '<title>Tallyspoke · AI coding usage</title>\n<meta http-equiv="Content-Security-Policy" content="' + policy + '">')
  .replace(/<link rel="stylesheet".*\n<link rel="stylesheet".*/, () =>
    '<style>' + embedFonts(read('style.css')) + read('monitor/live.css') + '</style>\n<body class="waiting">')
  .replace('<main>',()=>'<main>'+landing+'<div id="report" hidden>')
  .replace('<button id="pause">','<button id="reset" hidden>Clear</button><button hidden id="pause">')
  .replace(/<footer>.*<\/footer>/,'</div><footer>UTC · This report stays in this tab. Clear it before leaving a shared computer.</footer>')
  .replace(/<script src=[\s\S]*<\/script>/,()=>scripts.map(s=>'<script>'+s+'</script>').join('\n'));
process.stdout.write(demo ? html
  .replace('Tallyspoke · AI coding usage','Tallyspoke · Interactive demo')
  .replace('This report stays in this tab. Clear it before leaving a shared computer.', 'Demo with generated data. Open the regular dashboard to analyze your files.')
  : html);
