'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), D = require('../diary.js');
const v = (id,date,placeId = 'wh-a') => ({ id, date, placeId }), cityOf = id => id.startsWith('wh') ? 'weihai' : id.startsWith('sh') ? 'shanghai' : '';
test('기록과 쓴 돈을 날짜로 묶고 이레 넘게 비면 다른 여행으로 나눈다', () => {
  const list = [v('a','2026-12-28'),v('b','2026-12-30'),v('c','2026-12-28','sh-a'),v('d','2026-10-01','gone'),v('e','')], t = D.trips(list,[{ date:'2026-12-29', city:'yantai' }],cityOf);
  assert.deepEqual(t.map(x => [x.from,x.to]),[['2026-12-28','2026-12-30'],['2026-10-01','2026-10-01']]);
  assert.deepEqual(t[0].days.map(d => [d.date,d.visits.map(x => x.id).join(''),d.paid.length]),[['2026-12-30','b',0],['2026-12-29','',1],['2026-12-28','ac',0]]);
  assert.deepEqual(t[0].cities,['weihai','shanghai','yantai']); assert.deepEqual(t[1].cities,[]); assert.deepEqual(t[0].visits.map(x => x.id),['a','c','b']); assert.deepEqual(D.undated(list).map(x => x.id),['e']);
  assert.equal(D.trips([v('a','2026-12-01'),v('b','2026-12-08')],[],cityOf).length,1); assert.equal(D.trips([v('a','2026-12-01'),v('b','2026-12-09')],[],cityOf).length,2); assert.deepEqual(D.trips([],[],cityOf),[]);
});
test('넘겨 볼 차례는 오래된 날부터이고 사진이 없으면 글 한 장이다', () => {
  const list = [v('b','2026-12-30'),v('a','2026-12-28'),v('c','2026-12-28'),v('x','2026-11-01'),v('y','')], got = D.slides(D.span(list,'2026-12-28','2026-12-30'),x => ({ a:2, b:1 })[x.id] || 0);
  assert.deepEqual(got.map(s => `${s.v.id}${s.i}${s.photo ? '' : '글'}`),['a0','a1','c0글','b0']); assert.equal(D.nth('2027-01-01','2026-12-31'),2);
});
