'use strict';
// 여행 영수증. 다녀온 곳과 가장 좋았던 한 곳을 이 기기에 남기고 그림으로 만든다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.7-2.
(() => {
  const KEY = 'china.fieldnotes.receipt.v1', MAX = 200, PLACES = 60, MEMO = 200;
  const fail = text => { throw new Error(text); };
  const isDate = s => { if (typeof s !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(s)) return false; const t = Date.parse(s + 'T00:00:00Z'); return Number.isFinite(t) && new Date(t).toISOString().slice(0,10) === s; };
  const exact = (r,keys) => r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).length === keys.length && keys.every(k => Object.hasOwn(r,k));
  const okPlace = p => exact(p,['id','ko']) && typeof p.id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(p.id) && typeof p.ko === 'string' && p.ko.trim() !== '' && p.ko.length <= 120 && !/[\u0000-\u001f]/.test(p.ko);
  const okItem = r => exact(r,['id','city','from','to','places','best','memo']) && /^receipt-[0-9a-f-]{36}$/.test(r.id) && /^[a-z]{2,20}$/.test(r.city) && isDate(r.from) && isDate(r.to) && r.from <= r.to
    && Array.isArray(r.places) && r.places.length > 0 && r.places.length <= PLACES && r.places.every(okPlace) && new Set(r.places.map(p => p.id)).size === r.places.length && r.places.some(p => p.id === r.best)
    && typeof r.memo === 'string' && r.memo.length <= MEMO && !/[\u0000-\u0009\u000b-\u001f]/.test(r.memo);
  const empty = () => ({ format:KEY, items:[] });
  function validate(doc) {
    if (!exact(doc,['format','items']) || doc.format !== KEY || !Array.isArray(doc.items) || !doc.items.every(okItem) || new Set(doc.items.map(r => r.id)).size !== doc.items.length) fail('여행 영수증을 읽을 수 없어요.');
    if (doc.items.length > MAX) fail(`여행 영수증은 ${MAX}장까지 남길 수 있어요.`);
    return doc;
  }
  // 왜 저장할 수 없는지. 괜찮으면 null.
  function wrong({ from, to, places, best }) {
    if (!isDate(from) || !isDate(to)) return ['date','날짜를 골라 주세요.'];
    if (to < from) return ['date','끝난 날이 시작한 날보다 빨라요.'];
    if (!places.length) return ['places','다녀온 곳을 하나 이상 골라 주세요.'];
    if (places.length > PLACES) return ['places',`한 장에 ${PLACES}곳까지 넣을 수 있어요.`];
    return places.some(p => p.id === best) ? null : ['best','가장 좋았던 한 곳을 골라 주세요.'];
  }
  // 기록의 날짜에서 가장 최근 여행의 첫날과 끝날. 이레 넘게 비면 다른 여행으로 본다.
  function lately(dates) {
    const all = [...new Set(dates.filter(isDate))].sort().reverse(); if (!all.length) return null;
    let from = all[0]; for (const d of all) { if ((Date.parse(from) - Date.parse(d)) / 864e5 > 7) break; from = d; }
    return { from, to:all[0] };
  }
  const short = s => { const [,m,d] = s.split('-').map(Number); return `${m}월 ${d}일`; };
  const spanText = r => `${r.from.slice(0,4)}년 ${short(r.from)}${r.to === r.from ? '' : `부터 ${r.from.slice(0,4) === r.to.slice(0,4) ? '' : `${r.to.slice(0,4)}년 `}${short(r.to)}까지`}`;
  const bestOf = r => r.places.find(p => p.id === r.best).ko;
  const newest = items => items.map((r,i) => [r,i]).sort((a,b) => a[0].to < b[0].to ? 1 : a[0].to > b[0].to ? -1 : b[1] - a[1]).map(x => x[0]);
  // 그림에 들어가는 글. 메모는 넣겠다고 했을 때만 넘어온다. 그림의 대체 글로도 쓴다.
  const words = (r,city,memo) => ['여행 영수증',city,spanText(r),`다녀온 곳 ${r.places.length}곳: ${r.places.map(p => p.ko).join(', ')}`,`가장 좋았던 곳: ${bestOf(r)}`,...(memo && r.memo ? [`메모: ${r.memo}`] : [])].join('\n');

  // 영수증 그림. 너비 720에 맞춰 그리고 1.5배로 크게 만든다. 색은 tokens.css의 값을 쓴다.
  function draw(r,{ city, kind = () => '', memo = false }) {
    const W = 720, X = 88, R = W - X, S = 1.5, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), css = getComputedStyle(document.documentElement), color = n => css.getPropertyValue('--' + n).trim();
    const font = (size,weight) => { ctx.font = `${weight} ${size}px 'Pretendard Variable', sans-serif`; };
    const wrap = (text,width) => { const out = []; for (const para of text.split('\n')) { let line = ''; for (const c of para) { if (line && ctx.measureText(line + c).width > width) { out.push(line); line = c.trimStart(); } else line += c; } out.push(line); } return out; };
    const ops = []; let y = 104; // 먼저 자리를 재고, 높이가 정해진 뒤에 그린다.
    const write = (text,{ size = 24, weight = 400, ink = 'text', x = X, align = 'left', gap = 1.5, width = R - X }) => { font(size,weight); for (const line of wrap(text,width)) { const at = y; ops.push(() => { font(size,weight); ctx.fillStyle = color(ink); ctx.textAlign = align; ctx.fillText(line,x,at); }); y += size * gap; } };
    const rule = () => { const at = y - 8; ops.push(() => { ctx.strokeStyle = color('line-control'); ctx.lineWidth = 2; ctx.setLineDash([8,8]); ctx.beginPath(); ctx.moveTo(X,at); ctx.lineTo(R,at); ctx.stroke(); ctx.setLineDash([]); }); y += 40; };
    write('여행 영수증',{ size:24, weight:600, ink:'text-sub', x:W / 2, align:'center', gap:2.5 });
    write(city,{ size:60, weight:800, x:W / 2, align:'center', gap:1 }); write(spanText(r),{ size:24, ink:'text-sub', x:W / 2, align:'center', gap:2.2 }); rule();
    r.places.forEach((p,i) => {
      const tag = kind(p.id), at = y; ops.push(() => { font(22,400); ctx.fillStyle = color('text-sub'); ctx.textAlign = 'left'; ctx.fillText(String(i + 1),X,at); if (tag) { ctx.textAlign = 'right'; ctx.fillText(tag,R,at); } });
      write(p.ko,{ size:28, weight:p.id === r.best ? 700 : 500, x:X + 44, width:R - X - 44 - (tag ? 96 : 0), gap:1.65 });
    });
    y += 4; rule(); { const at = y; ops.push(() => { font(28,700); ctx.fillStyle = color('text'); ctx.textAlign = 'right'; ctx.fillText(`${r.places.length}곳`,R,at); }); write('다녀온 곳',{ size:28, weight:700, gap:1.9, width:300 }); }
    write('가장 좋았던 곳',{ size:24, ink:'text-sub', gap:1.7 }); write(bestOf(r),{ size:36, weight:800, ink:'accent', gap:1.4 });
    if (memo && r.memo) { y += 20; rule(); write(r.memo,{ size:26, gap:1.55 }); }
    y += 20; rule(); write('고답이',{ size:24, weight:700, ink:'text-sub', x:W / 2, align:'center', gap:1 });
    const H = Math.ceil(y + 64), edge = H - 32, tooth = (W - 64) / 41; canvas.width = W * S; canvas.height = H * S; ctx.scale(S,S);
    ctx.fillStyle = color('bg-subtle'); ctx.fillRect(0,0,W,H); ctx.fillStyle = color('bg'); ctx.beginPath(); ctx.moveTo(32,32); ctx.lineTo(W - 32,32); ctx.lineTo(W - 32,edge);
    for (let i = 1; i <= 41; i++) ctx.lineTo(W - 32 - tooth * i,edge - (i % 2 ? 10 : 0)); ctx.lineTo(32,32); ctx.fill();
    ops.forEach(f => f()); return canvas;
  }
  // 저장할 때마다 지금 저장된 것을 다시 읽어, 다른 창에서 만든 것을 덮지 않는다.
  function open(storage) {
    function read() {
      let raw; try { raw = storage().getItem(KEY); } catch { fail('브라우저가 저장소 읽기를 차단했어요.'); }
      if (raw === null) return empty();
      let doc; try { doc = JSON.parse(raw); } catch { fail('여행 영수증을 읽을 수 없어요.'); }
      return validate(doc);
    }
    function write(change) { const doc = validate(change(read())); try { storage().setItem(KEY,JSON.stringify(doc)); } catch { fail('저장 공간이 부족하거나 저장이 차단됐어요.'); } return doc; }
    return {
      read,
      put:row => write(doc => ({ ...doc, items:doc.items.some(r => r.id === row.id) ? doc.items.map(r => r.id === row.id ? row : r) : [...doc.items,row] })),
      drop:id => write(doc => ({ ...doc, items:doc.items.filter(r => r.id !== id) })),
      // 백업에서 없는 것만 더하고 더한 장수를 돌려준다.
      add:from => { const ids = new Set(read().items.map(r => r.id)), fresh = validate(from).items.filter(r => !ids.has(r.id)); if (fresh.length) write(doc => ({ ...doc, items:[...doc.items,...fresh] })); return fresh.length; }
    };
  }
  const parts = { KEY, PLACES, MEMO, empty, validate, wrong, lately, short, spanText, bestOf, newest, words, draw, open };
  if (typeof module === 'object') module.exports = parts; else window.Receipt = Object.freeze({ ...parts, ...open(() => window.localStorage) });
})();
