'use strict';
// 지금 여기와 거리순 정렬의 계산. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.1과 4.3-1.
(() => {
  // 휴대폰이 알려 주는 위치(WGS-84)를 장소 자료와 같은 GCJ-02로 바꾼다. 바꾸지 않으면 중국에서 500m쯤 어긋난다. 중국 밖에서는 그대로 둔다.
  function toGcj(lat, lon) {
    if (lon < 73 || lon > 135 || lat < 18 || lat > 54) return { lat, lon };
    const a = 6378245, e = .00669342162296594323, P = Math.PI, s = Math.sin, x = lon - 105, y = lat - 35, r = lat / 180 * P;
    const wave = (20*s(6*x*P) + 20*s(2*x*P)) * 2/3, root = Math.sqrt(Math.abs(x));
    const dy = -100 + 2*x + 3*y + .2*y*y + .1*x*y + .2*root + wave + (20*s(y*P) + 40*s(y/3*P)) * 2/3 + (160*s(y/12*P) + 320*s(y*P/30)) * 2/3;
    const dx = 300 + x + 2*y + .1*x*x + .1*x*y + .1*root + wave + (20*s(x*P) + 40*s(x/3*P)) * 2/3 + (150*s(x/12*P) + 300*s(x/30*P)) * 2/3;
    const m = 1 - e * s(r) ** 2, q = Math.sqrt(m);
    return { lat:lat + dy*180 / (a*(1-e) / (m*q) * P), lon:lon + dx*180 / (a/q * Math.cos(r) * P) };
  }
  // 위치는 부를 때 한 번만 읽는다. 정밀한 위치를 제때 못 받으면 대략의 위치로 한 번 더 묻는다.
  const WHY = { 1:'위치를 볼 수 있게 허락하지 않았어요. 브라우저 설정에서 이 앱의 위치를 허용하거나 다른 기준을 고르세요.', 2:'지금은 위치를 찾지 못했어요. 바깥에서 다시 해 보거나 다른 기준을 고르세요.' };
  function locate(geo) {
    if (!geo) return Promise.reject(Error('이 브라우저에서는 위치를 찾을 수 없어요. 다른 기준을 고르세요.'));
    const ask = (enableHighAccuracy, timeout) => new Promise((ok,no) => geo.getCurrentPosition(ok,no,{ enableHighAccuracy, timeout, maximumAge:60000 }));
    return ask(true,10000).catch(e => e?.code === 1 ? Promise.reject(e) : ask(false,8000)).then(
      ({ coords:c }) => ({ ...toGcj(c.latitude,c.longitude), rough:Number.isFinite(c.accuracy) ? c.accuracy : 0, at:Date.now() }),
      e => { throw Error(WHY[e?.code] || WHY[2]); });
  }

  // 하루를 다섯으로 나눈다. 여행지의 시각(중국은 어디나 UTC+8)으로 본다.
  const SLOTS = [
    ['morning','아침',[['아침에 가기 좋은 곳',['명소','산책'],'morning']]],
    ['lunch','점심',[['점심 먹을 곳',['식당']],['근처 카페',['카페']]]],
    ['afternoon','오후',[['오후에 둘러볼 곳',['명소','산책'],'day'],['쉬어 갈 카페',['카페']]]],
    ['dinner','저녁',[['저녁 먹을 곳',['식당']],['저녁에 좋은 곳',['명소','산책'],'evening']]],
    ['night','밤',[['밤에 좋은 곳',['명소','산책'],'evening']]]
  ];
  const chinaTime = now => new Date(now + 8 * 3600000);
  function slotAt(now) { const t = chinaTime(now), h = t.getUTCHours() + t.getUTCMinutes() / 60; return h < 5 ? 'night' : h < 10.5 ? 'morning' : h < 14 ? 'lunch' : h < 17 ? 'afternoon' : h < 20 ? 'dinner' : 'night'; }
  // ‘겨울 저녁’, ‘4~10월 저녁’처럼 철을 적은 곳은 그 철에만 권한다.
  const SEASONS = { '봄':3, '여름':6, '가을':9, '겨울':12 };
  function inSeason(text, month) {
    const months = new Set(), span = (from,to) => { for (let m = from, n = 0; n < 12; m = m % 12 + 1, n++) { months.add(m); if (m === to) return; } };
    const rest = text.replace(/(봄|여름|가을|겨울)부터 (봄|여름|가을|겨울)/g,(_,a,b) => { span(SEASONS[a],(SEASONS[b] + 1) % 12 + 1); return ''; });
    for (const [, a, b] of rest.matchAll(/(\d{1,2})(?:~(\d{1,2}))?월/g)) span(+a,+(b || a));
    for (const name in SEASONS) if (rest.includes(name)) span(SEASONS[name],(SEASONS[name] + 1) % 12 + 1);
    return !months.size || months.has(month);
  }
  // 장소 설명의 ‘좋은 때’가 그 시간과 맞는지 본다. 1은 맞음, -1은 다른 때가 좋음, 0은 모름.
  function suits(best, when, month) {
    const text = (best || '').split('.')[0]; if (!text || !when) return 0;
    const evening = /저녁|밤|야경|노을|해 질|해 지|해 진/.test(text), morning = /아침|오전|새벽|해 뜰/.test(text), day = /낮|오후|점심/.test(text);
    const fits = { evening, morning, day:day || morning && !evening }[when];
    if (fits) return inSeason(text,month) ? 1 : -1;
    return when !== 'evening' && evening && !morning && !day ? -1 : 0;
  }
  // 가까운 순으로 고르되 때가 맞는 곳을 앞에 둔다. 걸어갈 만한 곳이 모자라면 조금씩 넓힌다. 한 건물에서는 둘까지만 고른다. last를 적은 곳(체인)은 뒤로 민다.
  function pick(rows, when, month, count = 4) {
    const fit = rows.map(r => ({ ...r, fit:suits(r.best,when,month) })).filter(r => r.fit >= (when === 'evening' ? 1 : 0)).sort((a,b) => a.km - b.km);
    const wide = [1.5,3,8,20].find(km => fit.filter(r => r.km <= km).length >= Math.min(count,3)) || 20, seen = new Map();
    return fit.filter(r => r.km <= wide).sort((a,b) => b.fit - a.fit || Boolean(a.last) - Boolean(b.last) || a.km - b.km).filter(r => {
      if (!r.building) return true;
      const n = (seen.get(r.building) || 0) + 1; seen.set(r.building,n); return n <= 2;
    }).slice(0,count);
  }
  const BANDS = [[1.5,'걸어서 갈 만한 곳'],[5,'택시로 가까운 곳'],[20,'조금 먼 곳'],[Infinity,'멀리 있는 곳']];
  // 고덕지도에서 이름으로 찾을 자리. 같은 동네 장소들의 가운데이고, 동네를 모르거나 넓게 흩어진 동네(교외)는 도시의 가운데에서 넓게 잡는다.
  const middle = list => { const a = [...list].sort((x,y) => x - y); return a[a.length >> 1]; }, spread = list => Math.max(...list) - Math.min(...list);
  function around(known, area) {
    const at = (ps,half) => ({ lat:middle(ps.map(p => p.lat)), lon:middle(ps.map(p => p.lon)), half });
    const same = area && area !== '그 밖의 곳' ? known.filter(p => p.area === area) : [];
    if (same.length && spread(same.map(p => p.lat)) < .3 && spread(same.map(p => p.lon)) < .3) return at(same,.175);
    return known.length ? at(known,same.length ? .5 : .175) : null;
  }
  // 휴대폰의 고덕지도 앱에서 찾는 링크. 자리를 넘기지 않으면 중국 밖에서는 결과가 나오지 않는다(2026-12-30, 한국의 휴대폰에서 확인).
  // close면 그 자리에서 가까운 순서로, 아니면 그 자리를 둘러싼 네모(왼쪽 위, 오른쪽 아래) 안에서 찾는다.
  function appFind(app, word, at, close) {
    const head = app === 'ios' ? 'iosamap://' : 'androidamap://', q = encodeURIComponent(word), n = v => v.toFixed(4);
    if (at && close) return `${head}arroundpoi?sourceApplication=webapp&keywords=${q}&lat=${n(at.lat)}&lon=${n(at.lon)}&dev=0`;
    const box = at ? `&lat1=${n(at.lat + at.half)}&lon1=${n(at.lon - at.half)}&lat2=${n(at.lat - at.half)}&lon2=${n(at.lon + at.half)}` : '';
    return `${head}poi?sourceApplication=webapp&${app === 'ios' ? 'name' : 'keywords'}=${q}${box}&dev=0`;
  }
  const parts = { around, appFind, toGcj, locate, SLOTS, slotAt, monthAt:now => chinaTime(now).getUTCMonth() + 1, inSeason, suits, pick, BANDS };
  if (typeof module === 'object') module.exports = parts;
  else window.Near = Object.freeze(parts);
})();
