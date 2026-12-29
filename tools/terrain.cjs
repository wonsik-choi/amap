'use strict';
// 약도 바탕(terrain.js)을 만든다. 배포하지 않는다.
//   node --use-system-ca tools/terrain.cjs get 폴더 [도시...]   OpenStreetMap 원자료를 받는다. 받은 것은 건너뛰니 끊기면 다시 실행한다
//   node tools/terrain.cjs build 폴더 [도시...]                 줄여서 terrain.js에 넣는다. 적지 않은 도시는 그대로 둔다
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const FILE = path.join(__dirname,'../terrain.js'), [,,job,dir,...only] = process.argv;
// 값은 모두 WGS-84 [서, 남, 동, 북]. box는 바다, 강, 간선, 지하철까지, mids는 작은 길과 공원까지 받는 도심이다.
// rivers와 lakes는 [중국어 이름, 화면 이름], sea는 바다 위 한 점의 이름을 정한다.
const CITIES = {
  shanghai: { box:[121.15,30.86,121.95,31.42], mids:[[121.36,31.12,121.60,31.32]], rivers:[[/黄浦江/,'황푸강'],[/苏州河|吴淞江/,'쑤저우허']] },
  dalian: { box:[121.05,38.68,122.12,39.16], mids:[[121.50,38.85,121.72,38.97],[121.20,38.78,121.30,38.86]], sea:([x,y]) => y > 38.73 + (x - 121.13) * .52 ? '발해' : '황해' },
  yantai: { box:[120.60,37.34,121.75,38.00], mids:[[121.30,37.48,121.48,37.59],[121.16,37.53,121.30,37.61],[120.70,37.77,120.80,37.84]], sea:([x]) => x < 120.72 ? '발해' : '황해' },
  beijing: { box:[116.10,39.70,116.72,40.12], mids:[[116.26,39.85,116.50,40.02]], lakes:[['昆明湖','쿤밍호'],['北海','북해'],['玉渊潭','옥연담']] },
  qingdao: { box:[120.05,35.90,120.75,36.40], mids:[[120.28,36.03,120.48,36.13]], sea:([x,y]) => x < 120.34 && y > 36.05 ? '자오저우만' : '황해' },
  guangzhou: { box:[113.05,22.92,113.60,23.45], mids:[[113.20,23.04,113.41,23.18]], rivers:[[/珠江/,'주강']] },
  weihai: { box:[121.93,37.10,122.75,37.62], mids:[[122.02,37.40,122.20,37.56]], sea:() => '황해' }
};
const chosen = only.length ? only : Object.keys(CITIES);

function queries(city) {
  const { box, mids } = CITIES[city], q = ([w,s,e,n],m = 0) => [s-m,w-m,n+m,e+m].map(v => v.toFixed(3)).join(), B = q(box), out = {
    coast:`way[natural=coastline](${q(box,.08)});out geom;`,
    river:`(way[natural=water][water=river](${B});relation[natural=water][water=river](${B});way[waterway=riverbank](${B});relation[waterway=riverbank](${B}););out geom;`,
    creek:`way[waterway=river][name](${B});out geom;`,
    lake:`(way[natural=water][water~"lake|reservoir"][name](${B});relation[natural=water][water~"lake|reservoir"][name](${B}););out geom;`,
    roadout:`way[highway~"^(motorway|trunk)$"](${B});out geom;`,
    metro:`way[railway~"^(subway|light_rail)$"][!service](${B});out geom;` };
  mids.forEach((mid,i) => { const M = q(mid);
    out['pond-'+i] = `(way[natural=water](${M});relation[natural=water](${M}););out geom;`;
    out['park-'+i] = `(way[leisure=park](${M});relation[leisure=park](${M}););out geom;`;
    out['primary-'+i] = `way[highway=primary](${M});out geom;`; out['secondary-'+i] = `way[highway=secondary](${M});out geom;`; out['tertiary-'+i] = `way[highway=tertiary](${M});out geom;`; });
  return out;
}
async function get() {
  const hosts = ['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
  fs.mkdirSync(dir,{ recursive:true });
  const list = chosen.flatMap(city => Object.entries(queries(city)).map(([k,q]) => ({ file:path.join(dir,`${city}-${k}.json`), q, tries:0 }))).filter(j => !fs.existsSync(j.file)), total = list.length; let busy = 0;
  await Promise.all(hosts.map(async host => {
    while (list.length || busy) {
      const j = list.shift(); if (!j) { await new Promise(r => setTimeout(r,1000)); continue; }
      busy++;
      try {
        const r = await fetch(host,{ method:'POST', headers:{ 'User-Agent':'places-research/1.0', 'Content-Type':'application/x-www-form-urlencoded' }, body:'data=' + encodeURIComponent('[out:json][timeout:60];' + j.q), signal:AbortSignal.timeout(70e3) });
        if (!r.ok) throw Error(r.status); const s = await r.text(), d = JSON.parse(s); if (d.remark) throw Error(d.remark);
        fs.writeFileSync(j.file,s); console.log(path.basename(j.file),d.elements.length);
      } catch (e) { if (++j.tries < 12) list.push(j); else console.log('받지 못함',path.basename(j.file),String(e).slice(0,80)); await new Promise(r => setTimeout(r,4000)); }
      busy--;
    }
  }));
  console.log('남은 것',total && chosen.flatMap(c => Object.keys(queries(c)).filter(k => !fs.existsSync(path.join(dir,`${c}-${k}.json`))).map(k => c + '-' + k)));
}

// WGS-84 위도, 경도 → GCJ-02 [경도, 위도]
const g=(la,lo)=>{const a=6378245,ee=.00669342162296594323,P=Math.PI,x=lo-105,y=la-35,s=Math.sin;
let dl=-100+2*x+3*y+.2*y*y+.1*x*y+.2*Math.sqrt(Math.abs(x))+(20*s(6*x*P)+20*s(2*x*P))*2/3+(20*s(y*P)+40*s(y/3*P))*2/3+(160*s(y/12*P)+320*s(y*P/30))*2/3;
let dn=300+x+2*y+.1*x*x+.1*x*y+.1*Math.sqrt(Math.abs(x))+(20*s(6*x*P)+20*s(2*x*P))*2/3+(20*s(x*P)+40*s(x/3*P))*2/3+(150*s(x/12*P)+300*s(x/30*P))*2/3;
const r=la/180*P;let m=s(r);m=1-ee*m*m;const q=Math.sqrt(m);return[+(lo+dn*180/(a/q*Math.cos(r)*P)).toFixed(4),+(la+dl*180/((a*(1-ee))/(m*q)*P)).toFixed(4)]};
let KX = 95; const KY = 111.32, km = (a,b) => Math.hypot((a[0]-b[0])*KX,(a[1]-b[1])*KY);
const pts=w=>w.geometry.filter(Boolean).map(p=>[p.lon,p.lat]);
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
// 끝이 이어지는 선을 한 줄로 잇는다. dir이면 방향을 지킨다.
function stitch(L,dir){L=L.map(l=>l.slice()).filter(l=>l.length>1);const key=p=>p.join(),out=[];const at=new Map();const add=(l)=>{for(const p of [l[0],l.at(-1)]){const k=key(p);at.has(k)||at.set(k,new Set);at.get(k).add(l)}},del=l=>{for(const p of[l[0],l.at(-1)])at.get(key(p))?.delete(l)};L.forEach(add);const left=new Set(L);
 while(left.size){let l=left.values().next().value;left.delete(l);del(l);for(let go=true;go;){go=false;if(same(l[0],l.at(-1)))break;for(const n of at.get(key(l.at(-1)))||[]){if(same(n[0],l.at(-1)))l=l.concat(n.slice(1));else if(!dir)l=l.concat(n.slice().reverse().slice(1));else continue;left.delete(n);del(n);go=true;break}if(go)continue;for(const n of at.get(key(l[0]))||[]){if(same(n.at(-1),l[0]))l=n.concat(l.slice(1));else if(!dir)l=n.slice().reverse().concat(l.slice(1));else continue;left.delete(n);del(n);go=true;break}}out.push(l)}return out}
function simp(l,tol){if(l.length<3)return l;const keep=new Uint8Array(l.length);keep[0]=keep[l.length-1]=1;const st=[[0,l.length-1]];while(st.length){const[a,b]=st.pop();let m=0,i=-1;const A=l[a],B=l[b],dx=(B[0]-A[0])*KX,dy=(B[1]-A[1])*KY,L2=dx*dx+dy*dy;for(let j=a+1;j<b;j++){const x=(l[j][0]-A[0])*KX,y=(l[j][1]-A[1])*KY,t=L2?Math.max(0,Math.min(1,(x*dx+y*dy)/L2)):0,d=Math.hypot(x-t*dx,y-t*dy);if(d>m){m=d;i=j}}if(m>tol){keep[i]=1;st.push([a,i],[i,b])}}return l.filter((_,i)=>keep[i])}
const area=l=>{let s=0;for(let i=0;i<l.length;i++){const a=l[i],b=l[(i+1)%l.length];s+=(a[0]*b[1]-b[0]*a[1])*KX*KY}return s/2};
function clipPoly(l,B){for(const[ax,v,sg]of[[0,B[0],1],[0,B[2],-1],[1,B[1],1],[1,B[3],-1]]){const o=[];for(let i=0;i<l.length;i++){const a=l[i],b=l[(i+1)%l.length],ia=(a[ax]-v)*sg>=0,ib=(b[ax]-v)*sg>=0;if(ia)o.push(a);if(ia!==ib){const t=(v-a[ax])/(b[ax]-a[ax]);o.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}}l=o;if(!l.length)break}return l}
const inB=(p,B)=>p[0]>=B[0]&&p[0]<=B[2]&&p[1]>=B[1]&&p[1]<=B[3];
function cutLine(l,B){const o=[];let c=[];const X=(a,b)=>{let t=1;for(const[ax,v]of[[0,B[0]],[0,B[2]],[1,B[1]],[1,B[3]]]){const d=b[ax]-a[ax];if(d){const u=(v-a[ax])/d;if(u>=0&&u<t&&((v===B[ax])?d<0:d>0))t=u}}return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]};for(let i=0;i<l.length;i++){const p=l[i],q=l[i-1],I=inB(p,B),J=q&&inB(q,B);if(I&&q&&!J)c=[X(p,q)];if(I)c.push(p);if(!I&&J){c.push(X(q,p));o.push(c);c=[]}}if(c.length>1)o.push(c);return o}
function clipLine(l,B){const o=[];let c=[];for(const p of l){if(inB(p,B))c.push(p);else{if(c.length>1)o.push(c);c=[]}}if(c.length>1)o.push(c);return o}
const rings=e=>{if(e.type==='way'){const l=pts(e);return same(l[0],l.at(-1))?[l]:[]}return stitch((e.members||[]).filter(m=>m.type==='way'&&m.geometry&&m.role!=='inner').map(pts)).concat(stitch((e.members||[]).filter(m=>m.type==='way'&&m.geometry&&m.role==='inner').map(pts))).filter(l=>same(l[0],l.at(-1)))};
// 바다: 해안선의 오른쪽이 물이다. 상자 테두리를 시계 방향으로 돌아 닫는다.
function sea(lines,B){const ch=stitch(lines,true),isl=[],op=[];for(const l of ch){if(same(l[0],l.at(-1))&&l.every(p=>inB(p,B))){isl.push(l);continue}let q=same(l[0],l.at(-1))?l.slice(0,-1):l;if(same(l[0],l.at(-1))){const k=q.findIndex(p=>!inB(p,B));q=q.slice(k).concat(q.slice(0,k+1))}op.push(...cutLine(q,B).filter(c=>c.some(p=>km(p,c[0])>.4)))}
 const W=B[2]-B[0],H=B[3]-B[1],per=p=>{const d=[Math.abs(p[0]-B[0]),Math.abs(p[1]-B[3]),Math.abs(p[0]-B[2]),Math.abs(p[1]-B[1])],i=d.indexOf(Math.min(...d));return i===0?p[1]-B[1]:i===1?H+p[0]-B[0]:i===2?H+W+B[3]-p[1]:2*H+W+B[2]-p[0]},T=2*(H+W),corner=[[H,[B[0],B[3]]],[H+W,[B[2],B[3]]],[2*H+W,[B[2],B[1]]],[T,[B[0],B[1]]]];

 const left=new Set(op),out=[];while(left.size){const f=left.values().next().value;left.delete(f);let r=f.slice(),cur=f;for(let n=0;n<50;n++){const e=per(cur.at(-1));let best=f,bd=(per(f[0])-e+T)%T;for(const c of left){const d=(per(c[0])-e+T)%T;if(d<bd){bd=d;best=c}}for(const[cp,c]of corner.map(([a,c])=>[(a-e+T)%T,c]).sort((a,b)=>a[0]-b[0]))if(cp<bd)r.push(c);if(best===f)break;left.delete(best);r=r.concat(best);cur=best}out.push(r)}return out.concat(isl)}
// 나란한 두 줄(상·하행, 고가와 아래 길)은 하나로 합친다.
function single(L,gap,grid=new Map()){const cs=.05,cell=p=>[Math.floor(p[0]*KX/cs),Math.floor(p[1]*KY/cs)],len=l=>l.reduce((s,p,i)=>i?s+km(p,l[i-1]):0,0),out=[];for(const l0 of L.sort((a,b)=>len(b)-len(a))){const l=[l0[0]];for(let i=1;i<l0.length;i++){const a=l0[i-1],b=l0[i],n=Math.ceil(km(a,b)/.03);for(let k=1;k<=n;k++)l.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])}
 const hd=i=>{const a=l[Math.max(0,i-1)],b=l[Math.min(l.length-1,i+1)];return Math.atan2((b[1]-a[1])*KY,(b[0]-a[0])*KX)};
 const dup=l.map((p,i)=>{const[x,y]=cell(p),h=hd(i);for(let u=-1;u<2;u++)for(let v=-1;v<2;v++)for(const[q,h2]of grid.get((x+u)+','+(y+v))||[])if(km(p,q)<gap&&Math.abs(Math.sin(h-h2))<.4)return true;return false});
 let i=0;const runs=[];while(i<l.length){let j=i;while(j<l.length&&dup[j]===dup[i])j++;runs.push([dup[i],i,j]);i=j}
 for(const r of runs)if(r[0]&&r[2]-r[1]<4&&runs.length>1)r[0]=false;let cur=null;const segs=[];for(const[d,a,b]of runs){if(d){cur=null;continue}if(cur)cur[1]=b;else segs.push(cur=[a,b])}
 for(let[a,b]of segs){a=Math.max(0,a-1);b=Math.min(l.length,b+1);const s=l.slice(a,b);if(len(s)<.12)continue;out.push(s);for(let k=a;k<b;k++){const c=cell(l[k]).join();grid.has(c)||grid.set(c,[]);grid.get(c).push([l[k],hd(k)])}}}return out}
// 부호화: 1만 배 정수의 차이를 폴리라인 글자로
const num=v=>{v=v<0?~(v<<1):v<<1;let s='';while(v>=32){s+=String.fromCharCode((32|v&31)+63);v>>=5}return s+String.fromCharCode(v+63)};
const enc=l=>{let x=0,y=0,s='',n=0;for(const p of l){const[a,b]=g(p[1],p[0]).map(v=>Math.round(v*1e4));if(n&&a===x&&b===y)continue;s+=num(a-x)+num(b-y);x=a;y=b;n++}return n>1?s:''};
const within = (p,l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > p[1] !== l[j][1] > p[1] && p[0] < (l[j][0]-l[i][0]) * (p[1]-l[i][1]) / (l[j][1]-l[i][1]) + l[i][0]) c = !c; return c; };
function make(city) {
  const { box:BOX, mids, rivers = [], lakes = [], sea:seaName } = CITIES[city]; KX = KY * Math.cos((BOX[1]+BOX[3]) / 2 * Math.PI / 180);
  const rd = k => { const seen = new Set(); return fs.readdirSync(dir).filter(f => f === `${city}-${k}.json` || f.startsWith(`${city}-${k}-`)).flatMap(f => JSON.parse(fs.readFileSync(path.join(dir,f))).elements).filter(e => !seen.has(e.type+e.id) && seen.add(e.type+e.id)); };
  const core = l => l.some(p => mids.some(m => inB(p,m))), length = l => l.reduce((s,p,i) => i ? s + km(p,l[i-1]) : 0,0), used = new Set(), names = [];
  let water = []; for (const k of ['river','lake','pond']) for (const e of rd(k)) if (!used.has(e.type+e.id) && !/fountain|wastewater|basin/.test(e.tags.water || '')) { used.add(e.type+e.id); for (const l of rings(e)) { const c = clipPoly(l,BOX); if (c.length > 2) water.push(c); } }
  const coast = rd('coast'), wet = coast.length ? sea(coast.map(pts),BOX).filter(l => l.length > 2) : [];
  const small = l => { const c = core(l); return Math.abs(area(l)) < (c ? .015 : .25) ? [] : simp(l,c ? .012 : .04); };
  const seaPath = wet.map(small).filter(l => l.length > 3); water = water.map(small).filter(l => l.length > 3);
  const park = rd('park').flatMap(rings).filter(l => Math.abs(area(l)) > .02).map(l => simp(l,.015)).filter(l => l.length > 3);
  const near = new Map(), big = single(stitch(rd('roadout').map(pts)),.05,near).map(l => simp(l,core(l) ? .02 : .04));
  const mid = single(stitch(rd('primary').concat(rd('secondary')).map(pts)),.05,near).map(l => simp(l,.012)), lane = single(stitch(rd('tertiary').map(pts)),.03,near).map(l => simp(l,.012));
  const metro = single(stitch(rd('metro').map(pts)),.045).map(l => simp(l,.015)).filter(l => length(l) > .3);
  for (const [re,ko] of rivers) { const o = []; for (const l of stitch(rd('creek').filter(e => re.test(e.tags.name)).map(pts))) { let last = null; for (let i = 1; i < l.length; i++) { const a = l[i-1], b = l[i], n = Math.ceil(km(a,b) / .2); for (let k = 0; k < n; k++) { const p = [a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]; if (inB(p,BOX) && (!last || km(p,last) >= .35)) { o.push(p); last = p; } } } } names.push([ko,o]); }
  for (const [cn,ko] of lakes) { const l = ['lake','pond'].flatMap(rd).filter(e => e.tags.name === cn).flatMap(rings).sort((a,b) => Math.abs(area(b)) - Math.abs(area(a)))[0]; if (l) names.push([ko,[[l.reduce((s,p) => s + p[0],0) / l.length,l.reduce((s,p) => s + p[1],0) / l.length]]]); else console.log('호수 없음',cn); }
  if (seaName) { const at = {}, dx = .5 / KX, dy = .5 / KY, is = p => wet.filter(l => within(p,l)).length % 2 === 1; for (let x = BOX[0]; x < BOX[2]; x += 1.2 / KX) for (let y = BOX[1]; y < BOX[3]; y += 1.2 / KY) if ([[0,0],[-dx,0],[dx,0],[0,dy],[0,-dy]].every(([u,v]) => is([x+u,y+v]))) (at[seaName([x,y])] ??= []).push([x,y]); names.push(...Object.entries(at)); }
  const [w,s] = g(BOX[1],BOX[0]), [e,n] = g(BOX[3],BOX[2]), pack = L => L.map(enc).filter(Boolean), out = { box:[w,s,e,n], sea:pack(seaPath), water:pack(water), park:pack(park), big:pack(big), mid:pack(mid), small:pack(lane), metro:pack(metro), names:names.filter(([,o]) => o.length > 1 || o.length && lakes.length).map(([ko,o]) => [ko,enc(o) || one(o[0])]) };
  console.log(city,Object.entries(out).slice(1,-1).map(([k,L]) => `${k} ${L.length}줄 ${L.join('').length}자`).join(', '),out.names.map(([a,b]) => a + b.length).join(' ')); return out;
}
const one = p => { const [a,b] = g(p[1],p[0]).map(v => Math.round(v * 1e4)); return num(a) + num(b); };
function build() {
  const w = {}; if (fs.existsSync(FILE)) vm.runInNewContext(fs.readFileSync(FILE,'utf8'),{ window:w });
  const all = w.TERRAIN || {}; for (const c of chosen) all[c] = make(c);
  const q = s => "'" + s.replace(/\\/g,'\\\\').replace(/'/g,"\\'") + "'";
  const body = Object.keys(CITIES).filter(c => all[c]).map(c => `  ${c}: {\n` + Object.entries(all[c]).map(([k,L]) => `    ${k}: [${k === 'box' ? L.join(', ') : k === 'names' ? L.map(([a,b]) => `[${q(a)}, ${q(b)}]`).join(', ') : L.map(q).join(',')}]`).join(',\n') + '\n  }').join(',\n');
  fs.writeFileSync(FILE,`'use strict';
// 약도 바탕에 까는 바다와 강, 공원, 큰길, 지하철. tools/terrain.cjs가 만들고 map.js가 그린다. 손으로 고치지 않는다.
// OpenStreetMap(© OpenStreetMap contributors, ODbL)의 자료를 줄이고 GCJ-02로 바꾼 것이다.
// 선 하나가 글자 한 줄이다: 경도·위도에 10000을 곱한 정수의 차이를 폴리라인 방식으로 적었다.
// box는 [서, 남, 동, 북]. big은 고속도로와 간선, mid는 큰길, small은 작은 길, names는 이름과 이름을 놓을 수 있는 자리.
window.TERRAIN = {
${body}
};
`); console.log(fs.statSync(FILE).size);
}
if (!dir || chosen.some(c => !CITIES[c]) || !['get','build'].includes(job)) { console.log('node tools/terrain.cjs get|build 폴더 [도시...]'); process.exitCode = 1; }
else if (job === 'get') get(); else build();
