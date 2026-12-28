'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { DatabaseSync } = require('node:sqlite');
const { createAccounts } = require('../accounts.cjs');
const places = [{ id:'bund' },{ city:'dalian',id:'port' },{ id:'park' }];
async function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'account-tmp-')), dbPath = path.join(dir,'private','a.sqlite');
  let api = createAccounts({ dbPath,places });
  const server = http.createServer(async (req,res) => {
    if (!await api.handle(req,res,new URL(req.url,'http://localhost'))) res.writeHead(418).end();
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const db = new DatabaseSync(dbPath);
  t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); api.close(); fs.rmSync(dir,{ recursive:true }); });
  async function call(route, method='GET', data, cookie, headers={}) {
    const r = await fetch(origin+'/api/account/'+route,{ method,redirect:'manual',headers:{ origin,'Content-Type':'application/json',...(cookie ? { cookie } : {}),...headers },body:data === undefined ? undefined : JSON.stringify(data) });
    const content = await r.text(); return { status:r.status,headers:r.headers,body:content ? JSON.parse(content) : null };
  }
  return { call, db, origin, reopen() { const next=createAccounts({ dbPath,places }); api.close(); api=next; } };
}
const credentials = { email:'Test@Example.org',password:'test fixture password' };
const email = credentials.email.toLowerCase();
const cookieOf = r => r.headers.get('set-cookie').split(';')[0];

test('private file, migration version and constraints', async t => {
  assert.throws(() => createAccounts({ places,dbPath:path.resolve(__dirname,'../forbidden.sqlite') }),/outside/);
  const { db,reopen } = await setup(t);
  assert.equal(db.prepare('pragma user_version').get().user_version,1);
  assert.throws(() => db.exec("INSERT INTO sessions VALUES('x',42,1)"),/FOREIGN KEY/);
  db.exec('PRAGMA user_version=2'); assert.throws(reopen,/Unsupported/);
  // Restore the operator database after testing refusal of a future version.
  db.exec('PRAGMA user_version=1');
});

test('account lifecycle, private snapshots, restart, expiry and rotation', async t => {
  const { call,db,reopen } = await setup(t);
  assert.deepEqual((await call('me')).body,{ user:null });
  assert.equal((await call('trips')).status,401);
  const a = await call('signup','POST',credentials), c = cookieOf(a);
  assert.equal(a.status,201); assert.deepEqual(a.body,{ user:{email} });
  assert.match(a.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  const { salt,password_hash }=db.prepare('SELECT * FROM users').get();
  assert.equal(salt.length,16); assert.equal(password_hash.length,32);
  assert.notEqual(db.prepare('SELECT token_hash FROM sessions').get().token_hash,c.split('=')[1]);
  assert.equal((await call('signup','POST',credentials)).status,409);
  assert.equal((await call('login','POST',{ ...credentials,password:'wrong password' })).status,401);
  assert.deepEqual((await call('me','GET',undefined,c)).body,a.body);
  const trip = { city:'shanghai',title:'day 1',ids:['park','bund'] };
  for (const ids of [[],['bund','port'],['unknown'],['bund','bund']]) assert.equal((await call('trips','POST',{ ...trip,ids },c)).status,400);
  const saved = await call('trips','POST',trip,c); assert.equal(saved.status,201);
  assert.deepEqual(saved.body,{ id:saved.body.id,...trip });
  reopen(); assert.deepEqual((await call('trips','GET',undefined,c)).body,{ trips:[saved.body] });
  const other = cookieOf(await call('signup','POST',{ ...credentials,email:'other@example.org' }));
  assert.deepEqual((await call('trips','GET',undefined,other)).body,{ trips:[] });
  const route='trips/'+saved.body.id;
  assert.equal((await call(route,'DELETE',undefined,other)).status,404);
  const login=await call('login','POST',credentials,c); assert.deepEqual(login.body,a.body);
  const rotated=cookieOf(login); assert.notEqual(rotated,c);
  assert.equal((await call('me','GET',undefined,c)).body.user,null);
  assert.deepEqual((await call(route,'DELETE',undefined,rotated)).body,{ ok:true });
  assert.deepEqual((await call('logout','POST',{},rotated)).body,{ ok:true });
  assert.equal((await call('me','GET',undefined,rotated)).body.user,null);
  db.exec('UPDATE sessions SET expires=0'); assert.equal((await call('trips','GET',undefined,other)).status,401);
});

test('route scope, host, origin, media type, bounds and authentication budget',async t => {
  const { call,origin }=await setup(t);
  assert.equal((await fetch(origin+'/api/reviews')).status,418);
  const badHost = await new Promise(resolve => http.get(origin+'/api/account/me',{ headers:{Host:'site.invalid'} },r => { r.resume();resolve(r.statusCode); }));
  assert.equal(badHost,403);
  for (const headers of [{origin:''},{origin:origin+'/'},{origin:origin.replace('127.0.0.1','localhost')},{'sec-fetch-site':'cross-site'}]) assert.equal((await call('signup','POST',credentials,null,headers)).status,403);
  assert.equal((await call('logout','POST',{},null,{'Content-Type':'text/plain'})).status,415);
  assert.equal((await call('logout','POST',{ junk:'x'.repeat(8300) })).status,413);
  assert.equal((await call('signup','POST',{ ...credentials,password:'x'.repeat(257) })).status,400);
  for (let i=0;i<19;i++) assert.equal((await call('login','POST',{})).status,400);
  assert.equal((await call('login','POST',credentials)).status,429);
});

test('approved listings and stored merchant redirects count only anonymous UTC daily clicks',async t => {
  const { call,db }=await setup(t);
  db.exec("INSERT INTO partners VALUES(1,'Merchant','merchant.example',1)");
  const insert=db.prepare("INSERT INTO offers VALUES(?,1,'bund','Tour',?,?,?,?)");
  for (const [i,u,approved,active] of [[1,'https://merchant.example/a',1,1],[2,'https://merchant.example/b',0,1],[3,'https://merchant.example/c',1,0],[4,'https://merchant.example.fake/a',1,1],[5,'http://merchant.example/a',1,1],[6,'https://merchant.example:8080/a',1,1],[7,'https://user@merchant.example/a',1,1],[8,'https://merchant.example/ad',1,1]]) insert.run(i,i===8?'ad':'affiliate',u,approved,active);
  assert.deepEqual((await call('offers?place=bund')).body,{ offers:[{id:1,label:'Tour',partner:'Merchant',kind:'affiliate'},{id:8,label:'Tour',partner:'Merchant',kind:'ad'}] });
  assert.deepEqual((await call('offers?place=park')).body,{ offers:[] });
  for (let i=2;i<=7;i++) assert.equal((await call('go/'+i)).status,404);
  assert.equal((await call('go/1?url=https://other.example')).status,400);
  for(let i=0;i<2;i++) { const r=await call('go/1');assert.equal(r.status,302);assert.equal(r.headers.get('location'),'https://merchant.example/a'); }
  db.exec('UPDATE partners SET active=0'); assert.equal((await call('go/1')).status,404);
  assert.deepEqual(db.prepare('SELECT * FROM outbound_clicks').all().map(r=>({...r})),[{ day:new Date().toISOString().slice(0,10),offer_id:1,clicks:2 }]);
});
