'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const { createReports, sqliteStore, postgresStore } = require('../reports.cjs'), { tidy, problem, ratingProblem } = require('../report-rules.js');
const places = [{ id:'bund' },{ city:'dalian', id:'port' }], password = 'test-desk-password', A = 'a'.repeat(64), B = 'b'.repeat(64), C = 'c'.repeat(64);
const good = { place:'port', kind:'stop', text:'정문 앞에서 내리세요', month:'2026-12' };

// 같은 시험을 이 PC의 SQLite와 온라인이 쓰는 Postgres에서 한 번씩 한다. Postgres는 npm install을 한 컴퓨터에서만 된다.
const postgres = require('./postgres.cjs');
function both(name, fn) {
  test(name + ' (SQLite)',t => fn(options => setup(t,options)));
  test(name + ' (Postgres)',async t => { const pg = await postgres(); if (!pg) return t.skip('npm install을 하면 시험해요'); return fn(options => setup(t,options,pg)); });
}
function postgresFor(pg) {
  const { Pool, types } = require('pg'), pool = new Pool({ connectionString:pg.url, max:1, types:{ getTypeParser:(id,f) => id === 20 ? Number : types.getTypeParser(id,f) } });
  return { ...postgresStore(pool), dump:async () => JSON.stringify((await pool.query('SELECT * FROM hits')).rows), close:async () => { await pool.end(); await pg.stop(); } };
}
async function setup(t, options = {}, pg) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'reports-tmp-')), file = path.join(dir,'private','r.sqlite'), clock = { t:Date.UTC(2026,11,28,3) }, who = { ip:'10.0.0.1' };
  const store = pg ? postgresFor(pg) : { ...sqliteStore(file), dump:async () => fs.readFileSync(file,'latin1') }, api = createReports({ store, places, hotels:[{ id:'hotel-dalian-x', city:'dalian' }], password, now:() => clock.t, ipOf:() => who.ip, ...options });
  const server = http.createServer(async (req,res) => { if (!await api.handle(req,res,new URL(req.url,'http://localhost'))) res.writeHead(418).end(); });
  await new Promise(r => server.listen(0,'127.0.0.1',r)); const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => { await new Promise(r => server.close(r)); await api.close(); fs.rmSync(dir,{ recursive:true }); });
  async function call(method, route, data, headers = {}) {
    const r = await fetch(origin + '/api/' + route,{ method, headers:{ ...(method === 'GET' ? {} : { origin, 'Content-Type':'application/json' }), ...headers }, body:data && JSON.stringify(data) });
    return { status:r.status, headers:r.headers, body:JSON.parse(await r.text() || 'null') };
  }
  const send = (over = {}, key = A) => call('POST','reports',{ ...good, key, ...over });
  const open = async () => (await call('GET','reports?city=dalian')).body.items;
  const login = async (pw = password) => { const r = await call('POST','desk/login',{ password:pw }); return { ...r, cookie:r.headers.get('set-cookie')?.split(';')[0] }; };
  return { call, send, open, login, clock, who, store, file };
}

test('규칙: 연락처, 주소, 위치 숫자는 막고 흔한 문장은 통과한다', () => {
  for (const s of ['전화 0411-8263 1234','010 1234 5678','０１０１２３４５６７８','www.example.com 참고','예약은 shop.cn','위챗: abcd','카톡 아이디 kim','@myshop 팔로우','121.6438, 38.9216','한'.repeat(81),'가','']) assert.notEqual(problem('tip',tidy(s)),'',s);
  for (const s of ['저녁 6시 전에 가면 덜 기다려요','10:00-22:00 영업이에요','2026.12.28에 다녀왔어요','위챗페이만 받아요','1인 128위안, 2인 238위안','2호선 라인 끝 출구','한'.repeat(80)]) assert.equal(problem('tip',tidy(s)),'',s);
  assert.equal(problem('search','天天渔港（延安路店）'),''); assert.notEqual(problem('search','톈톈위강'),''); assert.notEqual(problem('search','天天渔港 맛집'),'');
  assert.equal(problem('closed',''),''); assert.notEqual(problem('constructor','글자예요'),''); assert.equal(tidy(' a\n\u202eb\u200b  c '),'a b c');
});

both('승인 전에는 쓴 기기에만 보이고, 승인하면 모두에게 보인다', async setup => {
  const { call, send, open, login } = await setup(), r = await send(); assert.equal(r.status,200); assert.equal(r.body.state,'pending');
  assert.deepEqual(await open(),[]); assert.equal((await call('POST','reports/mine',{ key:A })).body.items.length,1); assert.equal((await call('POST','reports/mine',{ key:B })).body.items.length,0);
  assert.equal((await send()).body.id,r.body.id,'다시 보내도 한 건');
  const { cookie } = await login(); assert.equal((await call('POST','desk',{ id:r.body.id, act:'publish' },{ cookie })).status,200);
  const [item] = await open(); assert.deepEqual(item,{ id:r.body.id, ...good }); assert.equal((await call('GET','reports?city=shanghai')).body.items.length,0);
  assert.match((await call('GET','reports?city=dalian')).headers.get('cache-control'),/s-maxage=60/);
});

both('남의 제보는 지울 수 없고 내 것은 지운다', async setup => {
  const { call, send } = await setup(), { body:{ id } } = await send();
  assert.equal((await call('DELETE','reports?id=' + id,{ key:B })).status,404); assert.equal((await call('DELETE','reports?id=' + id,{ key:A })).status,200);
  assert.equal((await call('POST','reports/mine',{ key:A })).body.items.length,0);
});

both('운영자 화면은 비밀번호 없이 열리지 않는다', async setup => {
  const { call, send, login, clock } = await setup(), { body:{ id } } = await send();
  assert.equal((await call('GET','desk')).status,401); assert.equal((await call('POST','desk',{ id, act:'publish' })).status,401);
  assert.equal((await call('GET','desk',null,{ cookie:`godabi_desk=${clock.t + 1000}.${'0'.repeat(64)}` })).status,401);
  assert.equal((await login('wrong-password')).status,401);
  const { cookie, headers } = await login(); assert.match(headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  const desk = await call('GET','desk',null,{ cookie }); assert.equal(desk.body.items.length,1); assert.equal(desk.body.items[0].device.length,6);
  clock.t += 13 * 3600000; assert.equal((await call('GET','desk',null,{ cookie })).status,401,'12시간 뒤에는 잠긴다');
  for (let i = 0; i < 20; i++) await login('wrong-password'); assert.equal((await login()).status,429);
});

both('비밀번호를 정하지 않으면 운영자 화면을 쓸 수 없다', async setup => {
  const { call, login } = await setup({ password:'' }); assert.equal((await login('')).status,503); assert.equal((await call('GET','desk')).status,503);
});

both('두 기기가 신고하면 숨기고, 운영자가 되살릴 수 있다', async setup => {
  const { call, send, open, login } = await setup(), { body:{ id } } = await send(), { cookie } = await login(), flag = (key,reason = 'wrong') => call('POST','flags',{ id, key, reason });
  assert.equal((await flag(B)).status,404,'공개 전에는 신고할 수 없다'); await call('POST','desk',{ id, act:'publish' },{ cookie });
  assert.equal((await flag(A)).status,400); assert.equal((await flag(B,'x')).status,400);
  await flag(B); await flag(B); assert.equal((await open()).length,1,'한 기기가 여러 번 신고해도 숨기지 않는다'); await flag(C,'abuse'); assert.equal((await open()).length,0);
  assert.deepEqual((await call('GET','desk',null,{ cookie })).body.items[0].flags.sort(),['abuse','wrong']);
  await call('POST','desk',{ id, act:'publish' },{ cookie }); assert.equal((await open()).length,1); await flag(B); assert.equal((await open()).length,1,'되살리면 신고 수도 처음부터');
});

both('막은 기기는 보낼 수 없고, 풀면 다시 보낸다', async setup => {
  const { call, send, login } = await setup(), { body:{ id } } = await send(); await send({ text:'다른 제보예요' }); const { cookie } = await login();
  await call('POST','desk',{ id, act:'block' },{ cookie }); const desk = (await call('GET','desk',null,{ cookie })).body; assert.equal(desk.items.length,0); assert.equal(desk.blocked,1);
  assert.equal((await send({ text:'또 보내요' })).status,403); assert.equal((await send({},B)).status,200); await call('POST','desk',{ act:'unblock' },{ cookie }); assert.equal((await send({ text:'또 보내요' })).status,200);
});

both('하루 한도, 거절한 글 정리, IP 원문을 남기지 않기', async setup => {
  const { call, send, login, clock, who, store } = await setup(); let first;
  for (let i = 0; i < 10; i++) { const r = await send({ text:'제보 ' + i }); assert.equal(r.status,200); first ??= r.body.id; }
  assert.equal((await send({ text:'열한 번째' })).status,429);
  for (let i = 0; i < 20; i++) assert.equal((await send({ text:'여러 기기 ' + i },i.toString(16).padStart(64,'0'))).status,200);
  assert.equal((await send({},B)).status,429,'같은 IP는 30개까지'); who.ip = '10.0.0.2'; assert.equal((await send({},B)).status,200);
  const kept = await store.dump(); assert.match(kept,/device:/); assert.ok(!kept.includes('10.0.0.'));
  const { cookie } = await login(); await call('POST','desk',{ id:first, act:'reject' },{ cookie });
  clock.t += 29 * 86400000; await call('POST','reports/mine',{ key:A }); assert.ok(await store.get(first)); clock.t += 2 * 86400000; await call('POST','reports/mine',{ key:A }); assert.equal(await store.get(first),undefined);
});

both('잘못된 요청은 받지 않는다', async setup => {
  const { call, send } = await setup();
  for (const over of [{ place:'없는 곳' },{ kind:'__proto__' },{ text:'전화 01012345678' },{ text:1 },{ month:'2027-02' },{ month:'2024-11' },{ month:'2026-13' },{ key:'짧음' }]) assert.equal((await send(over)).status,400,JSON.stringify(over));
  assert.equal((await call('POST','reports',{ ...good, key:A },{ origin:'https://evil.example' })).status,403); assert.equal((await call('POST','reports',{ ...good, key:A },{ 'Content-Type':'text/plain' })).status,415);
  assert.equal((await send({ text:'가'.repeat(5000) })).status,413); assert.equal((await call('GET','reports?city=seoul')).status,400); assert.equal((await call('PUT','reports',{})).status,404); assert.equal((await call('GET','reportsx')).status,418);
});

test('별점 규칙: 반 점 단위, 한줄평은 비워도 되고 별명은 꼭 적는다', () => {
  const ok = { stars:4.5, name:'고구마', text:'' };
  for (const stars of [.5,1,3.5,5]) assert.equal(ratingProblem({ ...ok, stars }),null);
  for (const stars of [0,5.5,4.2,-1,NaN,'4',null]) assert.equal(ratingProblem({ ...ok, stars })[0],'stars');
  for (const name of ['','가','한'.repeat(11),'010 1234 5678']) assert.equal(ratingProblem({ ...ok, name })[0],'name',name);
  assert.equal(ratingProblem({ ...ok, text:'www.example.com' })[0],'text');
});

both('별점은 사람마다 장소에 하나이고 바로 평균에 든다. 한줄평은 확인한 뒤 보인다', async setup => {
  const { call, login } = await setup(), rate = (key,over) => call('POST','ratings',{ place:'port', stars:4.5, name:'고구마', text:'', key, ...over }), get = async () => (await call('GET','ratings?city=dalian')).body;
  const a = await rate(A,{ text:'노을이 예뻐요' }); assert.equal(a.body.state,'pending'); assert.equal((await rate(B,{ stars:3 })).body.state,'public');
  assert.deepEqual(await get(),{ totals:[{ place:'port', stars:3.75, count:2 }], items:[] });
  const { cookie } = await login(), desk = (act,id = a.body.id) => call('POST','desk',{ of:'rating', id, act },{ cookie });
  assert.deepEqual((await call('GET','desk',null,{ cookie })).body.items.map(r => [r.of,r.stars,r.text]),[['rating',4.5,'노을이 예뻐요']]);
  await desk('publish'); assert.deepEqual((await get()).items,[{ id:a.body.id, place:'port', stars:4.5, name:'고구마', text:'노을이 예뻐요', month:'2026-12' }]);
  assert.deepEqual((await rate(A,{ text:'노을이 예뻐요', stars:5 })).body,{ id:a.body.id, state:'public' },'별점만 고치면 그대로 공개');
  assert.equal((await get()).totals[0].stars,4); assert.equal((await get()).totals[0].count,2);
  assert.equal((await rate(A,{ text:'다시 가고 싶어요' })).body.state,'pending'); assert.equal((await get()).items.length,0);
  await desk('reject'); assert.equal((await get()).totals[0].count,2,'한줄평을 숨겨도 별점은 남는다');
  assert.equal((await call('POST','ratings/mine',{ key:A })).body.items[0].state,'rejected');
  assert.equal((await call('DELETE','ratings?id=' + a.body.id,{ key:B })).status,404); assert.equal((await call('DELETE','ratings?id=' + a.body.id,{ key:A })).status,200);
  assert.equal((await get()).totals[0].count,1); assert.equal((await rate(A,{ place:'hotel-dalian-x' })).status,200);
  assert.equal((await rate(A,{ place:'없는곳' })).status,400); assert.equal((await rate(A,{ stars:4.2 })).status,400);
});

both('두 사람이 신고하면 한줄평을 숨기고, 막은 기기의 별점은 평균에서 뺀다', async setup => {
  const { call, login } = await setup(), { body:{ id } } = await call('POST','ratings',{ place:'port', stars:1, name:'고구마', text:'별로예요', key:A }), { cookie } = await login(), get = async () => (await call('GET','ratings?city=dalian')).body;
  const flag = key => call('POST','ratings/flag',{ id, key, reason:'abuse' });
  assert.equal((await flag(B)).status,404); await call('POST','desk',{ of:'rating', id, act:'publish' },{ cookie });
  assert.equal((await flag(A)).status,400); await flag(B); await flag(B); assert.equal((await get()).items.length,1); await flag(C); assert.equal((await get()).items.length,0);
  await call('POST','desk',{ of:'rating', id, act:'block' },{ cookie }); assert.deepEqual((await get()).totals,[]);
  assert.equal((await call('POST','ratings',{ place:'port', stars:2, name:'고구마', text:'', key:A })).status,403);
});

test('예전 제보 자료를 그대로 두고 별점 표를 더한다', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'reports-old-')), file = path.join(dir,'r.sqlite'); t.after(() => fs.rmSync(dir,{ recursive:true }));
  const first = sqliteStore(file); await first.add({ id:'1'.repeat(32), city:'dalian', device:'d', created:1, ...good }); first.close();
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(file); db.exec('DROP TABLE menu_votes; DROP TABLE menu_flags; DROP TABLE menus; DROP TABLE ask_flags; DROP TABLE ask_same; DROP TABLE asks; DROP TABLE rating_flags; DROP TABLE ratings; PRAGMA user_version=1'); db.close();
  const again = sqliteStore(file); assert.equal((await again.get('1'.repeat(32))).text,good.text); assert.deepEqual(await again.totals('dalian'),[]); again.close();
});

test('온라인 함수: DB가 없으면 503, 있으면 표를 만들고 요청을 이어 준다', async t => {
  const pg = await postgres(); if (!pg) return t.skip('npm install을 하면 시험해요');
  const { default:online, close } = await import('../api/index.mjs'), base = 'https://godabi.example', env = { ...process.env };
  t.after(async () => { await close(); await pg.stop(); for (const k of ['DATABASE_URL','DESK_PASSWORD']) if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; });
  const call = async (method, route, data, headers = {}) => { const r = await online.fetch(new Request(base + '/api/' + route,{ method, headers:{ host:'godabi.example', 'x-real-ip':'10.0.0.9', ...(data && { origin:base, 'content-type':'application/json' }), ...headers }, body:data && JSON.stringify(data) })); return { status:r.status, headers:r.headers, body:await r.json() }; };
  delete process.env.DATABASE_URL; assert.equal((await call('GET','ratings?city=weihai')).status,503);
  Object.assign(process.env,{ DATABASE_URL:pg.url, DESK_PASSWORD:password });
  const first = await Promise.all([call('GET','ratings?city=weihai'),call('GET','reports?city=weihai')]); assert.deepEqual(first.map(r => r.status),[200,200]); assert.match(first[0].headers.get('cache-control'),/s-maxage=60/);
  const sent = await call('POST','ratings',{ place:'wh-xingfumen', stars:4.5, name:'고구마', text:'바다가 좋아요', key:A }); assert.equal(sent.status,200,JSON.stringify(sent.body));
  assert.deepEqual((await call('GET','ratings?city=weihai')).body,{ totals:[{ place:'wh-xingfumen', stars:4.5, count:1 }], items:[] });
  assert.equal((await call('POST','ratings',{ place:'wh-xingfumen', stars:1, name:'고구마', text:'', key:B },{ origin:'https://evil.example' })).status,403);
  assert.equal((await call('POST','ratings',{ text:'가'.repeat(5000) })).status,413); assert.equal((await call('GET','desk')).status,401); assert.equal((await call('GET','index.mjs')).status,404);
  const login = await call('POST','desk/login',{ password }); assert.match(login.headers.get('set-cookie'),/Secure/);
  assert.equal((await call('GET','desk',null,{ cookie:login.headers.get('set-cookie').split(';')[0] })).body.items[0].text,'바다가 좋아요');
});
