'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { FRAMES, WAYS, MORE, HELLO, AGAIN, clean, lines, layout, scene, word } = require('../snap.js');
const han = /\p{Script=Han}/u;
const every = FRAMES.flatMap(([frame]) => WAYS.flatMap(([way]) => Array.from({ length:2 ** MORE.length },(_,n) => ({ frame, way, more:MORE.map(m => m[0]).filter((_,i) => n >> i & 1) }))));

test('저장해 둔 값이 이상해도 처음 값으로 열린다', () => {
  const first = { frame:'full', way:'tall', more:['many'] };
  for (const v of [null,undefined,'x',3,[],{}, { frame:'zzz', way:1, more:'many' }]) assert.deepEqual(clean(v),first);
  assert.deepEqual(clean({ frame:'wide', way:'flat', more:['side','없는 것','building'] }),{ frame:'wide', way:'flat', more:['building','side'] });
  assert.deepEqual(clean({ frame:'half', way:'tall', more:[] }).more,[]);
});
test('고른 것이 모두 중국어와 한국어 한 줄로 나온다', () => {
  const s = lines({ frame:'full', way:'tall', more:['building','many'] });
  assert.deepEqual(s.cn,['竖着拍','全身都要拍到，包括脚','后面的建筑也要拍全','请多拍几张']); assert.equal(s.ko,'세로로, 발끝까지, 뒤 건물도 다 나오게, 여러 장');
  for (const s of every) { const l = lines(s); assert.equal(l.cn.length,2 + s.more.length); assert.doesNotMatch(l.ko,han); }
});
test('예시 그림이 부탁한 말과 같다', () => {
  for (const s of every) {
    const { w, h, man, building } = layout(s), name = JSON.stringify(s), head = man.y - 51 * man.k;
    assert.equal(w > h,s.way === 'flat',name); assert.ok(head > 0,name); assert.ok(man.x - 12 * man.k > 0 && man.x + 12 * man.k < w,name);
    assert.equal(man.y <= h,s.frame !== 'half',name); // 허리 위로만 발이 그림 밖에 있다.
    if (s.frame === 'half') assert.ok(man.y - 17 * man.k <= h + .01,name);
    if (s.more.includes('side')) assert.ok(man.x < w / 3,name); else assert.equal(man.x,w / 2,name);
    if (s.more.includes('building')) assert.ok(building,name);
    if (building) { assert.ok(building.y <= h && building.y - 76 * building.k >= 0,name); assert.ok(building.x - 28 * building.k >= 0 && building.x + 28 * building.k <= w,name); }
    assert.doesNotMatch(scene(s),/NaN|undefined/,name);
  }
});
test('모든 말에 한국어와 중국어가 있고 한국어에는 한자가 없다', () => {
  for (const [id,ko,cn] of [...FRAMES,...WAYS,...MORE]) { assert.doesNotMatch(ko,han,id); assert.match(cn,han,id); }
  for (const cn of HELLO) assert.match(cn,han);
  AGAIN.forEach(([id,label,,,,,icon],i) => { const w = word(id); assert.doesNotMatch(label + w.ko + w.say,han,id); assert.match(w.cn,han,id); assert.equal(Boolean(icon),i < 6,id); });
  assert.equal(word('none'),null); assert.match(word('feet').cn,/脚/); assert.match(word('roof').cn,/建筑/); assert.match(word('closer').cn,/近/); assert.match(word('farther').cn,/远/);
});
