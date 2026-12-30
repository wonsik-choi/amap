'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), R = require('../receipt.js');
const id = n => `receipt-00000000-0000-4000-8000-${String(n).padStart(12,'0')}`, a = { id:'a', ko:'환취루' }, b = { id:'b', ko:'행복문' };
const one = (n = 1,more = {}) => ({ id:id(n), city:'weihai', from:'2026-12-29', to:'2026-12-30', places:[a,b], best:'a', memo:'비밀\n메모', ...more });
const store = (first = null) => { let raw = first; return { box:R.open(() => ({ getItem:() => raw, setItem:(_,v) => { raw = v; } })), raw:() => raw, set:v => { raw = v; } }; };
test('저장하고 고치고 지운다. 다른 창에서 만든 것을 덮지 않는다', () => {
  const { box, raw, set } = store(); box.put(one()); const other = JSON.parse(raw()); other.items.push(one(2)); set(JSON.stringify(other));
  box.put(one(1,{ best:'b' })); assert.deepEqual(box.read().items.map(r => r.best),['b','a']); box.drop(id(1)); assert.deepEqual(box.read().items,[one(2)]);
});
test('잘못된 자료는 저장하지 않고, 읽을 수 없는 자료를 지우지 않는다', () => {
  const { box, raw } = store(); for (const bad of [{ best:'c' },{ places:[] },{ places:[a,a] },{ to:'2026-12-01' },{ from:'2026-02-30' },{ memo:'가'.repeat(201) },{ id:'x' },{ more:1 },{ places:[{ ...a, note:'x' }] }]) assert.throws(() => box.put(one(1,bad)),JSON.stringify(bad));
  assert.equal(raw(),null); const broken = store('{망가짐'); assert.throws(() => broken.box.put(one())); assert.equal(broken.raw(),'{망가짐');
});
test('빠진 것을 어디에 알릴지 고른다', () => {
  for (const [more,at] of [[{ from:'' },'date'],[{ to:'2026-12-01' },'date'],[{ places:[] },'places'],[{ best:'' },'best']]) assert.equal(R.wrong(one(1,more))[0],at); assert.equal(R.wrong(one()),null);
});
test('기록에서 가장 최근 여행의 날짜를 찾는다', () => {
  assert.deepEqual(R.lately(['2026-10-01','2026-12-30','2026-12-24','2026-12-28',undefined]),{ from:'2026-12-24', to:'2026-12-30' }); assert.equal(R.lately([]),null);
});
test('메모는 넣겠다고 할 때만 그림의 글에 들어간다', () => {
  assert.doesNotMatch(R.words(one(),'웨이하이',false),/비밀/); assert.match(R.words(one(),'웨이하이',true),/비밀/); assert.match(R.words(one(),'웨이하이',false),/2026년 12월 29일부터 12월 30일까지\n다녀온 곳 2곳: 환취루, 행복문\n가장 좋았던 곳: 환취루/);
  assert.equal(R.spanText(one(1,{ to:'2027-01-02' })),'2026년 12월 29일부터 2027년 1월 2일까지'); assert.equal(R.spanText(one(1,{ to:'2026-12-29' })),'2026년 12월 29일');
});
