'use strict';
(() => {
  const KEY = 'china.fieldnotes.owner.v1';
  const CHOICES = 'china.fieldnotes.choices.v1', SAVED = 'china.fieldnotes.backup-state.v1', AGAIN = 'china.fieldnotes.again.v1', STAYS = 'china.fieldnotes.stays.v1', BACKUP = 'china.fieldnotes.backup.v10', BACKUP9 = 'china.fieldnotes.backup.v9', BACKUP8 = 'china.fieldnotes.backup.v8', BACKUP7 = 'china.fieldnotes.backup.v7', BACKUP6 = 'china.fieldnotes.backup.v6', BACKUP5 = 'china.fieldnotes.backup.v5', BACKUP4 = 'china.fieldnotes.backup.v4', BACKUP3 = 'china.fieldnotes.backup.v3', BACKUP2 = 'china.fieldnotes.backup.v2';
  const LIMIT = 2 * 1024 * 1024; // UTF-16 저장 크기 상한: 4 MiB
  const PHOTO = 240000, EDGE = 1200; // 예전에 저장한 사진과 백업에서 받아들이는 크기
  // 새로 넣는 사진은 넓은 자리(album.js)에 담고, 기록에는 작은 대표 사진만 남긴다. 그 자리를 못 쓰는 브라우저에서는 예전처럼 기록에 한 장만 넣는다.
  const FULL = [[1280, 1080], 170000], SMALL = [[900, 720], 80000], COVER = [[360, 280], 16000];
  const TRIPS = 'china.fieldnotes.trips.v1', DRAFTS = 'china.fieldnotes.draft.v1';
  const cities = { shanghai: '상하이', dalian: '다롄', yantai: '옌타이', beijing: '베이징', qingdao: '칭다오', guangzhou: '광저우', weihai: '웨이하이' };
  const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
  const ownId = new RegExp(`^owner-${uuid}$`), visitId = new RegExp(`^visit-${uuid}$`);
  const pFields = { ko: 120, cn: 120, address: 400, area: 100, category: 60, tip: 2000 };
  const eFields = { date: 10, menu: 300, price: 120, party: 120, advice: 2000, text: 4000 };
  const labels = { ko: '한국어 이름', cn: '중국어 이름', address: '현지 주소', area: '동네', category: '분류', tip: '장소 메모', date: '방문일', menu: '먹은 것', price: '지출', party: '동행', advice: '방문 팁', text: '한 줄 기록' };
  function newId(prefix) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
    return `${prefix}-${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }
  const empty = () => ({ format: KEY, places: [], entries: [] });
  const fail = message => { throw new Error(message); };
  const check = (ok, message) => { if (!ok) fail(message || '개인 자료 형식이 올바르지 않아요.'); };
  const shape = (obj, keys) => check(obj && !Array.isArray(obj) && typeof obj === 'object' && Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k)));
  const string = (s, n) => typeof s === 'string' && s.length <= n && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
  const strings = (obj, fields) => Object.entries(fields).forEach(([k, n]) => check(string(obj[k], n), `${labels[k]} 값이나 길이를 확인하세요.`));
  function validate(doc) {
    shape(doc, ['format', 'places', 'entries']);
    check(doc.format === KEY && Array.isArray(doc.places) && Array.isArray(doc.entries), '지원하지 않는 개인 백업 형식이에요.');
    check(doc.places.length <= 500 && doc.entries.length <= 2000, '한도는 개인 장소 500곳, 방문 기록 2,000건이에요.');
    const ids = new Set();
    function unique(id, pattern) {
      check(typeof id === 'string' && pattern.test(id) && !ids.has(id), '잘못되었거나 중복된 ID가 있어요.'); ids.add(id);
    }
    for (const p of doc.places) {
      shape(p, ['id','city', ...Object.keys(pFields), 'lon','lat','art','aliases']);
      unique(p.id, ownId); strings(p, pFields);
      check(Object.hasOwn(cities, p.city) && typeof p.city === 'string' && p.ko.trim() && p.art === '', '도시와 한국어 이름을 확인하세요.');
      check(Array.isArray(p.aliases) && p.aliases.length <= 20 && p.aliases.every(a => string(a, 120) && a.trim()) && new Set(p.aliases).size === p.aliases.length, '별칭은 중복 없이 20개까지, 각각 120자까지 입력하세요.');
      check((p.lon === null && p.lat === null) || (Number.isFinite(p.lon) && p.lon >= 73 && p.lon <= 135 && Number.isFinite(p.lat) && p.lat >= 18 && p.lat <= 54), '중국 본토 GCJ-02 경도(73~135)와 위도(18~54)를 함께 입력하거나 둘 다 비우세요.');
    }
    for (const e of doc.entries) {
      shape(e, ['id','placeId', ...Object.keys(eFields), 'photo']); unique(e.id, visitId); strings(e, eFields);
      check(typeof e.placeId === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(e.placeId) && (!e.placeId.startsWith('owner-') || doc.places.some(p => p.id === e.placeId)), '방문 기록에 연결된 장소가 없어요.');
      if (e.date) {
        const t = Date.parse(`${e.date}T00:00:00Z`);
        check(/^\d{4}-\d\d-\d\d$/.test(e.date) && Number.isFinite(t) && new Date(t).toISOString().slice(0,10) === e.date, '방문일을 확인하세요.');
      }
      check(e.photo === '' || (typeof e.photo === 'string' && e.photo.length <= PHOTO && /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]*={0,2}$/.test(e.photo)), '사진은 이 편집기에서 저장한 JPEG만 쓸 수 있어요.');
      check(e.photo || Object.keys(eFields).some(k => e[k].trim()), '방문 내용을 하나 이상 입력하세요.');
    }
    return doc;
  }
  function parse(raw) {
    if (raw === null) return empty();
    check(raw.length <= LIMIT, '개인 자료가 4 MiB 저장 한도를 넘어요.');
    let doc; try { doc = JSON.parse(raw); } catch { fail('개인 자료를 JSON으로 읽을 수 없어요.'); }
    return validate(doc);
  }
  function read() {
    try { return window.localStorage.getItem(KEY); } catch { fail('브라우저가 개인 저장소 읽기를 차단했어요.'); }
  }
  const notify = () => window.dispatchEvent(new Event('owner-guide-change'));
  window.addEventListener('storage', ev => { if ([KEY,CHOICES,AGAIN,STAYS,SAVED,window.Spend.KEY,window.Plan.KEY,window.Receipt.KEY,window.Album.KEY,window.Purse.KEY,null].includes(ev.key)) notify(); });
  async function commit(base, doc) {
    const raw = JSON.stringify(validate(doc));
    check(raw.length <= LIMIT, '저장 공간이 가득 찼어요. 사진을 빼고 저장하거나, 백업한 뒤 예전 기록의 사진을 빼 주세요.');
    const write = () => {
      check(base === read(), '다른 편집기에서 자료가 바뀌었어요. 입력 내용을 복사한 뒤 편집기를 다시 여세요.');
      try { window.localStorage.setItem(KEY, raw); } catch { fail('저장 공간이 부족하거나 저장이 차단됐어요. 기존 자료는 그대로예요.'); }
    };
    if (navigator.locks) await navigator.locks.request(KEY, write); else write();
    notify();
  }
  function merge(current, incoming) {
    const result = empty(); let added = 0;
    for (const k of ['places','entries']) {
      const map = new Map(current[k].map(row => [row.id, row]));
      for (const row of incoming[k]) {
        const old = map.get(row.id);
        if (!old) { map.set(row.id, row); added++; }
        else check(Object.keys(old).every(f => JSON.stringify(old[f]) === JSON.stringify(row[f])), '이 기기의 기록과 내용이 다른 기록이 있어 아무것도 가져오지 않았어요.');
      }
      result[k] = [...map.values()];
    }
    return { result, added };
  }
  // 가볼 곳과 안 갈 곳. 방문 기록 형식은 칸 추가를 허용하지 않아 따로 저장한다.
  const placeKey = /^[a-zA-Z0-9_-]{1,100}$/;
  function validateChoices(doc) {
    shape(doc, ['format','items']);
    check(doc.format === CHOICES && doc.items && typeof doc.items === 'object' && !Array.isArray(doc.items) && Object.keys(doc.items).length <= 1000, '가볼 곳 자료를 읽을 수 없어요.');
    for (const [id, c] of Object.entries(doc.items)) {
      shape(c, ['state','why','at']);
      check(placeKey.test(id) && ['want','skip'].includes(c.state) && string(c.why, 200) && Number.isSafeInteger(c.at) && c.at >= 0, '가볼 곳 자료를 읽을 수 없어요.');
    }
    return doc;
  }
  function choices() {
    let raw; try { raw = window.localStorage.getItem(CHOICES); } catch { fail('브라우저가 개인 저장소 읽기를 차단했어요.'); }
    if (raw === null) return {};
    let doc; try { doc = JSON.parse(raw); } catch { fail('가볼 곳 자료를 읽을 수 없어요.'); }
    return validateChoices(doc).items;
  }
  function writeChoices(items) {
    const raw = JSON.stringify(validateChoices({ format: CHOICES, items }));
    try { window.localStorage.setItem(CHOICES, raw); } catch { fail('저장 공간이 부족하거나 저장이 차단됐어요.'); }
    notify();
  }
  function choose(id, state, why = '') {
    const items = { ...choices() };
    if (state) items[id] = { state, why: why.trim(), at: Date.now() }; else delete items[id];
    writeChoices(items);
  }
  // 일정에 담은 곳. 이미 정한 곳(가볼 곳, 안 갈 곳)은 그대로 둔다.
  function wantAll(ids) {
    const items = { ...choices() }, fresh = [...new Set(ids)].filter(id => !Object.hasOwn(items,id)); if (!fresh.length) return;
    for (const id of fresh) items[id] = { state:'want', why:'', at:Date.now() };
    writeChoices(items);
  }
  // 또 갈까요? 방문 기록마다 하나씩 답한다.
  function validateAgain(doc) {
    shape(doc, ['format','items']);
    check(doc.format === AGAIN && doc.items && typeof doc.items === 'object' && !Array.isArray(doc.items) && Object.keys(doc.items).length <= 2000 && Object.entries(doc.items).every(([id, v]) => visitId.test(id) && ['yes','no'].includes(v)), '‘또 갈까요?’ 자료를 읽을 수 없어요.');
    return doc;
  }
  function again() {
    let raw; try { raw = window.localStorage.getItem(AGAIN); } catch { fail('브라우저가 개인 저장소 읽기를 차단했어요.'); }
    if (raw === null) return {};
    let doc; try { doc = JSON.parse(raw); } catch { fail('‘또 갈까요?’ 자료를 읽을 수 없어요.'); }
    return validateAgain(doc).items;
  }
  function writeAgain(items) {
    const raw = JSON.stringify(validateAgain({ format: AGAIN, items }));
    try { window.localStorage.setItem(AGAIN, raw); } catch { fail('저장 공간이 부족하거나 저장이 차단됐어요.'); }
  }
  // 숙소. 도시마다 한 곳만 둔다. near는 지도 위치를 빌려 온 가까운 장소의 ID다.
  function validateStays(doc) {
    shape(doc, ['format','items']);
    check(doc.format === STAYS && doc.items && typeof doc.items === 'object' && !Array.isArray(doc.items), '숙소 자료를 읽을 수 없어요.');
    for (const [city, s] of Object.entries(doc.items)) {
      shape(s, ['ko','cn','address','lon','lat','near']);
      check(Object.hasOwn(cities, city) && string(s.ko, 120) && s.ko.trim() && string(s.cn, 120) && string(s.address, 400), '숙소 이름과 주소를 확인하세요.');
      check(s.lon === null && s.lat === null && s.near === '' || Number.isFinite(s.lon) && s.lon >= 73 && s.lon <= 135 && Number.isFinite(s.lat) && s.lat >= 18 && s.lat <= 54 && (s.near === '' || (typeof s.near === 'string' && placeKey.test(s.near))), '숙소의 지도 위치를 확인하세요.');
    }
    return doc;
  }
  function stays() {
    let raw; try { raw = window.localStorage.getItem(STAYS); } catch { fail('브라우저가 개인 저장소 읽기를 차단했어요.'); }
    if (raw === null) return {};
    let doc; try { doc = JSON.parse(raw); } catch { fail('숙소 자료를 읽을 수 없어요.'); }
    return validateStays(doc).items;
  }
  function writeStays(items) {
    const raw = JSON.stringify(validateStays({ format: STAYS, items }));
    try { window.localStorage.setItem(STAYS, raw); } catch { fail('저장 공간이 부족하거나 저장이 차단됐어요.'); }
  }
  function setStay(city, stay) {
    const items = { ...stays() };
    if (stay) items[city] = stay; else delete items[city];
    writeStays(items); notify();
  }
  // 일정. app.js가 도시마다 저장하고, 여기서는 백업에 넣고 꺼내기만 한다. 빈 일정은 세지 않는다.
  const tripKey = city => `${city}.fieldnotes.itineraries.v1`;
  function validateTrips(list) {
    check(Array.isArray(list), '일정 자료를 읽을 수 없어요.');
    return list.map(t => {
      check(t && string(t.title, 120) && t.title.trim() && Array.isArray(t.ids) && t.ids.length <= 500 && t.ids.every(id => typeof id === 'string' && placeKey.test(id)) && new Set(t.ids).size === t.ids.length, '일정 자료를 읽을 수 없어요.');
      return { title: t.title, ids: [...t.ids], ...(t.out === true && { out: true }), ...(t.back === true && { back: true }), ...(window.Plan.isDate(t.day) && { day: t.day }) };
    });
  }
  function storedTrips(city) {
    let raw; try { raw = window.localStorage.getItem(tripKey(city)); } catch { fail('브라우저가 개인 저장소 읽기를 차단했어요.'); }
    if (raw === null) return { trips: [], active: 0 };
    let doc; try { doc = JSON.parse(raw); } catch { fail('일정 자료를 읽을 수 없어요.'); }
    return { trips: validateTrips(doc?.trips), active: Number.isInteger(doc.active) ? doc.active : 0 };
  }
  const trips = () => Object.fromEntries(Object.keys(cities).map(c => [c, storedTrips(c).trips.filter(t => t.ids.length)]).filter(([, list]) => list.length));
  function validateTripDoc(doc) {
    shape(doc, ['format','items']);
    check(doc.format === TRIPS && doc.items && typeof doc.items === 'object' && !Array.isArray(doc.items) && Object.keys(doc.items).every(c => Object.hasOwn(cities, c)), '일정 자료를 읽을 수 없어요.');
    return Object.fromEntries(Object.entries(doc.items).map(([c, list]) => [c, validateTrips(list)]));
  }
  // 이 기기에 없는 일정만 뒤에 더한다. 이름이 같고 내용이 다르면 ‘(백업)’을 붙여 둘 다 남긴다.
  const same = (a, b) => a.ids.join() === b.ids.join() && a.out === b.out && a.back === b.back;
  function newTrips(mine, incoming) {
    const out = {};
    for (const [city, list] of Object.entries(incoming)) for (const t of list) {
      const all = [...(mine[city] || []), ...(out[city] || [])], other = t.title.slice(0, 115) + ' (백업)';
      if (!t.ids.length || all.some(m => same(m, t) && (m.title === t.title || m.title === other))) continue;
      (out[city] ||= []).push(all.some(m => m.title === t.title) ? { ...t, title: other } : t);
    }
    return out;
  }
  function addTrips(added) {
    for (const [city, list] of Object.entries(added)) {
      const now = storedTrips(city), kept = now.trips.some(t => t.ids.length) || now.trips.length > 1 ? now.trips : [];
      try { window.localStorage.setItem(tripKey(city), JSON.stringify({ trips: [...kept, ...list], active: kept[now.active] ? now.active : 0 })); } catch { fail('저장 공간이 부족하거나 저장이 차단됐어요.'); }
    }
  }
  // 쓰던 기록. 저장하지 않고 닫아도 글이 남게 기기에 둔다. 고른 사진은 앱이 열려 있는 동안만 기억한다.
  const held = new Map();
  function drafts() { try { const d = JSON.parse(window.localStorage.getItem(DRAFTS)); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch { return {}; } }
  function keepDraft(key, draft) {
    const items = drafts(); if (draft) items[key] = draft; else delete items[key];
    const latest = Object.entries(items).sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0)).slice(0, 20);
    try { if (latest.length) window.localStorage.setItem(DRAFTS, JSON.stringify(Object.fromEntries(latest))); else window.localStorage.removeItem(DRAFTS); } catch { /* 임시 글을 못 남겨도 저장은 할 수 있다. */ }
  }
  const hasDraft = key => Object.hasOwn(drafts(), key);
  // 백업한 뒤 새로 생기거나 바뀐 것을 세려고 줄마다 짧은 지문만 남긴다.
  const print = row => { const t = JSON.stringify(row); let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
  const prints = (doc, items, more, beds, plans, spent, dates, cards, shots, purse) => Object.fromEntries([...doc.places, ...doc.entries].map(r => [r.id, print({ ...r, again: more[r.id], shots: shots[r.id] })]).concat(Object.entries(items).map(([id, c]) => ['choice:' + id, print(c)]), Object.entries(beds).map(([city, s]) => ['stay:' + city, print(s)]), Object.entries(plans).flatMap(([city, list]) => list.map(t => [`trip:${city}:${print(t)}`, 1])), [...spent.items, ...cards.items, ...purse.budgets, ...purse.cash].map(r => [r.id, print(shots[r.id] ? { ...r, shots: shots[r.id] } : r)]), dates ? [['plan', print(dates)]] : []));
  function savedState() {
    try { const s = JSON.parse(window.localStorage.getItem(SAVED)); if (Number.isFinite(s?.at) && s.seen && typeof s.seen === 'object') return s; } catch { /* 표시용 자료라 없으면 새로 센다. */ }
    return { at: 0, seen: {} };
  }
  function markSaved(seen, at) { try { window.localStorage.setItem(SAVED, JSON.stringify({ at, seen })); } catch { /* 백업 파일 자체에는 영향이 없다. */ } }
  function backupState() {
    const { at, seen } = savedState(), now = Object.entries(prints(parse(read()), choices(), again(), stays(), trips(), window.Spend.read(), window.Plan.read(), window.Receipt.read(), window.Album.index(), window.Purse.read()));
    return { at, total: now.length, pending: now.filter(([id, h]) => seen[id] !== h).length };
  }
  const BIG = 250 * 1024 * 1024; // 사진이 함께 들어 있다.
  const pics = album => Object.fromEntries(Object.entries(album.items).map(([v, list]) => [v, list.map(x => x.id)]));
  function parseBackup(text) {
    const out = parseDoc(text); return { ...out, album: out.album || window.Album.empty(), purse: out.purse || window.Purse.empty() };
  }
  function parseDoc(text) {
    check(text.length <= BIG, '백업 파일이 너무 커요.');
    let doc; try { doc = JSON.parse(text); } catch { fail('백업 파일을 읽을 수 없어요.'); }
    const spent = window.Spend.empty(), cards = window.Receipt.empty();
    if (doc?.format === BACKUP2) { shape(doc, ['format','owner','choices']); return { owner: validate(doc.owner), items: validateChoices(doc.choices).items, more: {}, beds: {}, plans: {}, spent, cards }; }
    if (doc?.format === BACKUP3) { shape(doc, ['format','owner','choices','again']); return { owner: validate(doc.owner), items: validateChoices(doc.choices).items, more: validateAgain(doc.again).items, beds: {}, plans: {}, spent, cards }; }
    if (doc?.format === BACKUP4) { shape(doc, ['format','owner','choices','again','stays']); return { owner: validate(doc.owner), items: validateChoices(doc.choices).items, more: validateAgain(doc.again).items, beds: validateStays(doc.stays).items, plans: {}, spent, cards }; }
    if (doc?.format === BACKUP5) { shape(doc, ['format','owner','choices','again','stays','trips']); return { owner: validate(doc.owner), items: validateChoices(doc.choices).items, more: validateAgain(doc.again).items, beds: validateStays(doc.stays).items, plans: validateTripDoc(doc.trips), spent, cards }; }
    if (doc?.format === BACKUP6) { shape(doc, ['format','owner','choices','again','stays','trips','spend']); return { owner: validate(doc.owner), items: validateChoices(doc.choices).items, more: validateAgain(doc.again).items, beds: validateStays(doc.stays).items, plans: validateTripDoc(doc.trips), spent: window.Spend.validate(doc.spend), cards }; }
    if (![BACKUP, BACKUP9, BACKUP8, BACKUP7].includes(doc?.format)) return { owner: validate(doc), items: {}, more: {}, beds: {}, plans: {}, spent, cards }; // 맨 처음 백업 형식
    shape(doc, ['format','owner','choices','again','stays','trips','spend','plan', ...(doc.format === BACKUP7 ? [] : ['receipt']), ...([BACKUP, BACKUP9].includes(doc.format) ? ['album'] : []), ...(doc.format === BACKUP ? ['purse'] : [])]);
    return { owner: validate(doc.owner), items: validateChoices(doc.choices).items, more: validateAgain(doc.again).items, beds: validateStays(doc.stays).items, plans: validateTripDoc(doc.trips), spent: window.Spend.validate(doc.spend), dates: window.Plan.validate(doc.plan), cards: doc.format === BACKUP7 ? cards : window.Receipt.validate(doc.receipt), ...([BACKUP, BACKUP9].includes(doc.format) && { album: window.Album.validate(doc.album) }), ...(doc.format === BACKUP && { purse: window.Purse.validate(doc.purse) }) };
  }
  async function image(url) {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { fail('손상되었거나 지원하지 않는 사진이에요.'); }
    return img;
  }
  // 큰 사진과 대표 사진을 한 번에 만든다. 다시 그리면서 위치 정보가 지워진다.
  function shrink(src, width, height, [edges, limit]) {
    let photo = '';
    for (const edge of edges) {
      const scale = Math.min(1, edge / Math.max(width, height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(width * scale)); c.height = Math.max(1, Math.round(height * scale));
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(src, 0, 0, c.width, c.height);
      for (const quality of [0.8, 0.65, 0.5, 0.4]) {
        photo = c.toDataURL('image/jpeg', quality);
        if (photo.startsWith('data:image/jpeg;base64,') && photo.length <= limit) return photo;
      }
    }
    if (photo.startsWith('data:image/jpeg;base64,') && photo.length <= PHOTO) return photo;
    fail('변환 후에도 사진이 커요. 잘라낸 사진을 선택하세요.');
  }
  async function resize(file, size) {
    check(['image/jpeg','image/png','image/webp'].includes(file.type) && file.size <= 30 * 1024 * 1024, '사진은 30MB 이하의 JPEG, PNG, WebP만 고를 수 있어요.');
    // 파일 확장자나 MIME만 믿지 않고 실제 래스터 이미지만 디코딩한다.
    const bitmap = await createImageBitmap(file).catch(() => fail('사진을 열 수 없어요.'));
    try { return shrink(bitmap, bitmap.width, bitmap.height, size); } finally { bitmap.close(); }
  }
  async function cover(data) { const img = await image(data); return shrink(img, img.naturalWidth, img.naturalHeight, COVER); }
  function node(tag, text) { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; return n; }
  function field(parent, title, name, value = '', options) {
    const label = node('label', title); label.className = 'field';
    const n = node(options ? 'select' : ['tip','advice','text','aliases'].includes(name) ? 'textarea' : 'input');
    if (options) for (const [id, caption] of options) { const o = node('option', caption); o.value = id; n.append(o); }
    if (name === 'date' || name === 'file') n.type = name;
    n.name = name; n.value = value;
    if (pFields[name] || eFields[name]) n.maxLength = pFields[name] || eFields[name];
    label.append(n); parent.append(label); return n;
  }
  function action(parent, text, run, cls = 'btn-line', label) { const b = node('button', text); b.type = 'button'; b.className = cls; b.onclick = run; if (label) b.setAttribute('aria-label', label); parent.append(b); return b; }
  function box(tag, cls, ...children) { const n = node(tag); n.className = cls; n.append(...children); return n; }
  function coord(value) {
    const s = value.trim(); if (!s) return null;
    check(/^\d{1,3}(?:\.\d{1,15})?$/.test(s), '좌표는 부호나 단위 없는 십진수로 입력하세요.'); return Number(s);
  }
  const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'); };
  // mode: 'place'(장소 등록·수정), 'visit'(방문 기록), 'backup'(백업). 끝나면 done(저장한 ID 또는 undefined).
  function mount(container, { mode, city = 'shanghai', place, entryId, draft = {}, locked = false, resolvePlace, done = () => {} } = {}) {
    const root = node('section'), status = node('p'), panel = node('div');
    status.className = 'status gap'; status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
    root.append(status, panel); container.replaceChildren(root);
    const seed = id => typeof resolvePlace === 'function' ? resolvePlace(id) : window.PLACES?.find(p => p.id === id);
    let raw, doc, busy = false;
    const tell = (msg, bad = false) => { status.textContent = msg; status.classList.toggle('is-error', bad); if (bad) status.scrollIntoView({block:'nearest'}); };
    async function guard(fn) {
      if (busy) return;
      busy = true; panel.inert = true;
      try { await fn(); } catch (err) { tell(err.message || '작업을 마치지 못했어요.', true); }
      finally { busy = false; panel.inert = false; }
    }
    function form(save) {
      const f = node('form'); panel.replaceChildren(f);
      f.onsubmit = ev => { ev.preventDefault(); guard(() => save(f.elements)); };
      return f;
    }
    function buttons(f, cancel = () => done()) {
      const b = node('button','이 기기에 저장'); b.type = 'submit'; b.className = 'btn-fill btn-big btn-wide'; f.append(b);
      action(f,'취소', cancel, 'btn-text btn-wide after');
    }
    async function saveRow(key, row, editing) {
      await commit(raw, { ...doc, [key]: editing ? doc[key].map(o => o.id === row.id ? row : o) : [...doc[key], row] });
      done(row.id);
    }
    function placeForm(p) {
      const f = form(async fields => {
        const row = { id: p?.id || newId('owner'), city: fields.city.value, art: '', aliases: fields.aliases.value.split('\n').map(v => v.trim()).filter(Boolean), lon: coord(fields.lon.value), lat: coord(fields.lat.value) };
        for (const k of Object.keys(pFields)) row[k] = fields[k].value.trim();
        await saveRow('places', row, !!p);
      });
      const add = (k, title) => field(f, title || `${labels[k]} (선택)`, k, p?.[k] ?? draft[k]);
      add('ko', '이름').required = true;
      field(f,'도시','city',p?.city || city,Object.entries(cities));
      add('area');
      const kind = add('category'), list = node('datalist'); list.id = 'place-kinds'; kind.setAttribute('list', list.id);
      for (const v of ['명소','식당','산책']) { const o = node('option'); o.value = v; list.append(o); }
      f.append(list);
      add('tip'); field(f,'별칭, 한 줄에 하나 (선택)','aliases',p?.aliases.join('\n'));
      f.append(box('p','help','아래 정보는 길찾기와 중국어로 보여주기에 써요. 모르면 비워 두고 나중에 채우세요.'));
      add('cn'); add('address','중국어 주소 (선택)');
      const pair = box('div','pair');
      for (const [k,t] of [['lon','경도 (선택)'],['lat','위도 (선택)']]) field(pair,t,k,p?.[k] ?? '').inputMode = 'decimal';
      f.append(pair,box('p','help','고덕지도에서 직접 확인한 GCJ-02 좌표만 적으세요.'));
      buttons(f);
    }
    function visitForm(p, e) {
      const before = again(), key = e?.id || p.id, told = e && Object.hasOwn(before, e.id) ? before[e.id] : null, saved = drafts()[key], Album = window.Album, most = Album.usable ? Album.EACH : 1;
      const kept = saved && typeof saved === 'object' && Object.entries(eFields).every(([k, n]) => string(saved[k], n)) ? saved : null;
      const first = Object.fromEntries(Object.keys(eFields).map(k => [k, e ? e[k] : k === 'date' ? window.Diary.isDate(draft.date) ? draft.date : today() : ''])), start = kept || (e || !draft.menu ? first : { ...first, menu:String(draft.menu).slice(0,eFields.menu) }); // 다녀왔어요에서 고른 메뉴를 미리 적는다.
      let answer = kept ? (['yes','no'].includes(kept.answer) ? kept.answer : null) : told;
      // 사진. 이미 담은 것은 { id, data }, 새로 고른 것은 { file }이다. touched가 거짓이면 저장할 때 사진을 건드리지 않는다.
      let shots = [], touched = false, ready = Promise.resolve();
      const forget = () => { keepDraft(key, null); held.delete(key); };
      // 답을 먼저 적고 기록을 저장한다. 기록 저장이 실패하면 답도 되돌린다.
      async function store(id, value, write) {
        const items = { ...before }; if (value) items[id] = value; else delete items[id];
        const changed = before[id] !== items[id];
        if (changed) writeAgain(items);
        try { await write(); } catch (err) { if (changed) writeAgain(before); throw err; }
      }
      const f = form(async fields => {
        const row = { id: e?.id || newId('visit'), placeId: p.id, photo: e?.photo || '' }; let album = null;
        for (const k of Object.keys(eFields)) row[k] = fields[k].value.trim();
        await ready;
        if (touched) {
          const list = [];
          for (const [i, s] of shots.entries()) { if (s.file && shots.length > 1) tell(`사진을 담고 있어요. ${i + 1} / ${shots.length}`); list.push(s.file ? { data: await resize(s.file, Album.usable ? FULL : SMALL) } : { id: s.id, data: s.data }); }
          row.photo = !list.length ? '' : Album.usable ? await cover(list[0].data) : list[0].data;
          if (Album.usable && (list.length || Album.ids(row.id).length)) album = await Album.put(row.id, list);
        }
        try { await store(row.id, answer, () => commit(raw, { ...doc, entries: e ? doc.entries.map(v => v.id === e.id ? row : v) : [...doc.entries, row] })); }
        catch (err) { await album?.undo(); throw err; }
        await album?.done(); if (album && added()) window.navigator.storage?.persist?.().catch(() => { /* 오래 두겠다는 부탁이라 안 들어줘도 된다. */ });
        forget(); done(row.id);
      });
      const added = () => shots.some(s => s.file);
      const intro = box('p','sub'); f.append(intro);
      if (locked) f.append(box('p','help','이미 공개를 요청한 글은 여기서 고쳐도 바뀌지 않아요.'));
      const pics = box('div','pick-shots'), add = node('label','사진 넣기'), file = node('input'); add.className = 'pick-add'; file.type = 'file'; file.name = 'file'; file.accept = 'image/jpeg,image/png,image/webp'; file.multiple = most > 1; add.append(file);
      const urls = new Map(), srcOf = s => { if (!s.file) return s.data; if (!urls.has(s.file)) urls.set(s.file, URL.createObjectURL(s.file)); return urls.get(s.file); };
      const paintShots = () => {
        pics.replaceChildren(...shots.map((s, i) => {
          const cell = node('div'), img = node('img'); img.src = srcOf(s); img.alt = `사진 ${i + 1}`; cell.append(img);
          const b = action(cell,'',() => { shots = shots.filter(x => x !== s); touched = true; paintShots(); keep(); (pics.querySelectorAll('button')[Math.min(i, shots.length - 1)] || file).focus(); },'pick-drop',`사진 ${i + 1} 빼기`); b.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>'; return cell;
        }), add);
        add.hidden = shots.length >= most; add.classList.toggle('is-wide', !shots.length);
      };
      file.onchange = () => {
        const room = most - shots.length, chosen = [...file.files].slice(0, room), over = file.files.length > room;
        if (chosen.length) { shots = [...shots, ...chosen.map(x => ({ file: x }))]; touched = true; paintShots(); }
        file.value = ''; tell(over ? `사진은 기록 하나에 ${most}장까지 넣을 수 있어요. 앞의 ${chosen.length}장만 넣었어요.` : '');
      };
      paintShots(); f.append(pics);
      const text = field(f,labels.text,'text',start.text); text.placeholder = '예: 바다가 보여서 한참 앉아 있었어요'; text.rows = 2;
      const eats = /식당|카페/.test(p.category || ''), more = node('details'); more.append(node('summary','더 적기'));
      field(eats || start.menu ? f : more,labels.menu,'menu',start.menu);
      const date = field(f,labels.date,'date',start.date);
      const ask = node('fieldset'), pair = box('div','choices'); ask.className = 'field'; ask.append(node('legend','또 갈까요?'),pair);
      for (const [value, caption] of [['yes','또 갈래요'],['no','한 번이면 충분해요']]) {
        const b = action(pair,caption,() => { answer = answer === value ? null : value; for (const n of pair.children) n.setAttribute('aria-pressed',String(n.dataset.value === answer)); keep(); });
        b.dataset.value = value; b.setAttribute('aria-pressed',String(answer === value));
      }
      more.append(ask); more.open = Boolean(start.price || start.party || start.advice || answer);
      for (const k of ['price','party','advice']) field(more,labels[k],k,start[k]);
      const say = () => { const [y,m,d] = date.value.split('-'); intro.textContent = `${p.ko}, ${y ? `${y}. ${+m}. ${+d}.` : '날짜 없음'}`; };
      date.oninput = say; say();
      // 처음 모습과 달라진 순간부터 임시로 남긴다. 뒤로 가기나 바깥 앱으로 나가도 다시 열면 이어진다.
      const changed = () => Boolean(touched || answer !== told || Object.keys(eFields).some(k => f.elements[k].value !== first[k]));
      function keep() {
        if (touched) held.set(key, shots); else held.delete(key);
        keepDraft(key, changed() ? { ...Object.fromEntries(Object.keys(eFields).map(k => [k, f.elements[k].value])), answer, photo: shots.some(s => s.file), at: Date.now() } : null);
      }
      f.addEventListener('input', keep); f.addEventListener('change', keep);
      more.addEventListener('invalid',() => { more.open = true; },true);
      f.append(more,box('p','help','이 기기에만 저장해요. 사진은 줄이면서 위치 정보를 지워요.')); buttons(f, () => { if (changed() && !confirm('쓰던 내용을 지우고 닫을까요?')) return; forget(); done(); });
      if (held.has(key)) { shots = held.get(key); touched = true; paintShots(); }
      else if (e?.photo) {
        add.hidden = true; // 담아 둔 사진을 다 읽기 전에 더하면 앞의 사진이 빠질 수 있다.
        ready = Album.load(e.id).catch(() => []).then(rows => { shots = rows.length ? rows : [{ data: e.photo }]; paintShots(); });
      }
      if (kept) {
        tell('쓰던 기록을 불러왔어요.' + (kept.photo && !held.has(key) ? ' 사진은 다시 골라 주세요.' : ''));
        f.prepend(action(f,'처음부터 다시 쓰기',() => { if (!confirm('쓰던 내용을 지울까요?')) return; forget(); tell(''); visitForm(p, e); },'btn-text'));
      } else tell('');
      if (e) action(f,'기록 삭제',() => {
        if (locked) return tell('공개를 요청한 기록이에요. 기록의 ‘공개 상태’에서 서버 사본을 먼저 삭제해 주세요.',true);
        if (!confirm('이 기록과 사진을 이 기기에서 삭제할까요? 되돌릴 수 없어요.')) return;
        guard(async () => { await store(e.id, null, () => commit(raw, { ...doc, entries: doc.entries.filter(v => v.id !== e.id) })); await Album.drop(e.id).catch(() => { /* 남은 사진은 여행 기록을 열 때 치운다. */ }); forget(); done(undefined,'기록을 삭제했어요.'); });
      },'btn-text btn-danger btn-wide');
    }
    function backup() {
      panel.replaceChildren();
      const state = backupState();
      panel.append(box('p','sub',!state.total ? '아직 백업할 내용이 없어요.' : state.pending ? `백업하지 않은 내용이 ${state.pending}건 있어요.` : `${new Date(state.at).toLocaleDateString('ko-KR', { dateStyle: 'long' })}에 모두 백업했어요.`));
      action(panel,'백업 내려받기', () => guard(async () => {
        const owner = parse(read()), items = choices(), more = again(), beds = stays(), plans = trips(), spent = window.Spend.read(), dates = window.Plan.read(), cards = window.Receipt.read(), purse = window.Purse.read(), had = new Set([...owner.entries, ...spent.items].map(e => e.id));
        tell('백업 파일을 만들고 있어요.'); const album = await window.Album.copy(v => had.has(v)), short = Object.entries(window.Album.index()).some(([v, ids]) => had.has(v) && album.items[v]?.length !== ids.length);
        const url = URL.createObjectURL(new Blob([JSON.stringify({ format: BACKUP, owner, choices: { format: CHOICES, items }, again: { format: AGAIN, items: more }, stays: { format: STAYS, items: beds }, trips: { format: TRIPS, items: plans }, spend: spent, plan: dates, receipt: cards, album, purse })], { type: 'application/json' }));
        try { const a = node('a'); a.href = url; a.download = `china-trip-${today()}.json`; a.click(); } finally { setTimeout(() => URL.revokeObjectURL(url), 30000); }
        markSaved(prints(owner, items, more, beds, plans, spent, dates, cards, window.Album.index(), purse), Date.now()); notify(); backup(); tell(short ? '백업 파일을 내려받았어요. 읽지 못한 사진 몇 장은 대표 사진만 들어갔어요.' : '백업 파일을 내려받았어요. 안전한 곳에 옮겨 두세요.');
      }), 'btn-fill gap');
      const picker = field(panel,'가져올 백업 파일','file'); picker.accept = '.json,application/json';
      action(panel,'백업 가져오기', () => guard(async () => {
        const file = picker.files[0]; check(file && file.size <= BIG, '250MB 이하의 백업 파일을 고르세요.');
        const incoming = parseBackup(await file.text());
        raw = read(); doc = parse(raw); const mine = choices(), told = again(), slept = stays(), plans = newTrips(trips(), incoming.plans), planned = Object.values(plans).flat().length;
        window.Spend.read(); window.Receipt.read(); window.Album.index(); window.Purse.read(); let paid = 0, kept = 0; // 이 기기의 쓴 돈이나 영수증을 읽을 수 없으면 아무것도 가져오지 않는다.
        for (const e of incoming.owner.entries) {
          check(ownId.test(e.placeId) || seed(e.placeId)?.id === e.placeId, '알 수 없는 기본 장소의 방문 기록이에요.');
          if (e.photo) { const img = await image(e.photo); check(Math.max(img.naturalWidth,img.naturalHeight) <= EDGE, '백업 사진의 해상도가 너무 커요.'); }
        }
        for (const s of Object.values(incoming.album.items).flat()) { const img = await image(s.data); check(Math.max(img.naturalWidth,img.naturalHeight) <= 1300, '백업 사진의 해상도가 너무 커요.'); }
        const { result, added } = merge(doc, incoming.owner);
        const known = id => result.places.some(p => p.id === id) || seed(id)?.id === id;
        const fresh = Object.entries(incoming.items).filter(([id]) => !Object.hasOwn(mine, id) && known(id)); // 이 기기에서 이미 정한 것은 그대로 둔다.
        const beds = Object.entries(incoming.beds).filter(([c]) => !Object.hasOwn(slept, c)); // 이미 정한 숙소는 그대로 둔다.
        const answers = Object.fromEntries(Object.entries(incoming.more).filter(([id]) => !Object.hasOwn(told, id) && result.entries.some(e => e.id === id)));
        if (Object.keys(answers).length) writeAgain({ ...told, ...answers });
        try { if (added) await commit(raw, result); } catch (err) { if (Object.keys(answers).length) writeAgain(told); throw err; }
        if (fresh.length) {
          try { writeChoices({ ...mine, ...Object.fromEntries(fresh) }); }
          catch (err) { fail(`방문 기록과 장소 ${added}건은 가져왔지만 가볼 곳은 저장하지 못했어요. ${err.message}`); }
        }
        if (beds.length) {
          try { writeStays({ ...slept, ...Object.fromEntries(beds) }); }
          catch (err) { fail(`다른 기록은 가져왔지만 숙소는 저장하지 못했어요. ${err.message}`); }
        }
        if (planned) {
          try { addTrips(plans); }
          catch (err) { notify(); fail(`다른 기록은 가져왔지만 일정은 저장하지 못했어요. ${err.message}`); }
        }
        try { paid = window.Spend.add(incoming.spent); }
        catch (err) { notify(); fail(`다른 기록은 가져왔지만 쓴 돈은 저장하지 못했어요. ${err.message}`); }
        try { kept = window.Receipt.add(incoming.cards); }
        catch (err) { notify(); fail(`다른 기록은 가져왔지만 여행 영수증은 저장하지 못했어요. ${err.message}`); }
        try { kept += window.Purse.add(incoming.purse); }
        catch (err) { notify(); fail(`다른 기록은 가져왔지만 예산과 현금은 저장하지 못했어요. ${err.message}`); }
        let shown = 0; const spends = new Set(window.Spend.read().items.map(r => r.id));
        try { shown = await window.Album.add(incoming.album, id => spends.has(id) || result.entries.some(e => e.id === id)); }
        catch (err) { notify(); fail(`다른 기록은 가져왔지만 사진 일부는 저장하지 못했어요. ${err.message}`); }
        let dated = 0; // 이 기기에서 이미 정한 여행 날짜는 그대로 둔다.
        if (incoming.dates && !window.Plan.read()) { try { window.Plan.write(incoming.dates.from, incoming.dates.to); dated = 1; } catch (err) { notify(); fail(`다른 기록은 가져왔지만 여행 날짜는 저장하지 못했어요. ${err.message}`); } }
        const old = savedState(); markSaved({ ...old.seen, ...prints(incoming.owner, incoming.items, incoming.more, incoming.beds, incoming.plans, incoming.spent, incoming.dates, incoming.cards, pics(incoming.album), incoming.purse) }, old.at || Date.now()); notify(); backup();
        const n = (added || fresh.length ? added + fresh.length : Object.keys(answers).length) + beds.length + planned + paid + kept + dated || shown; tell(n ? `${n}건을 추가했어요. 기존 자료는 그대로예요.` : '모두 이미 있는 자료라 바꾸지 않았어요.');
      }));
      panel.append(box('p','help after','방문 기록, 사진, ‘또 갈까요?’, 등록한 장소, 가볼 곳과 안 갈 곳, 숙소, 일정, 여행 날짜, 쓴 돈, 예산과 현금, 여행 영수증이 들어가요. 공개를 요청한 글과 걷기 진행은 들어가지 않아요. 내용이 서로 다른 기록이 있으면 아무것도 가져오지 않아요.'));
    }
    try {
      raw = read(); doc = parse(raw);
      if (mode === 'place') placeForm(doc.places.find(p => p.id === place?.id) || null);
      else if (mode === 'visit') visitForm(place, doc.entries.find(e => e.id === entryId) || null);
      else backup();
    } catch (err) { tell(err.message, true); }
  }
  window.OwnerGuide = Object.freeze({ resizePhoto: file => resize(file, FULL),
    places: () => parse(read()).places,
    visits: () => parse(read()).entries,
    again, choices, wantAll, choose, stays, setStay, backupState, hasDraft, parseBackup, newTrips, addTrips, mount
  });
})();
