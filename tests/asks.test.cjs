'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const { createReports, sqliteStore, postgresStore } = require('../reports.cjs'), { askProblem, quickAnswers, alike, aboutOf, cityAsk } = require('../report-rules.js'), postgres = require('./postgres.cjs');
const password = 'test-desk-password', [A,B,C,D] = ['a','b','c','d'].map(k => k.repeat(64));

async function setup(t, pg) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'asks-tmp-')), clock = { t:Date.UTC(2026,11,28,3) }; let store = sqliteStore(path.join(dir,'private','r.sqlite'));
  if (pg) { store.close(); const { Pool, types } = require('pg'), pool = new Pool({ connectionString:pg.url, max:1, types:{ getTypeParser:(id,f) => id === 20 ? Number : types.getTypeParser(id,f) } }); store = { ...postgresStore(pool), close:async () => { await pool.end(); await pg.stop(); } }; }
  const api = createReports({ store, places:[{ id:'bund' },{ city:'dalian', id:'port' }], hotels:[{ id:'hotel-dalian-x', city:'dalian' }], password, now:() => clock.t, ipOf:() => '10.0.0.1' });
  const server = http.createServer(async (req,res) => { if (!await api.handle(req,res,new URL(req.url,'http://localhost'))) res.writeHead(418).end(); });
  await new Promise(r => server.listen(0,'127.0.0.1',r)); const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => { await new Promise(r => server.close(r)); await api.close(); fs.rmSync(dir,{ recursive:true }); });
  const call = async (method, route, data, headers = {}) => { const r = await fetch(origin + '/api/' + route,{ method, headers:{ ...(method === 'GET' ? {} : { origin, 'Content-Type':'application/json' }), ...headers }, body:data && JSON.stringify(data) }); return { status:r.status, headers:r.headers, body:await r.json() }; };
  const post = (route, data) => call('POST','asks' + route,data), open = async () => (await call('GET','asks?city=dalian')).body.items, mine = async key => (await post('/mine',{ key })).body;
  const ask = (text = '혼자 가도 돼요?', key = A, place = 'port') => post('',{ place, text, key });
  const login = async () => { const cookie = (await call('POST','desk/login',{ password })).headers.get('set-cookie').split(';')[0]; return { items:async () => (await call('GET','desk',null,{ cookie })).body.items, act:data => call('POST','desk',{ of:'ask', ...data },{ cookie }) }; };
  return { call, post, open, mine, ask, login, clock, store };
}
function both(name, fn) {
  test(name + ' (SQLite)',async t => fn(await setup(t)));
  test(name + ' (Postgres)',async t => { const pg = await postgres(); if (!pg) return t.skip('npm install을 하면 시험해요'); return fn(await setup(t,pg)); });
}

test('물어보기 규칙: 길이, 연락처, 거친 말을 거르고 흔한 질문은 통과한다', () => {
  for (const s of ['','가','한'.repeat(61),'카톡 아이디 kim','010 1234 5678','www.example.com 어때요?','여기 시 발 비싸요','병신 같은 곳이에요']) assert.notEqual(askProblem(s),'',s);
  for (const s of ['혼자 가도 돼요?','한'.repeat(60),'시발점이 어디예요?','불이 꺼져 있나요?','2호선에서 가까워요?']) assert.equal(askProblem(s),'',s);
  assert.equal(askProblem('한'.repeat(80),true),''); assert.notEqual(askProblem('한'.repeat(81),true),'');
});
test('누르기만 하면 되는 질문을 알아본다', () => {
  for (const [q,yes] of [['아이 의자 있어요?','있어요'],['카드 돼요?','돼요'],['혼자 가도 되나요?','돼요'],['많이 매워요?','네, 맞아요'],['알리페이만 되나요?','네, 맞아요']]) assert.equal(quickAnswers(q)?.[0],yes,q);
  for (const q of ['얼마나 기다려요?','어디에서 내려요?','뭐가 맛있어요?','몇 시에 열어요?','메뉴 추천해 주세요']) assert.equal(quickAnswers(q),null,q);
});
test('비슷한 질문을 찾는다', () => {
  const others = [{ text:'혼자 가도 자리 줘요?' },{ text:'외국 카드로 계산돼요?' },{ text:'한국어 메뉴판 있어요?' }];
  assert.equal(alike('알리페이만 되나요?',others)[0],others[1]); assert.equal(alike('혼밥 가능해요?',others)[0],others[0]); assert.deepEqual(alike('바다가 보여요?',others),[]); assert.deepEqual(alike('',others),[]);
  assert.equal(alike('밤늦게 택시 잡혀요?',[{ text:'밤 11시에도 공항 택시 있어요?' }]).length,1);
});

both('질문과 답은 바로 보이고, 물어본 기기는 답을 알 수 있다', async ({ call, post, ask, open, mine, clock }) => {
  const { status, body:{ id } } = await ask(); assert.equal(status,200); assert.equal((await ask()).body.id,id,'다시 보내도 하나');
  assert.deepEqual(await open(),[{ id, place:'port', text:'혼자 가도 돼요?', day:'2026-12-28', same:0, answers:[] }]);
  clock.t += 86400000; const a = await post('/answer',{ id, text:'돼요', key:B }); assert.equal(a.status,200);
  await post('/answer',{ id, text:'네, 혼자 갔어요', key:B }); await post('/answer',{ id, text:'저도 혼자 갔어요', key:C });
  assert.deepEqual((await open())[0].answers.map(x => [x.text,x.day]),[['네, 혼자 갔어요','2026-12-29'],['저도 혼자 갔어요','2026-12-29']],'한 기기는 답을 고쳐 쓴다');
  const me = await mine(A); assert.equal(me.items[0].answers.length,2); assert.equal((await mine(B)).answers[0].up,id); assert.equal((await mine(D)).items.length,0);
  assert.ok(!JSON.stringify(await open()).includes('device')); assert.match((await call('GET','asks?city=dalian')).headers.get('cache-control'),/s-maxage=60/);
  assert.deepEqual((await call('GET','asks?city=shanghai')).body.items,[]); assert.equal((await ask('조용해요?',A,'hotel-dalian-x')).status,200);
});
both('장소가 없는 질문은 도시에 남기고, 별점은 받지 않는다', async ({ call, post, ask, open }) => {
  const a = await ask('밤에도 택시 있어요?',A,'@dalian/taxi'), b = await ask('밤에도 택시 있어요?',A,'@shanghai/taxi'); assert.equal(a.status,200); assert.notEqual(a.body.id,b.body.id,'도시마다 따로');
  await post('/answer',{ id:a.body.id, text:'있어요', key:B }); const [q] = await open(); assert.equal(q.place,'@dalian/taxi'); assert.equal(q.answers.length,1);
  for (const place of ['@dalian/x','@seoul/taxi','@dalian','@dalian/constructor']) assert.equal((await ask('택시 있어요?',A,place)).status,400,place);
  assert.equal((await call('POST','ratings',{ place:'@dalian/taxi', stars:4, name:'고구마', text:'', key:A })).status,400);
});
test('질문의 이야깃거리를 미리 고른다', () => {
  for (const [q,k] of [['밤늦게 공항 택시 잡혀요?','taxi'],['택시비 얼마예요?','taxi'],['12월에 얼마나 추워요?','weather'],['알리페이만 되나요?','money'],['유심 어디서 사요?','net'],['어느 동네에 묵는 게 좋아요?','stay'],['아이와 갈 만해요?','etc'],['','etc']]) assert.equal(aboutOf(q),k,q);
  assert.deepEqual(cityAsk('@weihai/taxi'),{ city:'weihai', about:'taxi' }); assert.equal(cityAsk('wh-wego'),null); assert.equal(cityAsk('@weihai/toString'),null);
});
both('나도 궁금했어요는 한 기기에 한 번이고 되돌릴 수 있다', async ({ post, ask, open, mine }) => {
  const { body:{ id } } = await ask(), same = (key,on = true) => post('/same',{ id, key, on });
  await same(B); await same(B); await same(C); assert.equal((await open())[0].same,2); assert.deepEqual((await mine(B)).same,[id]);
  await same(B,false); assert.equal((await open())[0].same,1); assert.equal((await same(A)).status,400,'내 질문에는 누를 수 없다');
});
both('내 글만 지우고, 질문을 지우면 답도 사라진다', async ({ call, post, ask, open, store }) => {
  const { body:{ id } } = await ask(), { body:{ id:a } } = await post('/answer',{ id, text:'돼요', key:B }), del = (id,key) => call('DELETE','asks?id=' + id,{ key });
  assert.equal((await del(id,B)).status,404); assert.equal((await del(a,B)).status,200); await post('/answer',{ id, text:'돼요', key:B }); await post('/same',{ id, key:C, on:true });
  assert.equal((await del(id,A)).status,200); assert.deepEqual(await open(),[]); assert.deepEqual(await store.answers('dalian'),[]); assert.equal((await post('/answer',{ id, text:'돼요', key:C })).status,404);
});
both('두 기기가 신고하면 숨기고, 운영자가 되살리거나 답한다', async ({ post, ask, open, login, mine }) => {
  const { body:{ id } } = await ask(), desk = await login(), flag = (id,key) => post('/flag',{ id, key, reason:'wrong' });
  assert.equal((await flag(id,A)).status,400); await flag(id,B); await flag(id,B); assert.equal((await open()).length,1); await flag(id,C); assert.equal((await open()).length,0);
  assert.deepEqual((await desk.items())[0].flags,['wrong','wrong']); await desk.act({ id, act:'publish' }); assert.equal((await open()).length,1);
  assert.equal((await desk.act({ id, act:'answer', text:'카톡 아이디 kim' })).status,400); assert.equal((await desk.act({ id, act:'answer', text:'혼자 가도 돼요' })).status,200);
  const [answer] = (await open())[0].answers; assert.equal(answer.desk,true); assert.equal((await mine(A)).items[0].answers[0].desk,true);
  await flag(answer.id,B); await flag(answer.id,C); assert.equal((await open())[0].answers.length,1,'운영자의 답은 저절로 숨기지 않는다');
  const rows = await desk.items(); assert.equal(rows.find(r => !r.up).answers,1); assert.equal(rows.find(r => r.up).question,'혼자 가도 돼요?');
  await desk.act({ id:answer.id, act:'reject' }); assert.equal((await open())[0].answers.length,0); assert.equal((await desk.act({ id, act:'answer', text:'다시 답해요' })).status,200);
});
both('막은 기기의 글은 모두 내리고, 거절한 글은 30일 뒤 지운다', async ({ post, ask, open, login, mine, clock, store }) => {
  const { body:{ id } } = await ask(); await ask('줄이 길어요?'); const desk = await login(); await desk.act({ id, act:'block' });
  assert.deepEqual(await open(),[]); assert.equal((await ask('또 물어요?')).status,403); assert.equal((await mine(A)).items[0].state,'rejected');
  clock.t += 31 * 86400000; await mine(B); assert.equal(await store.ask(id),undefined);
});
both('하루 한도와 잘못된 요청', async ({ call, post, ask }) => {
  for (const [text,key,place] of [['전화 01012345678',A,'port'],['혼자 가도 돼요?','짧음','port'],['혼자 가도 돼요?',A,'없는 곳'],[1,A,'port']]) assert.equal((await ask(text,key,place)).status,400);
  assert.equal((await call('GET','asks?city=seoul')).status,400); assert.equal((await post('/answer',{ id:'f'.repeat(32), text:'돼요', key:A })).status,404); assert.equal((await call('POST','desk',{ of:'ask', id:'f'.repeat(32), act:'reject' })).status,401);
  for (let i = 0; i < 10; i++) assert.equal((await ask(`질문 ${i}번이에요?`)).status,200); assert.equal((await ask('열한 번째예요?')).status,429);
});
test('예전 자료를 그대로 두고 물어보기 표를 더한다', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'asks-old-')), file = path.join(dir,'r.sqlite'); t.after(() => fs.rmSync(dir,{ recursive:true }));
  const first = sqliteStore(file); await first.add({ id:'1'.repeat(32), city:'dalian', place:'port', kind:'tip', text:'좋아요', month:'2026-12', device:'d', created:1 }); first.close();
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(file); db.exec('DROP TABLE menu_votes; DROP TABLE menu_flags; DROP TABLE menus; DROP TABLE ask_flags; DROP TABLE ask_same; DROP TABLE asks; PRAGMA user_version=2'); db.close();
  const again = sqliteStore(file); assert.equal((await again.get('1'.repeat(32))).text,'좋아요'); assert.deepEqual(await again.questions('dalian'),[]); again.close();
});
