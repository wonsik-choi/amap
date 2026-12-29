'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { SLOTS, GROUPS, HEARD, write, read } = require('../reply.js');
const rows = GROUPS.flatMap(g => g[1]), HAN = /\p{Script=Han}/u;

test('답장은 한국어와 중국어가 모두 있고 칸이 서로 맞는다', () => {
  assert.equal(new Set(rows.map(r => r[0])).size,rows.length);
  for (const [id,ko,cn] of rows) {
    assert.doesNotMatch(ko,HAN); assert.match(cn,HAN); assert.doesNotMatch(cn,/\p{Script=Hangul}|[?,!]/u); assert.deepEqual(ko.match(/\{\w+\}/g),cn.match(/\{\w+\}/g),id);
    const s = write(id,{ place:{ ko:'행복문', cn:'幸福门' }, tail:'0123' }); assert.doesNotMatch(s.ko + s.cn,/[{}]|undefined|○/,id);
  }
  for (const [name,list,first] of Object.values(SLOTS)) { assert.ok(name && list.some(v => v[0] === first)); for (const [,ko,cn] of list) { assert.doesNotMatch(ko,HAN); assert.doesNotMatch(cn,/\p{Script=Hangul}/u); } }
});
test('칸을 바꾸면 두 말이 함께 바뀌고 비어 있으면 복사할 말이 없다', () => {
  assert.deepEqual(write('wait',{ min:'5' }),{ ko:'5분만 기다려 주세요', cn:'请等我5分钟，谢谢。', slot:'min' }); assert.equal(write('wait').cn,'请等我3分钟，谢谢。');
  assert.equal(write('place',{ place:{ ko:'행복문', cn:'幸福门' } }).cn,'我在幸福门门口。'); assert.equal(write('place').cn,''); assert.equal(write('place',{ place:{ ko:'우리 집' } }).cn,'');
  assert.equal(write('tail',{ tail:'12' }).cn,''); assert.equal(write('none'),null);
});
test('기사가 자주 보내는 말의 뜻을 알아본다', () => {
  for (const [cn,ko] of [['我到了，你在哪里？','도착했어요'],['我已经到了','도착했어요'],['您好，您在哪个门？','어느 문'],['你在哪儿','어디에 있는지'],['马上到，稍等','곧 도착'],['还有5分钟','5분'],['大概十五分钟','15분'],['两分钟','2분'],['有点堵车','막혀요'],['这里不能停车，你走过来吧','세우거나'],['手机尾号多少','끝자리'],['你们几个人','몇 명'],['接一下电话','전화'],['好的','알겠대요'],['你好','인사']]) assert.ok(read(cn).means.some(m => m.includes(ko)),`${cn} → ${read(cn).means}`);
});
test('곧 도착한다는 말이나 아직이라는 말을 도착했다고 하지 않는다', () => { for (const cn of ['马上就到了','快到了','我马上到了','还没到','没到','还没有到达']) assert.ok(!read(cn).means.includes('도착했어요'),`${cn} → ${read(cn).means}`); });
test('모르는 말은 지어내지 않는다', () => { assert.deepEqual(read('今天天气很热').means,[]); assert.deepEqual(read('').means,[]); assert.equal(read('안녕').chinese,false); });
test('권하는 답장이 모두 있다', () => { for (const [,ko,ids] of HEARD) { assert.doesNotMatch(ko,HAN); for (const id of ids) assert.ok(rows.some(r => r[0] === id),id); } });
