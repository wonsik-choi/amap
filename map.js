'use strict';
// 등록 좌표로 그리는 위치 관계도. terrain.js에 지형이 있는 도시는 강, 공원, 큰길, 지하철을 바탕에 깔고 막대로 거리를 알린다.
// 지형이 없는 도시는 격자로 거리를 알린다.
window.WalkMap = (() => {
  const NS = 'http://www.w3.org/2000/svg', KM = 111.32, CELLS = [.1,.25,.5,1,2,5,10,25,50,100,250,500];
  const shape = (tag, attrs, cls) => { const n = document.createElementNS(NS,tag); for (const k in attrs) n.setAttribute(k,attrs[k]); if (cls) n.setAttribute('class',cls); return n; };
  const has = p => Number.isFinite(p.lon) && Number.isFinite(p.lat) && Math.abs(p.lon) <= 180 && Math.abs(p.lat) <= 90;
  const textWidth = s => [...s].reduce((n,c) => n + (c > '\u2000' ? 12 : 7),0);
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

  function layout(ps,W,H,pad) {
    const k = Math.cos(ps.reduce((n,p) => n + p.lat,0) / ps.length * Math.PI / 180);
    const km = ps.map(p => [p.lon * k * KM, -p.lat * KM]);
    const xs = km.map(q => q[0]), ys = km.map(q => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const scale = Math.min((W - 2*pad) / Math.max(x1 - x0,.2), (H - 2*pad) / Math.max(y1 - y0,.2));
    const at = (x,y) => ({ x: W/2 + (x - (x0+x1)/2) * scale, y: H/2 + (y - (y0+y1)/2) * scale });
    return { scale, points: km.map(([x,y]) => at(x,y)), project: (lon,lat) => at(lon * k * KM,-lat * KM), mid: [(x0+x1)/2 / (k * KM),-(y0+y1)/2 / KM] };
  }
  // 지형. 글자로 줄여 둔 선은 처음 그릴 때 한 번만 푼다.
  function unpack(s) {
    const out = []; let i = 0, x = 0, y = 0;
    const next = () => { let v = 0, shift = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << shift; shift += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
    while (i < s.length) { x += next(); y += next(); out.push([x / 1e4,y / 1e4]); }
    return out;
  }
  const LAYERS = ['sea','park','water','small','mid','big','metro'], opened = new Map();
  function terrainAt([lon,lat]) {
    const t = Object.values(window.TERRAIN || {}).find(({ box:[w,s,e,n] }) => lon > w && lon < e && lat > s && lat < n);
    if (t && !opened.has(t)) opened.set(t,{ ...Object.fromEntries(LAYERS.map(k => [k,t[k].map(unpack)])), names:t.names.map(([name,s]) => [name,unpack(s)]) });
    return t && opened.get(t);
  }
  function ground(svg,land,project,scale,W,H,hero) {
    let metro = false;
    for (const layer of LAYERS) {
      // 넓게 볼 때 작은 길까지 그리면 뭉개진다.
      if (layer === 'small' && scale < 60 || layer === 'mid' && scale < 14 || layer === 'metro' && hero) continue;
      const fill = ['sea','park','water'].includes(layer); let d = '';
      for (const line of land[layer]) {
        const ps = line.map(([lon,lat]) => project(lon,lat)), xs = ps.map(p => p.x), ys = ps.map(p => p.y);
        if (Math.max(...xs) < 0 || Math.min(...xs) > W || Math.max(...ys) < 0 || Math.min(...ys) > H) continue;
        d += 'M' + ps.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L') + (fill ? 'Z' : '');
      }
      if (d) svg.append(shape('path',fill ? { d, 'fill-rule':'evenodd' } : { d },`map-${layer}${scale < 40 ? ' is-far' : ''}`));
      if (d && layer === 'metro') metro = true;
    }
    return metro;
  }
  // 겹치는 번호는 밀어내고, 원래 위치와는 가는 선으로 잇는다.
  function spread(points,W,H,gap) {
    const pins = points.map(q => ({...q}));
    for (let round = 0; round < 80; round++) {
      let moved = false;
      for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {
        const a = pins[i], b = pins[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx,dy);
        if (d >= gap) continue;
        if (d < .01) { dx = Math.cos(j); dy = Math.sin(j); d = 1; }
        const push = (gap - Math.min(d,gap)) / 2 + .5; moved = true;
        a.x -= dx/d*push; a.y -= dy/d*push; b.x += dx/d*push; b.y += dy/d*push;
      }
      for (const p of pins) { p.x = clamp(p.x,16,W-16); p.y = clamp(p.y,16,H-16); }
      if (!moved) break;
    }
    return pins;
  }
  function draw(canvas,rows,{route,closed,onPick,hero,dots}) {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return null;
    const {scale,points,project,mid} = layout(rows.map(r => r.place),W,H,hero ? 34 : 40);
    const svg = shape('svg',{viewBox:`0 0 ${W} ${H}`}), extra = [];
    const cell = CELLS.find(c => c * scale >= 40) || CELLS.at(-1), step = cell * scale;
    const land = terrainAt(mid);
    let metro = false;
    if (land) metro = ground(svg,land,project,scale,W,H,hero);
    else {
      for (let x = W/2 % step; x < W; x += step) svg.append(shape('path',{d:`M${x} 0V${H}`},'map-grid'));
      for (let y = H/2 % step; y < H; y += step) svg.append(shape('path',{d:`M0 ${y}H${W}`},'map-grid'));
    }
    const pins = spread(points,W,H,dots ? 20 : 30), r = dots ? 9 : 15;
    if (route) svg.append(shape('path',{d:'M' + pins.map(q => `${q.x} ${q.y}`).join('L') + (closed ? 'Z' : '')},'map-route'));
    const boxes = pins.map(q => [q.x-r,q.y-r,q.x+r,q.y+r]);
    pins.forEach((q,i) => {
      const o = points[i];
      if (Math.hypot(q.x-o.x,q.y-o.y) > r) svg.append(shape('path',{d:`M${o.x} ${o.y}L${q.x} ${q.y}`},'map-leader'),shape('circle',{cx:o.x,cy:o.y,r:3},'map-point'));
    });
    pins.forEach((q,i) => {
      const {place,n} = rows[i], w = textWidth(place.ko);
      const spots = [[q.x+r+3,q.y-8],[q.x-r-3-w,q.y-8],[q.x-w/2,q.y+r+1],[q.x-w/2,q.y-r-17]];
      const at = !hero && spots.find(([x,y]) => x > 4 && y > 4 && x+w < W-4 && y+16 < H-4 && !boxes.some(b => x < b[2] && x+w > b[0] && y < b[3] && y+16 > b[1]));
      if (at) { boxes.push([at[0]-4,at[1],at[0]+w+4,at[1]+16]); const t = shape('text',{x:at[0],y:at[1]+12},'map-label'); t.textContent = place.ko; svg.append(t); }
      const pin = document.createElement(onPick ? 'button' : 'span');
      pin.className = dots ? 'num dot' : 'num'; if (!dots) pin.textContent = n; pin.dataset.id = place.id; if (!route) pin.dataset.cat = place.category || '';
      pin.style.left = `${q.x}px`; pin.style.top = `${q.y}px`;
      if (onPick) { pin.type = 'button'; pin.tabIndex = -1; pin.title = place.ko; pin.onclick = () => onPick(place); }
      extra.push(pin);
    });
    if (land && !hero) {
      const bar = shape('path',{ d:`M12 ${H-16}v5h${step}v-5` },'map-bar'); boxes.push([4,H-24,20+step,H]);
      for (const [name,spots] of land.names) {
        if (rows.some(r => r.place.ko === name)) continue;
        const w = textWidth(name), at = spots.map(([lon,lat]) => project(lon,lat)).filter(p => p.x-w/2 > 8 && p.x+w/2 < W-8 && p.y > 16 && p.y < H-16 && !boxes.some(b => p.x-w/2 < b[2]+4 && p.x+w/2 > b[0]-4 && p.y-10 < b[3] && p.y+10 > b[1])).sort((a,b) => Math.hypot(a.x-W/2,a.y-H/2) - Math.hypot(b.x-W/2,b.y-H/2))[0];
        if (at) { boxes.push([at.x-w/2,at.y-8,at.x+w/2,at.y+8]); const t = shape('text',{ x:at.x, y:at.y+4, 'text-anchor':'middle' },'map-name'); t.textContent = name; svg.append(t); }
      }
      svg.append(bar);
    }
    canvas.replaceChildren(svg,...extra);
    return { cell, land, metro };
  }
  // 목록이 같은 장소를 모두 제공하므로 그림은 보조기술에서 숨긴다.
  function render(host,rows,options = {}) {
    host.watch?.disconnect(); host.watch = null;
    rows = rows.filter(r => has(r.place));
    // near(km): 멀리 떨어진 곳 때문에 가운데가 뭉치지 않게, 중앙에서 그 거리 안만 그린다.
    let far = 0;
    if (options.near) { const mid = k => rows.map(r => r.place[k]).sort((a,b) => a - b)[rows.length >> 1], x = mid('lon'), y = mid('lat'), all = rows.length; const close = rows.filter(r => Math.hypot((r.place.lon - x) * Math.cos(y * Math.PI / 180),r.place.lat - y) * KM <= options.near); if (close.length > 1) { rows = close; far = all - close.length; } }
    host.hidden = rows.length < 2;
    if (host.hidden) { host.replaceChildren(); return; }
    const canvas = document.createElement('div'); canvas.className = 'map-canvas'; canvas.setAttribute('aria-hidden','true');
    host.replaceChildren(canvas);
    let note; if (!options.hero) { note = document.createElement('figcaption'); host.append(note); }
    const paint = () => {
      const drawn = draw(canvas,rows,options);
      if (!drawn || !note) return;
      const { cell, land, metro } = drawn;
      const size = document.createElement('b');
      size.textContent = `${land ? '막대' : '한 칸'} ${cell < 1 ? `${cell*1000}m` : `${cell}km`}, 걸어서 약 ${Math.ceil(cell*15)}분`;
      note.replaceChildren(size, options.route ? ' · 위쪽이 북쪽, 선은 직선 연결이에요.' : far ? ` · 숫자는 장소 수예요. 먼 동네 ${far}곳은 위에서 고르세요.` : ' · 위쪽이 북쪽, 핀은 대략적인 위치예요.', metro ? ' 보라색 선은 지하철이에요.' : '', land ? ' © OpenStreetMap' : '');
    };
    host.watch = new ResizeObserver(paint); host.watch.observe(canvas);
  }
  return { render };
})();
