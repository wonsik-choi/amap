'use strict';
// 여행 예산과 현금 지갑. 쓴 돈(spend.js)은 고치지 않고 따로 둔다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.7-1.
// 금액은 쓴 돈과 같이 펀(1위안의 100분의 1) 단위의 정수다.
(() => {
  const KEY = 'china.fieldnotes.purse.v1', MOST = 1e8, MANY = 500, LONG = 60; // 예산 한 번에 60일까지
  const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}', budgetId = new RegExp(`^budget-${uuid}$`), cashId = new RegExp(`^cash-${uuid}$`);
  const fail = text => { throw new Error(text); };
  const shape = (o,keys) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o,k));
  const utc = s => { const [y,m,d] = s.split('-').map(Number); return Date.UTC(y,m - 1,d); };
  const isDate = s => typeof s === 'string' && /^20\d\d-\d\d-\d\d$/.test(s) && new Date(utc(s)).toISOString().slice(0,10) === s;
  const span = (a,b) => Math.round((utc(b) - utc(a)) / 864e5) + 1;
  const money = n => Number.isInteger(n) && Math.abs(n) <= MOST;
  const okBudget = b => shape(b,['id','from','to','fen']) && budgetId.test(b.id) && !wrong(b.from,b.to) && money(b.fen) && b.fen > 0;
  const okCash = c => shape(c,['id','date','fen','kind']) && cashId.test(c.id) && isDate(c.date) && money(c.fen) && (c.kind === 'in' ? c.fen > 0 : c.kind === 'fix' && c.fen !== 0); // fix는 세어 본 현금과의 차이
  const meet = (a,b) => a.from <= b.to && b.from <= a.to;
  // 왜 정할 수 없는지. 괜찮으면 빈 글자.
  function wrong(from,to) { return !isDate(from) || !isDate(to) ? '가는 날과 오는 날을 골라 주세요.' : to < from ? '오는 날이 가는 날보다 빨라요.' : span(from,to) > LONG ? `예산은 ${LONG}일까지 정할 수 있어요.` : ''; }
  const empty = () => ({ format:KEY, budgets:[], cash:[] });
  function validate(doc) {
    const ok = shape(doc,['format','budgets','cash']) && doc.format === KEY && Array.isArray(doc.budgets) && Array.isArray(doc.cash) && doc.budgets.every(okBudget) && doc.cash.every(okCash);
    if (!ok || new Set([...doc.budgets,...doc.cash].map(r => r.id)).size !== doc.budgets.length + doc.cash.length || doc.budgets.some((a,i) => doc.budgets.slice(i + 1).some(b => meet(a,b)))) fail('예산과 현금 자료를 읽을 수 없어요.');
    if (doc.budgets.length > MANY || doc.cash.length > MANY) fail(`예산과 현금은 ${MANY}건까지 적을 수 있어요.`);
    return doc;
  }
  const sum = rows => rows.reduce((n,r) => n + r.fen,0);
  // 예산 기간에 쓴 돈과 남은 돈. 여행 중이면 남은 날에 고르게 나눠 오늘 더 쓸 수 있는 돈도 셈한다.
  function budgetState(b,items,today) {
    const spent = sum(items.filter(r => r.date >= b.from && r.date <= b.to)), left = b.fen - spent, days = span(b.from,b.to), when = today < b.from ? 'before' : today > b.to ? 'after' : 'during';
    if (when !== 'during') return { spent, left, days, when };
    const now = sum(items.filter(r => r.date === today)), remain = span(today,b.to), later = sum(items.filter(r => r.date > today && r.date <= b.to)); // 앞날로 미리 적은 돈은 left에서 이미 빠져 있다.
    return { spent, left, days, when, remain, later, today:Math.floor((left + now) / remain) - now };
  }
  // 처음 현금을 적은 날부터의 현금 지출만 뺀다. 그 전에 쓴 현금은 지갑에 넣은 적이 없는 돈이다.
  function cashState(cash,items) {
    if (!cash.length) return null;
    const since = cash.reduce((d,c) => c.date < d ? c.date : d,cash[0].date), spent = sum(items.filter(r => r.pay === 'cash' && r.date >= since));
    return { since, put:sum(cash), spent, left:sum(cash) - spent };
  }
  // 보고 있는 여행의 예산. 아직 쓴 돈이 없으면 지금이나 다가오는 여행의 예산이다.
  const budgetFor = (budgets,t) => t && budgets.filter(b => meet(b,t)).sort((a,b) => a.from < b.from ? 1 : -1)[0] || null;
  const budgetNext = (budgets,today) => budgets.filter(b => b.to >= today).sort((a,b) => a.from < b.from ? -1 : 1)[0] || null;
  function open(storage) {
    function read() {
      let raw; try { raw = storage().getItem(KEY); } catch { fail('브라우저가 저장소 읽기를 차단했어요.'); }
      if (raw === null) return empty();
      let doc; try { doc = JSON.parse(raw); } catch { fail('예산과 현금 자료를 읽을 수 없어요.'); }
      return validate(doc);
    }
    // 다른 창에서 적은 것을 덮지 않도록 늘 다시 읽고 고친다.
    function write(change) {
      const doc = validate(change(read()));
      try { storage().setItem(KEY,JSON.stringify(doc)); } catch { fail('저장 공간이 부족하거나 저장이 차단됐어요.'); }
    }
    const put = (list,row) => list.some(r => r.id === row.id) ? list.map(r => r.id === row.id ? row : r) : [...list,row];
    return {
      read,
      putBudget:row => write(doc => { if (doc.budgets.some(b => b.id !== row.id && meet(b,row))) fail('그 날짜에 정한 예산이 이미 있어요.'); return { ...doc, budgets:put(doc.budgets,row) }; }),
      putCash:row => write(doc => ({ ...doc, cash:put(doc.cash,row) })),
      drop:id => write(doc => ({ ...doc, budgets:doc.budgets.filter(r => r.id !== id), cash:doc.cash.filter(r => r.id !== id) })),
      // 백업에서 없는 것만 더한다. 이 기기에서 정한 예산과 날짜가 겹치면 이 기기의 것을 둔다.
      add:from => {
        const mine = read(), had = new Set([...mine.budgets,...mine.cash].map(r => r.id)), inc = validate(from), budgets = inc.budgets.filter(b => !had.has(b.id) && !mine.budgets.some(m => meet(m,b))), cash = inc.cash.filter(c => !had.has(c.id));
        if (budgets.length || cash.length) write(doc => ({ ...doc, budgets:[...doc.budgets,...budgets], cash:[...doc.cash,...cash] }));
        return budgets.length + cash.length;
      }
    };
  }
  const parts = { KEY, isDate, wrong, empty, validate, budgetState, cashState, budgetFor, budgetNext, open };
  if (typeof module === 'object') module.exports = parts;
  else window.Purse = Object.freeze({ ...parts, ...open(() => window.localStorage) });
})();
