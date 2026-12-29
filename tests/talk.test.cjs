'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { GROUPS, phrase, askedFor, MOST } = require('../talk.js');

test('자주 쓰는 말은 한국어, 중국어, 발음이 모두 있고 한국어 쪽에 한자가 없다', () => {
  assert.equal(new Set(GROUPS.map(g => g[0])).size,GROUPS.length);
  for (const [id,name,rows] of GROUPS) {
    assert.ok(name && rows.length >= 8,id); assert.equal(new Set(rows.map(r => r[0])).size,rows.length,id);
    rows.forEach((_,i) => {
      const s = phrase(id,String(i)); assert.ok(s.ko && s.cn && s.say,`${id} ${i}`);
      for (const text of [s.ko,s.say,s.note,...s.ask.map(a => a[1])]) assert.doesNotMatch(text,/\p{Script=Han}|\{/u,text);
      for (const text of [s.cn,...s.ask.map(a => a[0])]) { assert.match(text,/\p{Script=Han}/u); assert.doesNotMatch(text,/\p{Script=Hangul}|[?,!]|\{/u,text); }
    });
  }
});
test('사람 수를 바꾸면 중국어도 바뀌고 둘은 两으로 쓴다', () => {
  assert.equal(phrase('food','0',1).cn,'一位'); assert.equal(phrase('food','0',2).cn,'两位'); assert.equal(phrase('food','0',2).ko,'2명이에요'); assert.equal(phrase('food','0',MOST).cn,'十位');
});
test('없는 주소는 아무 말도 고르지 않는다', () => { for (const [g,i] of [['food','99'],['none','0'],['food','x'],['food',undefined],['food','-1']]) assert.equal(phrase(g,i),null); });
test('화장실과 약국을 찾으면 물어보는 말로 잇는다', () => {
  for (const [typed,ko] of [['화장실','화장실이 어디예요?'],['근처 약국','약국이 어디예요?'],['병원','몸이 아파요. 병원에 가고 싶어요'],['보조 배터리','보조 배터리는 어디서 빌려요?']]) assert.equal(askedFor(typed)?.ko,ko);
  for (const typed of ['','환취루','호텔','옛 병원 거리']) assert.equal(askedFor(typed),null);
});
