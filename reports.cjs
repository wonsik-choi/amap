'use strict';
// 한 줄 제보와 별점·한줄평 서버. 지금은 이 PC의 server.cjs만 쓴다. 저장은 store에 모아 두어, 온라인에서는 같은 함수를 가진 Postgres store로 바꾼다.
const { DatabaseSync } = require('node:sqlite');
const { createHash, createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const { privateFile, body } = require('./accounts.cjs');
const { REASONS, tidy, problem, ratingProblem } = require('./report-rules.js');

const DAY = 86400000, SESSION = 12 * 3600000, COOKIE = 'godabi_desk';
const LIMITS = { device:10, ip:30, flag:10, desk:20, rate:30, rateIp:90 }; // 하루에 받는 수
const schema = `
CREATE TABLE reports(id TEXT PRIMARY KEY, city TEXT NOT NULL, place TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, month TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN('pending','public','rejected','hidden')), device TEXT NOT NULL, created INTEGER NOT NULL, handled INTEGER) STRICT;
CREATE INDEX reports_city ON reports(state,city);
CREATE INDEX reports_device ON reports(device);
CREATE TABLE flags(report TEXT NOT NULL REFERENCES reports ON DELETE CASCADE, device TEXT NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(report,device)) STRICT;
CREATE TABLE blocks(device TEXT PRIMARY KEY, created INTEGER NOT NULL) STRICT;
CREATE TABLE hits(day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day,who)) STRICT;
`;
// 별점은 한 기기가 장소마다 하나. state는 한줄평의 공개 상태이고, 별점은 막은 기기가 아니면 바로 평균에 든다.
const ratings = `
CREATE TABLE ratings(id TEXT PRIMARY KEY, city TEXT NOT NULL, place TEXT NOT NULL, half INTEGER NOT NULL CHECK(half BETWEEN 1 AND 10), name TEXT NOT NULL, text TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN('pending','public','rejected','hidden')), device TEXT NOT NULL, created INTEGER NOT NULL, handled INTEGER, UNIQUE(device,place)) STRICT;
CREATE INDEX ratings_city ON ratings(city,place);
CREATE TABLE rating_flags(rating TEXT NOT NULL REFERENCES ratings ON DELETE CASCADE, device TEXT NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(rating,device)) STRICT;
PRAGMA user_version=2;`;

function sqliteStore(file) {
  const db = new DatabaseSync(privateFile(file), { enableForeignKeyConstraints:true });
  try {
    db.exec('PRAGMA busy_timeout=3000; BEGIN IMMEDIATE');
    const { user_version } = db.prepare('PRAGMA user_version').get();
    if (user_version === 0) db.exec(schema + ratings); else if (user_version === 1) db.exec(ratings); else if (user_version !== 2) throw Error('Unsupported reports database version');
    db.exec('COMMIT');
  } catch (e) { db.close(); throw e; }
  const kept = new Map(), sql = q => { if (!kept.has(q)) kept.set(q,db.prepare(q)); return kept.get(q); };
  return {
    open: city => sql("SELECT id,place,kind,text,month FROM reports WHERE state='public' AND city=? ORDER BY month DESC, created DESC LIMIT 2000").all(city),
    mine: device => sql('SELECT id,place,kind,text,month,state FROM reports WHERE device=? ORDER BY created DESC LIMIT 200').all(device),
    get: id => sql('SELECT * FROM reports WHERE id=?').get(id),
    same: r => sql("SELECT id,state FROM reports WHERE device=? AND place=? AND kind=? AND text=? AND month=? AND state<>'rejected'").get(r.device,r.place,r.kind,r.text,r.month),
    add: r => sql("INSERT INTO reports VALUES(?,?,?,?,?,?,'pending',?,?,NULL)").run(r.id,r.city,r.place,r.kind,r.text,r.month,r.device,r.created),
    remove: (id,device) => sql('DELETE FROM reports WHERE id=? AND device=?').run(id,device).changes,
    setState: (id,state,now) => sql('UPDATE reports SET state=?, handled=? WHERE id=?').run(state,now,id).changes,
    flag: (id,device,reason,now) => { sql('INSERT INTO flags VALUES(?,?,?,?) ON CONFLICT DO NOTHING').run(id,device,reason,now); return sql('SELECT count(*) AS n FROM flags WHERE report=?').get(id).n; },
    clearFlags: id => sql('DELETE FROM flags WHERE report=?').run(id),
    desk: () => sql("SELECT * FROM reports WHERE state<>'rejected' ORDER BY created LIMIT 1000").all(),
    flags: () => sql('SELECT report,reason FROM flags').all(),
    blocked: device => Boolean(sql('SELECT 1 FROM blocks WHERE device=?').get(device)),
    block: (device,now) => { sql('INSERT INTO blocks VALUES(?,?) ON CONFLICT DO NOTHING').run(device,now); sql("UPDATE reports SET state='rejected', handled=? WHERE device=? AND state='pending'").run(now,device); sql("UPDATE ratings SET state='rejected', handled=? WHERE device=? AND text<>''").run(now,device); },
    unblock: () => sql('DELETE FROM blocks').run().changes,
    blocks: () => sql('SELECT count(*) AS n FROM blocks').get().n,
    hit: (day,who) => sql('INSERT INTO hits VALUES(?,?,1) ON CONFLICT(day,who) DO UPDATE SET n=n+1 RETURNING n').get(day,who).n,
    hits: (day,who) => sql('SELECT n FROM hits WHERE day=? AND who=?').get(day,who)?.n || 0,
    sweep: (day,old) => { sql('DELETE FROM hits WHERE day<>?').run(day); sql("DELETE FROM reports WHERE state='rejected' AND handled<?").run(old); sql("UPDATE ratings SET text='', state='public' WHERE state='rejected' AND handled<?").run(old); },
    totals: city => sql('SELECT place, sum(half) AS half, count(*) AS n FROM ratings WHERE city=? AND device NOT IN (SELECT device FROM blocks) GROUP BY place').all(city),
    lines: city => sql("SELECT id,place,half,name,text,created FROM ratings WHERE city=? AND state='public' AND text<>'' ORDER BY created DESC LIMIT 2000").all(city),
    myRatings: device => sql('SELECT id,place,half,name,text,created,state FROM ratings WHERE device=? ORDER BY created DESC LIMIT 2000').all(device),
    rating: id => sql('SELECT * FROM ratings WHERE id=?').get(id),
    myRating: (device,place) => sql('SELECT * FROM ratings WHERE device=? AND place=?').get(device,place),
    rate: r => sql('INSERT INTO ratings VALUES(?,?,?,?,?,?,?,?,?,NULL) ON CONFLICT(device,place) DO UPDATE SET half=excluded.half,name=excluded.name,text=excluded.text,state=excluded.state,created=excluded.created,handled=CASE WHEN excluded.state=state THEN handled END').run(r.id,r.city,r.place,r.half,r.name,r.text,r.state,r.device,r.created),
    unrate: (id,device) => sql('DELETE FROM ratings WHERE id=? AND device=?').run(id,device).changes,
    setLine: (id,state,now) => sql('UPDATE ratings SET state=?, handled=? WHERE id=?').run(state,now,id).changes,
    flagLine: (id,device,reason,now) => { sql('INSERT INTO rating_flags VALUES(?,?,?,?) ON CONFLICT DO NOTHING').run(id,device,reason,now); return sql('SELECT count(*) AS n FROM rating_flags WHERE rating=?').get(id).n; },
    clearLineFlags: id => sql('DELETE FROM rating_flags WHERE rating=?').run(id),
    deskLines: () => sql("SELECT * FROM ratings WHERE state<>'rejected' AND text<>'' ORDER BY created LIMIT 1000").all(),
    lineFlags: () => sql('SELECT rating,reason FROM rating_flags').all(),
    close: () => db.close()
  };
}

const MESSAGES = { 400:'보낸 내용을 확인해 주세요.', 401:'운영자 비밀번호가 필요해요.', 403:'허용되지 않은 요청이에요.', 404:'이미 지워졌거나 없는 제보예요.', 413:'내용이 너무 길어요.', 415:'보낸 내용을 읽을 수 없어요.', 429:'오늘 보낼 수 있는 만큼 보냈어요. 내일 다시 보내 주세요.', 503:'운영자 화면이 아직 준비되지 않았어요.' };
const fail = (status, message) => { throw Object.assign(Error(message || ''), { status }); };
const check = (ok, status = 400, message) => { if (!ok) fail(status,message); };
const digest = s => createHash('sha256').update(s).digest('hex');

function createReports({ store, places, hotels = [], password = '', now = Date.now, ipOf = req => req.socket.remoteAddress }) {
  const cities = new Map(places.map(p => [p.id, p.city || 'shanghai'])), names = new Set(cities.values());
  const rated = new Map([...cities,...hotels.map(p => [p.id, p.city])]); // 숙소에도 별점을 준다.
  const line = r => ({ id:r.id, place:r.place, stars:r.half / 2, name:r.name, text:r.text, month:new Date(r.created + 9 * 3600000).toISOString().slice(0,7), ...(r.state && { state:r.state }) });
  const secret = createHash('sha256').update('godabi:' + password).digest(), ready = password.length >= 12;
  const sign = text => createHmac('sha256',secret).update(text).digest('hex');
  const same = (a,b) => timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
  const today = () => new Date(now() + 9 * 3600000).toISOString().slice(0,10); // 한국 날짜
  const deviceOf = b => { check(typeof b.key === 'string' && /^[a-f0-9]{64}$/.test(b.key)); return digest(b.key); };
  const idOf = v => { check(typeof v === 'string' && /^[a-f0-9]{32}$/.test(v)); return v; };
  // IP는 되돌릴 수 없게 바꿔 그날만 둔다.
  const whoIp = (req,kind) => `${kind}:${sign('ip:' + today() + ':' + ipOf(req)).slice(0,32)}`;
  const limit = async (who,max) => check(await store.hit(today(),who) <= max,429);
  function monthOk(m) {
    if (typeof m !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(m)) return false;
    const last = new Date(now() + 14 * 3600000), n = last.getUTCFullYear() * 12 + last.getUTCMonth(), [y,mm] = m.split('-').map(Number), at = y * 12 + mm - 1;
    return at <= n && at >= n - 24;
  }
  function signedIn(req) {
    if (!ready) fail(503);
    const raw = (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '', [end,mac] = raw.split('.');
    check(/^\d{13}$/.test(end || '') && mac && same(mac,sign('desk:' + end)) && Number(end) > now(),401);
  }
  async function answer(req, res, url) {
    const p = url.pathname, m = req.method, route = `${m} ${p}`;
    if (route === 'GET /api/reports') {
      const city = url.searchParams.get('city'); check(names.has(city));
      res.setHeader('Cache-Control','public, max-age=0, s-maxage=300');
      return { items:await store.open(city) };
    }
    if (route === 'GET /api/ratings') {
      const city = url.searchParams.get('city'); check(names.has(city));
      res.setHeader('Cache-Control','public, max-age=0, s-maxage=300');
      return { totals:(await store.totals(city)).map(t => ({ place:t.place, stars:t.half / 2 / t.n, count:t.n })), items:(await store.lines(city)).map(line) };
    }
    if (route === 'GET /api/desk') {
      signedIn(req); const flags = new Map();
      for (const f of await store.flags()) flags.set(f.report,[...(flags.get(f.report) || []),f.reason]);
      const items = (await store.desk()).map(({ id,place,kind,text,month,state,created,device }) => ({ id,place,kind,text,month,state,created,device:device.slice(0,6),flags:flags.get(id) || [] }));
      const marks = new Map(); for (const f of await store.lineFlags()) marks.set(f.rating,[...(marks.get(f.rating) || []),f.reason]);
      const lines = (await store.deskLines()).map(r => ({ ...line(r), of:'rating', created:r.created, device:r.device.slice(0,6), flags:marks.get(r.id) || [] }));
      return { items:[...items,...lines].sort((a,b) => a.created - b.created), blocked:await store.blocks() };
    }
    check(m === 'POST' || m === 'DELETE',404);
    let from; try { from = new URL(req.headers.origin).host; } catch { fail(403); }
    check(from === req.headers.host && (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin'),403);
    const b = await body(req);
    await store.sweep(today(),now() - 30 * DAY);
    if (route === 'POST /api/reports') {
      const device = deviceOf(b); check(typeof b.text === 'string' && typeof b.kind === 'string');
      check(cities.has(b.place),400,'제보할 수 없는 장소예요.');
      const text = tidy(b.text), wrong = problem(b.kind,text); check(!wrong,400,wrong);
      check(monthOk(b.month),400,'확인한 달을 다시 골라 주세요.');
      check(!await store.blocked(device),403,'이 기기에서는 제보를 보낼 수 없어요.');
      const r = { id:randomBytes(16).toString('hex'), city:cities.get(b.place), place:b.place, kind:b.kind, text, month:b.month, device, created:now() };
      const old = await store.same(r); if (old) return { id:old.id, state:old.state }; // 연결이 끊겨 다시 보낸 글
      await limit('device:' + device,LIMITS.device); await limit(whoIp(req,'ip'),LIMITS.ip);
      await store.add(r); return { id:r.id, state:'pending' };
    }
    if (route === 'POST /api/reports/mine') return { items:await store.mine(deviceOf(b)) };
    if (route === 'DELETE /api/reports') {
      const device = deviceOf(b), id = idOf(url.searchParams.get('id'));
      check(await store.remove(id,device),404); return { ok:true };
    }
    if (route === 'POST /api/flags') {
      const device = deviceOf(b), id = idOf(b.id); check(Object.hasOwn(REASONS,b.reason),400,'신고하는 까닭을 골라 주세요.');
      const r = await store.get(id); check(r?.state === 'public',404); check(r.device !== device,400,'내가 쓴 제보는 지우기로 없앨 수 있어요.');
      await limit('flag:' + device,LIMITS.flag); await limit(whoIp(req,'flag'),LIMITS.flag);
      if (await store.flag(id,device,b.reason,now()) >= 2) await store.setState(id,'hidden',now());
      return { ok:true };
    }
    if (route === 'POST /api/ratings') {
      const device = deviceOf(b); check(typeof b.name === 'string' && typeof b.text === 'string' && typeof b.place === 'string');
      check(rated.has(b.place),400,'별점을 남길 수 없는 장소예요.');
      const name = tidy(b.name), text = tidy(b.text), wrong = ratingProblem({ stars:b.stars, name, text }); check(!wrong,400,wrong?.[1]);
      check(!await store.blocked(device),403,'이 기기에서는 별점을 남길 수 없어요.');
      const old = await store.myRating(device,b.place), kept = old && old.name === name && old.text === text;
      if (kept && old.half === b.stars * 2) return { id:old.id, state:old.state }; // 연결이 끊겨 다시 보낸 별점
      await limit('rate:' + device,LIMITS.rate); await limit(whoIp(req,'rate'),LIMITS.rateIp);
      // 한줄평이나 별명을 고치면 다시 확인받는다. 별점만 고치면 공개 상태를 그대로 둔다.
      const state = kept ? old.state : text ? 'pending' : 'public', id = old?.id || randomBytes(16).toString('hex');
      await store.rate({ id, city:rated.get(b.place), place:b.place, half:b.stars * 2, name, text, state, device, created:now() });
      if (old && !kept) await store.clearLineFlags(id);
      return { id, state };
    }
    if (route === 'POST /api/ratings/mine') return { items:(await store.myRatings(deviceOf(b))).map(line) };
    if (route === 'DELETE /api/ratings') {
      const device = deviceOf(b), id = idOf(url.searchParams.get('id'));
      check(await store.unrate(id,device),404); return { ok:true };
    }
    if (route === 'POST /api/ratings/flag') {
      const device = deviceOf(b), id = idOf(b.id); check(Object.hasOwn(REASONS,b.reason),400,'신고하는 까닭을 골라 주세요.');
      const r = await store.rating(id); check(r?.state === 'public' && r.text,404); check(r.device !== device,400,'내가 쓴 한줄평은 지우기로 없앨 수 있어요.');
      await limit('flag:' + device,LIMITS.flag); await limit(whoIp(req,'flag'),LIMITS.flag);
      if (await store.flagLine(id,device,b.reason,now()) >= 2) await store.setLine(id,'hidden',now());
      return { ok:true };
    }
    if (route === 'POST /api/desk/login') {
      check(ready,503); const who = whoIp(req,'desk');
      check(await store.hits(today(),who) < LIMITS.desk,429,'비밀번호를 너무 많이 틀렸어요. 내일 다시 해 보세요.');
      check(typeof b.password === 'string' && b.password.length <= 200);
      if (!same(b.password,password)) { await store.hit(today(),who); fail(401,'비밀번호가 맞지 않아요.'); }
      const end = String(now() + SESSION), secure = from.startsWith('127.0.0.1') || from.startsWith('localhost') ? '' : '; Secure';
      res.setHeader('Set-Cookie',`${COOKIE}=${end}.${sign('desk:' + end)}; Max-Age=${SESSION / 1000}; Path=/api/desk; HttpOnly; SameSite=Strict${secure}`);
      return { ok:true };
    }
    if (route === 'POST /api/desk/logout') { res.setHeader('Set-Cookie',`${COOKIE}=; Max-Age=0; Path=/api/desk; HttpOnly; SameSite=Strict`); return { ok:true }; }
    if (route === 'POST /api/desk') {
      signedIn(req); if (b.act === 'unblock') { await store.unblock(); return { ok:true }; }
      const id = idOf(b.id), star = b.of === 'rating', r = await (star ? store.rating(id) : store.get(id)), put = state => star ? store.setLine(id,state,now()) : store.setState(id,state,now()); check(r,404);
      if (b.act === 'publish') { await (star ? store.clearLineFlags(id) : store.clearFlags(id)); await put('public'); }
      else if (b.act === 'reject') await put('rejected');
      else if (b.act === 'block') { await store.block(r.device,now()); await put('rejected'); }
      else fail(400);
      return { ok:true };
    }
    fail(404);
  }
  async function handle(req, res, url) {
    if (!/^\/api\/(reports|flags|ratings|desk)(\/|$)/.test(url.pathname)) return false;
    res.setHeader('Cache-Control','no-store'); res.setHeader('X-Content-Type-Options','nosniff');
    let status = 200, value;
    try { value = await answer(req,res,url); }
    catch (e) { req.resume(); status = e.status || 500; res.setHeader('Cache-Control','no-store'); value = { error:e.status ? e.message || MESSAGES[status] || MESSAGES[400] : '서버에서 처리하지 못했어요. 잠시 뒤 다시 해 주세요.' }; }
    res.writeHead(status,{ 'Content-Type':'application/json; charset=utf-8' }); res.end(JSON.stringify(value)); return true;
  }
  return { handle, close:() => store.close() };
}
module.exports = { createReports, sqliteStore };
