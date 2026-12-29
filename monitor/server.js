'use strict';

const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { randomBytes } = require('node:crypto');

function dashboard(snapshot) {
  const prefix = '/' + randomBytes(20).toString('hex') + '/';
  const assets = new Map([
    ['', ['text/html', 'live.html']],
    ['fonts/Geist-Variable.woff2', ['font/woff2', '../fonts/Geist-Variable.woff2']],
    ['fonts/GeistMono-Variable.woff2', ['font/woff2', '../fonts/GeistMono-Variable.woff2']],
    ['import.html', ['text/html', '../index.html']],
    ['usage.js', ['text/javascript', '../usage.js']],
    ['app.js', ['text/javascript', '../app.js']],
    ['analytics.js', ['text/javascript', 'analytics.js']],
    ['views.js', ['text/javascript', 'views.js']],
    ['style.css', ['text/css', '../style.css']],
    ['live.css', ['text/css', 'live.css']],
    ['gauge.js', ['text/javascript', '../gauge.js']],
    ['pricing.js', ['text/javascript', 'pricing.js']],
    ['live.js', ['text/javascript', 'live.js']]
  ]);
  const server = createServer((req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; font-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    if (req.method !== 'GET' || req.headers.host !== host || !req.url.startsWith(prefix) ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)) {
      return res.writeHead(403).end();
    }
    const path = req.url.slice(prefix.length);
    if (path === 'daily') {
      res.setHeader('Content-Type', 'application/json');
      const current = snapshot();
      if (current.revision && req.headers['x-tallyspoke-revision'] === current.revision) {
        const { rows, ...status } = current;
        return res.end(JSON.stringify(status));
      }
      return res.end(JSON.stringify(current));
    }
    if (!assets.has(path)) return res.writeHead(404).end();
    const [type, filename] = assets.get(path);
    res.setHeader('Content-Type', type + '; charset=utf-8');
    const file = readFileSync(join(__dirname, filename));
    res.end(path === 'import.html' ? file.toString().replace('<small>Offline</small>',
      '<nav><a href="./">Back to dashboard</a></nav>') : file);
  });
  return { server, url: () => 'http://127.0.0.1:' + server.address().port + prefix };
}

module.exports = { dashboard };
