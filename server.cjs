'use strict';
// node server.cjs [port] (Node 24+). Moderate from the running server's terminal.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const readline = require('node:readline');
const root = fs.realpathSync(__dirname);
// 자료는 저장소 바로 위 폴더에 둔다. 시험할 때는 CHINA_TRIP_DATA로 빈 폴더를 준다.
const home = path.resolve(process.env.CHINA_TRIP_DATA || path.dirname(root));
const dir = path.join(home, '.china-trip-reviews');
const port = Number(process.argv[2] || 8787);
const catalog = {};
for(const file of ['data.js','destinations.js','cities.js','hotels.js']) require('node:vm').runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),{window:catalog},{filename:file});
const accounts = require('./accounts.cjs').createAccounts({dbPath:path.join(home,'.china-trip-accounts/accounts.sqlite'),places:catalog.PLACES});
const { createReports, sqliteStore } = require('./reports.cjs');
const reportsDir = path.join(home,'.china-trip-reports'), store = sqliteStore(path.join(reportsDir,'reports.sqlite'));
// 운영자 비밀번호. 정해 두지 않았으면 이 PC에서만 쓰는 비밀번호를 한 번 만들어 자료 폴더에 적어 둔다.
function deskPassword() {
  if(process.env.DESK_PASSWORD) return process.env.DESK_PASSWORD;
  const f=path.join(reportsDir,'desk-password.txt');
  try { fs.writeFileSync(f,crypto.randomBytes(12).toString('base64url'),{mode:0o600,flag:'wx'}); } catch(e) { if(e.code!=='EEXIST') throw e; }
  return fs.readFileSync(f,'utf8').trim();
}
// 숙소 ID는 app.js와 같은 방법으로 만든다.
const hotels = Object.entries(catalog.HOTELS).flatMap(([city,list])=>list.map(([,,lon,lat,,,key])=>({city,id:`hotel-${city}-${key || `${lon}_${lat}`.replace(/\./g,'')}`})));
const reports = createReports({store,places:catalog.PLACES,hotels,password:deskPassword()});
const assets = new Set(['index.html','design-guide.html','tokens.css','styles.css','map.js','hello.js','cola.js','app.js','owner.js','membership.js','data.js','destinations.js','cities.js','hotels.js','terrain.js','reviews.js','report-rules.js','reports.js','ratings.js','sw.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png']);
const mime = {'.woff2':'font/woff2','.png':'image/png','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const idRE = /^[a-f0-9]{32}$/;
const placeRE = /^[\p{L}\p{N}_-]{1,80}$/u;
const fail = status => { throw Object.assign(new Error(), {status}); };
const assert = ok => { if (!ok) fail(400); };
const digest = s => crypto.createHash('sha256').update(s).digest('hex');
const records = new Map();
function save(r) {
  const dst = path.join(dir,r.id+'.json'), tmp = dst+'.'+crypto.randomUUID()+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(r),{mode:0o600,flag:'wx'});
  fs.renameSync(tmp,dst); records.set(r.id,r);
}
function remove(id) { fs.unlinkSync(path.join(dir,id+'.json')); records.delete(id); }
// Accept only one small, non-interlaced RGB/RGBA PNG. Rebuild it with fresh IDAT,
// discarding metadata and any bytes after the compressed pixel stream.
function photo(s) {
  if (s === '') return '';
  const prefix='data:image/png;base64,';
  assert(typeof s==='string' && s.length<=700000 && s.startsWith(prefix));
  const b=Buffer.from(s.slice(prefix.length),'base64');
  assert(b.length>=57 && b.subarray(0,8).toString('hex')==='89504e470d0a1a0a');
  let header, size, stride, end=false; const parts=[];
  for(let i=8;i<b.length;) {
    assert(i+12<=b.length); const n=b.readUInt32BE(i), type=b.toString('latin1',i+4,i+8);
    assert(i+12+n<=b.length); const data=b.subarray(i+8,i+8+n);
    if(!header) {
      assert(type==='IHDR' && n===13); header=data;
      const w=data.readUInt32BE(0), h=data.readUInt32BE(4);
      assert(w>0 && h>0 && w<=800 && h<=800 && data[8]===8 && [2,6].includes(data[9]) && data.subarray(10).every(x=>x===0));
      stride=1+w*(data[9]===6?4:3); size=h*stride;
    } else if(type==='IDAT') parts.push(data);
    else if(type==='IEND') { assert(n===0 && i+12===b.length); end=true; }
    else assert(/^[a-z][A-Za-z]{3}$/.test(type) && !['acTL','fcTL','fdAT'].includes(type));
    i+=12+n;
  }
  assert(end && parts.length); let raw;
  try { raw=zlib.inflateSync(Buffer.concat(parts),{maxOutputLength:size}); } catch { fail(400); }
  assert(raw.length===size); for(let i=0;i<size;i+=stride) assert(raw[i]<=4);
  function chunk(type,data) {
    const out=Buffer.alloc(12+data.length); out.writeUInt32BE(data.length); out.write(type,4); data.copy(out,8);
    let crc=-1; for(const x of out.subarray(4,-4)) { crc^=x; for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0); }
    out.writeUInt32BE((crc^-1)>>>0,out.length-4); return out;
  }
  const clean=Buffer.concat([b.subarray(0,8),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
  assert(clean.length<=525000); return prefix+clean.toString('base64');
}
function clean(b) {
  const {placeId,stars,date,menu,spend,text}=b;
  assert(typeof placeId==='string' && placeRE.test(placeId) && Number.isInteger(stars) && stars>=1 && stars<=5);
  assert(typeof date==='string' && (!date || (/^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date)));
  assert(typeof menu==='string' && menu.length<=80 && typeof spend==='string' && (!spend || /^\d{1,6}(\.\d{1,2})?$/.test(spend)));
  assert(typeof text==='string' && text.trim() && text.length<=2400);
  return {placeId,stars,date,menu:menu.trim(),spend,text:text.trim(),photo:photo(b.photo)};
}
async function body(req) {
  if(req.headers['content-type']?.split(';')[0]!=='application/json') fail(415);
  let n=0; const chunks=[]; for await(const c of req) { n+=c.length; if(n>720000) fail(413); chunks.push(c); }
  let b; try { b=JSON.parse(Buffer.concat(chunks).toString()); } catch { fail(400); }
  assert(b && typeof b==='object' && !Array.isArray(b)); return b;
}
function publicRow(r) {
  const {id,placeId,stars,date,menu,spend,text}=r;
  return {id,placeId,stars,date,menu,spend,text,photo:r.photo?'/api/reviews/'+id+'/photo':''};
}
let lastMinute=0, writes=0;
async function handle(req,res) {
  const send=(status,data,type='application/json; charset=utf-8')=>{ res.writeHead(status,{'Content-Type':type}); res.end(req.method==='HEAD'?undefined:Buffer.isBuffer(data)?data:JSON.stringify(data)); };
  const localPort=server.address().port, host=req.headers.host;
  if(![`127.0.0.1:${localPort}`,`localhost:${localPort}`].includes(host)) fail(403);
  const u=new URL(req.url,'http://'+host), p=u.pathname;
  if(u.host!==host) fail(403);
  if(await accounts.handle(req,res,u) || await reports.handle(req,res,u)) return;
  if(req.method==='GET' || req.method==='HEAD') {
    if(p==='/api/reviews') {
      const place=u.searchParams.get('place'); assert(place && placeRE.test(place));
      return send(200,{demo:1,reviews:[...records.values()].reverse().filter(r=>r.state==='approved' && r.placeId===place).map(publicRow)});
    }
    const m=p.match(/^\/api\/reviews\/([0-9a-f]{32})\/photo$/); if(m) {
      const r=records.get(m[1]); if(!r || r.state!=='approved' || !r.photo) fail(404);
      return send(200,Buffer.from(r.photo.split(',')[1],'base64'),'image/png');
    }
    const name=p==='/'?'index.html':p.slice(1);
    if(!assets.has(name) && !/^assets\/[A-Za-z0-9_-]+\.(?:svg|woff2)$/.test(name)) fail(404);
    const f=path.join(root,name); if(!fs.existsSync(f) || fs.realpathSync(f)!==f || !fs.statSync(f).isFile()) fail(404);
    return send(200,fs.readFileSync(f),mime[path.extname(name)]);
  }
  if(req.headers.origin!=='http://'+host || req.headers['sec-fetch-site']==='cross-site') fail(403);
  if(Date.now()-lastMinute>=60000) { lastMinute=Date.now(); writes=0; } if(++writes>90) fail(429);
  const b=await body(req);
  if(req.method==='POST' && p==='/api/reviews') {
    assert(b.consent===true && typeof b.id==='string' && idRE.test(b.id) && typeof b.key==='string' && /^[a-f0-9]{64}$/.test(b.key));
    const old=records.get(b.id); if(old && old.owner!==digest(b.key)) fail(409);
    if(!old) { if(records.size>=120) fail(507); save({...clean(b),id:b.id,owner:digest(b.key),state:'pending'}); }
    return send(200,{id:b.id,state:old?.state || 'pending'});
  }
  const m=p.match(/^\/api\/reviews\/([a-f0-9]{32})(\/report)?$/); const r=m && records.get(m[1]); if(!r) fail(404);
  if(req.method==='POST' && m[2] && r.state==='approved') save({...r,state:'reported'});
  else if(req.method==='DELETE' && !m[2]) { if(typeof b.key!=='string' || digest(b.key)!==r.owner) fail(403); remove(r.id); }
  else fail(404);
  send(200,{ok:true});
}
fs.mkdirSync(dir,{recursive:true,mode:0o700});
if(fs.realpathSync(dir)!==dir) throw Error('별도 데이터 폴더의 실제 경로를 확인하세요.');
for(const f of fs.readdirSync(dir,{withFileTypes:true})) if(f.isFile() && /^[a-f0-9]{32}\.json$/.test(f.name)) {
  const r=JSON.parse(fs.readFileSync(path.join(dir,f.name),'utf8')); if(r.id+'.json'!==f.name) throw Error('저장 파일 ID 불일치'); records.set(r.id,r);
}
const server=http.createServer({requestTimeout:15000,headersTimeout:10000},(req,res)=>{
  res.setHeader('Cache-Control','no-store'); res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer'); res.setHeader('X-Frame-Options','DENY');
  handle(req,res).catch(e=>{ if(!res.headersSent) res.writeHead(e.status || 500,{'Content-Type':'application/json'}); res.end('{"error":true}'); });
});
server.once('close',()=>{ accounts.close(); reports.close(); });
server.listen(port,'127.0.0.1',()=>{
  console.log(`로컬 데모 http://127.0.0.1:${server.address().port} | list, inspect ID, approve ID, remove ID`);
  console.log(`제보 확인 http://127.0.0.1:${server.address().port}/#/desk | 비밀번호: ${process.env.DESK_PASSWORD?'DESK_PASSWORD':path.join(reportsDir,'desk-password.txt')}`);
});
readline.createInterface({input:process.stdin}).on('line',line=>{
  const [cmd,id]=line.trim().split(/\s+/), r=records.get(id);
  if(cmd==='list') { for(const x of records.values()) console.log(x.id,x.state,x.placeId); }
  else if(cmd==='inspect' && r) console.log(JSON.stringify(publicRow(r)),r.photo?'사진 확인: '+path.join(dir,id+'.json'):'');
  else if(cmd==='approve' && r) { save({...r,state:'approved'}); console.log('승인:',id); }
  else if(cmd==='remove' && r) { remove(id); console.log('삭제:',id); }
  else console.log('list, inspect ID, approve ID, remove ID');
});
