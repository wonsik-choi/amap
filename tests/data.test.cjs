'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), w = {};
for (const f of ['data.js','destinations.js','cities.js','hotels.js']) vm.runInNewContext(fs.readFileSync(path.join(root, f), 'utf8'), { window:w }, { filename:f });
const hanzi = /\p{Script=Han}/u;
const box = { shanghai:[120.8,122.2,30.6,31.9], dalian:[120.9,123.6,38.6,40.2], yantai:[119.5,122.0,36.5,38.4], beijing:[115.4,117.5,39.4,41.1], qingdao:[119.5,121.0,35.5,37.2], guangzhou:[112.9,114.1,22.5,24.0], weihai:[121.5,122.8,36.6,37.7] };

test('장소 id는 겹치지 않고 한국어 이름에는 한자가 없다', () => {
  assert.equal(new Set(w.PLACES.map(p => p.id)).size, w.PLACES.length);
  for (const p of w.PLACES) { assert.ok(p.ko && p.area && p.category, p.id); assert.doesNotMatch(p.ko + p.area, hanzi, p.id); }
});
test('좌표는 도시 안에 있거나 둘 다 비어 있고, 비었으면 중국어 이름이 있다', () => {
  for (const p of [...w.PLACES, ...w.HUBS]) {
    if (p.lon === null || p.lat === null) { assert.ok(p.lon === p.lat && p.cn, p.id); continue; }
    const [a,b,c,d] = box[p.city || 'shanghai']; assert.ok(p.lon > a && p.lon < b && p.lat > c && p.lat < d, `${p.id} ${p.lon},${p.lat}`);
  }
});
test('숙소는 도시 안에 있고 한국어 이름과 겹치지 않는 자리가 있다', () => {
  for (const [city,list] of Object.entries(w.HOTELS)) {
    const [a,b,c,d] = box[city], seen = new Set();
    for (const [ko,cn,lon,lat,address,aliases,key] of list) {
      assert.match(ko,/[가-힣]/,ko); assert.doesNotMatch(ko,hanzi,ko); assert.ok(cn && typeof address === 'string' && Array.isArray(aliases),ko);
      if (lon === null) assert.ok(lat === null && key,ko); else assert.ok(lon > a && lon < b && lat > c && lat < d,ko);
      const id = `hotel-${city}-${key || `${lon}_${lat}`.replace(/\./g,'')}`; assert.match(id,/^[\w-]{1,100}$/); assert.ok(!seen.has(id),id); seen.add(id);
    }
  }
  for (const f of ['index.html','sw.js','build-web.cjs','server.cjs']) assert.match(fs.readFileSync(path.join(root,f),'utf8'),/hotels\.js/,f);
});
test('코스는 있는 장소만 가리킨다', () => {
  const ids = new Set(w.PLACES.map(p => p.id));
  for (const c of w.COURSES) for (const id of c.ids) assert.ok(ids.has(id), `${c.title}: ${id}`);
});
test('배로만 들어가는 섬은 같은 도시의 배 타는 곳을 가리키고, 섬 코스는 그곳에서 시작한다', () => {
  const byId = new Map(w.PLACES.map(p => [p.id,p]));
  for (const [area,id] of Object.entries(w.FERRY)) {
    const port = byId.get(id), isle = w.PLACES.filter(p => p.area === area); assert.ok(port && port.lon && port.area !== area && isle.length,area);
    for (const p of isle) assert.equal(p.city,port.city,p.id);
    for (const c of w.COURSES) if (c.ids.some(i => byId.get(i).area === area)) assert.equal(c.ids[0],id,c.title);
  }
});
test('지형은 도시 상자 안에 있고 앱 파일 목록에도 들어 있다', () => {
  const t = {}; vm.runInNewContext(fs.readFileSync(path.join(root,'terrain.js'),'utf8'),{ window:t });
  const unpack = s => { const out = []; let i = 0, x = 0, y = 0; const next = () => { let v = 0, b = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << b; b += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; }; while (i < s.length) { x += next(); y += next(); out.push([x/1e4,y/1e4]); } return out; };
  for (const [city,land] of Object.entries(t.TERRAIN)) {
    assert.ok(box[city],city); const [a,b,c,d] = box[city];
    for (const k of ['sea','water','park','big','mid','small','metro']) { assert.ok(land[k].length || k === 'metro' && ['yantai','weihai'].includes(city) || k === 'sea' && ['beijing','guangzhou'].includes(city),`${city} ${k}`); for (const s of land[k]) for (const [lon,lat] of unpack(s)) assert.ok(lon > a - .2 && lon < b + .2 && lat > c - .2 && lat < d + .2,`${city} ${k} ${lon},${lat}`); }
    for (const [name,s] of land.names) { assert.doesNotMatch(name,hanzi); assert.ok(unpack(s).length,name); }
  }
  for (const f of ['index.html','sw.js','build-web.cjs','server.cjs']) assert.match(fs.readFileSync(path.join(root,f),'utf8'),/terrain\.js/,f);
});
test('모든 장소에 자세한 설명이 있고, 한자는 메뉴의 중국어 이름에만 있다', () => {
  for (const f of ['details.js','details2.js']) vm.runInNewContext(fs.readFileSync(path.join(root,f),'utf8'),{ window:w },{ filename:f });
  const here = w.PLACES, all = w.DETAILS;
  assert.equal(here.filter(p => !all[p.id]).map(p => p.id).join(),''); assert.equal(Object.keys(all).length,here.length);
  for (const [id,d] of Object.entries(all)) {
    assert.ok(d.about.length >= 25 && d.about.length <= 220,`${id} ${d.about.length}`);
    for (const key of Object.keys(d)) assert.ok(['about','time','best','open','fee','tip','usual','menu'].includes(key),`${id} ${key}`);
    for (const text of [d.about,d.time,d.best,d.open,d.fee,d.tip]) assert.doesNotMatch(text || '',hanzi,id);
    for (const m of d.menu) { assert.match(m.cn,hanzi,m.ko); assert.doesNotMatch(m.ko + m.what + m.price,hanzi,m.ko); }
  }
  for (const f of ['index.html','sw.js','build-web.cjs','server.cjs']) assert.match(fs.readFileSync(path.join(root,f),'utf8'),/details\.js[\s\S]*details2\.js/,f);
});

test('장소 사진은 있는 장소의 것이고, 파일과 찍은 사람과 이용 조건이 모두 있다', () => {
  vm.runInNewContext(fs.readFileSync(path.join(root,'photos.js'),'utf8'),{ window:w },{ filename:'photos.js' });
  const ids = new Set(w.PLACES.map(p => p.id)), used = new Set(), files = fs.readdirSync(path.join(root,'photos'));
  for (const [id,[file,width,height,by,license,page,year]] of Object.entries(w.PHOTOS)) {
    assert.ok(ids.has(id),id); used.add(file + '.webp'); assert.match(file,/^[a-f0-9]{10}$/,id);
    assert.ok(width >= 300 && width <= 720 && height > 100,`${id} ${width}x${height}`);
    assert.ok(by.length > 0 && by.length <= 60,id); assert.match(license,/^(CC BY(-SA)? [1-4]\.\d( [a-z]+)?|CC0|퍼블릭 도메인)$/,id); // 비상업용(NC)이나 변경 금지(ND)는 쓰지 않는다.
    assert.match(page,/\.(jpe?g|png|webp)$/i,id); assert.ok(year === 0 || (year > 1990 && year < 2100),id);
  }
  assert.equal([...used].sort().join(),files.sort().join());
  for (const f of files) assert.ok(fs.statSync(path.join(root,'photos',f)).size < 160_000,f);
  for (const f of ['index.html','sw.js','build-web.cjs','server.cjs']) assert.match(fs.readFileSync(path.join(root,f),'utf8'),/photos\.js/,f);
});

test('건물 안의 가게는 위치를 아는 건물에만 잇고, 같은 도시의 가게가 있다', () => {
  const byId = new Map(w.PLACES.map(p => [p.id,p])), code = p => p.city || 'shanghai', linked = new Map();
  for (const [id,word] of Object.entries(w.MALLS)) {
    const mall = byId.get(id); assert.ok(mall && Number.isFinite(mall.lon) && Number.isFinite(mall.lat),id);
    const inside = w.PLACES.filter(p => !Number.isFinite(p.lon) && code(p) === code(mall) && (p.address || '').includes(word));
    assert.ok(inside.length,`${id} 가게 없음`);
    for (const p of inside) { assert.ok(!linked.has(p.id),`${p.id} 두 건물`); linked.set(p.id,id); assert.ok(!/对面|旁|附近/.test(p.address),`${p.id}는 건물 밖`); }
  }
  assert.equal(linked.get('wh-kfc-wanda'),'wh-wanda'); assert.ok(!linked.has('wh-xianzhi') && !linked.has('dl-mengge')); // 이름에 건물이 있어도 밖에 있는 가게
});

test('근처로 적은 가게는 위치가 없고, 기준이 되는 곳은 같은 도시에 있다', () => {
  const byId = new Map(w.PLACES.map(p => [p.id,p])), seen = new Set();
  for (const [at,ids] of w.NEARBY) {
    const by = Array.isArray(at) ? { ko:at[0], cn:at[1], lon:at[2], lat:at[3] } : byId.get(at); assert.ok(by?.ko && by.cn && Number.isFinite(by.lon) && Number.isFinite(by.lat),String(at));
    for (const id of ids) {
      const p = byId.get(id); assert.ok(p && p.cn && p.lon === null && !seen.has(id),id); seen.add(id);
      const [a,b,c,d] = box[p.city || 'shanghai']; assert.ok(by.lon > a && by.lon < b && by.lat > c && by.lat < d,id); if (by.id) assert.equal(by.city || 'shanghai',p.city || 'shanghai',id);
      assert.ok(!Object.values(w.MALLS).some(word => p.address.includes(word)),`${id}는 건물 안`);
    }
  }
});

test('지점이 여럿인 가게는 주소나 근처 장소로 확인되는 동네만 검색에 붙인다', () => {
  const byId = new Map(w.PLACES.map(p => [p.id,p])), near = new Map(w.NEARBY.flatMap(([at,ids]) => ids.map(id => [id,Array.isArray(at) ? at[1] : byId.get(at).cn])));
  for (const [id,[ko,cn,shown]] of Object.entries(w.BRANCH)) {
    const p = byId.get(id); assert.ok(p && p.lon === null,id); for (const name of [ko,shown ?? ko]) assert.match(name,/^[가-힣 ]+$/,id);
    assert.ok(!p.cn.includes(cn) && !/[（(]/.test(p.cn),`${id}는 이름에 지점이 있음`); assert.ok(p.address.includes(cn) || near.get(id)?.includes(cn),`${id} ${cn}`);
  }
});

test('고덕지도 검색어에는 괄호가 없고, 다르게 찾는 곳은 등록된 이름이나 주소에 있는 말을 쓴다', () => {
  for (const [id,word] of Object.entries(w.FIND)) { const p = w.PLACES.find(p => p.id === id); assert.ok(p && p.lon === null && (p.cn.includes(word) || p.address.endsWith(word)),id); assert.ok(!w.BRANCH[id],id); }
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','app.js'),'utf8'), byId = id => w.PLACES.find(p => p.id === id);
  const find = Function('window',`${app.match(/const findName = .*;/)[0]} return findName;`)(w), tail = Function(`${app.match(/const tailOf = .*;/)[0]} return tailOf;`)();
  for (const p of w.PLACES) if (p.cn) { assert.ok(find(p),p.id); assert.doesNotMatch(find(p),/[（()）]/,p.id); }
  assert.equal(find(byId('gz-minisoland-beijinglu')),'名创优品'); assert.equal(tail(byId('gz-minisoland-beijinglu')),'北京路店');
  assert.equal(find(byId('bj-wenyu')),'文宇奶酪店'); assert.equal(find(byId('wh-fuli')),'浮力COFFEE'); assert.equal(find(byId('gz-damengong')),'大门公饭店'); assert.equal(find(byId('gz-provisional-gov')),'东山柏园'); assert.equal(tail(byId('qd-pichai-xiehuang')),undefined);
});

test('도시를 고르는 창에 모든 도시의 지역과 검색할 이름이 있다', () => {
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname,'..','app.js'),'utf8'), codes = line => [...line.matchAll(/(\w+):\s*[\['"]/g)].map(m => m[1]).sort();
  const names = [...app.match(/const cities = new Map\((.*?)\), cityKey/)[1].matchAll(/\['(\w+)'/g)].map(m => m[1]).sort();
  assert.ok(names.length >= 7); for (const name of ['REGION','cityWords','CN_CITY']) assert.deepEqual(codes(app.match(new RegExp(`const ${name} = (\\{.*\\});`))[1]),names,name);
});

test('한국인이 달리 부르는 이름이 있는 장소에 붙는다',() => {
  const byId = new Map(w.PLACES.map(p => [p.id,p])), owner = new Map();
  for (const [id,names] of Object.entries(w.CALLED)) {
    const p = byId.get(id); assert.ok(p,id);
    for (const name of names.split(', ')) { assert.match(name,/[가-힣]/,id); assert.ok(p.aliases.includes(name),`${id} ${name}`); assert.ok(!owner.has(name),`${name}: ${owner.get(name)}, ${id}`); owner.set(name,id); }
  }
  assert.equal(owner.get('우캉맨션'),'wukang-building');
});
