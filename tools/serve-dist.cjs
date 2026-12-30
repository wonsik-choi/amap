'use strict';
// node tools/serve-dist.cjs [port] : dist를 Vercel처럼 내준다. 로컬 서버(8787)와 자료가 섞이지 않게 web.localhost로 연다.
// npm install을 했으면 별점과 제보도 된다. 메모리에 띄운 시험용 Postgres를 쓰며, 끄면 지워진다. 운영자 비밀번호는 환경 변수 DESK_PASSWORD로 준다.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../dist'), port = Number(process.argv[2] || 8828);
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp', '.woff2':'font/woff2', '.webmanifest':'application/manifest+json', '.txt':'text/plain; charset=utf-8' };
let online;
async function api(req, res) {
  if (!online) return res.writeHead(404).end();
  const chunks = []; for await (const c of req) chunks.push(c);
  const answer = await online.fetch(new Request(`http://${req.headers.host}${req.url}`, { method:req.method, headers:{ ...req.headers, 'x-real-ip':'127.0.0.1' }, body:chunks.length ? Buffer.concat(chunks) : undefined }));
  res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(Buffer.from(await answer.arrayBuffer()));
}
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) return api(req, res).catch(e => { console.error(e); res.writeHead(500).end(); });
  let file; try { const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); file = path.join(root, p === '/' ? 'index.html' : p); } catch { return res.writeHead(400).end(); }
  if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry:false })?.isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type':mime[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff', 'Cache-Control':'no-cache' }).end(fs.readFileSync(file));
});
require('../tests/postgres.cjs')().then(async pg => {
  if (pg) { process.env.DATABASE_URL = pg.url; online = (await import('../api/index.mjs')).default; }
  server.listen(port, '127.0.0.1', () => console.log(`http://web.localhost:${port}/`));
});
