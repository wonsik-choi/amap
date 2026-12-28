'use strict';
const { DatabaseSync } = require('node:sqlite');
const { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const fs = require('node:fs');
const path = require('node:path');

const schema = `
CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt BLOB NOT NULL, password_hash BLOB NOT NULL) STRICT;
CREATE TABLE sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL) STRICT;
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE TABLE trips(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, city TEXT NOT NULL, title TEXT NOT NULL, ids TEXT NOT NULL CHECK(json_type(ids)='array')) STRICT;
CREATE INDEX trips_owner ON trips(user_id);
CREATE TABLE partners(id INTEGER PRIMARY KEY, name TEXT NOT NULL, merchant_host TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0 CHECK(active IN(0,1))) STRICT;
CREATE TABLE offers(id INTEGER PRIMARY KEY, partner_id INTEGER NOT NULL REFERENCES partners, place TEXT NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN('affiliate','ad')), url TEXT NOT NULL, approved INTEGER NOT NULL DEFAULT 0 CHECK(approved IN(0,1)), active INTEGER NOT NULL DEFAULT 0 CHECK(active IN(0,1))) STRICT;
CREATE INDEX offers_place ON offers(place);
CREATE TABLE outbound_clicks(day TEXT NOT NULL, offer_id INTEGER NOT NULL REFERENCES offers, clicks INTEGER NOT NULL CHECK(clicks>0), PRIMARY KEY(day,offer_id)) STRICT;
PRAGMA user_version=1;`;
const eligible = `SELECT o.id,o.label,o.kind,o.url,p.name AS partner,p.merchant_host FROM offers o JOIN partners p ON p.id=o.partner_id WHERE o.active=1 AND o.approved=1 AND p.active=1`;
const ttl = 7 * 86400;
const cookieName = 'china_trip_session';
const digest = value => createHash('sha256').update(value).digest('hex');
const fail = status => { throw Object.assign(new Error(), { status }); };
const check = (value, status = 400) => { if (!value) fail(status); };
const text = (s, max) => typeof s === 'string' && s.length > 0 && s.length <= max && !/[\u0000-\u001f\u007f]/.test(s);

function privateFile(filename) {
  if (typeof filename !== 'string' || !filename || filename.includes('\0')) throw Error('Invalid database path');
  const file = path.resolve(filename), root = fs.realpathSync(__dirname);
  function outside(p) {
    const rel = path.relative(root, p);
    if (!(path.isAbsolute(rel) || rel === '..' || rel.startsWith('..' + path.sep))) throw Error('Database belongs outside the public directory');
  }
  outside(file);
  const dir = path.dirname(file);
  let ancestor = dir;
  while (!fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
  outside(path.resolve(fs.realpathSync(ancestor), path.relative(ancestor, dir), path.basename(file)));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const target = path.join(fs.realpathSync(dir), path.basename(file));
  outside(target);
  try { fs.closeSync(fs.openSync(target, 'wx', 0o600)); }
  catch (e) { if (e.code !== 'EEXIST') throw e; }
  const stat = fs.lstatSync(target);
  if (!stat.isFile() || stat.nlink !== 1) throw Error('Expected a private regular database file');
  return target;
}

async function body(req, optional = false) {
  if (optional && !req.headers['transfer-encoding'] && !Number(req.headers['content-length'])) return {};
  check(req.headers['content-type']?.split(';')[0].trim().toLowerCase() === 'application/json', 415);
  check(!(Number(req.headers['content-length']) > 8192), 413);
  let size = 0; const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length; check(size <= 8192, 413); chunks.push(chunk);
  }
  let data;
  try { data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); } catch { fail(400); }
  check(data && typeof data === 'object' && !Array.isArray(data));
  return data;
}
function destination(row) {
  try {
    const u = new URL(row.url);
    if (u.protocol === 'https:' && !u.username && !u.password && !u.port && u.hostname === row.merchant_host) return u.href;
  } catch { /* Invalid operator entry: omit from listings and redirects. */ }
}
function createAccounts({ dbPath, places }) {
  const cities = new Map(places.map(({ id, city = 'shanghai' }) => [id, city]));
  const db = new DatabaseSync(privateFile(dbPath), { enableForeignKeyConstraints: true });
  try {
    db.exec('PRAGMA busy_timeout=3000; BEGIN IMMEDIATE');
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version === 0) db.exec(schema);
    else if (version !== 1) throw Error('Unsupported accounts database version');
    db.exec('COMMIT');
  } catch (e) { db.close(); throw e; }
  const statements = new Map();
  function sql(query) {
    if (!statements.has(query)) statements.set(query, db.prepare(query));
    return statements.get(query);
  }
  // A loopback service shares one bounded budget; never trust forwarded IP headers.
  const windows = new Map();
  function limit(name, max) {
    const now = Date.now(); let w = windows.get(name);
    if (!w || w.end <= now) windows.set(name, w = { end: now + 60000, count: 0 });
    check(++w.count <= max, 429);
  }
  const dummySalt = randomBytes(16), dummyHash = randomBytes(32);
  let deriving = 0;
  async function handle(req, res, url) {
    const p = url.pathname;
    if (!p.startsWith('/api/account/')) return false;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    function send(status, value) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(value)); return true;
    }
    try {
      const { host, origin } = req.headers, tls = !!req.socket.encrypted;
      const scheme = tls ? 'https:' : 'http:', port = req.socket.localPort;
      const authority = ['127.0.0.1','localhost','[::1]'].some(h => host === `${h}:${port}` || (port === (tls ? 443 : 80) && host === h));
      check(authority && ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress), 403);
      const local = new URL(`${scheme}//${host}`);
      check(req.url.startsWith('/') && new URL(req.url, local).origin === local.origin && url.pathname === new URL(req.url, local).pathname, 403);
      const method = req.method;
      if (method !== 'GET') {
        check(origin === local.origin && (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin'), 403);
        limit('writes', 90);
      }
      const raw = (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
      const tokenHash = raw && /^[a-f0-9]{64}$/.test(raw) ? digest(raw) : '';
      const session = () => sql('SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?').get(tokenHash, Date.now());
      const cookie = (token, age) => res.setHeader('Set-Cookie', `${cookieName}=${token}; Max-Age=${age}; Path=/api/account/; HttpOnly; SameSite=Strict${tls ? '; Secure' : ''}`);
      if (method === 'GET' && p === '/api/account/me') {
        const user = session(); return send(200, { user: user ? { email: user.email } : null });
      }
      if (method === 'POST' && ['/api/account/signup','/api/account/login'].includes(p)) {
        limit('auth', 20);
        const { email: input, password } = await body(req);
        check(text(input, 254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input));
        check(typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 256);
        const email = input.toLowerCase(), signup = p.endsWith('/signup');
        const user = sql('SELECT * FROM users WHERE email=?').get(email);
        const salt = signup ? randomBytes(16) : user?.salt || dummySalt;
        check(deriving < 2, 429); deriving++;
        let hash;
        try { hash = await derive(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 }); } finally { deriving--; }
        if (!signup) check(timingSafeEqual(hash, user?.password_hash || dummyHash) && user, 401);
        const token = randomBytes(32).toString('hex');
        db.exec('BEGIN IMMEDIATE');
        try {
          let uid = user?.id;
          if (signup) {
            const inserted = sql('INSERT INTO users(email,salt,password_hash) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING').run(email,salt,hash);
            check(inserted.changes, 409); uid = inserted.lastInsertRowid;
          }
          sql('DELETE FROM sessions WHERE token_hash=? OR expires<=?').run(tokenHash,Date.now());
          sql('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),uid,Date.now()+ttl*1000);
          db.exec('COMMIT');
        } catch (e) { db.exec('ROLLBACK'); throw e; }
        cookie(token,ttl); return send(signup ? 201 : 200, { user: { email } });
      }
      if (method === 'POST' && p === '/api/account/logout') {
        check(!Object.keys(await body(req)).length);
        sql('DELETE FROM sessions WHERE token_hash=?').run(tokenHash);
        cookie('',0); return send(200,{ ok: true });
      }
      if (p === '/api/account/trips' || p.startsWith('/api/account/trips/')) {
        const user = session(); check(user,401);
        if (p === '/api/account/trips' && method === 'GET') {
          const trips = sql('SELECT id,city,title,ids FROM trips WHERE user_id=? ORDER BY rowid DESC').all(user.id);
          return send(200,{ trips: trips.map(t => ({ ...t, ids: JSON.parse(t.ids) })) });
        }
        if (p === '/api/account/trips' && method === 'POST') {
          let { city,title,ids } = await body(req);
          check(text(city,80) && text(title,120) && title.trim() && Array.isArray(ids) && ids.length && ids.length <= 64);
          check(ids.every(id => text(id,80) && cities.get(id) === city) && new Set(ids).size === ids.length);
          title = title.trim(); const id = randomUUID();
          const result = sql('INSERT INTO trips SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM trips WHERE user_id=?)<100').run(id,user.id,city,title,JSON.stringify(ids),user.id);
          check(result.changes,409); return send(201,{ id,city,title,ids });
        }
        const m = /^\/api\/account\/trips\/([a-f0-9-]{36})$/.exec(p);
        if (method === 'DELETE' && m) {
          check(!Object.keys(await body(req,true)).length);
          check(sql('DELETE FROM trips WHERE id=? AND user_id=?').run(m[1],user.id).changes,404);
          return send(200,{ ok: true });
        }
      }
      if (method === 'GET' && p === '/api/account/offers') {
        const place = url.searchParams.get('place'); check(text(place,80) && cities.has(place));
        const offers = sql(eligible+' AND o.place=? ORDER BY o.id LIMIT 100').all(place).filter(destination).map(({ id,label,partner,kind }) => ({ id,label,partner,kind }));
        return send(200,{ offers });
      }
      const go = /^\/api\/account\/go\/([1-9]\d{0,14})$/.exec(p);
      if (method === 'GET' && go) {
        check(!url.search); limit('redirects',120);
        const row = sql(eligible+' AND o.id=?').get(Number(go[1]));
        const location = row && destination(row); check(location,404);
        sql("INSERT INTO outbound_clicks VALUES(date('now'),?,1) ON CONFLICT(day,offer_id) DO UPDATE SET clicks=clicks+1").run(row.id);
        res.writeHead(302,{ Location: location }); res.end(); return true;
      }
      fail(404);
    } catch (e) { req.resume(); return send(e.status || 500,{ error: true }); }
  }
  return { handle, close: () => db.close() };
}
module.exports = { createAccounts, privateFile, body };

// API-only local entry point. The UI server can instead await handle() before static routing.
if (require.main === module) {
  const window = {};
  for (const name of ['data.js','destinations.js','cities.js']) {
    require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,name),'utf8'), { window }, { filename: name });
  }
  const api = createAccounts({ dbPath: path.resolve(__dirname,'../.china-trip-accounts/accounts.sqlite'), places: window.PLACES });
  const server = require('node:http').createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req,res) => {
    let url;
    try { url = new URL(req.url,'http://localhost'); } catch { res.writeHead(400).end(); return; }
    if (!await api.handle(req,res,url)) res.writeHead(404).end();
  });
  server.once('close',api.close);
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => server.close());
  server.listen(8788,'127.0.0.1');
}
