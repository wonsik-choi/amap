'use strict';
// 여행 날짜. 가는 날과 오는 날만 둔다. 하루하루의 갈 곳은 일정(도시.fieldnotes.itineraries.v1)의 day에 날짜로 적는다.
// 화면은 app.js가 그린다. 설계는 SCREENS.md 4.5-1.
(() => {
  const KEY = 'china.fieldnotes.plan.v1', MOST = 30;
  const utc = s => { const [y,m,d] = s.split('-').map(Number); return Date.UTC(y,m - 1,d); };
  const isDate = s => { if (typeof s !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(s)) return false; const t = utc(s); return Number.isFinite(t) && new Date(t).toISOString().slice(0,10) === s; };
  const addDays = (s,n) => new Date(utc(s) + n * 864e5).toISOString().slice(0,10);
  const between = (a,b) => Math.round((utc(b) - utc(a)) / 864e5);
  const week = s => '일월화수목금토'[new Date(utc(s)).getUTCDay()];
  const short = s => { const [,m,d] = s.split('-').map(Number); return `${m}월 ${d}일`; };
  const long = s => `${short(s)} ${week(s)}요일`;
  // 왜 정할 수 없는지. 괜찮으면 빈 글자.
  function wrong(from,to) {
    if (!isDate(from) || !isDate(to)) return '가는 날과 오는 날을 골라 주세요.';
    if (to < from) return '오는 날이 가는 날보다 빨라요.';
    return between(from,to) + 1 > MOST ? `여행은 ${MOST}일까지 정할 수 있어요.` : '';
  }
  function validate(doc) { if (doc === null) return null; if (!doc || doc.format !== KEY || Object.keys(doc).length !== 3 || wrong(doc.from,doc.to)) throw new Error('여행 날짜를 읽을 수 없어요.'); return doc; }
  const size = p => between(p.from,p.to) + 1;
  const dateOf = (p,n) => addDays(p.from,n - 1);
  const dayNo = (p,date) => p && isDate(date) && date >= p.from && date <= p.to ? between(p.from,date) + 1 : 0; // 여행 밖이면 0
  function when(p,today) {
    if (today < p.from) return { state:'before', left:between(today,p.from) };
    return today > p.to ? { state:'after' } : { state:'during', n:dayNo(p,today) };
  }
  // 날짜를 고쳤을 때 그날의 일정이 갈 날짜. 여행을 통째로 미루면 며칠째인지를 지키고,
  // 앞뒤로 늘리거나 줄이면 원래 날짜를 지킨다. 새 여행 밖으로 나가면 빈 글자.
  function move(old,next,date) {
    const n = dayNo(old,date); if (!n) return '';
    if (size(old) !== size(next) && next.from <= old.to && old.from <= next.to) return dayNo(next,date) ? date : '';
    return n <= size(next) ? dateOf(next,n) : '';
  }
  const title = (cityName,date) => `${cityName} ${short(date)}`; // 앱이 지은 이름. 날짜를 고치면 함께 바꾼다.
  function open(storage) {
    return {
      read() { try { const raw = storage().getItem(KEY); return raw === null ? null : validate(JSON.parse(raw)); } catch { return null; } },
      write(from,to) { const why = wrong(from,to); if (why) throw new Error(why); const doc = { format:KEY, from, to }; try { storage().setItem(KEY,JSON.stringify(doc)); } catch { throw new Error('여행 날짜를 저장하지 못했어요.'); } return doc; },
      clear() { try { storage().removeItem(KEY); } catch { throw new Error('여행 날짜를 지우지 못했어요.'); } }
    };
  }
  const parts = { KEY, MOST, isDate, addDays, week, short, long, wrong, validate, size, dateOf, dayNo, when, move, title, open };
  if (typeof module === 'object') module.exports = parts;
  else window.Plan = Object.freeze({ ...parts, ...open(() => window.localStorage) });
})();
