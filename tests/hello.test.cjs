'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { EXAMPLES, STORES, memory, inside, outside } = require('../hello.js');
const box = init => { const m = new Map(Object.entries(init || {})); return { get length() { return m.size; }, key:i => [...m.keys()][i], getItem:k => m.has(k) ? m.get(k) : null, setItem:(k,v) => m.set(k,v) }; };
const KEY = 'china.fieldnotes.hello.v1';

test('처음 온 사람은 안내를 각각 한 번만 본다. 도시를 고른 뒤 다시 와도 이어진다', () => {
  const s = box(), a = memory(() => s);
  assert.ok(a.fresh('start') && a.fresh('map')); a.see('start'); a.see('start'); assert.ok(!a.fresh('start'));
  s.setItem('china.fieldnotes.city.v1','dalian');
  const b = memory(() => s); assert.ok(!b.fresh('start')); assert.ok(b.fresh('map'));
  assert.deepEqual(JSON.parse(s.getItem(KEY)),{ seen:['start'] });
});
test('이미 쓰던 사람은 첫 화면만 한 번 보고, 안내 기록이 깨졌으면 아무것도 보지 않는다', () => {
  for (const k of ['china.fieldnotes.city.v1','dalian.fieldnotes.itineraries.v1','china.fieldnotes.choices.v1']) { const s = box({ [k]:'x' }), m = memory(() => s); assert.ok(m.fresh('start'),k); for (const n of ['examples','map','home','browser']) assert.ok(!m.fresh(n),n); m.see('start'); const again = memory(() => s); assert.ok(!again.fresh('start') && !again.fresh('map')); assert.equal(s.getItem(k),'x'); }
  for (const n of ['start','home']) assert.ok(!memory(() => box({ [KEY]:'{' })).fresh(n)); assert.ok(memory(() => box({ other:'1' })).fresh('start'));
});
test('저장이 막혀도 이번 방문에는 한 번만 보인다', () => { const m = memory(() => { throw Error(); }); assert.ok(m.fresh('map')); m.see('map'); assert.ok(!m.fresh('map')); });
test('다른 앱 안에서 열린 화면을 알아보고 보던 주소를 그대로 넘긴다', () => {
  const web = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36', url = 'https://a.example/#/place/dl-venice';
  assert.equal(inside(web),null); assert.equal(inside(web + ' Instagram 390.0'),'other'); assert.equal(inside(web + ' KAKAOTALK 11.0'),'kakao');
  assert.equal(outside(url,'other','android'),'intent://a.example/#/place/dl-venice#Intent;scheme=https;action=android.intent.action.VIEW;end');
  assert.equal(outside(url,'other','ios'),null); assert.equal(outside(url,'kakao','ios'),'kakaotalk://web/openExternal?url=' + encodeURIComponent(url));
});
test('예시로 든 장소가 모두 자료에 있고 그 이름으로 불린다', () => {
  const w = {}; for (const f of ['data.js','destinations.js','cities.js']) vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),{ window:w });
  for (const [city,list] of Object.entries(EXAMPLES)) for (const [id,name] of list) { const p = w.PLACES.find(p => p.id === id); assert.ok(p,id); assert.equal(p.city || 'shanghai',city); assert.ok(p.ko.includes(name),name); assert.ok(Number.isFinite(p.lon),id); }
  assert.match(STORES.ios,/^https:\/\/apps\.apple\.com\//); assert.match(STORES.android,/^https:\/\/play\.google\.com\//);
});
