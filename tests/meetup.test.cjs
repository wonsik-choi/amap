'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), M = require('../meetup.js');
const AT = Date.parse('2027-01-15T01:10:00Z'); // 중국 1월 15일 오전 9시 10분
test('기기의 시간대와 상관없이 중국 시각으로 센다', () => {
  assert.equal(M.now(AT),'2027-01-15T09:10'); assert.equal(M.now(Date.parse('2027-01-14T16:00:00Z')),'2027-01-15T00:00');
  assert.equal(M.soon(AT),'2027-01-15T10:00'); assert.equal(M.soon(AT + 25 * 6e4),'2027-01-15T10:30'); assert.equal(M.past('2027-01-15T09:09',AT),true); assert.equal(M.past('2027-01-15T09:10',AT),false);
});
test('시각과 요일을 읽기 쉽게 적는다', () => {
  assert.equal(M.dayText('2027-01-15T10:00',AT),'오늘, 1월 15일 금요일'); assert.equal(M.dayText('2027-01-16T10:00',AT),'내일, 1월 16일 토요일'); assert.equal(M.dayText('2027-01-14T10:00',AT),'1월 14일 목요일'); assert.equal(M.dayText('2028-02-29T10:00',AT),'2028년 2월 29일 화요일');
  for (const [t,k] of [['00:05','오전 12시 5분'],['10:00','오전 10시'],['12:30','오후 12시 30분'],['23:59','오후 11시 59분']]) assert.equal(M.hourText('2027-01-15T' + t),k);
});
test('링크에 담은 약속을 그대로 읽는다', () => {
  const point = '정문 <b>앞</b> & 西口 + 2번 / 100%?', path = M.pathOf('wh-huancuilou','2028-02-29T00:05',point);
  assert.deepEqual(M.parse(path),{ id:'wh-huancuilou', time:'2028-02-29T00:05', point }); assert.equal(path.split('/').length,3); assert.match(path,/^[\x21-\x7e]+$/);
});
test('고친 링크와 틀린 값은 받지 않는다', () => {
  for (const [t,p] of [['2027-02-29T12:30','문'],['2027-01-01T24:00','문'],['2027-01-01','문'],['2027-01-15T10:00',''],['2027-01-15T10:00','가'.repeat(61)],['2027-01-15T10:00','앞\u202e뒤'],['2027-01-15T10:00','앞\n뒤']]) assert.deepEqual(M.parse(M.pathOf('bund',t,p)),{ id:'bund' },`${t} ${p}`);
  assert.deepEqual(M.parse('/meet/bund'),{ id:'bund' }); assert.deepEqual(M.parse('/meet/bund?time=%zz'),{ id:'bund' }); for (const bad of ['/meet/','/meet/a b','/meet/bund/x','/meet/bund?' + 'x'.repeat(1500)]) assert.equal(M.parse(bad),null);
});
test('지난 시각과 빈 자리는 만들기 전에 알린다', () => {
  assert.equal(M.wrong('2027-01-15T09:00','문',AT)[0],'time'); assert.equal(M.wrong('T','문',AT)[0],'time'); assert.equal(M.wrong('2027-01-15T10:00','',AT)[0],'point'); assert.equal(M.wrong('2027-01-15T10:00','1층 정문 오른쪽',AT),null);
});
