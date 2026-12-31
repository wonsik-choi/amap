'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../spend.js');
let n = 0; const row = (date,yuan,more = {}) => ({ id:`spend-00000000-0000-4000-8000-${String(++n).padStart(12,'0')}`, city:'weihai', date, fen:yuan * 100, kind:'eat', pay:'alipay', place:'', name:'', memo:'', ...more });
const store = (first = null) => { let raw = first; return { box:S.open(() => ({ getItem:() => raw, setItem:(_,v) => { raw = v; } })), raw:() => raw, set:v => { raw = v; } }; };

test('적은 금액을 오차 없이 읽는다', () => {
  for (const [typed,fen] of [['186',18600],['38.5',3850],['0.1',10],['1,280',128000],['19.99',1999],[' 20위안 ',2000],['5.',500]]) assert.equal(S.amount(typed),fen,typed);
  for (const typed of ['','0','0.00','-5','abc','1.234','1..2','99999999',null,undefined]) assert.equal(S.amount(typed),null,String(typed));
  assert.equal(S.yuan(18600),'186'); assert.equal(S.yuan(3850),'38.5'); assert.equal(S.yuan(128005),'1,280.05');
  const many = Array.from({ length:10 },() => row('2026-12-30',1,{ fen:10 })); assert.equal(S.trips(many)[0].total,100);
});
test('원은 사용자가 적은 환율로만 셈하고, 없으면 적지 않는다', () => {
  assert.equal(S.won(18600,0),''); assert.equal(S.won(18600,200),'약 37,200원'); assert.equal(S.won(10,200),'약 20원');
  assert.equal(S.rateOf('200'),200); assert.equal(S.rateOf('205.5원'),205.5); assert.equal(S.rateOf(''),0); for (const bad of ['0.5','-1','x','99999']) assert.equal(S.rateOf(bad),null,bad);
});
test('이레 넘게 비면 다른 여행으로 나누고 날짜별로 더한다', () => {
  const items = [row('2026-12-29',240),row('2026-12-30',186),row('2026-12-30',56),row('2026-10-01',10,{ city:'dalian' }),row('2026-12-22',5)], list = S.trips(items);
  assert.deepEqual(list.map(t => [t.from,t.to,t.total,t.cities]),[['2026-12-22','2026-12-30',48700,['weihai']],['2026-10-01','2026-10-01',1000,['dalian']]]);
  const days = S.days(list[0].items); assert.deepEqual(days.map(d => [d.date,d.total]),[['2026-12-30',24200],['2026-12-29',24000],['2026-12-22',500]]);
  assert.equal(days[0].items[0].fen,5600); assert.equal(S.dayText('2026-12-30'),'12월 30일 수요일');
  assert.equal(S.trips([row('2026-12-10',1),row('2026-12-18',1)]).length,2); assert.equal(S.trips([row('2026-12-28',1),row('2027-01-02',1)]).length,1); assert.deepEqual(S.trips([]),[]);
});
test('어디에 썼는지 큰 것부터 나온다', () => {
  const k = S.kinds([row('2026-12-30',60,{ kind:'ride' }),row('2026-12-30',482),row('2026-12-30',198,{ kind:'play' })]);
  assert.deepEqual(k.map(x => [x.ko,x.total]),[['먹기',48200],['놀거리',19800],['교통',6000]]); assert.ok(Math.abs(k.reduce((s,x) => s + x.part,0) - 1) < 1e-9); assert.deepEqual(S.kinds([]),[]);
});
test('장소의 분류로 종류를 미리 고른다', () => { for (const [c,k] of [['식당','eat'],['카페','eat'],['명소','play'],['산책','play'],['숙소','bed'],['공항','ride'],['',''],[undefined,'']]) assert.equal(S.kindFor(c),k); });
test('저장하고 고치고 지운다. 다른 창에서 적은 것을 덮지 않는다', () => {
  const { box, raw, set } = store(), a = row('2026-12-30',10), b = row('2026-12-30',20); box.put(a);
  const other = JSON.parse(raw()); other.items.push(b); set(JSON.stringify(other));
  box.put({ ...a, fen:1500 }); assert.deepEqual(box.read().items.map(r => r.fen),[1500,2000]); box.rate(200); assert.equal(box.read().rate,200); box.drop(a.id); assert.deepEqual(box.read().items,[b]);
});
test('잘못된 자료는 저장하지 않고, 읽을 수 없는 자료를 지우지 않는다', () => {
  const { box, raw } = store(); for (const bad of [{ fen:0 },{ fen:1.5 },{ date:'2026-02-30' },{ kind:'x' },{ pay:'x' },{ memo:'가'.repeat(101) },{ id:'x' },{ more:1 }]) assert.throws(() => box.put(row('2026-12-30',1,bad)),JSON.stringify(bad));
  assert.equal(raw(),null); const broken = store('{망가짐'); assert.throws(() => broken.box.read()); assert.throws(() => broken.box.put(row('2026-12-30',1))); assert.equal(broken.raw(),'{망가짐');
});
test('백업은 없는 것만 더하고 이 기기의 환율을 지킨다', () => {
  const { box } = store(), a = row('2026-12-30',10), b = row('2026-12-29',20), doc = { ...S.empty(), rate:190, items:[a,b] };
  box.put({ ...a, fen:777 }); assert.equal(box.add(doc),1); assert.deepEqual(box.read(),{ ...doc, items:[{ ...a, fen:777 },b] }); box.rate(200); assert.equal(box.add(doc),0); assert.equal(box.read().rate,200);
});
test('보낼 글은 날짜순이고 합계가 맞다', () => {
  const t = S.trips([row('2026-12-30',38,{ kind:'ride', memo:'택시' }),row('2026-12-29',240,{ name:'환취루' })])[0];
  assert.equal(S.report(t,200,'웨이하이'),'웨이하이 쓴 돈 278위안 (약 55,600원)\n\n12월 29일 화요일 240위안\n- 환취루 240\n\n12월 30일 수요일 38위안\n- 택시 38'); assert.doesNotMatch(S.report(t,0,'웨이하이'),/원\)/);
});
test('금액 칸에서 셈한다. 곱하기와 나누기를 먼저 하고 오차가 없다', () => {
  for (const [typed,fen] of [['38+12',5000],['480÷4',12000],['100/3',3333],['20/3',667],['10+20×3',7000],['100-30-20',5000],['0.1+0.2',30],['12.5*4+1',5100],['1,280 + 20',130000],['100÷3×3',10000],['50+',5000],['186',18600]]) assert.equal(S.calc(typed),fen,typed);
  for (const typed of ['','10-20','5-5','1÷0','+5','3++4','abc','9999999×9999999','1.234+1',null]) assert.equal(S.calc(typed),null,String(typed));
  assert.ok(S.isSum('38+12')); assert.ok(!S.isSum('186')); assert.ok(S.isSum('50+'));
});
