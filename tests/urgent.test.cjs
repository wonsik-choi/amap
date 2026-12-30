'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { GROUPS, HELP, top, byId, groups, asked, href } = require('../urgent.js'), { phrase } = require('../talk.js');
const all = GROUPS.flatMap(g => g[1]);

test('모든 항목에 한국어, 고덕지도 검색어, 물어보는 말이 있다', () => {
  assert.equal(new Set(all.map(r => r[0])).size,all.length);
  for (const [id] of all) {
    const u = byId(id); assert.match(u.cn,/^\p{Script=Han}+$/u,id); assert.doesNotMatch(u.ko + u.about,/\p{Script=Han}/u,id); assert.ok(u.about && u.icon.startsWith('<'),id);
    assert.ok(phrase(u.say[0],String(u.say[1])),id);
  }
  // 물어보는 말이 다른 항목의 것과 바뀌지 않았는지 뜻으로 확인한다.
  const words = { toilet:'화장실', pharmacy:'약국', hospital:'병원', metro:'지하철역', bus:'버스정류장', battery:'보조 배터리', atm:'현금인출기', store:'편의점', luggage:'짐', cafe:'카페', massage:'마사지', nail:'네일', bath:'목욕탕' };
  for (const [id,word] of Object.entries(words)) assert.ok(phrase(byId(id).say[0],String(byId(id).say[1])).ko.includes(word),id);
  assert.equal(Object.keys(words).length,all.length); assert.equal(byId('none'),null); assert.equal(byId(undefined),null);
});
test('찾기에는 네 칸, 지하철이 없는 도시에는 버스정류장이 나온다', () => {
  assert.deepEqual(top().map(u => u.ko),['화장실','보조배터리','약국','편의점']);
  const ids = city => groups(city).flatMap(g => g[1]).map(u => u.id);
  for (const city of ['shanghai','dalian','beijing','qingdao','guangzhou']) { assert.ok(ids(city).includes('metro')); assert.ok(!ids(city).includes('bus')); }
  for (const city of ['yantai','weihai']) { assert.ok(ids(city).includes('bus')); assert.ok(!ids(city).includes('metro')); }
  for (const city of ['shanghai','weihai']) for (const [,list] of groups(city)) assert.equal(list.length,4);
  assert.deepEqual(HELP,[['구급차','120'],['경찰','110']]);
});
test('찾기에 적은 말을 알아보고, 장소 이름은 건드리지 않는다', () => {
  for (const [typed,id] of [['화장실','toilet'],['근처 약국','pharmacy'],['병원','hospital'],['보조 배터리','battery'],['편의점','store'],['ATM','atm'],['지하철역 어디','metro'],['지하철','metro'],['발 마사지','massage'],['찜질방','bath'],['짐 보관','luggage'],['가까운 카페','cafe']]) assert.equal(asked(typed)?.id,id,typed);
  for (const typed of ['','환취루','호텔','옛 병원 거리','스타벅스 카페 난징로','버스터미널','네일로']) assert.equal(asked(typed),null,typed);
});
test('휴대폰은 도시 없이 있는 자리에서, PC는 고른 도시에서 찾는다', () => {
  assert.equal(href('厕所','ios','威海'),'iosamap://poi?sourceApplication=webapp&name=' + encodeURIComponent('厕所') + '&dev=0');
  assert.equal(href('厕所','android','威海'),'androidamap://poi?sourceApplication=webapp&keywords=' + encodeURIComponent('厕所') + '&dev=0');
  const u = new URL(href('厕所',null,'威海')); assert.equal(u.searchParams.get('keyword'),'厕所'); assert.equal(u.searchParams.get('city'),'威海');
});
