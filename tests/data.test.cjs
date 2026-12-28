'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), w = {};
for (const f of ['data.js','destinations.js','cities.js']) vm.runInNewContext(fs.readFileSync(path.join(root, f), 'utf8'), { window:w }, { filename:f });
const hanzi = /\p{Script=Han}/u;
const box = { shanghai:[120.8,122.2,30.6,31.9], dalian:[120.9,123.6,38.6,40.2], yantai:[119.5,122.0,36.5,38.4], beijing:[115.4,117.5,39.4,41.1], qingdao:[119.5,121.0,35.5,37.2], guangzhou:[112.9,114.1,22.5,24.0] };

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
test('코스는 있는 장소만 가리킨다', () => {
  const ids = new Set(w.PLACES.map(p => p.id));
  for (const c of w.COURSES) for (const id of c.ids) assert.ok(ids.has(id), `${c.title}: ${id}`);
});
