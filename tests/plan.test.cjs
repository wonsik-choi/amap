'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('../plan.js');
const trip = { format:P.KEY, from:'2027-01-15', to:'2027-01-18' };

test('며칠째인지와 그날의 날짜가 서로 맞는다', () => {
  assert.equal(P.size(trip),4); for (const n of [1,2,3,4]) assert.equal(P.dayNo(trip,P.dateOf(trip,n)),n);
  for (const d of ['2027-01-14','2027-01-19','','x',undefined]) assert.equal(P.dayNo(trip,d),0); assert.equal(P.dayNo(null,'2027-01-15'),0);
  assert.equal(P.long('2027-01-15'),'1월 15일 금요일'); assert.equal(P.addDays('2026-12-31',1),'2027-01-01'); assert.equal(P.addDays('2028-02-28',1),'2028-02-29');
});
test('출발 전, 여행 중, 다녀온 뒤를 나눈다', () => {
  assert.deepEqual(P.when(trip,'2026-12-30'),{ state:'before', left:16 }); assert.deepEqual(P.when(trip,'2027-01-15'),{ state:'during', n:1 });
  assert.deepEqual(P.when(trip,'2027-01-18'),{ state:'during', n:4 }); assert.deepEqual(P.when(trip,'2027-01-19'),{ state:'after' });
});
test('이상한 날짜는 받지 않는다', () => {
  assert.equal(P.wrong('2027-01-15','2027-01-15'),''); assert.equal(P.wrong('2027-01-01','2027-01-30'),'');
  for (const [a,b] of [['','2027-01-01'],['2027-02-30','2027-03-01'],['2027-01-05','2027-01-04'],['2027-01-01','2027-01-31']]) assert.ok(P.wrong(a,b),a + b);
  assert.equal(P.validate(null),null); assert.throws(() => P.validate({ ...trip, to:'2027-01-01' })); assert.throws(() => P.validate({ ...trip, more:1 }));
});
test('날짜를 고쳐도 며칠째는 그대로고, 줄어든 날은 빠진다', () => {
  const later = { ...trip, from:'2027-01-22', to:'2027-01-24' };
  assert.deepEqual([1,2,3,4].map(n => P.move(trip,later,P.dateOf(trip,n))),['2027-01-22','2027-01-23','2027-01-24','']); assert.equal(P.move(trip,later,'2026-01-01'),'');
  const go = (from,to) => [1,2,3,4].map(n => P.move(trip,{ ...trip, from, to },P.dateOf(trip,n)));
  assert.deepEqual(go('2027-01-16','2027-01-19'),['2027-01-16','2027-01-17','2027-01-18','2027-01-19'],'하루 미루기');
  assert.deepEqual(go('2027-01-14','2027-01-18'),['2027-01-15','2027-01-16','2027-01-17','2027-01-18'],'하루 일찍 가기');
  assert.deepEqual(go('2027-01-16','2027-01-18'),['','2027-01-16','2027-01-17','2027-01-18'],'첫날을 빼기');
});
test('저장하고 읽고 지운다. 읽을 수 없으면 날짜가 없는 것으로 본다', () => {
  let raw = null; const box = P.open(() => ({ getItem:() => raw, setItem:(_,v) => { raw = v; }, removeItem:() => { raw = null; } }));
  assert.equal(box.read(),null); box.write('2027-01-15','2027-01-18'); assert.deepEqual(box.read(),trip); assert.throws(() => box.write('2027-01-18','2027-01-15')); assert.deepEqual(box.read(),trip);
  box.clear(); assert.equal(box.read(),null); raw = '{x'; assert.equal(box.read(),null);
});
