'use strict';
// node tools/serve-dist.cjs [port] : dist를 Vercel처럼 내준다. 로컬 서버(8787)와 자료가 섞이지 않게 web.localhost로 연다.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../dist'), port = Number(process.argv[2] || 8828);
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2', '.webmanifest':'application/manifest+json', '.txt':'text/plain; charset=utf-8' };
http.createServer((req, res) => {
  let file; try { const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); file = path.join(root, p === '/' ? 'index.html' : p); } catch { return res.writeHead(400).end(); }
  if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry:false })?.isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type':mime[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff', 'Cache-Control':'no-cache' }).end(fs.readFileSync(file));
}).listen(port, '127.0.0.1', () => console.log(`http://web.localhost:${port}/`));
