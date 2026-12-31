'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('../purse.js');
const u = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`, budget = (n,from,to,yuan) => ({ id:`budget-${u(n)}`, from, to, fen:yuan * 100 }), cash = (n,date,yuan,kind = 'in') => ({ id:`cash-${u(n)}`, date, fen:yuan * 100, kind }), paid = (date,yuan,pay = 'alipay') => ({ date, fen:yuan * 100, pay });
const store = (first = null) => { let raw = first; return { box:P.open(() => ({ getItem:() => raw, setItem:(_,v) => { raw = v; } })), raw:() => raw, set:v => { raw = v; } }; };

test('예산은 정한 기간에 쓴 돈만 빼고, 오늘 더 쓸 수 있는 돈을 셈한다', () => {
  const b = budget(1,'2026-12-29','2026-12-31',900), items = [paid('2026-12-28',500),paid('2026-12-29',300),paid('2026-12-30',100)];
  assert.deepEqual(P.budgetState(b,items,'2026-12-30'),{ spent:40000, left:50000, days:3, when:'during', remain:2, later:0, today:20000 });
  assert.equal(P.budgetState(b,items,'2026-12-31').today,50000); assert.equal(P.budgetState(b,[...items,paid('2026-12-30',700)],'2026-12-30').left,-20000); assert.ok(P.budgetState(b,[...items,paid('2026-12-30',250)],'2026-12-30').today < 0);
  assert.equal(P.budgetState(b,items,'2026-12-01').when,'before'); assert.equal(P.budgetState(b,items,'2027-01-01').when,'after');
});
test('현금은 처음 넣은 날부터 현금으로 쓴 것만 빼고, 세어 본 값으로 맞춘다', () => {
  const items = [paid('2026-12-20',99,'cash'),paid('2026-12-30',50,'cash'),paid('2026-12-30',80)];
  assert.equal(P.cashState([],items),null); assert.equal(P.cashState([cash(1,'2026-12-29',500)],items).left,45000); assert.equal(P.cashState([cash(1,'2026-12-29',500),cash(2,'2026-12-31',-20,'fix')],items).left,43000); assert.equal(P.cashState([cash(1,'2026-12-30',10)],items).left,-4000);
});
test('보고 있는 여행의 예산과 다가오는 예산을 고른다', () => {
  const list = [budget(1,'2026-10-01','2026-10-03',1),budget(2,'2027-01-15','2027-01-18',2),budget(3,'2027-03-01','2027-03-02',3)];
  assert.equal(P.budgetFor(list,{ from:'2026-10-02', to:'2026-10-02' }).fen,100); assert.equal(P.budgetFor(list,{ from:'2026-11-02', to:'2026-11-02' }),null); assert.equal(P.budgetFor(list,undefined),null); assert.equal(P.budgetNext(list,'2026-12-31').fen,200); assert.equal(P.budgetNext(list,'2028-01-01'),null);
});
test('저장하고 고치고 지운다. 날짜가 겹치는 예산은 받지 않고, 다른 창의 것을 덮지 않는다', () => {
  const { box, raw, set } = store(), a = budget(1,'2026-12-29','2026-12-31',900); box.putBudget(a); assert.throws(() => box.putBudget(budget(2,'2026-12-31','2027-01-02',1)),/이미/); box.putBudget({ ...a, fen:100 });
  const other = JSON.parse(raw()); other.cash.push(cash(9,'2026-12-30',5)); set(JSON.stringify(other)); box.putCash(cash(1,'2026-12-29',10)); assert.equal(box.read().cash.length,2); box.drop(a.id); assert.equal(box.read().budgets.length,0);
  for (const bad of [cash(3,'2026-02-30',1),cash(3,'2026-12-30',0),cash(3,'2026-12-30',-5),cash(3,'2026-12-30',0,'fix'),{ ...cash(3,'2026-12-30',1), more:1 }]) assert.throws(() => box.putCash(bad)); assert.throws(() => box.putBudget(budget(4,'2026-12-30','2026-12-29',1))); assert.ok(P.wrong('2026-01-01','2026-06-01'));
  const broken = store('{망가짐'); assert.throws(() => broken.box.putCash(cash(1,'2026-12-29',10))); assert.equal(broken.raw(),'{망가짐');
});
test('백업은 없는 것만 더하고, 날짜가 겹치면 이 기기의 예산을 지킨다', () => {
  const { box } = store(); box.putBudget(budget(1,'2026-12-29','2026-12-31',900)); const doc = { ...P.empty(), budgets:[budget(2,'2026-12-31','2027-01-02',1),budget(3,'2027-02-01','2027-02-02',5)], cash:[cash(1,'2026-12-29',10)] };
  assert.equal(box.add(doc),2); assert.deepEqual(box.read().budgets.map(b => b.fen),[90000,500]); assert.equal(box.add(doc),0);
});
