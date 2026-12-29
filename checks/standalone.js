const { embedFonts } = require('./embed');
// Produce a portable HTML copy without changing the development files.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const read = name => readFileSync(join(__dirname, '..', name), 'utf8');
const { createHash } = require('node:crypto');
let html = read('index.html').replace('<link rel="stylesheet" href="style.css">',
  () => '<style>' + embedFonts(read('style.css')) + '</style>');
const hashes = [];
for (const file of ['usage.js', 'app.js']) {
  const script = read(file).replaceAll('\r\n', '\n');
  hashes.push("'sha256-" + createHash('sha256').update(script).digest('base64') + "'");
  html = html.replace('<script src="' + file + '"></script>', () => '<script>' + script + '</script>');
}
process.stdout.write(html.replace("script-src 'self'", 'script-src ' + hashes.join(' ')));
