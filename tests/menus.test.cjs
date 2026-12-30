'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const { createReports, sqliteStore, postgresStore } = require('../reports.cjs'), { menuProblem, cleanJpeg } = require('../report-rules.js'), postgres = require('./postgres.cjs');
const password = 'test-desk-password', [A,B,C] = ['a','b','c'].map(k => k.repeat(64));
// 앞머리만 맞춘 시험용 JPEG. extra로 다른 칸(EXIF 등)을 끼운다.
function jpeg({ w = 800, h = 600, extra = [], pad = 600 } = {}) { return Buffer.concat([Buffer.from([0xff,0xd8]),...extra,Buffer.from([0xff,0xc0,0,17,8,h >> 8,h & 255,w >> 8,w & 255,3,1,0x22,0,2,0x11,1,3,0x11,1]),Buffer.alloc(pad,1),Buffer.from([0xff,0xd9])]).toString('base64'); }
const exif = Buffer.from([0xff,0xe1,0,8,69,120,105,102,0,0]), good = jpeg();

async function setup(t, pg) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'menus-tmp-')), clock = { t:Date.UTC(2026,11,28,3) }; let store = sqliteStore(path.join(dir,'private','r.sqlite'));
  if (pg) { store.close(); const { Pool, types } = require('pg'), pool = new Pool({ connectionString:pg.url, max:1, types:{ getTypeParser:(id,f) => id === 20 ? Number : types.getTypeParser(id,f) } }); store = { ...postgresStore(pool), close:async () => { await pool.end(); await pg.stop(); } }; }
  const api = createReports({ store, places:[{ id:'bund' },{ city:'dalian', id:'port' }], hotels:[{ id:'hotel-dalian-x', city:'dalian' }], password, now:() => clock.t, ipOf:() => '10.0.0.1' });
  const server = http.createServer(async (req,res) => { if (!await api.handle(req,res,new URL(req.url,'http://localhost'))) res.writeHead(418).end(); });
  await new Promise(r => server.listen(0,'127.0.0.1',r)); const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => { await new Promise(r => server.close(r)); await api.close(); fs.rmSync(dir,{ recursive:true }); });
  const call = async (method, route, data, headers = {}) => { const r = await fetch(origin + '/api/' + route,{ method, headers:{ ...(method === 'GET' ? {} : { origin, 'Content-Type':'application/json' }), ...headers }, body:data && JSON.stringify(data) }); return { status:r.status, headers:r.headers, body:r.headers.get('content-type') === 'image/jpeg' ? Buffer.from(await r.arrayBuffer()) : await r.json() }; };
  const post = (route, data) => call('POST','menus' + route,data), open = async () => (await call('GET','menus?city=dalian')).body, mine = async key => (await post('/mine',{ key })).body;
  const send = (over = {}, key = A) => post('',{ place:'port', dish:'가리비찜', price:36, photo:good, own:true, key, ...over }), had = (key, on = true, dish = '가리비찜') => post('/had',{ place:'port', dish, had:on, key });
  const login = async () => { const cookie = (await call('POST','desk/login',{ password })).headers.get('set-cookie').split(';')[0]; return { get:route => call('GET',route,null,{ cookie }), act:(id,act) => call('POST','desk',{ of:'menu', id, act },{ cookie }) }; };
  return { call, post, open, mine, send, had, login, clock, store };
}
function both(name, fn) {
  test(name + ' (SQLite)',async t => fn(await setup(t)));
  test(name + ' (Postgres)',async t => { const pg = await postgres(); if (!pg) return t.skip('npm install을 하면 시험해요'); return fn(await setup(t,pg)); });
}

test('메뉴 규칙: 이름은 20자까지, 가격은 비우거나 1~9999 정수', () => {
  for (const [dish,price] of [['가리비찜',null],['면',10],['조개볶음 큰 것',9999]]) assert.equal(menuProblem({ dish, price }),null);
  for (const [dish,price,k] of [['',1,'dish'],['가'.repeat(21),1,'dish'],['www.example.com',1,'dish'],['병신',1,'dish'],['면',0,'price'],['면',1.5,'price'],['면','10','price'],['면',10000,'price']]) assert.equal(menuProblem({ dish, price })[0],k,dish + price);
});
both('사진은 확인한 뒤 모두에게 보이고, 그 전에는 올린 기기에만 보인다', async ({ call, post, send, open, mine, login }) => {
  const { status, body:{ id, state } } = await send(); assert.equal(status,200); assert.equal(state,'pending'); assert.equal((await send()).body.id,id,'다시 보내도 한 장'); assert.equal((await mine(A)).items.length,1);
  assert.deepEqual((await open()).items,[]); assert.equal((await call('GET','menus/photo?id=' + id)).status,404); assert.equal((await call('GET','desk/photo?id=' + id)).status,401);
  assert.equal((await post('/mine/photo',{ id, key:A })).body.photo,good); assert.equal((await post('/mine/photo',{ id, key:B })).status,404);
  const desk = await login(), item = (await desk.get('desk')).body.items[0]; assert.equal(item.of,'menu'); assert.ok(!item.photo); assert.equal((await desk.get('desk/photo?id=' + id)).body.toString('base64'),good);
  await desk.act(id,'publish'); assert.deepEqual((await open()).items,[{ id, place:'port', dish:'가리비찜', price:36, month:'2026-12' }]);
  const shot = await call('GET','menus/photo?id=' + id); assert.equal(shot.headers.get('content-type'),'image/jpeg'); assert.match(shot.headers.get('cache-control'),/max-age=3600/); assert.equal(shot.body.toString('base64'),good);
  assert.equal((await call('DELETE','menus?id=' + id,{ key:B })).status,404); assert.equal((await call('DELETE','menus?id=' + id,{ key:A })).status,200); assert.equal((await call('GET','menus/photo?id=' + id)).status,404);
});
both('있었어요는 한 기기에 하나이고 바로 센다', async ({ had, open, mine, login, send }) => {
  await had(A); await had(A); await had(B); await had(C,false); assert.deepEqual((await open()).votes,[{ place:'port', dish:'가리비찜', yes:2, no:1 }]); assert.deepEqual((await mine(C)).votes,[{ place:'port', dish:'가리비찜', had:false }]);
  await had(C); await had(B,null); assert.deepEqual((await open()).votes,[{ place:'port', dish:'가리비찜', yes:2, no:0 }]);
  const { body:{ id } } = await send(); await (await login()).act(id,'block'); assert.equal((await open()).votes[0].yes,1,'막은 기기는 세지 않는다'); assert.equal((await had(A)).status,403); assert.equal((await send({ dish:'다른 메뉴' })).status,403); assert.equal((await mine(A)).items[0].state,'rejected');
});
both('두 기기가 신고하면 숨기고, 거절한 사진은 30일 뒤 지운다', async ({ call, post, send, open, login, clock, store, mine }) => {
  const { body:{ id } } = await send(), desk = await login(), flag = key => post('/flag',{ id, key, reason:'privacy' }); assert.equal((await flag(B)).status,404); await desk.act(id,'publish');
  assert.equal((await flag(A)).status,400); await flag(B); await flag(B); assert.equal((await open()).items.length,1); await flag(C); assert.equal((await open()).items.length,0); assert.equal((await call('GET','menus/photo?id=' + id)).status,404);
  assert.deepEqual((await desk.get('desk')).body.items[0].flags,['privacy','privacy']); await desk.act(id,'publish'); assert.equal((await open()).items.length,1); await desk.act(id,'reject'); clock.t += 31 * 86400000; await mine(B); assert.equal(await store.menu(id),undefined);
});
test('휴대폰이 붙인 EXIF를 떼면 나머지는 그대로다', () => { assert.equal(cleanJpeg(jpeg({ extra:[exif] })),good); assert.equal(cleanJpeg(good),good); });
both('위치가 든 사진, 사진이 아닌 것, 너무 큰 것은 받지 않는다', async ({ call, send, had }) => {
  for (const [why,over] of Object.entries({ 위치:{ photo:jpeg({ extra:[exif] }) }, 글:{ photo:Buffer.from('<script>'.repeat(200)).toString('base64') }, 크기:{ photo:jpeg({ w:4000 }) }, 작음:{ photo:jpeg({ w:20 }) }, 동의:{ own:false }, 장소:{ place:'없는 곳' }, 숙소:{ place:'hotel-dalian-x' }, 이름:{ dish:'' }, 값:{ price:-1 }, 열쇠:{ key:'짧음' } })) assert.equal((await send(over)).status,400,why);
  assert.equal((await send({ photo:'A'.repeat(300000) })).status,413); assert.equal((await send({ photo:jpeg({ pad:149000 }) })).status,200,'큰 사진도 한도 안이면 받는다');
  assert.equal((await call('GET','menus?city=seoul')).status,400); assert.equal((await had(A,'yes')).status,400); assert.equal((await had(A,true,'')).status,400);
});
