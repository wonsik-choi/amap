'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { toGcj, locate, SLOTS, slotAt, monthAt, inSeason, suits, pick, around, appFind } = require('../near.js');

test('고덕지도 앱에서 찾을 때는 언제나 그 동네의 자리를 넘긴다', () => {
  const ps = [[23.11,113.26],[23.12,113.27],[23.13,113.28]].map(([lat,lon]) => ({ lat, lon, area:'북경로' })), far = [{ lat:23.6, lon:113.8, area:'교외' },{ lat:23.0, lon:113.3, area:'교외' }];
  assert.deepEqual(around([...ps,...far],'북경로'),{ lat:23.12, lon:113.27, half:.175 });
  assert.equal(around([...ps,...far],'교외').half,.5); assert.equal(around([...ps,...far],'그 밖의 곳').half,.175); assert.ok(around(ps)); assert.equal(around([]),null);
  // 2026-12-30에 휴대폰에서 된 두 가지 모양이다.
  const q = encodeURIComponent('名创优品'), at = { lat:23.125, lon:113.325, half:.175 };
  assert.equal(appFind('android','名创优品',at),`androidamap://poi?sourceApplication=webapp&keywords=${q}&lat1=23.3000&lon1=113.1500&lat2=22.9500&lon2=113.5000&dev=0`);
  assert.equal(appFind('android','名创优品',{ lat:23.1232, lon:113.2689 },true),`androidamap://arroundpoi?sourceApplication=webapp&keywords=${q}&lat=23.1232&lon=113.2689&dev=0`);
  assert.match(appFind('ios','名创优品',at),/^iosamap:\/\/poi\?.*&name=.*&lat1=.*&lon2=/);
});
test('휴대폰 위치를 장소 자료와 같은 좌표로 바꾸고 중국 밖은 그대로 둔다', () => {
  // 앞은 천안문 근처에서 널리 쓰는 확인값, 뒤는 서울(변환 범위 안이지만 그 근처에는 장소가 없다)과 뉴욕.
  const a = toGcj(39.9075,116.39723); assert.ok(Math.abs(a.lat - 39.908903) < 1e-5 && Math.abs(a.lon - 116.403473) < 1e-5);
  assert.deepEqual(toGcj(40.7,-74),{ lat:40.7, lon:-74 });
});
test('위치는 한 번만 묻고, 거절하면 다시 묻지 않으며, 늦으면 대략의 위치로 한 번 더 묻는다', async () => {
  const geo = steps => { const calls = []; return { calls, getCurrentPosition(ok,no,o) { const s = steps[calls.length]; calls.push(o.enableHighAccuracy); s.code ? no(s) : ok({ coords:s }); } }; };
  const no = geo([{ code:1 }]); await assert.rejects(locate(no),/허락/); assert.deepEqual(no.calls,[true]);
  const late = geo([{ code:3 },{ latitude:37.45, longitude:122.13, accuracy:900 }]), at = await locate(late); assert.deepEqual(late.calls,[true,false]); assert.equal(at.rough,900);
  await assert.rejects(locate(geo([{ code:2 },{ code:2 }])),/찾지 못했/); await assert.rejects(locate(undefined),/이 브라우저/);
});
test('시간대는 휴대폰의 시간대가 아니라 중국 시각으로 나눈다', () => {
  const at = t => slotAt(Date.parse(t + '+08:00'));
  assert.deepEqual(['2026-12-29T04:59','2026-12-29T05:00','2026-12-29T10:30','2026-12-29T14:00','2026-12-29T17:00','2026-12-29T20:00','2026-12-29T00:10'].map(at),['night','morning','lunch','afternoon','dinner','night','night']);
  assert.equal(monthAt(Date.parse('2027-01-01T00:30+08:00')),1);
  assert.equal(new Set(SLOTS.map(s => s[0])).size,5);
});
test('철이 적힌 곳은 그 철에만 권하고, 저녁에 좋은 곳은 낮에 권하지 않는다', () => {
  assert.ok(inSeason('겨울 저녁',1) && !inSeason('겨울 저녁',7)); assert.ok(inSeason('봄부터 가을 저녁',7) && !inSeason('봄부터 가을 저녁',12)); assert.ok(inSeason('4~10월 저녁',5) && !inSeason('4~10월 저녁',11)); assert.ok(inSeason('저녁',7));
  assert.equal(suits('조명이 켜지는 저녁','evening',1),1); assert.equal(suits('조명이 켜지는 저녁','day',1),-1); assert.equal(suits('아침이나 해 질 무렵','morning',1),1);
  assert.equal(suits('가게가 열려 있는 낮. 저녁에는 일찍 닫아요','evening',1),0); assert.equal(suits('','day',1),0); assert.equal(suits('여름 저녁','evening',1),-1);
});
test('가까운 순으로 고르되 때가 맞는 곳이 먼저고, 한 건물에서는 둘까지만 고른다', () => {
  const rows = [{ id:1, km:.2 },{ id:2, km:.4, best:'저녁' },{ id:3, km:.1, building:'m' },{ id:4, km:.1, building:'m' },{ id:5, km:.1, building:'m' },{ id:6, km:9, best:'저녁' }];
  assert.deepEqual(pick(rows,'evening',5).map(r => r.id),[2,6]); assert.deepEqual(pick(rows,undefined,5).map(r => r.id),[3,4,1,2]); assert.deepEqual(pick([{ id:7, km:30 }],undefined,5),[]);
});
test('도시마다 모든 시간대에 권할 곳이 있다', () => {
  const w = {}; for (const f of ['data.js','destinations.js','cities.js','details.js','details2.js']) vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),{ window:w });
  for (const code of new Set(w.PLACES.map(p => p.city || 'shanghai'))) for (const [id,,parts] of SLOTS) for (const [title,cats,when] of parts) for (const month of [1,7]) {
    const rows = w.PLACES.filter(p => (p.city || 'shanghai') === code && Number.isFinite(p.lon) && cats.includes(p.category)).map(p => ({ id:p.id, km:1, best:w.DETAILS[p.id].best }));
    assert.ok(pick(rows,when,month).length,`${code} ${id} ${title} ${month}월`);
  }
});
