'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { KINDS, OPTION, isKind, spicy, called, dishesOf, popular, choose, isChain } = require('../food.js');
const w = {}; for (const f of ['data.js','destinations.js','cities.js','details.js','details2.js']) vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),{ window:w });
const eats = w.PLACES.filter(p => p.category === '식당'), dish = new Map(w.PLACES.flatMap(p => w.DETAILS[p.id].menu.map(d => [d.ko,d]))), kinds = ko => KINDS.map(k => k[0]).filter(id => isKind(dish.get(ko),id));

test('메뉴를 알맞은 음식 종류로 나눈다', () => {
  for (const [ko,want] of Object.entries({ '양꼬치':['meat','grill'], '삼치 만두':['sea','dumpling'], '오리구이':['meat'], '채식 오리구이':[], '토마토탕':['hotpot'], '마늘 새우 당면':['sea'], '돼지고기 만두':['dumpling'], '냉면':['noodle','away'], '고기 월병':[], '덜 맵게':[], '새우완자':[] })) assert.deepEqual(kinds(ko),want,ko);
  for (const [id] of KINDS) assert.ok(eats.some(p => dishesOf(w.DETAILS[p.id].menu,{ kind:id }).length),id);
});
test('메뉴가 있는 식당은 거의 모두 한 종류에는 들어간다', () => {
  const real = eats.filter(p => w.DETAILS[p.id].menu.some(d => !OPTION.test(d.ko))), lost = real.filter(p => !KINDS.some(([id]) => dishesOf(w.DETAILS[p.id].menu,{ kind:id }).length));
  assert.ok(lost.length / real.length < .1,lost.map(p => p.ko).join(', '));
});
test('맵다고 적힌 메뉴를 알아보고 맵지 않다는 말에는 속지 않는다', () => {
  for (const ko of ['마파두부','마라탕 국물','바지락볶음','솬차이위','회과육']) assert.ok(spicy(dish.get(ko)),ko);
  for (const ko of ['토마토탕','파기름 비빔면','오리구이','깨장']) assert.ok(!spicy(dish.get(ko)),ko);
  assert.deepEqual(dishesOf([dish.get('마파두부'),dish.get('홍소육')],{ mild:true }).map(d => d.i),[1]);
});
test('다르게 부르는 이름으로도 메뉴를 찾는다', () => {
  for (const [word,ko] of [['베이징덕','오리구이'],['소룡포','샤오룽바오'],['궈바로우','꿔바로우'],['샤브샤브','토마토탕'],['면','우육면'],['회','모둠회'],['자장면','짜장면'],['양 꼬치','양꼬치'],['锅包肉','꿔바로우']]) assert.ok(called(dish.get(ko),word),word);
  assert.ok(!called(dish.get('오리구이'),'구')); assert.ok(!called(dish.get('덜 맵게'),'맵게')); assert.ok(!called(dish.get('오리구이'),' '));
});
test('메뉴 번호는 원래 메뉴판의 순서를 지킨다', () => { for (const p of eats) for (const { i, dish:d } of dishesOf(w.DETAILS[p.id].menu)) assert.equal(w.DETAILS[p.id].menu[i],d); });
test('여러 집이 파는 음식은 확인한 메뉴만 센다', () => {
  const m = [dish.get('양꼬치'),dish.get('덜 맵게')]; assert.deepEqual(popular([{ menu:m },{ menu:m },{ menu:[dish.get('꿔바로우')] },{ usual:true, menu:[dish.get('꿔바로우')] },null]),['양꼬치']);
});
test('골라 줘는 가까운 곳에서 고르고 이미 보여 준 곳은 빼며 다 보여 주면 멈춘다', () => {
  const rows = [['a',.2],['b',.5],['c',1],['d',9],['e',Infinity]].map(([id,km]) => ({ p:{ id }, km })), seen = new Set(), got = [];
  for (const r of [0,.5,.999]) assert.ok(['a','b','c'].includes(choose(rows,new Set(),() => r).p.id));
  for (let r; (r = choose(rows,seen,() => .999)); seen.add(r.p.id)) got.push(r.p.id);
  assert.deepEqual([...got].sort(),['a','b','c','d','e']); assert.equal(choose([],new Set()),null);
  const two = [{ p:{ id:'x' }, km:1 },{ p:{ id:'y' }, km:1, saved:true, sure:true }]; assert.equal(choose(two,new Set(),() => .2).p.id,'y');
});
test('소리 나는 대로 적은 음식 이름도 찾는다', () => {
  for (const [word,ko] of [['빠오즈','고기 바오쯔'],['바오즈','왕만두'],['유탸오','튀김빵'],['더우장','콩국'],['젠빙','지엔빙'],['슈마이','새우 샤오마이'],['뉴러우몐','우육면'],['쏸차이위','솬차이위'],['양러우촨','양꼬치'],['로우지아모','중국식 버거']]) assert.ok(called(dish.get(ko),word),`${word} ${ko}`);
  assert.ok(!called(dish.get('샤오룽바오'),'빠오즈'));
});
test('체인 식당은 근처의 다른 곳 뒤에 고르고 담아 둔 체인은 그대로 고른다', () => {
  const rows = [['KFC 완다점',.1],['만두집',.5],['국숫집',1]].map(([ko,km]) => ({ p:{ id:ko, ko }, km })), seen = new Set(), got = [];
  for (let r; (r = choose(rows,seen,() => 0)); seen.add(r.p.id)) got.push(r.p.ko);
  assert.equal(got.at(-1),'KFC 완다점'); assert.equal(choose([{ ...rows[0], saved:true },rows[1]],new Set(),() => 0).p.ko,'KFC 완다점');
  assert.equal(choose([rows[0]],new Set()).p.ko,'KFC 완다점'); assert.equal(eats.filter(isChain).length,6);
});
