'use strict';
// 쓴 돈. 날짜별로 적고 모아 본다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.7-1.
// 금액은 오차가 없도록 펀(1위안의 100분의 1) 단위의 정수로 둔다. 환율은 사용자가 적은 값만 쓴다.
(() => {
  const KEY = 'china.fieldnotes.spend.v1', MAX = 5000, MOST = 1e8; // 한 건은 100만 위안까지
  const icon = { eat:'<path d="M7 3v7M4.500 3v4.500a2.500 2.500 0 0 0 5 0V3M7 10v11M17 3c-2 1-3 4-3 8h3zM17 11v10"/>', ride:'<path d="M4 17v-5l2-5.500h12l2 5.500v5zM4 12h16M6.500 17v2M17.500 17v2M7.500 14.500h1.500M15 14.500h1.500"/>', buy:'<path d="M5 8h14l1 13H4zM8.500 8V6.500a3.500 3.500 0 0 1 7 0V8"/>', play:'<path d="M3 7h18v3.500a1.500 1.500 0 0 0 0 3V17H3v-3.500a1.500 1.500 0 0 0 0-3zM14 7v2M14 11v2M14 15v2"/>', bed:'<path d="M3 19V6M3 16h18M21 19v-6a3 3 0 0 0-3-3h-8v6M6.500 11.500h.500"/>', etc:'<path d="M6 12h.500M12 12h.500M18 12h.500"/>' };
  const KINDS = [['eat','먹기'],['ride','교통'],['buy','쇼핑'],['play','놀거리'],['bed','숙소'],['etc','그 밖']].map(([id,ko]) => [id,ko,icon[id]]);
  const PAYS = [['alipay','알리페이'],['wechat','위챗페이'],['card','카드'],['cash','현금']];
  const fail = text => { throw new Error(text); };
  const text = (s,n) => typeof s === 'string' && s.length <= n && !/[\u0000-\u001f]/.test(s);
  const has = (list,id) => list.some(r => r[0] === id), nameOf = (list,id) => list.find(r => r[0] === id)[1];
  function realDate(s) { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); if (!m || +m[1] < 2000) return false; const d = new Date(Date.UTC(+m[1],m[2] - 1,+m[3])); return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3]; }
  const FIELDS = ['id','city','date','fen','kind','pay','place','name','memo'];
  const okItem = r => r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).length === FIELDS.length && FIELDS.every(k => Object.hasOwn(r,k))
    && /^spend-[0-9a-f-]{36}$/.test(r.id) && /^[a-z]{2,20}$/.test(r.city) && realDate(r.date) && Number.isInteger(r.fen) && r.fen > 0 && r.fen <= MOST && has(KINDS,r.kind) && has(PAYS,r.pay)
    && /^[a-zA-Z0-9_-]{0,100}$/.test(r.place) && text(r.name,120) && text(r.memo,100);
  const okRate = n => typeof n === 'number' && Number.isFinite(n) && (n === 0 || n >= 1 && n <= 10000);
  const empty = () => ({ format:KEY, rate:0, items:[] });
  function validate(doc) {
    if (!doc || doc.format !== KEY || Object.keys(doc).length !== 3 || !okRate(doc.rate) || !Array.isArray(doc.items) || !doc.items.every(okItem) || new Set(doc.items.map(r => r.id)).size !== doc.items.length) fail('쓴 돈 자료를 읽을 수 없어요.');
    if (doc.items.length > MAX) fail('쓴 돈은 5,000건까지 적을 수 있어요.');
    return doc;
  }
  // 적은 글자를 펀으로 바꾼다. 읽을 수 없으면 null.
  function amount(typed) {
    const m = /^(\d{1,7})(?:\.(\d{0,2}))?$/.exec(String(typed ?? '').replace(/[,\s위안元¥]/g,'')); if (!m) return null;
    const fen = +m[1] * 100 + +(m[2] || '').padEnd(2,'0'); return fen > 0 && fen <= MOST ? fen : null;
  }
  // 금액 칸의 셈. `38+12`, `480÷4`처럼 적으면 곱하기와 나누기를 먼저 셈해 펀으로 바꾼다. 끝에 남은 부호는 무시한다. 읽을 수 없으면 null.
  const isSum = typed => /\d\s*[+\-−×x*÷/]/i.test(String(typed ?? ''));
  function calc(typed) {
    const s = String(typed ?? '').replace(/[,\s위안元¥]/g,'').replace(/[x*]/gi,'×').replace(/\//g,'÷').replace(/−/g,'-').replace(/[+\-×÷]$/,'');
    if (!/[+\-×÷]/.test(s)) return amount(s);
    if (s.length > 60 || !/^\d{1,7}(\.\d{0,2})?([+\-×÷]\d{1,7}(\.\d{0,2})?)+$/.test(s)) return null;
    const part = t => { const [w,r = ''] = t.split('.'); return BigInt(w) * 100n + BigInt(r.padEnd(2,'0')); }; // 100을 곱한 정수
    let top = 0n, low = 1n; // 분수로 더해 나누어떨어지지 않아도 오차가 쌓이지 않는다.
    for (const [,sign,term] of s.matchAll(/(^|[+-])([^+-]+)/g)) {
      const [first,...rest] = term.split(/(?=[×÷])/); let a = part(first), b = 100n;
      for (const r of rest) { const n = part(r.slice(1)); if (r[0] === '×') { a *= n; b *= 100n; } else { if (!n) return null; a *= 100n; b *= n; } }
      top = top * b + (sign === '-' ? -a : a) * low; low *= b;
    }
    if (top <= 0n) return null;
    const fen = Number((top * 200n + low) / (low * 2n)); return fen > 0 && fen <= MOST ? fen : null;
  }
  function rateOf(typed) { const s = String(typed ?? '').replace(/[,\s원]/g,''); if (!s) return 0; const n = /^\d{1,5}(\.\d{1,2})?$/.test(s) ? +s : NaN; return okRate(n) ? n : null; }
  const yuan = fen => { const whole = Math.floor(fen / 100).toLocaleString('en-US'), rest = fen % 100; return rest ? `${whole}.${String(rest).padStart(2,'0').replace(/0$/,'')}` : whole; };
  const won = (fen,rate) => rate ? `약 ${(Math.round(fen * rate / 1000) * 10).toLocaleString('en-US')}원` : '';
  const sum = rows => rows.reduce((n,r) => n + r.fen,0);
  const dayNo = s => { const [y,m,d] = s.split('-').map(Number); return Date.UTC(y,m - 1,d) / 864e5; };
  // 이레 넘게 비면 다른 여행으로 본다. 최근 여행이 앞이고, 하루 안에서는 나중에 적은 것이 앞이다.
  function trips(items) {
    const rows = items.map((r,i) => [r,i]).sort((a,b) => a[0].date < b[0].date ? 1 : a[0].date > b[0].date ? -1 : b[1] - a[1]).map(x => x[0]), out = [];
    for (const r of rows) { const t = out.at(-1); if (t && dayNo(t.from) - dayNo(r.date) <= 7) { t.items.push(r); t.from = r.date; } else out.push({ from:r.date, to:r.date, items:[r] }); }
    return out.map(t => ({ ...t, total:sum(t.items), cities:[...new Set(t.items.map(r => r.city).reverse())] }));
  }
  function days(items) { const by = new Map(); for (const r of items) by.set(r.date,[...(by.get(r.date) || []),r]); return [...by].map(([date,rows]) => ({ date, items:rows, total:sum(rows) })); }
  function kinds(items) {
    const all = sum(items);
    return KINDS.map(([id,ko]) => { const total = sum(items.filter(r => r.kind === id)); return { id, ko, total, part:all ? total / all : 0 }; }).filter(k => k.total).sort((a,b) => b.total - a.total);
  }
  const titleOf = r => r.name || r.memo || nameOf(KINDS,r.kind);
  const about = r => [(r.name || r.memo) && nameOf(KINDS,r.kind),nameOf(PAYS,r.pay),r.name && r.memo].filter(Boolean).join(', ');
  const dayText = date => { const [y,m,d] = date.split('-').map(Number); return `${m}월 ${d}일 ${'일월화수목금토'[new Date(Date.UTC(y,m - 1,d)).getUTCDay()]}요일`; };
  function report(t,rate,title) {
    const line = fen => `${yuan(fen)}위안${rate ? ` (${won(fen,rate)})` : ''}`;
    return [`${title} 쓴 돈 ${line(t.total)}`,...days(t.items).reverse().flatMap(d => ['',`${dayText(d.date)} ${yuan(d.total)}위안`,...[...d.items].reverse().map(r => `- ${titleOf(r)} ${yuan(r.fen)}`)])].join('\n');
  }
  const kindFor = category => /식당|카페/.test(category || '') ? 'eat' : /숙소/.test(category || '') ? 'bed' : /명소|산책/.test(category || '') ? 'play' : /공항|역|터미널|선착장/.test(category || '') ? 'ride' : '';
  // 다른 창에서 적은 것을 덮지 않도록, 저장할 때마다 지금 저장된 것을 다시 읽어 그 위에 고친다.
  function open(storage) {
    function read() {
      let raw; try { raw = storage().getItem(KEY); } catch { fail('브라우저가 저장소 읽기를 차단했어요.'); }
      if (raw === null) return empty();
      let doc; try { doc = JSON.parse(raw); } catch { fail('쓴 돈 자료를 읽을 수 없어요.'); }
      return validate(doc);
    }
    function write(change) {
      const doc = validate(change(read()));
      try { storage().setItem(KEY,JSON.stringify(doc)); } catch { fail('저장 공간이 부족하거나 저장이 차단됐어요.'); }
      return doc;
    }
    return {
      read,
      put:row => write(doc => ({ ...doc, items:doc.items.some(r => r.id === row.id) ? doc.items.map(r => r.id === row.id ? row : r) : [...doc.items,row] })),
      drop:id => write(doc => ({ ...doc, items:doc.items.filter(r => r.id !== id) })),
      rate:n => write(doc => ({ ...doc, rate:n })),
      // 백업에서 없는 것만 더한다. 이 기기에서 정한 환율은 그대로 둔다. 더한 건수를 돌려준다.
      add:from => { const mine = read(), ids = new Set(mine.items.map(r => r.id)), fresh = validate(from).items.filter(r => !ids.has(r.id)); if (fresh.length || !mine.rate && from.rate) write(doc => ({ ...doc, rate:doc.rate || from.rate, items:[...doc.items,...fresh] })); return fresh.length; }
    };
  }
  const parts = { KEY, KINDS, PAYS, empty, validate, amount, calc, isSum, rateOf, yuan, won, trips, days, kinds, titleOf, about, dayText, report, kindFor, open };
  if (typeof module === 'object') module.exports = parts;
  else window.Spend = Object.freeze({ ...parts, ...open(() => window.localStorage) });
})();
