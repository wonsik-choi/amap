'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const { createReports, sqliteStore } = require('../reports.cjs'), { tidy, problem } = require('../report-rules.js');
const places = [{ id:'bund' },{ city:'dalian', id:'port' }], password = 'test-desk-password', A = 'a'.repeat(64), B = 'b'.repeat(64), C = 'c'.repeat(64);
const good = { place:'port', kind:'stop', text:'정문 앞에서 내리세요', month:'2026-12' };

async function setup(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'reports-tmp-')), file = path.join(dir,'private','r.sqlite'), clock = { t:Date.UTC(2026,11,28,3) }, who = { ip:'10.0.0.1' };
  const store = sqliteStore(file), api = createReports({ store, places, password, now:() => clock.t, ipOf:() => who.ip, ...options });
  const server = http.createServer(async (req,res) => { if (!await api.handle(req,res,new URL(req.url,'http://localhost'))) res.writeHead(418).end(); });
  await new Promise(r => server.listen(0,'127.0.0.1',r)); const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => { await new Promise(r => server.close(r)); api.close(); fs.rmSync(dir,{ recursive:true }); });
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

test('승인 전에는 쓴 기기에만 보이고, 승인하면 모두에게 보인다', async t => {
  const { call, send, open, login } = await setup(t), r = await send(); assert.equal(r.status,200); assert.equal(r.body.state,'pending');
  assert.deepEqual(await open(),[]); assert.equal((await call('POST','reports/mine',{ key:A })).body.items.length,1); assert.equal((await call('POST','reports/mine',{ key:B })).body.items.length,0);
  assert.equal((await send()).body.id,r.body.id,'다시 보내도 한 건');
  const { cookie } = await login(); assert.equal((await call('POST','desk',{ id:r.body.id, act:'publish' },{ cookie })).status,200);
  const [item] = await open(); assert.deepEqual(item,{ id:r.body.id, ...good }); assert.equal((await call('GET','reports?city=shanghai')).body.items.length,0);
  assert.match((await call('GET','reports?city=dalian')).headers.get('cache-control'),/s-maxage=300/);
});

test('남의 제보는 지울 수 없고 내 것은 지운다', async t => {
  const { call, send } = await setup(t), { body:{ id } } = await send();
  assert.equal((await call('DELETE','reports?id=' + id,{ key:B })).status,404); assert.equal((await call('DELETE','reports?id=' + id,{ key:A })).status,200);
  assert.equal((await call('POST','reports/mine',{ key:A })).body.items.length,0);
});

test('운영자 화면은 비밀번호 없이 열리지 않는다', async t => {
  const { call, send, login, clock } = await setup(t), { body:{ id } } = await send();
  assert.equal((await call('GET','desk')).status,401); assert.equal((await call('POST','desk',{ id, act:'publish' })).status,401);
  assert.equal((await call('GET','desk',null,{ cookie:`godabi_desk=${clock.t + 1000}.${'0'.repeat(64)}` })).status,401);
  assert.equal((await login('wrong-password')).status,401);
  const { cookie, headers } = await login(); assert.match(headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  const desk = await call('GET','desk',null,{ cookie }); assert.equal(desk.body.items.length,1); assert.equal(desk.body.items[0].device.length,6);
  clock.t += 13 * 3600000; assert.equal((await call('GET','desk',null,{ cookie })).status,401,'12시간 뒤에는 잠긴다');
  for (let i = 0; i < 20; i++) await login('wrong-password'); assert.equal((await login()).status,429);
});

test('비밀번호를 정하지 않으면 운영자 화면을 쓸 수 없다', async t => {
  const { call, login } = await setup(t,{ password:'' }); assert.equal((await login('')).status,503); assert.equal((await call('GET','desk')).status,503);
});

test('두 기기가 신고하면 숨기고, 운영자가 되살릴 수 있다', async t => {
  const { call, send, open, login } = await setup(t), { body:{ id } } = await send(), { cookie } = await login(), flag = (key,reason = 'wrong') => call('POST','flags',{ id, key, reason });
  assert.equal((await flag(B)).status,404,'공개 전에는 신고할 수 없다'); await call('POST','desk',{ id, act:'publish' },{ cookie });
  assert.equal((await flag(A)).status,400); assert.equal((await flag(B,'x')).status,400);
  await flag(B); await flag(B); assert.equal((await open()).length,1,'한 기기가 여러 번 신고해도 숨기지 않는다'); await flag(C,'abuse'); assert.equal((await open()).length,0);
  assert.deepEqual((await call('GET','desk',null,{ cookie })).body.items[0].flags.sort(),['abuse','wrong']);
  await call('POST','desk',{ id, act:'publish' },{ cookie }); assert.equal((await open()).length,1); await flag(B); assert.equal((await open()).length,1,'되살리면 신고 수도 처음부터');
});

test('막은 기기는 보낼 수 없고, 풀면 다시 보낸다', async t => {
  const { call, send, login } = await setup(t), { body:{ id } } = await send(); await send({ text:'다른 제보예요' }); const { cookie } = await login();
  await call('POST','desk',{ id, act:'block' },{ cookie }); const desk = (await call('GET','desk',null,{ cookie })).body; assert.equal(desk.items.length,0); assert.equal(desk.blocked,1);
  assert.equal((await send({ text:'또 보내요' })).status,403); assert.equal((await send({},B)).status,200); await call('POST','desk',{ act:'unblock' },{ cookie }); assert.equal((await send({ text:'또 보내요' })).status,200);
});

test('하루 한도, 거절한 글 정리, IP 원문을 남기지 않기', async t => {
  const { call, send, login, clock, who, store, file } = await setup(t); let first;
  for (let i = 0; i < 10; i++) { const r = await send({ text:'제보 ' + i }); assert.equal(r.status,200); first ??= r.body.id; }
  assert.equal((await send({ text:'열한 번째' })).status,429);
  for (let i = 0; i < 20; i++) assert.equal((await send({ text:'여러 기기 ' + i },i.toString(16).padStart(64,'0'))).status,200);
  assert.equal((await send({},B)).status,429,'같은 IP는 30개까지'); who.ip = '10.0.0.2'; assert.equal((await send({},B)).status,200);
  assert.ok(!fs.readFileSync(file).includes('10.0.0.'));
  const { cookie } = await login(); await call('POST','desk',{ id:first, act:'reject' },{ cookie });
  clock.t += 29 * 86400000; await call('POST','reports/mine',{ key:A }); assert.ok(store.get(first)); clock.t += 2 * 86400000; await call('POST','reports/mine',{ key:A }); assert.equal(store.get(first),undefined);
});

test('잘못된 요청은 받지 않는다', async t => {
  const { call, send } = await setup(t);
  for (const over of [{ place:'없는 곳' },{ kind:'__proto__' },{ text:'전화 01012345678' },{ text:1 },{ month:'2027-02' },{ month:'2024-11' },{ month:'2026-13' },{ key:'짧음' }]) assert.equal((await send(over)).status,400,JSON.stringify(over));
  assert.equal((await call('POST','reports',{ ...good, key:A },{ origin:'https://evil.example' })).status,403); assert.equal((await call('POST','reports',{ ...good, key:A },{ 'Content-Type':'text/plain' })).status,415);
  assert.equal((await send({ text:'가'.repeat(5000) })).status,413); assert.equal((await call('GET','reports?city=seoul')).status,400); assert.equal((await call('PUT','reports',{})).status,404); assert.equal((await call('GET','reportsx')).status,418);
});
