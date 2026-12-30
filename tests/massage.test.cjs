'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { SPOTS, LEVELS, ASKS, DURING, fresh, next, any, lines, word } = require('../massage.js');
const han = /\p{Script=Han}/u;

test('누를 때마다 세게, 살살, 안 돼요를 거쳐 처음으로 돌아온다', () => {
  const seen = []; let level = ''; for (let i = 0; i < 4; i++) seen.push(level = next(level));
  assert.deepEqual(seen,['hard','soft','no','']);
});
test('고른 자리를 세기끼리 묶어 한 문장으로 만든다', () => {
  assert.equal(any(fresh()),false); assert.deepEqual(lines(fresh()),[]);
  const s = { spots:{ waist:'hard', shoulder:'hard', knee:'no', neck:'soft', back:'' }, asks:['oil','pregnant'] }; assert.equal(any(s),true);
  assert.deepEqual(lines(s).map(l => [l.cn.join(' '),l.ko]),[
    ['我怀孕了','임신 중이에요'],
    ['膝盖 请不要按','무릎은 누르지 마세요'],
    ['肩膀、腰 请用力一点','어깨, 허리는 세게 해 주세요'],
    ['脖子 请轻一点','목은 살살 해 주세요'],
    ['请不要用精油','오일 빼 주세요']
  ]);
  assert.equal(any({ spots:{ back:'' }, asks:[] }),false);
});
test('누르지 말라는 말과 세게 해 달라는 말이 섞이지 않는다', () => {
  for (const [spot,,cn] of SPOTS) for (const [level,,,order] of LEVELS) {
    const [line,...rest] = lines({ spots:{ [spot]:level }, asks:[] }); assert.equal(rest.length,0); assert.deepEqual(line.cn,[cn,order]); assert.equal(line.tone,level);
  }
  assert.match(LEVELS.find(l => l[0] === 'no')[3],/不要/); assert.doesNotMatch(LEVELS.find(l => l[0] === 'hard')[3],/不/);
});
test('모든 말에 한국어와 중국어가 있고 한국어에는 한자가 없다', () => {
  for (const [id,ko,cn] of [...SPOTS,...ASKS]) { assert.doesNotMatch(ko,han,id); assert.match(cn,/^\p{Script=Han}+$/u,id); }
  for (const [id,label,,,,,icon] of DURING) { const w = word(id); assert.doesNotMatch(label + w.ko + w.say,han,id); assert.match(w.cn,han,id); assert.equal(Boolean(icon),DURING.findIndex(r => r[0] === id) < 6,id); }
  assert.equal(new Set(DURING.map(r => r[0])).size,DURING.length); assert.equal(word('none'),null);
  assert.match(word('harder').cn,/重/); for (const id of ['softer','hurt']) assert.match(word(id).cn,/轻/);
});
