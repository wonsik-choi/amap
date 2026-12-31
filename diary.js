'use strict';
// 여행 기록. 다녀온 기록과 쓴 돈을 날짜로 묶고, 하이라이트로 넘겨 볼 차례를 정한다. 저장하지 않는다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.7-0.
(() => {
  const GAP = 7; // 이레 넘게 비면 다른 여행으로 본다. 쓴 돈과 영수증도 같다.
  const isDate = s => /^\d{4}-\d\d-\d\d$/.test(s || ''), num = s => Date.parse(s + 'T00:00:00Z') / 864e5;
  // 최근 여행이 앞이고 여행 안에서도 최근 날이 앞이다. 하루 안에서는 적은 순서다.
  function trips(visits,paid,cityOf) {
    const by = new Map(), day = d => { if (!by.has(d)) by.set(d,{ date:d, visits:[], paid:[] }); return by.get(d); };
    for (const v of visits) if (isDate(v.date)) day(v.date).visits.push(v);
    for (const r of paid) if (isDate(r.date)) day(r.date).paid.push(r);
    const out = [];
    for (const d of [...by.values()].sort((a,b) => a.date < b.date ? 1 : -1)) { const t = out.at(-1); if (t && num(t.from) - num(d.date) <= GAP) { t.days.push(d); t.from = d.date; } else out.push({ from:d.date, to:d.date, days:[d] }); }
    return out.map(t => { const past = [...t.days].reverse(); return { ...t, visits:past.flatMap(d => d.visits), cities:[...new Set(past.flatMap(d => [...d.visits.map(v => cityOf(v.placeId)),...d.paid.map(r => r.city)]).filter(Boolean))] }; });
  }
  const undated = visits => visits.filter(v => !isDate(v.date));
  // 기록 하나가 사진 수만큼 장이 된다. 사진이 없으면 글 한 장이다.
  const slides = (visits,count) => visits.flatMap(v => { const n = count(v); return n ? Array.from({ length:n },(_,i) => ({ v, i, photo:true })) : [{ v, i:0, photo:false }]; });
  const span = (visits,from,to) => visits.map((v,i) => [v,i]).filter(([v]) => isDate(v.date) && v.date >= from && v.date <= to).sort((a,b) => a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : a[1] - b[1]).map(x => x[0]);
  // 여행 며칠째인지. 여행 날짜를 정했으면 그 첫날부터 센다.
  const nth = (date,from) => num(date) - num(from) + 1;
  const parts = { GAP, isDate, trips, undated, slides, span, nth };
  if (typeof module !== 'undefined') module.exports = parts; else window.Diary = Object.freeze(parts);
})();
