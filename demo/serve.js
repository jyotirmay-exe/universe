#!/usr/bin/env node
// Serves FlowState on two localhost ports, each pre-loaded with its own demo player.
// The browser keeps a separate save per port, so the two profiles never mix.
//   node demo/serve.js            -> :5173 Nova (new player), :5174 Kai (veteran)
//   PORT_NEWCOMER=4001 PORT_VETERAN=4002 node demo/serve.js
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PROFILES = [
  { name: 'newcomer', port: Number(process.env.PORT_NEWCOMER) || 5173, label: 'Nova, brand-new player (empty city, level 1)' },
  { name: 'veteran', port: Number(process.env.PORT_VETERAN) || 5174, label: 'Kai, six weeks in (large city, level 9, one level-up away)' },
];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };
const SERVED = new Set(['index.html', 'js', 'css']);

function handler(profile) {
  return (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname).replace(/^\/+/, '');
    const file = path.resolve(ROOT, rel);
    const top = path.relative(ROOT, file).split(path.sep)[0];
    if (!file.startsWith(ROOT + path.sep) || !SERVED.has(top)) { res.writeHead(404).end('Not found'); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404).end('Not found'); return; }
      let body = buf;
      if (rel === 'index.html') {
        body = Buffer.from(buf.toString().replace('<script src="js/demo.js"></script>', `$&\n<script>FS.demo.start(${JSON.stringify(profile.name)})</script>`));
      }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    });
  };
}

for (const p of PROFILES) {
  http.createServer(handler(p)).listen(p.port, '127.0.0.1', () => {
    console.log(`http://localhost:${p.port}   ${p.label}`);
  }).on('error', (e) => { console.error(`Port ${p.port} unavailable: ${e.message}`); process.exitCode = 1; });
}
console.log('Add ?reset to a URL to rebuild that profile. Alt+Shift+S skips a running focus timer to its last 3 seconds. Ctrl+C stops both.\n');
