'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, fn, cls) => { const b = el('button', text, cls); b.type = 'button'; b.onclick = fn; return b; };
  const places = Array.isArray(window.PLACES) ? window.PLACES : [], byId = new Map(places.map(p => [p.id,p]));
  const courses = Array.isArray(window.COURSES) ? window.COURSES : [];
  const cities = new Map([['shanghai','상하이'],['dalian','다롄'],['yantai','옌타이'],['beijing','베이징'],['qingdao','칭다오'],['guangzhou','광저우'],['weihai','웨이하이']]), cityKey = 'china.fieldnotes.city.v1', recentKey = 'china.fieldnotes.recent-cities.v1', linkKey = 'china.fieldnotes.link-city.v1';
  // 도시를 고르는 창에 보이는 지역이자 순서. 가까운 지역끼리 모아 둔다.
  const REGION = { weihai:'산둥', yantai:'산둥', qingdao:'산둥', dalian:'동북', beijing:'화북', shanghai:'화동', guangzhou:'화남' };
  // 화면에는 쓰지 않는다. 다른 표기나 한자로 도시를 찾을 때만 본다.
  const cityWords = { shanghai: ['上海','상해'], dalian: ['大连','대련'], yantai: ['烟台','연태'], beijing: ['北京','북경'], qingdao: ['青岛','청도'], guangzhou: ['广州','광주'], weihai: ['威海','위해'] };
  // 숙소는 장소와 똑같이 열고 담지만 목록에는 섞지 않는다. 동네는 가장 가까운 장소에서 빌리고, 처음 쓸 때 한 번만 셈한다.
  const lodgings = [...cities.keys()].flatMap(code => (window.HOTELS?.[code] || []).map(([ko,cn,lon,lat,address,aliases,key]) => {
    let near; return { id:`hotel-${code}-${key || `${lon}_${lat}`.replace(/\./g,'')}`, city:code, ko, cn, lon, lat, address, aliases, category:'숙소', hotel:true, get area() { return near ??= coords(this) ? areaNear(this,2) || '그 밖의 곳' : '지도 위치 없는 곳'; } };
  }));
  for (const p of lodgings) byId.set(p.id,p);
  const hotelsIn = code => lodgings.filter(p => p.city === code);
  const cityOf = entity => entity.city === undefined ? 'shanghai' : entity.city;
  const cityName = p => cities.get(cityOf(p));
  const wide = matchMedia('(min-width: 1000px)');

  /* 글자. 한자는 한국어 뒤 괄호 안에서만 쓰고, 읽는 소리와 떨어지지 않게 묶는다. */
  const zh = (tag, text, cls) => { const n = el(tag,text,cls); n.lang = 'zh-Hans'; return n; };
  const paren = (cn, cls) => { const n = el('p',null,cls); n.append('(',zh('span',cn.replace(/[（(]/g,' ').replace(/[）)]/g,'').trim()),')'); return n; };
  function rich(tag, text, cls) {
    const n = el(tag,null,cls);
    for (const part of text.split(/([^\s(]*\([\p{Script=Han}]+\)[\p{Script=Hangul}]*)/u)) {
      const m = part.match(/^([^(]*)\(([\p{Script=Han}]+)\)(\p{Script=Hangul}*)$/u);
      if (!m) { n.append(part); continue; }
      const keep = el('span',null,'keep-together'); keep.append(m[1],'(',zh('span',m[2]),')' + m[3]); n.append(keep);
    }
    return n;
  }
  const ICONS = {
    '식당': '<path d="M3 11h18a9 9 0 0 1-6 8.5V21H9v-1.5A9 9 0 0 1 3 11z"/><path d="M9 7.5C9 6 10.5 6 10.5 4.5M14 7.5C14 6 15.5 6 15.5 4.5"/>',
    '명소': '<path d="M3 21h18M5 21v-9M19 21v-9M9.5 21v-9M14.5 21v-9M3 9.5 12 4l9 5.5V12H3z"/>',
    '산책': '<path d="M12 21v-7M12 14c-3.5 0-6-2.3-6-5.300S8.5 3 12 3s6 2.700 6 5.700S15.5 14 12 14zM7 21h10"/>',
    '카페': '<path d="M4 9h13v5.500a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10.500h1.500a2.500 2.500 0 0 1 0 5H17M8.500 6V3.500M12.500 6V3.500"/>',
    '숙소': '<path d="M3 19V6M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11.500" r="2"/>',
    '코스': '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>',
    '': '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'
  };
  const svg = path => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  function catIcon(p) { const n = el('span',null,'cat'); n.dataset.cat = p.category || ''; n.innerHTML = svg(ICONS[p.category] || ICONS['']); return n; }
  const iconButton = (label, path, fn) => { const b = button('',fn,'btn-icon'); b.setAttribute('aria-label',label); b.title = label; b.innerHTML = svg(`<path d="${path}"/>`); return b; };
  // 장소 설명 뒤에 붙은 좌표 안내는 화면에서 한 가지 문장으로 바꿔 보여 준다.
  const advice = p => { const tip = p.tip || '', i = tip.search(/ (?:지도 핀은 |Amap\(GCJ-02\) )/); return i < 0 ? tip : tip.slice(0,i); };
  const firstLine = p => (advice(p).match(/^[\s\S]*?[.!?](?=\s|$)/) || [advice(p)])[0];
  const coords = p => Number.isFinite(p.lon) && Number.isFinite(p.lat) && Math.abs(p.lon)<=180 && Math.abs(p.lat)<=90;
  const dateText = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? `${m[1]}. ${+m[2]}. ${+m[3]}.` : '날짜 없음'; };

  // 건물 안의 가게(cities.js의 MALLS)는 건물의 위치를 빌린다. inside가 있으면 빌린 것이고, 길찾기도 건물 이름으로 연다.
  for (const [id,word] of Object.entries(window.MALLS || {})) {
    const mall = byId.get(id); if (!mall || !coords(mall)) continue;
    for (const p of places) if (!coords(p) && cityOf(p) === cityOf(mall) && (p.address || '').includes(word)) Object.assign(p,{ lon:mall.lon, lat:mall.lat, inside:mall });
  }
  // 길이나 단지까지만 아는 가게(cities.js의 NEARBY). by가 있으면 거리는 그곳까지의 어림이고, 길찾기도 그곳까지만 안내한다.
  for (const [at,ids] of window.NEARBY || []) {
    const by = Array.isArray(at) ? { ko:at[0], cn:at[1], lon:at[2], lat:at[3] } : byId.get(at);
    if (by && coords(by)) for (const id of ids) { const p = byId.get(id); if (p && !coords(p)) Object.assign(p,{ lon:by.lon, lat:by.lat, by }); }
  }
  const byText = p => `‘${p.by.ko}’ 근처예요`, NEARLY = '정확한 자리는 몰라서 근처까지 안내해요.';
  // 지점이 여러 곳 나오는 가게(cities.js의 BRANCH)는 어느 지점을 고를지 알려 준다.
  const branchOf = p => window.BRANCH?.[p.id], pickText = p => { const b = branchOf(p); if (b) return b[2] ? `고덕지도에서 ‘${b[2]}(${b[1]})’ 지점을 고르세요.` : `여러 지점이 나오면 ‘${b[0]}(${b[1]})’ 쪽을 고르세요.`; if (window.FIND?.[p.id]) return '정식 이름 대신 현지에서 부르는 이름으로 찾아요.'; const tail = isMine(p) ? null : tailOf(p); return tail && `여러 지점이 나오면 중국어로 ‘${tail}’이라고 적힌 곳을 고르세요.`; };
  // 고덕지도 앱의 이름 검색에는 괄호를 뺀 이름을 넣는다. 괄호에 적힌 지점은 화면에서 알려 준다. 이름으로 나오지 않는 곳은 현지에서 부르는 이름으로 찾는다(cities.js의 FIND).
  // 상호 뒤에 붙은 영어와 ‘·’ 뒤의 설명도 뺀다. `名创优品MINISO LAND`는 나오지 않고 `名创优品`은 나왔다(2026-12-30, 휴대폰). 남는 한자가 세 글자보다 짧으면 그대로 둔다.
  const findName = p => window.FIND?.[p.id] || (name => name.match(/^(\p{Script=Han}{3,})(?:·.*|\s*[A-Za-z][A-Za-z\s'&.]*)$/u)?.[1] || name)(p.cn.replace(/\s*[（(][^）)]*[）)]/g,'').trim() || p.cn);
  const tailOf = p => p.cn?.match(/[（(]([^）)]*(?:店|三里屯|碧波岛|WellTown))[）)]$/)?.[1];
  // 지도에서는 건물 안의 가게나 같은 길의 가게를 핀 하나로 모은다.
  const pinOf = p => p.inside || (p.by?.id && p.by) || p;
  const floorOf = p => { const m = (p.address || '').match(/(B|负)?(\d+)[层楼]/); return m ? `${m[1] ? '지하 ' : ''}${m[2]}층` : ''; };
  const insideText = p => `‘${p.inside.ko}’ ${floorOf(p) ? `${floorOf(p)}에` : '안에'} 있어요`;
  // 같은 이름의 지점이 도시에 여럿이고 주소도 없는 숙소. 이름만 보여 주면 다른 지점으로 갈 수 있다.
  const twins = new Map(); for (const p of lodgings) { const k = p.city + p.cn; twins.set(k,(twins.get(k) || 0) + 1); }
  const vague = p => Boolean(p.hotel) && !p.address && twins.get(p.city + p.cn) > 1;

  /* 일정 저장. 도시마다 따로 둔다. day가 있으면 여행의 그날에 가는 일정이다(plan.js). */
  const Plan = window.Plan; let plan = Plan.read();
  // 저장된 일정에는 직접 등록했거나 지금은 없는 장소가 들어 있을 수 있다.
  const key = city => `${city}.fieldnotes.itineraries.v1`, blank = code => ({ title:`${cities.get(code)} 일정`, ids:[] });
  const valid = (t,city) => t && typeof t.title === 'string' && t.title.trim().length > 0 && t.title.length <= 120 && Array.isArray(t.ids) && t.ids.length <= 500 && t.ids.every(id => typeof id === 'string' && byId.has(id) && cityOf(byId.get(id)) === city) && new Set(t.ids).size === t.ids.length;
  const readable = t => t && typeof t.title === 'string' && t.title.trim().length > 0 && t.title.length <= 120 && Array.isArray(t.ids) && t.ids.length <= 500 && t.ids.every(id => typeof id === 'string' && /^[\w-]{1,100}$/.test(id)) && new Set(t.ids).size === t.ids.length;
  // 직접 등록한 장소는 이 기기에만 있으므로 내보낼 때 뺀다.
  const shared = () => { const t = current(); return { title:t.title, ids:t.ids.filter(id => byId.has(id)) }; };
  // out은 숙소에서 출발, back은 숙소로 돌아오기. 숙소 자체는 따로 저장하며 밖으로 보내지 않는다.
  const clone = t => ({ title:t.title, ids:[...t.ids], ...(t.out === true && { out:true }), ...(t.back === true && { back:true }), ...(Plan.isDate(t.day) && { day:t.day }) });
  const sessions = new Map();
  let received = ''; // 받았지만 아직 가져오지 않은 일정 링크
  let city = 'dalian', filter = '전체', area = '', mapOn = false, timer;
  try {
    const stored = localStorage.getItem(cityKey);
    if (cities.has(stored)) city = stored;
    else if (localStorage.getItem(key('shanghai')) !== null) city = 'shanghai';
    else if (cities.has(localStorage.getItem(linkKey))) city = localStorage.getItem(linkKey);
  } catch { /* 저장소가 막혀도 이번 방문에는 쓸 수 있다. */ }
  function tripsOf(code) {
    let state = sessions.get(code);
    if (state) return state;
    state = { trips:[blank(code)], active:0, canSave:true, raw:undefined };
    try {
      const raw = state.raw = localStorage.getItem(key(code));
      if (raw !== null) {
        const s = JSON.parse(raw);
        if (!Array.isArray(s.trips) || !s.trips.length || !s.trips.every(readable)) throw Error();
        state.trips = s.trips.map(clone);
        state.active = Number.isInteger(s.active) && state.trips[s.active] ? s.active : 0;
      }
    } catch { state.canSave = false; }
    sessions.set(code,state); return state;
  }
  const current = (code = city) => { const s = tripsOf(code); return s.trips[s.active]; };
  const inTrip = p => current(cityOf(p)).ids.includes(p.id) || holding(p).length > 0;
  // 그날의 일정이 몇 번째인지. 한 도시에 하루 하나이고, 겹치면 앞의 것만 그날로 친다.
  const dayIndex = (code,date) => tripsOf(code).trips.findIndex(t => t.day === date);
  const isFree = (code,i) => { const { day } = tripsOf(code).trips[i]; return !Plan.dayNo(plan,day) || dayIndex(code,day) !== i; };
  const holding = p => !plan ? [] : tripsOf(cityOf(p)).trips.map((t,i) => ({ t, i, n:Plan.dayNo(plan,t.day) })).filter(r => r.t.ids.includes(p.id) && !isFree(cityOf(p),r.i)).sort((a,b) => a.n - b.n);
  const filled = date => [...cities.keys()].map(code => ({ code, t:tripsOf(code).trips[dayIndex(code,date)] })).filter(r => r.t?.ids.length);
  const planText = p => { const h = holding(p); return h.length ? `${h.map(r => `${r.n}일째`).join(', ')}에 가요` : `일정 ‘${current(cityOf(p)).title}’에 있어요`; };
  // act는 [버튼 이름, 할 일]이다. 바로 이어서 할 일이 있을 때만 붙인다.
  function notice(text,act) { clearTimeout(timer); const n = $('toast'), hide = () => { n.textContent = ''; }; (document.querySelector('dialog[open]') || document.body).append(n); n.textContent = text; if (act) n.append(button(act[0],() => { clearTimeout(timer); hide(); act[1](); },'btn-text')); timer = setTimeout(hide,act ? 7000 : 3500); }
  function save(text, code = city) {
    const state = tripsOf(code), { trips, active, canSave } = state;
    try {
      if (!canSave) throw Error();
      // 다른 창에서 그사이 바꾼 일정을 덮어쓰지 않는다.
      if (localStorage.getItem(key(code)) !== state.raw) { tripsChanged(); notice('다른 창에서 바꾼 일정을 불러왔어요. 방금 한 일은 한 번 더 해 주세요.'); return false; }
      const raw = JSON.stringify({ trips,active }); localStorage.setItem(key(code),raw); state.raw = raw; $('save-warning').textContent = ''; if(text) notice(text);
    }
    catch { $('save-warning').textContent = '일정을 이 기기에 저장하지 못했어요. 창을 닫으면 바뀐 내용이 사라지니 공유로 사본을 보관하세요.'; notice('일정을 저장하지 못했어요.'); }
  }
  // 저장된 것이 이 창이 아는 것과 다르면 다시 읽는다. 보던 일정은 그대로 둔다. 바뀐 것이 있으면 true.
  function syncTrips() {
    let changed = loadWalks(); const dates = Plan.read();
    if (JSON.stringify(dates) !== JSON.stringify(plan)) { plan = dates; changed = true; }
    for (const [code,old] of [...sessions]) {
      let raw; try { raw = localStorage.getItem(key(code)); } catch { continue; }
      if (raw === old.raw) continue;
      sessions.delete(code); const now = tripsOf(code); changed = true;
      if (now.trips[old.active]?.title === old.trips[old.active]?.title) now.active = old.active;
    }
    return changed;
  }
  function tripsChanged() {
    if (!syncTrips()) return;
    renderTrip(); openPlace?.paint(); if (base === 'notes') renderNotes(noteTab); if (base === 'near') paintNear();
    if (here.name === 'walk') { if (current().ids.some(find)) renderWalk(); else go('/trip',true); }
  }
  window.addEventListener('storage',e => { if (e.key === null || e.key === WALK || e.key === Plan.KEY || e.key.endsWith('.fieldnotes.itineraries.v1')) tripsChanged(); });
  // 뒤에 있던 창은 알림을 놓칠 수 있어 다시 보일 때도 확인한다.
  window.addEventListener('pageshow',tripsChanged); document.addEventListener('visibilitychange',() => { if (!document.hidden) tripsChanged(); });
  function addToTrip(p) {
    syncTrips(); const code = cityOf(p), t = current(code);
    if (!t.ids.includes(p.id)) t.ids.push(p.id);
    if (save(`${cities.get(code)} ‘${t.title}’에 담았어요.`,code) !== false) wantToo([p.id]); if (code === city) renderTrip();
  }
  // 일정에 담은 곳은 가볼 곳이기도 하다. 저장하지 못해도 일정은 그대로 둔다.
  function wantToo(ids) { try { window.OwnerGuide.wantAll(ids.filter(find)); } catch { notice('일정에는 담았지만 가볼 곳에는 넣지 못했어요.'); } }
  function dropFromTrip(p) {
    syncTrips(); const code = cityOf(p), t = current(code), at = t.ids.indexOf(p.id); if (at < 0) return;
    t.ids.splice(at,1);
    const n = Plan.dayNo(plan,t.day); if (save(n ? `${n}일째에서 뺐어요.` : `${cities.get(code)} ‘${t.title}’에서 뺐어요.`,code) === false) return;
    forgetWalk(p.id,code); if (code === city) renderTrip();
  }
  const toggleTrip = p => plan ? pickDay(p) : inTrip(p) ? dropFromTrip(p) : addToTrip(p);

  /* 개인 자료. 읽지 못하면 비우고 알린다. */
  let personal = [], visits = [], choices = {}, answers = {}, stays = {};
  function readPersonal() {
    const lost = [], read = (name, fn, empty) => { try { return fn(); } catch { lost.push(name); return empty; } };
    personal = read('등록한 장소',() => window.OwnerGuide.places(),[]);
    visits = read('방문 기록',() => window.OwnerGuide.visits(),[]);
    choices = read('가볼 곳',() => window.OwnerGuide.choices(),{});
    answers = read('‘또 갈까요?’',() => window.OwnerGuide.again(),{});
    stays = read('숙소',() => window.OwnerGuide.stays(),{});
    $('owner-warning').textContent = lost.length ? `${lost.join(', ')} 자료를 읽지 못했어요. 원본은 그대로 두었어요.` : '';
  }
  const find = id => byId.get(id) || personal.find(p => p.id === id);
  // 일정의 가운데에 넣은 등록 숙소는 장소가 아니라서 여기서만 찾는다.
  const stop = id => find(id) || [...cities.keys()].map(stayOf).find(s => s?.id === id);
  // 숙소는 고른 것만 장소와 함께 보인다.
  const mineToo = () => [...places,...personal,...lodgings.filter(p => choice(p) || inTrip(p))];
  const isMine = p => !byId.has(p.id);
  const choice = p => Object.hasOwn(choices,p.id) ? choices[p.id] : null;
  const visitsOf = p => visits.filter(v => v.placeId === p.id);
  const newest = (a,b) => (b.date || '').localeCompare(a.date || '');
  function choose(p, state, why) {
    const old = choice(p); why ??= state && old?.state === state ? old.why : ''; // 다시 담아도 적어 둔 말은 남긴다.
    try { window.OwnerGuide.choose(p.id,state,why); return true; }
    catch (e) { notice(e.message || '저장하지 못했어요.'); return false; }
  }

  // 가볼 곳에 담고 빼기. 담으면 메모를, 메모가 있던 곳을 빼면 되돌리기를 바로 잇는다.
  function toggleWant(p) {
    const old = choice(p), on = old?.state === 'want'; if (!choose(p,on ? null : 'want')) return;
    if (on) notice('가볼 곳에서 뺐어요.',old.why ? ['되돌리기',() => choose(p,'want',old.why)] : undefined);
    else if (!keptFirst(p)) notice('가볼 곳에 담았어요.',['메모 남기기',() => writeWhy(p)]);
  }
  function writeWhy(p) {
    const body = sheet('가볼 곳 메모'), form = el('form'), label = el('label',`${p.ko}에 왜 가고 싶어요?`,'field'), input = el('input'), save = button('저장',null,'btn-fill btn-big btn-wide'), had = choice(p)?.why || '';
    input.maxLength = 200; input.autocomplete = 'off'; input.enterKeyHint = 'done'; input.placeholder = '예: 친구 추천, 가리비찜 꼭 먹기'; input.value = had; save.type = 'submit'; label.append(input); form.append(label,save); body.append(form);
    form.onsubmit = e => { e.preventDefault(); if (choose(p,'want',input.value)) { $('sheet').close(); notice(input.value.trim() ? '메모를 남겼어요.' : had ? '메모를 지웠어요.' : '메모 없이 담아 뒀어요.'); } }; input.focus();
  }

  /* 처음 온 사람. 안내는 필요한 순간에 한 번씩만 나온다. 무엇을 봤는지는 hello.js가 기억한다. */
  const Hello = window.Hello;
  let landed = null; // 링크로 바로 들어온 장소. 이때만 앱 소개 한 줄을 붙인다.
  // 물어본 것에 답이 오면 찾기 맨 위에 알린다. 누르면 그 질문으로 간다.
  let askedFor = '';
  function renderAskNews(show) {
    const box = $('ask-news'), news = show && window.Asks?.usable ? window.Asks.news().filter(n => n.city ? cities.has(n.city) : find(n.place)) : [], held = box.contains(document.activeElement); box.hidden = !news.length; box.replaceChildren();
    for (const n of news.slice(0,2)) {
      const b = button('',() => { askedFor = n.id; n.city ? go('/ask/' + n.city) : openDetail(find(n.place)); },'ask-new'), text = el('span'); text.append(el('strong','물어본 것에 답이 왔어요'),el('span',`${n.city ? `${cities.get(n.city)}에 물어보기` : find(n.place).ko}, ${n.text}`,'sub'));
      b.append(text,el('span',`답 ${n.count}개`,'ask-count')); box.append(b);
    }
    if (news.length > 2) box.append(el('p',`답이 온 질문이 ${news.length - 2}개 더 있어요. 위의 질문을 열면 이어서 보여요.`,'sub'));
    if (held) (box.querySelector('button') || $('main')).focus({ preventScroll:true });
  }
  // 도시에 물어보기. 그 도시의 질문이 모이는 화면은 renderAsk가 그린다.
  // 예시는 무엇을 적을지 고민하는 때, 검색창을 눌렀을 때 나온다. 예시를 누르는 동안 사라지지 않게 초점이 떠나도 둔다.
  let asking = false;
  function renderExamples(show) {
    const box = $('examples'); box.hidden = !(show && asking && Hello.fresh('examples')); box.replaceChildren(); if (box.hidden) return;
    const title = el('p','이렇게 찾아 보세요'), row = el('div',null,'examples-row'); title.id = 'examples-title';
    row.append(...Hello.EXAMPLES[city].filter(([id]) => byId.has(id)).map(([id,name]) => button(name,() => openDetail(byId.get(id)),'btn-line btn-small')));
    box.append(title,row);
  }
  /* 급하게 찾기(urgent.js). 모두 보기와 하나를 골랐을 때의 화면. 도구에서 연다. */
  const Urgent = window.Urgent;
  const urgentTile = u => { const b = button('',() => go('/talk/find/' + u.id),'btn-line'); b.innerHTML = svg(u.icon); b.append(u.ko); return b; };
  function urgentLink(u,cls) {
    const app = phoneOS(), a = link('고덕지도에서 찾기',Urgent.href(u.cn,app,CN_CITY[city]),cls); a.setAttribute('aria-label',`고덕지도에서 ${u.ko} 찾기`);
    if (app) return appLink(a);
    a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  }
  function renderUrgent(id) {
    const box = $('talk'), top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), u = Urgent.byId(id);
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); box.tabIndex = -1;
    if (u) {
      const s = window.Talk.phrase(u.say[0],String(u.say[1])), ul = el('ul',null,'items');
      ul.append(goRow(button('',() => go(`/say/${u.say[0]}/${u.say[1]}`)),s.ko,'누르면 상대에게 보여 줄 중국어가 크게 나와요.'));
      const inside = el('ul',null,'items'); if (u.id === 'massage') inside.append(massageRow());
      box.replaceChildren(top,el('h1',u.ko),el('p',u.about,'sub'),urgentLink(u,'btn-fill btn-big btn-wide gap'),el('p',phoneOS() ? '고덕지도에서는 가게 이름이 중국어로 보여요.' : `${cities.get(city)}에서 찾아요. 가게 이름은 중국어로 보여요.`,'sub after'),el('h2','가까운 사람에게 물어보기','area'),ul,...(inside.firstChild ? [el('h2','들어가서','area'),inside] : [])); return;
    }
    const parts = Urgent.groups(city).flatMap(([name,list]) => { const tiles = el('div',null,'near-quick'); tiles.append(...list.map(urgentTile)); return [el('h2',name,'area'),tiles]; });
    const calls = el('div',null,'near-quick urgent-calls'); calls.append(...Urgent.HELP.map(([ko,no]) => link(`${ko} ${no}`,'tel:' + no,'btn-line')));
    box.replaceChildren(top,el('h1','급하게 찾기'),el('p','한국어로 고르면 고덕지도에서 중국어로 찾아 줘요.','sub'),...parts,el('h2','위급하면 전화하세요','area'),calls);
  }
  function renderAsk() {
    const box = $('ask'), top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), list = el('div',null,'asks');
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); box.tabIndex = -1; box.hidden = false;
    box.replaceChildren(top,el('h1',`${cities.get(city)}에 물어보기`),el('p','여행 전에 궁금한 것을 물으면 다녀온 사람이 답해요.','sub'),list);
    const asks = window.Asks.mount(list,{ city, cityName:c => cities.get(c), cityOf:id => { const p = find(id); return p && cityOf(p); }, find, goPlace:(p,q) => { askedFor = q; openDetail(p); }, pickPlace:pickAskPlace, openSheet:sheet, closeSheet:() => $('sheet').close(), notice });
    if (askedFor) { const q = askedFor; askedFor = ''; asks.open(q); }
  }
  // 특정 가게 이야기면 그 장소에 남긴다. 쓰던 말은 가지고 간다.
  const pickAskPlace = text => pickPlace('어느 장소인가요?',p => { if (text.trim()) window.Asks.draft(p.id,text); openDetail(p); openPlace?.asks?.compose(); });
  // any면 모든 도시와 등록한 장소에서 고르고, 없으면 그 자리에서 등록한다.
  function pickPlace(title,done,any = false) {
    const body = sheet(title), label = el('label',null,'field'), q = el('input'), list = el('div'), here1 = p => Number(cityOf(p) !== city), pool = any ? [...places,...personal,...lodgings].sort((a,b) => here1(a) - here1(b)) : [...places.filter(p => cityOf(p) === city),...hotelsIn(city)];
    q.type = 'search'; q.placeholder = '가게, 호텔, 명소 이름'; q.autocomplete = 'off'; q.setAttribute('aria-label','장소 찾기'); label.append(q);
    const show = () => {
      const typed = q.value.trim(), saved = pool.filter(p => choice(p)?.state === 'want' || inTrip(p)), hits = norm(typed) ? [...search(pool.filter(p => !p.hotel),typed),...findHotels(pool.filter(p => p.hotel),typed)].sort((a,b) => (a.rank > 1) - (b.rank > 1) || here1(a.p) - here1(b.p) || a.rank - b.rank).slice(0,30).map(r => r.p) : saved.slice(0,60), ul = el('ul',null,'items');
      ul.append(...hits.map(p => goRow(button('',() => done(p)),p.ko,[any && cityName(p),p.area,p.category].filter(Boolean).join(', '))));
      if (any && !typed && hits.length) list.replaceChildren(el('h3','가볼 곳과 일정에서','pick-head'),ul); else
      list.replaceChildren(hits.length ? ul : el('p',typed ? `${any ? '' : `${cities.get(city)}에서 `}‘${typed}’에 맞는 곳을 찾지 못했어요.` : '장소 이름을 적어 주세요.','none'));
      if (any && typed) list.append(button(`‘${typed}’ 직접 등록하기`,() => { $('sheet').close(); register(typed,done); },'btn-line btn-wide gap'));
    };
    q.oninput = show; show(); body.append(label,list); q.focus();
  }
  // 내 수첩 맨 위. 다녀온 도시의 질문 하나를 부탁한다.
  // 다녀왔다고 남긴 곳과 영수증에 넣은 곳. 이 기기에서만 보고 보내지 않는다.
  const askedMe = () => { const been = new Set([...diary().map(v => v.placeId),...readReceipts().items.flatMap(r => r.places.map(p => p.id))]); return { cities:[...new Set([...been].map(find).filter(Boolean).map(cityOf))], been, cityName:c => cities.get(c), find, openSheet:sheet, closeSheet:() => $('sheet').close(), notice }; };
  function renderAskBack() { if (window.Asks?.usable) window.Asks.askBack($('note-ask'),askedMe()); }
  function renderAnswer() {
    const box = $('answer'), top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), list = el('div',null,'gap'); back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); box.tabIndex = -1;
    box.replaceChildren(top,el('h1','내가 다녀온 곳 질문'),el('p','다녀온 곳과 그 도시에 남은 질문이에요. 어디를 다녀왔는지는 보내지 않아요.','sub'),list); window.Asks.waiting(list,askedMe());
  }
  const link = (text,href,cls) => { const a = el('a',text,cls); a.href = href; return a; };
  const stack = (...nodes) => { const n = el('div',null,'stack'); n.append(...nodes); return n; };
  // 다른 앱 안에서 열렸을 때 평소 쓰는 브라우저로 옮긴다. 보던 장소나 도시를 그대로 연다.
  function outside(p,title,text,stay) {
    Hello.see('browser');
    const at = p && byId.has(p.id) ? p : here.name === 'place' && byId.get(here.path.split('/')[2]), url = new URL(location.href);
    url.search = ''; url.hash = at ? '/place/' + at.id : '/find/' + city;
    const body = sheet(title), open = Hello.outside(url.href,Hello.app,phoneOS());
    body.append(el('p',text));
    if (!open) body.append(el('p','화면 위쪽이나 아래쪽의 ··· 메뉴에서 ‘외부 브라우저에서 열기’를 누르세요. 메뉴가 없으면 주소를 복사해 사파리에 붙여 넣으세요.','after'));
    body.append(stack(open ? link('브라우저에서 열기',open,'btn-fill btn-big') : button('주소 복사',() => copy(url.href),'btn-fill btn-big'),stay));
  }
  // 고덕지도 링크를 처음 누를 때만 묻는다. 물었으면 true.
  function askFirst(a) {
    const inside = Hello.app && Hello.fresh('browser');
    if (!inside && (Hello.app || !Hello.fresh('map'))) return false;
    const same = (text,cls) => { const b = link(text,a.href,cls); if (a.target) b.target = a.target; return appLink(b); };
    if (inside) { outside(null,'브라우저에서 열어 주세요','브라우저에서 열면 고덕지도로 바로 이어져요. 여기서는 고덕지도가 열리지 않을 수 있어요.',same('여기서 그대로 열기','btn-line btn-big')); return true; }
    Hello.see('map');
    const store = link('아직 없어요, 설치하기',Hello.STORES[phoneOS()],'btn-line btn-big'); store.target = '_blank'; store.rel = 'noopener noreferrer';
    sheet('고덕지도 앱이 있나요?').append(el('p','길찾기는 고덕지도 앱에서 열려요. 다음부터는 묻지 않고 바로 열어요.'),stack(same('있어요, 열기','btn-fill btn-big'),store));
    return true;
  }
  // 처음 담은 순간에만 오래 두고 쓰는 법을 알린다. 알렸으면 true.
  function keptFirst(p) {
    const os = phoneOS(), later = button('나중에',() => $('sheet').close(),'btn-line btn-big');
    if (!os || matchMedia('(display-mode: standalone)').matches || navigator.standalone) return false;
    if (Hello.app) {
      if (!Hello.fresh('browser')) return false;
      outside(p,'가볼 곳에 담았어요','지금 담은 곳은 이 앱 안에만 남아요. 평소 쓰는 브라우저에서 열고 담으면 계속 볼 수 있어요.',later); return true;
    }
    if (!Hello.fresh('home')) return false;
    Hello.see('home');
    const body = sheet('가볼 곳에 담았어요');
    const how = () => {
      const steps = el('ol',null,'steps'), ok = button('알겠어요',() => $('sheet').close(),'btn-fill btn-big');
      steps.append(...(os === 'ios' ? ['사파리의 공유 버튼을 누르세요. 안 보이면 ··· 메뉴 안에 있어요.','‘홈 화면에 추가’를 누르세요.','홈 화면의 고답이를 열고 이곳을 다시 담으세요. 아이폰은 사파리와 따로 저장해요.'] : ['브라우저의 메뉴(⋮)를 누르세요.','‘홈 화면에 추가’나 ‘앱 설치’를 누르세요.','홈 화면의 고답이를 열면 담은 곳이 그대로 있어요.']).map(t => el('li',t)));
      $('sheet-title').textContent = '홈 화면에 추가하는 법'; body.replaceChildren(steps,stack(ok)); ok.focus();
    };
    body.append(el('p','떠나기 전에 홈 화면에 추가해 두세요. 인터넷이 끊겨도 담은 곳을 볼 수 있어요.'),stack(button('추가하는 법',how,'btn-fill btn-big'),later));
    return true;
  }

  /* 화면 이동. 주소가 바뀌면 화면이 바뀌고, 뒤로 가기는 전 화면과 스크롤을 되살린다. */
  const TITLES = { find:'찾기', near:'지금 여기', trip:'일정', walk:'일정 따라가기', tools:'도구', notes:'내 수첩', settings:'설정', course:'추천 코스', eat:'뭐 먹지?', first:'첫날 준비', way:'길찾기', talk:'자주 쓰는 말', ask:'물어보기', say:'중국어로 보여주기', place:'장소', show:'중국어로 보여주기', desk:'제보 확인', spend:'쓴 돈', receipt:'여행 영수증', diary:'여행 기록', story:'여행 기록', answer:'내가 다녀온 곳 질문', meet:'일행 합류 카드' };
  const scrolls = new Map();
  let seq = Date.now(), here = { k:null, path:'', name:'' }, base = 'find', basePath = '/find', openPlace = null;
  history.scrollRestoration = 'manual';
  function go(path, replace = false) {
    const s = history.state || {}, url = '#' + path;
    if (replace) history.replaceState({ k:s.sheet ? ++seq : s.k, d:s.d || 0 },'',url);
    else if (s.sheet) history.replaceState({ k:++seq, d:s.d },'',url); // 모달 자리를 새 화면으로 바꾼다.
    else history.pushState({ k:++seq, d:(s.d || 0) + 1 },'',url);
    route();
  }
  const goBack = () => { if (history.state?.d > 0) history.back(); else go(basePath,true); };
  const openDetail = p => p.hub ? openWay(p) : go('/place/' + p.id, wide.matches && here.name === 'place');
  const closeDetail = goBack;
  function route() {
    stopStory();
    const raw = location.hash;
    if (raw.startsWith(marker)) { history.replaceState({ k:++seq, d:history.state?.d || 0 },'','#/trip'); try { switchCity(cityOf(parse(raw))); } catch { /* 가져오기 창에서 알린다. */ } route(); receive(raw); return; }
    let s = history.state;
    const open = [...document.querySelectorAll('dialog[open]')];
    if (!s?.k || (s.sheet && !open.length)) { s = { k:s?.k || ++seq, d:s?.d || 0 }; history.replaceState(s,''); }
    if (!s.sheet) open.forEach(d => d.close());
    const path = raw.slice(1) || '/find', first = here.k === null;
    if (s.k === here.k && path === here.path) return;
    const [,name,a,b] = path.split('/'), was = here, wasBase = base;
    let place;
    if (name === 'place' || name === 'show') { place = find(a) || (name === 'show' && (spot(a) || [...cities.keys()].map(stayOf).find(s => s?.id === a))); if (!place) return missing(s,path); }
    else if (name === 'meet') {
      const c = Meetup.parse(path); place = c && find(c.id); if (!place) return missing(s,path);
      if (!c.time) { go('/place/' + place.id,true); notice('약속을 읽을 수 없어요. 보낸 사람에게 링크를 다시 받아 주세요.'); return; }
      if (first && cityOf(place) !== city) visitCity(cityOf(place)); renderMeet(place,c,path);
    }
    else if (name === 'course') { if (!courseAt(a,b)) return go('/find',true); }
    else if (name === 'find' && a === 'list') return go('/find',true); // 2026-12-30에 잠깐 쓴 주소
    else if (name === 'find' && cities.has(a)) { Hello.see('start'); visitCity(a); return go('/find',true); }
    else if (name === 'first' && cities.has(a)) { Hello.see('start'); visitCity(a); return go('/first',true); }
    else if (name === 'ask') { if (!window.Asks?.usable) return go('/find',true); if (!cities.has(a)) return go('/ask/' + city,true); Hello.see('start'); if (a !== city) visitCity(a); }
    else if (!['find','near','trip','walk','tools','notes','settings','way','talk','eat','first','spend','receipt','diary'].includes(name) && !(name === 'story' && storyAt(a,b)) && !(name === 'answer' && window.Asks?.usable) && !(name === 'say' && sayOf(a,b)) && !(name === 'desk' && window.Reports?.usable)) return go(name === 'story' ? '/diary' : '/find',true);
    if (name === 'walk' && !current().ids.some(find)) return go('/trip',true);
    if (path === '/talk/massage/show' && !Massage.any(rub)) return go('/talk/massage',true);
    if (was.k !== null) scrolls.set(was.k,scrollY);
    here = { k:s.k, path, name };
    if (['find','near','trip','tools','notes'].includes(name)) { base = name; basePath = path; Hello.see('start'); }
    else if (name === 'eat' || name === 'first') { base = 'near'; basePath = '/' + name; Hello.see('start'); }
    else if (name === 'settings' || name === 'desk' || name === 'spend' || name === 'receipt' || name === 'diary' || name === 'answer') { base = 'tools'; basePath = '/tools'; }
    else if (name === 'walk') { base = 'trip'; basePath = tripPath(); }
    // 거리를 보고 고른 장소는 상세에서도 같은 기준으로 길을 연다.
    if (name === 'place' && ['near','eat','first'].includes(was.name)) history.replaceState({ ...s, near:true },'');
    if (name !== 'trip' && name !== 'place') editing = false;
    if (name === 'find') { showCourses = a === 'courses'; asking = false; renderFind(); }
    if (['near','eat','first'].includes(name)) paintNear();
    if (name === 'trip') { enterDay(); renderTrip(); }
    if (name === 'walk') renderWalk();
    if (name === 'way') renderWay();
    if (name === 'talk') renderTalk(a);
    if (name === 'ask') renderAsk();
    if (name === 'spend') renderSpend(a);
    if (name === 'receipt') renderReceipt(a);
    if (name === 'diary') renderDiary();
    if (name === 'story') renderStory(storyAt(a,b));
    if (name === 'answer') renderAnswer();
    if (name === 'say') renderSay(a,b);
    if (name === 'tools') renderTools();
    if (name === 'notes') renderNotes(a);
    if (name === 'settings') window.OwnerGuide.mount($('backup-mount'),{ mode:'backup', resolvePlace:id => byId.get(id) });
    if (name === 'desk') window.Reports.desk($('desk'),{ find:id => byId.get(id), cityName, goPlace:p => go('/place/' + p.id), notice });
    if (name === 'course') renderCourse(courseAt(a,b));
    if (name === 'place') {
      if (base === 'find' && !was.path && cityOf(place) !== city) visitCity(cityOf(place));
      if (first && Hello.fresh('start')) landed = a;
      if (openPlace?.id !== a) renderDetail(place); else openPlace.paint(); // 그사이 기준이 바뀌었을 수 있다.
      if (askedFor) { const q = askedFor; askedFor = ''; openPlace.asks?.open(q); }
    }
    if (name === 'show') renderShow(place,detailOf(place)?.menu[b]);
    paintFrame(name);
    document.title = `${place ? place.ko : path === '/talk/reply' ? '택시 답장' : path.startsWith('/talk/find') ? '급하게 찾기' : path.startsWith('/talk/massage') ? '마사지 받을 때' : path.startsWith('/talk/photo') ? '사진 부탁하기' : name === 'ask' ? `${cities.get(city)}에 물어보기` : TITLES[name]} · 고답이`;
    const root = basePath.split('/')[1], side = [name,was.name].every(n => n === 'place' || n === root) && wasBase === base;
    if (!(wide.matches && side)) window.scrollTo(0,scrolls.get(s.k) ?? 0);
    if (was.k === null) return;
    // 돌아왔으면 눌렀던 줄로, 새 화면이면 그 제목으로 초점을 옮긴다.
    const row = was.name === 'place' && name === root && [...$(base).querySelectorAll('button[data-id]:not(.num)')].find(n => n.offsetParent && n.dataset.id === was.path.split('/')[2]);
    const target = row || (name === 'place' ? $('detail') : ['show','say','meet','story'].includes(name) ? $('show') : ['talk','ask','spend','receipt','diary','answer'].includes(name) ? $(name) : name === 'course' ? $('course') : name === 'way' ? $('way') : name === 'walk' ? $('walk').querySelector('h1') : name === was.name ? null : $('main'));
    target?.focus({ preventScroll:true });
  }
  function paintFrame(name) {
    const side = name === 'place';
    document.body.dataset.view = name; document.body.dataset.base = base;
    for (const id of ['find','near','trip','tools','notes']) $(id).hidden = !(id === name || ((side || name === 'eat' || name === 'first') && id === base));
    for (const id of ['settings','course','walk','way','talk','ask','desk','spend','receipt','diary','answer']) if ($(id)) $(id).hidden = id !== name;
    $('detail').hidden = !side; const card = ['show','say','meet','story'].includes(name); $('show').setAttribute('aria-label',['meet','story'].includes(name) ? TITLES[name] : TITLES.show); $('show').hidden = !card; $('main').hidden = card;
    document.querySelector('.mast').hidden = card;
    $('main').classList.toggle('with-detail',side);
    const tab = base === 'notes' || ['eat','first'].includes(basePath.slice(1)) ? 'tools' : base;
    document.querySelectorAll('.menu [data-view]').forEach(b => { if (b.dataset.view === tab) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
    markRows();
  }
  function markRows() { for (const n of document.querySelectorAll('.place')) n.toggleAttribute('data-open',here.name === 'place' && n.dataset.id === here.path.split('/')[2]); }
  function missing(s,path) {
    if (here.k !== null) scrolls.set(here.k,scrollY);
    here = { k:s.k, path, name:'place' }; openPlace = null;
    const box = el('div',null,'empty'), acts = el('div',null,'actions'); acts.append(button('찾기로 가기',() => go('/find',true),'btn-fill'));
    box.append(el('strong','이 기기에 없는 장소예요'),el('p','직접 등록한 장소는 등록한 기기에서만 볼 수 있어요.'),acts);
    $('detail').replaceChildren(box); paintFrame('place'); window.scrollTo(0,0);
  }
  window.addEventListener('popstate',route);
  // 모달을 열면 기록을 한 칸 쌓아 휴대폰의 뒤로 가기로 닫히게 한다.
  const watch = new MutationObserver(() => {
    const open = document.querySelector('dialog[open]'), s = history.state || {};
    if (open && !s.sheet) history.pushState({ k:s.k, d:(s.d || 0) + 1, sheet:true },'');
    else if (!open && s.sheet) history.back();
  });
  for (const d of document.querySelectorAll('dialog')) watch.observe(d,{ attributes:true, attributeFilter:['open'] });
  document.querySelectorAll('.menu [data-view]').forEach(b => b.onclick = () => { if (b.dataset.view === 'find' && here.path === '/find') return $('home').click(); if (here.name === b.dataset.view) window.scrollTo(0,0); if (here.path !== '/' + b.dataset.view) go('/' + b.dataset.view); });
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = goBack);
  $('settings-open').onclick = () => go('/settings');
  $('home').onclick = () => { $('query').value = typedBefore = ''; filter = '전체'; if (here.path === '/find') renderFind(); else go('/find'); window.scrollTo(0,0); };

  /* 찾기 */
  // 주소가 /find면 장소 목록, /find/courses면 코스다.
  let showCourses = false;
  // 대련과 다롄처럼 같은 곳을 달리 적는 말은 한쪽으로 맞춰 비교한다.
  const norm = value => String(value || '').normalize('NFKC').toLocaleLowerCase().replace(/[\s·.,'’-]+/g,'').replace(/대련/g,'다롄').replace(/연태/g,'옌타이').replace(/위해/g,'웨이하이').replace(/여순/g,'뤼순').replace(/인터콘티넨탈/g,'인터컨티넨탈').replace(/매리어트/g,'메리어트').replace(/셰라톤/g,'쉐라톤').replace(/풀먼/g,'풀만').replace(/페닌술라/g,'페닌슐라').replace(/푸둥/g,'푸동');
  const withWord = s => { const c = s.charCodeAt(s.length - 1) - 0xAC00; return `‘${s}’${c >= 0 && c < 11172 && c % 28 ? '과' : '와'}`; };
  // 화면 이름과 다른 이름으로 찾았으면 어떤 이름이 맞았는지 알려 준다.
  function match(p,q,menus) {
    if (norm(p.ko).includes(q)) return { rank:norm(p.ko).startsWith(q) ? 0 : 1, why:'' };
    const alias = [...(p.aliases || []),p.say].filter(v => v && norm(v).includes(q)).sort((x,y) => x.length - y.length)[0];
    if (alias) return { rank:1, why:`다른 이름 ${withWord(alias)} 일치` };
    if ([p.area,p.areaWord,p.category,cityName(p),...cityWords[cityOf(p)]].some(v => norm(v).includes(q))) return { rank:2, why:'' };
    if (norm(p.cn).includes(q)) return { rank:1, why:'중국어 이름과 일치' };
    const more = menus && q.length > 1 && !p.hotel && detailOf(p), hits = more ? window.Food.dishesOf(more.menu,{ word:q }) : [];
    if (hits.length) return { rank:more.usual ? 3 : 2, why:`${more.usual ? '보통 파는 메뉴' : '메뉴'}: ${dishNames(hits)}` };
    return norm(p.address).includes(q) ? { rank:3, why:'중국어 주소와 일치' } : null;
  }
  const dishNames = hits => [...new Set(hits.map(h => h.dish.ko))].slice(0,3).join(', ');
  // ‘다롄 동방수성’처럼 띄어 쓴 말이 통째로 맞지 않으면 단어가 모두 맞는 곳을 찾는다. 이름에 맞은 단어가 있으면 앞에 둔다.
  function matchWords(p,q,words,menus) {
    const whole = match(p,q,menus); if (whole || words.length < 2) return whole;
    const hits = words.map(w => match(p,w,menus)); if (!hits.every(Boolean)) return null;
    return { rank:hits.some(h => h.rank < 2) ? 2 : 3, why:hits.find(h => h.why)?.why || '' };
  }
  const search = (pool,typed,menus) => { const q = norm(typed), words = typed.trim().split(/\s+/).map(norm).filter(Boolean); return pool.map(p => ({ p, ...matchWords(p,q,words,menus) })).filter(r => r.rank !== undefined); };
  // 우캉루와 무캉로, 찌모루와 지모로처럼 한글로 옮긴 소리만 다른 이름. 맞는 곳이 하나도 없을 때만 쓴다.
  const SOFT = { 1:0, 4:3, 8:7, 10:9, 13:12 }, VOWEL = { 1:5, 2:0, 3:5, 6:4, 7:5, 12:8, 13:8, 17:8 };
  const fold = v => norm(v).replace(/[가-힣]/g,ch => { const c = ch.charCodeAt(0) - 0xAC00, i = Math.floor(c / 588), m = Math.floor(c % 588 / 28); return String.fromCharCode(0xAC00 + (SOFT[i] ?? i) * 588 + (VOWEL[m] ?? m) * 28 + c % 28); });
  const similar = (pool,typed) => { const q = fold(typed); return q.length < 3 ? [] : pool.filter(p => [p.ko,p.say,...(p.aliases || [])].some(v => v && fold(v).includes(q))).map(p => ({ p, rank:1, why:'비슷한 이름' })); };
  // 숙소는 수가 많아 이름과 주소로만 찾는다. ‘와이탄 호텔’, ‘왕푸징 힐튼’처럼 띄어 쓰면 동네와 이름을 함께 본다.
  const LODGING = /^(호텔|숙소|숙박)$/;
  function matchHotel(p,q,words) {
    const m = match(p,q); if (m && m.rank !== 2) return m;
    if (words.length < 2 && !LODGING.test(q)) return null;
    return words.every(w => LODGING.test(w) || w.length > 1 && match(p,w)) ? { rank:2, why:'' } : null;
  }
  const findHotels = (pool,typed) => { const q = norm(typed), words = typed.trim().split(/\s+/).map(norm); return pool.map(p => ({ p, ...matchHotel(p,q,words) })).filter(r => r.rank !== undefined); };
  const AGAIN = { yes:'또 갈래요', no:'한 번이면 충분해요' };
  function status(p) {
    const mine = visitsOf(p).sort(newest), n = mine.length;
    return [n && `${n}번 다녀왔어요`,n && AGAIN[answers[mine[0].id]],choice(p)?.state === 'skip' && '안 갈 곳'].filter(Boolean).join(', ');
  }
  function keepButton(p) {
    const on = choice(p)?.state === 'want', b = button('',() => toggleWant(p),'btn-icon keep');
    b.innerHTML = svg('<path d="M6 3.5h12V21l-6-4.5L6 21z"/>'); b.setAttribute('aria-pressed',String(on)); b.setAttribute('aria-label',`${p.ko} 가볼 곳`); b.dataset.keep = p.id; return b;
  }
  const where = p => [`${cityName(p)} ${p.hotel && !p.area.endsWith('근처') ? '' : p.area || ''}`.trim(),p.category].filter(Boolean).join(', ');
  const scoreOf = p => window.Ratings?.usable ? window.Ratings.label(p.id) : '', saidOf = p => [scoreOf(p),window.Asks?.usable && window.Asks.label(p.id)].filter(Boolean).join(', ');
  function item(p,{ line, note, end }) {
    const li = el('li',null,'item'), row = button('',() => openDetail(p),'place'), text = el('span',null,'names');
    row.dataset.id = p.id; text.append(el('strong',p.ko)); if (line) text.append(rich('span',line,'sub line')); if (note) text.append(el('span',note,'note-line')); const stars = saidOf(p); if (stars) text.append(el('span',stars,'sub'));
    row.append(catIcon(p),text); li.append(row); if (end) li.append(end); return li;
  }
  function renderFilters(scope,beds,ports) {
    const q = $('query').value.trim();
    const mine = courses.filter(c => cityOf(c) === city && valid(c,city)).length;
    const names = [...new Set(['전체','명소','식당','산책','숙소',filter,...scope.map(p => p.category).filter(Boolean)])];
    const box = $('filters'), focused = box.contains(document.activeElement), left = box.scrollLeft;
    const make = (name,on,fn,n) => { const b = button(name,fn); b.setAttribute('aria-pressed',String(on)); b.append(el('span',String(n))); return b; };
    const pills = names.map(name => make(name,!showCourses && name === filter,() => { filter = name; if (showCourses) go('/find',true); else renderFind(); },name === '전체' ? scope.length + (q ? beds.length + ports : 0) : scope.filter(p => p.category === name).length + (name === '숙소' ? beds.length : 0)));
    if (!q && mine) pills.splice(1,0,make('코스',showCourses,() => go('/find/courses',true),mine)); // 휴대폰에서 화면 밖에 숨지 않게 앞에 둔다.
    box.replaceChildren(...pills);
    box.scrollLeft = left;
    if (focused) box.querySelector('[aria-pressed=true]')?.focus();
  }
  // 동네가 많은 도시만 동네 고르기를 보인다. 전체 지도는 장소 대신 동네마다 핀 하나로 줄인다.
  const areaOf = p => p.area || '동네를 적지 않은 곳';
  function byArea(rows) { const m = new Map(); for (const { p } of rows) m.set(areaOf(p),[...(m.get(areaOf(p)) || []),p]); return m; }
  function pickArea(name) { area = name; renderFind(); }
  $('area').onchange = e => pickArea(e.target.value);
  function areaPins(areas) {
    const mid = ns => [...ns].sort((a,b) => a - b)[ns.length >> 1], out = [];
    for (const [name,ps] of areas) { const at = ps.filter(coords); if (at.length) out.push({ n:ps.length, place:{ id:name, ko:name, lon:mid(at.map(p => p.lon)), lat:mid(at.map(p => p.lat)) } }); }
    return out;
  }
  // ‘완다광장 맛집’은 ‘완다광장 식당’으로 찾는다.
  const plain = typed => typed.replace(/맛집|밥집|음식점|먹을\s*(곳|데)/g,' 식당 ').replace(/\s추천\s*$/,'').replace(/\s+/g,' ').trim();
  let awayFor = ''; // 다른 도시의 결과까지 펼친 검색어
  // 이름이나 별명이 검색어와 똑같은 곳이 하나면 그곳으로 본다. 음식 이름처럼 여러 가게가 걸리는 말은 고르게 둔다.
  const calls = (p,q) => [...(p.aliases || []),p.say].filter(Boolean).find(v => norm(v) === q);
  function clearHit(rows,q) {
    const real = rows.filter(r => !r.p.hub), mine = real.filter(r => cityOf(r.p) === city), pool = mine.length ? mine : real, only = rs => rs.length === 1 ? rs[0] : null, named = only(pool.filter(r => norm(r.p.ko) === q));
    if (named || pool.some(r => /메뉴: /.test(r.why))) return named;
    if (pool.filter(r => /점$/.test(r.p.ko) && norm(r.p.ko).startsWith(q)).length > 1) return null; // 지점이 여럿인 체인
    return only(pool.filter(r => calls(r.p,q))) || only(pool.filter(r => r.rank < 2)) || null;
  }
  const also = name => { const c = name.charCodeAt(name.length - 1) - 0xAC00; return c >= 0 && c < 11172 ? `${name}${c % 28 ? '이라고도' : '라고도'} 불러요` : `다른 이름은 ${name}`; };
  function hitCard({ p, why },q) {
    const card = el('div',null,'hit'), ul = el('ul',null,'items'), nick = norm(p.ko) !== q && calls(p,q), port = gate(p), cls = 'btn-fill btn-big btn-wide';
    const road = port ? amap(port,'배 타는 곳 길찾기',cls) : coords(p) ? amap(p,'길찾기',cls) : p.cn ? amapFind(p,'고덕지도에서 찾기',cls) : null;
    ul.append(item(p,{ line:where(p) + (isMine(p) ? '. 내가 등록한 장소' : ''), note:[nick ? also(nick) : why,status(p)].filter(Boolean).join('. '), end:keepButton(p) })); card.append(ul);
    if (road) { road.setAttribute('aria-label',`${p.ko} ${road.textContent}`); card.append(road); if (p.inside) card.append(el('p',`${insideText(p)}. 길찾기를 누르면 건물까지 가요.`,'sub after')); else if (p.by) card.append(el('p',`${byText(p)}. ${NEARLY}`,'sub after')); }
    return card;
  }
  // 찾는 곳이 목록에 없을 때 이어 갈 길.
  function otherWays(typed) {
    const ul = el('ul',null,'items'), app = phoneOS(), a = link('',app ? window.Near.appFind(app,typed,findArea(city)) : Urgent.href(typed,app,CN_CITY[city])); if (app) appLink(a); else { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    ul.append(goRow(a,'고덕지도에서 찾기','한국어로 안 나오면 영어나 중국어 이름으로 찾아 보세요'));
    if (window.Asks?.usable) ul.append(goRow(button('',() => go('/ask/' + city)),`${cities.get(city)}에 물어보기`));
    ul.append(goRow(button('',() => register(typed)),'직접 등록하기',`‘${typed}’의 이름과 주소를 적어 둬요`)); return ul;
  }
  function renderFind() {
    const typed = $('query').value.trim(), asked = plain(typed) || typed, q = norm(asked), all = [...places,...personal];
    if (q) showCourses = false;
    const home = !q && !showCourses;
    const away = r => Number(cityOf(r.p) !== city), beds = q ? findHotels(LODGING.test(q) ? hotelsIn(city) : lodgings,asked).sort((a,b) => away(a) - away(b)) : hotelsIn(city).map(p => ({ p }));
    // 이름이 맞은 곳을 먼저, 그 안에서는 고른 도시를 먼저 보여 준다. 숙소는 같은 순위의 장소 뒤에 둔다. 검색하지 않을 때는 ‘숙소’를 골라야 나온다.
    let spots = q ? search(all,asked,true) : all.filter(p => cityOf(p) === city).map(p => ({ p }));
    // 역과 공항은 검색할 때만 나온다. 누르면 길찾기 화면이 열린다.
    const ports = q && !LODGING.test(q) ? search(hubs.filter(h => !sameAsPlace(h)),asked) : [], named = r => r.rank < 2;
    if (q && !spots.length && !beds.length && !ports.length && !Urgent.asked(typed)) spots = similar(all,asked).sort((a,b) => away(a) - away(b));
    const found = q ? LODGING.test(q) ? [...beds,...spots] : [...ports.filter(named),...spots,...beds,...ports.filter(r => !named(r))].sort((a,b) => (a.rank > 1) - (b.rank > 1) || away(a) - away(b) || a.rank - b.rank) : filter === '숙소' ? [...spots.filter(r => r.p.category === '숙소'),...beds] : spots;
    // 고른 분류에 맞는 결과가 없으면 막다른 화면 대신 전체를 보여 준다.
    if (q && found.length && !found.some(r => r.p.category === filter)) filter = '전체';
    // 다른 도시를 접어 두면 분류의 개수도 지금 도시만 센다.
    const mineOnly = q && awayFor !== typed && found.some(r => !away(r)) && found.filter(away).length > 5, tally = rs => (mineOnly ? rs.filter(r => !away(r)) : rs).map(r => r.p);
    renderFilters(tally(spots),tally(beds),tally(ports).length);
    let rows = found.filter(r => filter === '전체' || r.p.category === filter);
    const areas = byArea(rows), around = !q && !showCourses && byDistance ? originOf() : null, split = !q && !showCourses && !around && byArea(found).size > 8;
    if (!split || area && !byArea(found).has(area)) area = '';
    $('area-row').hidden = !split; $('find-tools').hidden = Boolean(q) || showCourses;
    renderExamples(home); renderAskNews(home);
    renderOrder(around);
    if (split) {
      const option = (value,text) => { const o = el('option',text); o.value = value; return o; };
      $('area').replaceChildren(option('',`모든 동네 ${rows.length}`),...[...byArea(found).keys()].filter(a => a === area || areas.has(a)).map(a => option(a,`${a} ${areas.get(a)?.length || 0}`))); $('area').value = area;
      if (area) rows = rows.filter(r => areaOf(r.p) === area);
    }
    // 지금 도시를 먼저 보여 주고 다른 도시는 접어 둔다. 이름이 똑같은 곳은 다른 도시여도 맨 앞에 둔다.
    const same = q ? rows.filter(r => away(r) && norm(r.p.ko) === q) : [], near = q ? rows.filter(r => !away(r)) : [], others = q ? rows.filter(r => away(r) && !same.includes(r)) : [];
    const folded = near.length && others.length > 5 && awayFor !== typed; if (q) rows = [...same,...near,...folded ? [] : others];
    $('query-clear').hidden = !$('query').value;
    $('find-title').textContent = q ? `‘${typed}’ 검색 결과 ${rows.length}` : `${cities.get(city)} ${showCourses ? '추천 코스' : '장소'}`;
    $('find-title').className = q ? '' : 'visually-hidden';
    $('live').textContent = q ? `검색 결과 ${rows.length}곳` : '';
    $('courses').hidden = !showCourses; $('browse').hidden = showCourses;
    if (showCourses) renderCourses();
    const box = $('places'), held = box.contains(document.activeElement) && (document.activeElement.dataset.keep ? ['keep',document.activeElement.dataset.keep] : ['id',document.activeElement.dataset.id]); box.replaceChildren();
    // 화장실이나 약국은 장소 자료에 없으므로 고덕지도 검색과 물어보는 말을 보여 준다.
    const say = q ? Urgent.asked(typed) : null;
    if (say) {
      const card = el('div',null,'urgent-hit'), ul = el('ul',null,'items'), [group,i] = say.say;
      card.append(el('strong',`근처에서 ${say.ko} 찾기`),el('p','고덕지도에서 중국어로 찾아 줘요.','sub'),urgentLink(say,'btn-fill btn-big btn-wide'));
      ul.append(goRow(button('',() => go(`/say/${group}/${i}`)),window.Talk.phrase(group,String(i)).ko,'누르면 상대에게 보여 줄 중국어가 크게 나와요.')); if (say.id === 'massage') ul.append(massageRow()); box.append(card,ul); if (!rows.length) $('find-title').textContent = `‘${typed}’ 찾기`;
    }
    if (q) {
      const listOf = rs => { const ul = el('ul',null,'items'); ul.append(...rs.map(({ p, why }) => item(p,{ line:where(p) + (isMine(p) && !p.hub ? '. 내가 등록한 장소' : ''), note:[why,p.hub && '누르면 길찾기가 열려요',status(p)].filter(Boolean).join('. '), end:p.hub ? null : keepButton(p) }))); return ul; };
      // 어느 곳인지 분명하면 맨 위에 크게 두고 바로 길찾기를 누르게 한다.
      const first = [...same,...near.length ? near : others], sure = clearHit(first,q);
      if (sure) box.append(hitCard(sure,q)); const rest = first.filter(r => r !== sure); if (rest.length) { if (sure) { const h = el('h2','다른 결과','area'); h.append(el('span',String(rest.length))); box.append(h); } box.append(listOf(rest)); }
      if (near.length && others.length) {
        if (folded) box.append(button(`다른 도시 ${others.length}곳 보기`,() => { awayFor = typed; renderFind(); box.querySelector('.away + .items .place')?.focus({ preventScroll:true }); },'btn-line btn-wide gap'));
        else { const h = el('h2','다른 도시','area away'); h.append(el('span',String(others.length))); box.append(h,listOf(others)); }
      }
      if (rows.length) box.append(el('h2','찾는 곳이 아닌가요?','area'),otherWays(typed));
    } else if (around) paintAround(box,rows.map(r => r.p),around);
    else {
      // 걸어 다니기 좋게 동네로 묶는다. 순서는 자료에 나온 순서다.
      for (const [name,ps] of byArea(rows)) {
        const h = el('h2',name,'area'); h.append(el('span',String(ps.length)));
        const ul = el('ul',null,'items'); ul.append(...ps.map(p => item(p,{ line:firstLine(p) || (isMine(p) ? '내가 등록한 장소' : p.aliases?.find(a => /^[A-Z][\w .,&'-]+$/.test(a)) || ''), note:status(p), end:keepButton(p) }))); box.append(h,ul);
      }
    }
    if (!rows.length && say) box.append(button('검색어 지우기',clearQuery,'btn-line btn-big btn-wide gap'));
    else if (!rows.length) {
      const empty = el('div',null,'empty'), acts = el('div',null,'actions'), other = found.length || !q;
      empty.append(el('strong',other ? `${filter} 분류에 맞는 장소가 없어요` : `‘${typed}’에 맞는 곳을 찾지 못했어요`),el('p',other ? '다른 분류를 고르거나 전체를 보세요.' : '다른 이름으로 다시 찾거나 아래에서 이어 가세요.'));
      if (other) acts.append(button('전체 보기',() => { filter = '전체'; area = ''; renderFind(); $('filters').querySelector('[aria-pressed=true]').focus(); },'btn-fill'));
      if (q) acts.append(button('검색어 지우기',clearQuery,'btn-line'));
      empty.append(acts); box.append(empty); if (!other) box.append(otherWays(typed));
    }
    if (held?.[1]) box.querySelector(`[data-${held[0]}="${CSS.escape(held[1])}"]`)?.focus({ preventScroll:true });
    const one = new Set(rows.map(r => cityOf(r.p))).size === 1;
    if (around) { const close = byKm(rows.map(r => r.p),around).filter(r => r.km <= 20).slice(0,20).map(r => pinOf(r.p)); window.WalkMap.render($('map'),[{ place:{ ...around, id:'origin', category:'' }, n:'' },...[...new Set(close)].map(place => ({ place, n:'' }))],{ onPick:p => p.id !== 'origin' && openDetail(p), dots:true }); }
    else if (split && !area) window.WalkMap.render($('map'),areaPins(byArea(rows)),{ onPick:p => pickArea(p.id), near:8 });
    else window.WalkMap.render($('map'),one && !showCourses ? [...new Set(rows.map(({ p }) => pinOf(p)))].map(place => ({ place, n:'' })) : [],{ onPick:openDetail, dots:true });
    // 지도에 나오지 않는 곳을 알린다. 건물 안의 가게는 건물 핀 하나로 줄인다.
    const blind = rows.filter(r => !coords(r.p)).length, shops = rows.filter(r => r.p.inside).length, tell = !q && !home && !showCourses && rows.length && (area || mapOn);
    $('map-note').textContent = !tell ? '' : around ? $('map').hidden ? '가까운 곳이 없어 지도는 뺐어요.' : '파란 점이 기준이에요. 가까운 20곳까지만 보여 줘요.' : $('map').hidden ? [shops && `가게 ${shops}곳이 한 건물 안에 있어요.`,blind && `${blind}곳은 지도 위치를 몰라요.`,'그래서 지도는 뺐어요.'].filter(Boolean).slice(shops || blind ? 0 : 3).join(' ') : [shops && area && `건물 안의 가게 ${shops}곳은 건물 핀 하나로 보여 줘요.`,blind && `지도 위치를 모르는 ${blind}곳은 지도에 없어요.`].filter(Boolean).join(' ');
    $('map-note').hidden = !$('map-note').textContent;
    $('map-toggle').hidden = $('map').hidden; $('map-toggle').textContent = mapOn ? '목록' : '지도'; $('map-toggle').setAttribute('aria-pressed',String(mapOn));
    $('browse').classList.toggle('map-on',mapOn && !$('map').hidden);
    markRows();
  }
  $('map-toggle').onclick = () => { mapOn = !mapOn; renderFind(); };
  function clearQuery() { $('query').value = typedBefore = ''; filter = '전체'; renderFind(); $('query').focus(); }
  for (const [type,on] of [['pointerover',true],['pointerout',false]]) $('places').addEventListener(type,e => {
    const id = e.target.closest?.('.place')?.dataset.id;
    if (id) for (const pin of $('map').querySelectorAll('.num')) if (pin.dataset.id === id) pin.classList.toggle('is-on',on);
  });
  let typedBefore = '';
  $('query').onfocus = () => { if (!asking && base === 'find') { asking = true; renderExamples(!$('query').value.trim() && !showCourses); } };
  $('query').oninput = () => {
    // 숙소를 보다가 새로 검색하면 숙소만이 아니라 모든 곳에서 찾는다.
    if (!typedBefore && filter === '숙소') filter = '전체';
    typedBefore = $('query').value.trim();
    if (base !== 'find' || !['find','place'].includes(here.name) || here.path === '/find/courses') { go('/find'); $('query').focus(); } else renderFind(); };
  $('query-clear').onclick = clearQuery;

  // 누르면 다른 곳이 열리는 줄. 링크나 버튼을 받아 이름과 설명, 화살표를 채운다.
  function goRow(node,text,sub) {
    const li = el('li',null,'item'), names = el('span',null,'names'), end = el('span',null,'end'); node.className = 'place go-row';
    names.append(el('strong',text)); if (sub) names.append(el('span',sub,'sub')); end.innerHTML = svg('<path d="m9 5 7 7-7 7"/>'); node.replaceChildren(names,end); li.append(node); return li;
  }
  /* 모달. 등록, 기록 쓰기, 공유처럼 잠깐 쓰는 양식만 연다. */
  function sheet(title) { const d = $('sheet'), body = $('sheet-body'); body.replaceChildren(); $('sheet-title').textContent = title; if(!d.open) d.showModal(); d.scrollTop = 0; return body; }
  $('close').onclick = () => $('sheet').close();
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('close',() => {
    document.body.append($('toast'));
    // 열었던 버튼이 다시 그려져 사라졌으면 본문으로 돌려보낸다.
    if (document.activeElement === document.body) (here.name === 'place' ? $('detail') : $('main')).focus({ preventScroll:true });
  });
  function editor(title, options) {
    $('owner-title').textContent = title; $('owner-editor').showModal(); $('owner-editor').scrollTop = 0;
    const { after, ...rest } = options, draft = options.mode === 'visit' && (options.entryId || options.place.id); let ended = false;
    $('owner-editor').onclose = () => { openPlace?.paint(); if (!ended && draft && window.OwnerGuide.hasDraft(draft)) notice('쓰던 기록은 남겨 뒀어요. 다시 열면 이어서 쓸 수 있어요.'); };
    window.OwnerGuide.mount($('owner-mount'),{ city, resolvePlace:id => byId.get(id), ...rest, done(id, message) { ended = true; $('owner-editor').close(); if (message) notice(message); if (id) { notice('이 기기에 저장했어요.'); after?.(id); } } });
  }
  function register(typed = '', then = p => go('/place/' + p.id)) {
    const han = /\p{Script=Han}/u.test(typed) && !/\p{Script=Hangul}/u.test(typed);
    editor('장소 등록',{ mode:'place', draft:han ? { cn:typed } : { ko:typed }, after:id => then(find(id)) });
  }
  // 새로 남기면 같은 날짜로 쓴 돈까지 이어서 적을 수 있다.
  const writeVisit = (p,entryId,menu = '',day = '') => editor(entryId ? '기록 고치기' : '기록하기',{ mode:'visit', place:p, entryId, draft:{ menu, date:day }, locked:Boolean(entryId && request(entryId)), ...(!entryId && { after:id => { const v = visits.find(v => v.id === id); notice('여행 기록에 남겼어요.',['쓴 돈 적기',() => writeSpend({ place:p, day:v?.date })]); } }) });
  // 공개 요청은 기록과 따로 둔다. 읽지 못하면 요청이 없는 것으로 본다.
  const request = id => { try { return window.Reviews.linked(id); } catch { return undefined; } };
  async function askPublic(p,v) {
    v = { ...v, photo:(await window.Album.load(v.id).catch(() => []))[0]?.data || v.photo };
    const body = sheet('후기로 공개 요청');
    window.Reviews.publish(body,{ visit:v, place:p, done(text) { $('sheet').close(); notice(text); } });
  }

  // 브라우저 말풍선 대신 필드 아래에 오류를 적는다.
  const fieldError = v => v.valueMissing ? '꼭 필요한 항목이에요.' : v.typeMismatch ? '이메일 주소를 확인해 주세요.' : v.tooShort ? '조금 더 길게 적어 주세요.' : v.patternMismatch ? '숫자만 적어 주세요. 소수는 둘째 자리까지예요.' : '입력한 값을 확인해 주세요.';
  document.addEventListener('invalid',e => {
    const n = e.target, wrap = n.closest('.field'); if (!wrap) return;
    e.preventDefault();
    let text = wrap.querySelector('.error');
    if (!text) { text = el('span',null,'error'); text.id = `error-${crypto.getRandomValues(new Uint32Array(1))[0]}`; wrap.append(text); }
    text.textContent = fieldError(n.validity);
    n.setAttribute('aria-invalid','true'); n.setAttribute('aria-describedby',text.id);
    if (n.form?.querySelector(':invalid') === n) n.focus();
  },true);
  document.addEventListener('input',e => {
    if (e.target.getAttribute?.('aria-invalid') !== 'true') return;
    e.target.removeAttribute('aria-invalid'); e.target.removeAttribute('aria-describedby'); e.target.closest('.field')?.querySelector('.error')?.remove();
  },true);
  function textField(label,value,readOnly) { const wrap = el('label',label,'field'), t = el('textarea'); t.value = value; t.readOnly = readOnly; wrap.append(t); return [wrap,t]; }
  async function copy(text) { try { await navigator.clipboard.writeText(text); notice('복사했어요.'); } catch { const body = sheet('직접 복사하기'), [label,t] = textField('아래 내용을 길게 눌러 복사하세요.',text,true); body.append(label); t.focus(); t.select(); } }

  /* 장소 상세. 맞는 곳인가, 갈까, 지난번엔 어땠나 순서로 읽는다. */
  // from이 없으면 고덕지도가 현재 위치에서 출발한다. via는 순서대로 들르는 곳이다.
  // 웹 링크(m.amap.com)는 휴대폰에서 빈 화면으로 남아서, 휴대폰에서는 고덕지도 앱을 바로 연다. AMap Global도 같은 앱이다.
  function amap(p,text,cls,{ from, via = [], mode = 'car' } = {}) {
    // 가까운 곳의 위치를 빌린 숙소는 그곳 이름으로 보낸다.
    const label = p => { const at = p.inside || p.by || (p.near ? spot(p.near) || p : p); return (at.cn || at.ko).replace(/[,|]/g,' '); };
    if (p.by && /^(길찾기|걸어가기)$/.test(text)) text = '근처까지 ' + text; // 가게의 자리는 몰라서 그 길까지만 안내한다.
    const a = el('a',text,cls), app = phoneOS();
    if (app) {
      const all = f => via.map(f).join('|');
      const query = { sourceApplication:'webapp',...(from && { slat:from.lat, slon:from.lon, sname:label(from) }),dlat:p.lat, dlon:p.lon, dname:label(p), dev:0, t:{ car:0, bus:1, walk:2, ride:3 }[mode],...(via.length && { vian:via.length, vialons:all(p => p.lon), vialats:all(p => p.lat), vianames:all(label) }) };
      a.href = (app === 'ios' ? 'iosamap://path?' : 'amapuri://route/plan/?') + Object.entries(query).map(([k,v]) => `${k}=${encodeURIComponent(v)}`).join('&');
      return appLink(a);
    }
    if (via.length > 1) return null; // 웹 링크는 경유지를 한 곳만 받는다.
    const u = new URL('https://uri.amap.com/navigation'), point = p => `${p.lon},${p.lat},${label(p)}`;
    u.search = new URLSearchParams({ ...(from && { from:point(from) }),...(via.length && { via:point(via[0]) }),to:point(p),mode,coordinate:'gaode',callnative:'1' });
    a.href = u.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  }
  const phoneOS = () => { const ua = navigator.userAgent; return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : null; };
  // 고덕지도 앱을 바로 여는 링크. 미리보기 틀 안에서는 새 창으로만 앱을 열 수 있다.
  function appLink(a) {
    if (window.top !== window) a.target = '_blank';
    a.onclick = e => {
      if (askFirst(a)) { e.preventDefault(); return; }
      // 물어보는 창에서 눌렀으면 창은 앱이 열린 뒤에 닫는다. 먼저 닫으면 기록 이동이 앱 열기를 막을 수 있다.
      setTimeout(() => { if ($('sheet').contains(a)) $('sheet').close(); if (!document.hidden) notice('고덕지도 앱이 열리지 않으면 앱을 설치했는지 확인하세요.'); },2500);
    };
    return a;
  }
  // 지도 위치가 없는 곳은 고덕지도에서 중국어 이름으로 찾는다. 길찾기는 거기서 이어 간다.
  const CN_CITY = { shanghai:'上海', dalian:'大连', yantai:'烟台', beijing:'北京', qingdao:'青岛', guangzhou:'广州', weihai:'威海' };
  // 앱에는 이름과 찾을 자리를 함께 넘긴다(near.js의 appFind). 지점이 여럿인 가게는 아는 자리에서 가까운 순서로, 나머지는 그 동네를 둘러싼 범위 안에서 찾는다.
  const knownIn = new Map(), findArea = (c,area) => { if (!knownIn.has(c)) knownIn.set(c,places.filter(p => cityOf(p) === c && coords(p) && !p.by && !p.inside)); return window.Near.around(knownIn.get(c),area); };
  const findAt = p => coords(p) ? { lat:p.lat, lon:p.lon, half:.175 } : findArea(cityOf(p),p.area);
  // 웹 검색은 +86 로그인을 요구해서, 휴대폰에서는 고덕지도 앱의 검색을 바로 연다.
  function amapFind(p,text,cls) {
    const app = phoneOS();
    if (app) {
      const a = el('a',text,cls), chain = branchOf(p) || !isMine(p) && tailOf(p);
      a.href = window.Near.appFind(app,findName(p),findAt(p),coords(p) && chain); return appLink(a);
    }
    const a = el('a',text,cls), u = new URL('https://uri.amap.com/search');
    u.search = new URLSearchParams({ keyword:findName(p),city:CN_CITY[cityOf(p)],view:'list' });
    a.href = u.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  }
  // 여러 곳을 순서대로 들르는 길. PC에서 4곳부터는 null.
  const amapRoute = (ps,text,cls) => amap(ps.at(-1),text,cls,{ from:ps[0], via:ps.slice(1,-1) });
  const photo = (src,alt) => { const img = el('img'); img.src = src; img.alt = alt; img.loading = 'lazy'; return img; };
  const safePhoto = v => typeof v.photo === 'string' && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(v.photo);
  const spent = v => [v.party,/^\d+(\.\d+)?$/.test(v.price || '') ? `${v.price}위안` : v.price].filter(Boolean).join(', ');
  function visitCard(p,v) {
    const card = el('article',null,'journal'), head = el('p',null,'journal-head');
    head.append(el('strong',dateText(v.date)),spent(v) ? el('span',spent(v),'sub') : ''); card.append(head);
    if (v.menu) card.append(el('p',v.menu,'pre')); if (v.text) card.append(el('p',v.text,'pre'));
    if (v.advice) { const tip = el('p',null,'pre'); tip.append(el('b','팁 '),v.advice); card.append(tip); }
    card.append(...shotsOf(v,p.ko));
    if (AGAIN[answers[v.id]]) card.append(el('p',AGAIN[answers[v.id]],'again'));
    const acts = el('div',null,'actions'), edit = button('고치기',() => writeVisit(p,v.id),'btn-text'); edit.setAttribute('aria-label',`${dateText(v.date)} 기록 고치기`); acts.append(edit);
    if (!isMine(p) && !p.hotel && window.Reviews?.usable && (!window.Reports || request(v.id))) { const ask = button(request(v.id) ? '공개 상태' : '후기로 공개 요청',() => askPublic(p,v),'btn-text'); ask.setAttribute('aria-haspopup','dialog'); acts.append(ask); }
    card.append(acts); return card;
  }
  /* 기록의 사진. 먼저 작은 대표 사진을 보이고, 화면 가까이 오면 큰 사진으로 바꾼다. */
  const Album = window.Album, Diary = window.Diary, goodShot = d => safePhoto({ photo:d });
  const shotCount = v => Album.ids(v.id).length || (safePhoto(v) ? 1 : 0);
  const near = window.IntersectionObserver ? new IntersectionObserver(rows => { for (const r of rows) if (r.isIntersecting) { near.unobserve(r.target); r.target.fill?.(); } },{ rootMargin:'600px 0px' }) : null;
  function shotsOf(v,name) {
    const n = shotCount(v); if (!n) return [];
    const box = el('div',null,'shots'); box.dataset.n = n === 1 ? '1' : n === 2 || n === 4 ? '2' : '3';
    const cells = Array.from({ length:n },(_,i) => { const b = button('',() => go(`/story/${v.id}/${i}`)), img = el('img'); img.alt = ''; img.decoding = 'async'; b.setAttribute('aria-label',`${name} 사진 ${i + 1} 크게 보기`); b.append(img); return b; });
    const put = list => cells.forEach((b,i) => { const d = list[i]?.data || (i === 0 ? v.photo : ''); if (goodShot(d)) b.firstChild.src = d; else if (list.length) b.classList.add('is-lost'); });
    const now = Album.peek(v.id); put(now || []); box.append(...cells);
    if (!now && Album.ids(v.id).length) { box.fill = () => Album.load(v.id).then(list => put(list.length ? list : [{ data:v.photo }])).catch(() => { /* 대표 사진은 그대로 보인다. */ }); if (near) near.observe(box); else box.fill(); }
    return [box];
  }
  // 이름이 이미 중국어 발음이면 되풀이하지 않는다.
  const spoken = p => p.say && !p.ko.replace(/\s/g,'').includes(p.say.replace(/\s/g,''));
  const leftReviews = p => { try { return window.Reviews.all().some(r => r.placeId === p.id && (r.key || !r.visitId)); } catch { return true; } };
  // 모든 장소에 details.js와 details2.js의 자세한 설명이 있다.
  const detailOf = p => window.DETAILS && Object.hasOwn(window.DETAILS,p.id) ? window.DETAILS[p.id] : null;
  function guideTo(p, menus) {
    const more = detailOf(p); if (!more) return { lead:[], rest:[] };
    const out = [], facts = [['걸리는 시간',more.time],['좋은 때',more.best],['여는 시간',more.open],['값',more.fee],['알아두기',more.tip]].filter(f => f[1]);
    if (facts.length) { const list = el('dl',null,'facts'); for (const [name,text] of facts) { const row = el('div'); row.append(el('dt',name),el('dd',text)); list.append(row); } out.push(list); }
    if (menus) out.push(menus); // 메뉴 칸은 menus.js가 그린다.
    if (/식당|카페/.test(p.category)) out.push(button('식당에서 쓰는 말',() => go('/talk/food'),'btn-line talk-open'));
    if (/명소|산책/.test(p.category)) { const ul = el('ul',null,'items talk-open'); ul.append(photoRow()); out.push(ul); }
    if (more.fee || more.open || more.menu.some(m => m.price)) out.push(el('p','값과 시간은 2026년 12월에 찾아본 방문기와 여행 안내에서 옮겼어요. 바뀌었을 수 있어요.','sub after'));
    return { lead:[el('p',more.about,'pre after')], rest:out };
  }
  // 장소 사진(photos.js). 받지 못하면 자리째 숨긴다.
  function photoOf(p) {
    const shot = window.PHOTOS && Object.hasOwn(window.PHOTOS,p.id) && window.PHOTOS[p.id]; if (!shot) return [];
    const [file,width,height,by,license,page,year] = shot, box = el('figure',null,'place-photo'), img = el('img'), note = el('figcaption'), link = el('a',`${by}, ${license}`);
    img.src = `photos/${file}.webp`; img.width = width; img.height = height; img.alt = `${p.ko} 사진`; img.decoding = 'async'; img.onerror = () => { box.hidden = true; };
    if (height > width) img.className = 'is-tall';
    link.href = 'https://commons.wikimedia.org/wiki/File:' + page; link.target = '_blank'; link.rel = 'noopener noreferrer';
    note.append(`${year ? `${year}년 ` : ''}사진: `,link); box.append(img,note); return [box];
  }
  function renderDetail(place) {
    let p = place;
    const top = el('div',null,'detail-top'), info = el('div'), lead = el('div',null,'lead'), pick = el('div'), about = el('div',null,'about'), paths = el('section',null,'part'), asks = el('section',null,'part asks'), menus = el('section',null,'menus'), went = el('section',null,'part'), lone = el('p',null,'none'), ratings = el('div',null,'went-part'), reports = el('div',null,'went-part'), records = el('div',null,'went-part'), score = el('p',null,'score'), warn = el('p',null,'warn-line'), others = el('section',null,'part'), dock = el('div',null,'dock');
    const back = button('',closeDetail,'btn-text back'); back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}<span class="when-narrow">뒤로</span><span class="when-wide">닫기</span>`;
    const more = button('더 보기',openMore,'btn-text'), been = button('',openWent,'btn-line btn-big btn-wide'), paid = el('ul',null,'items'), said = {}; more.setAttribute('aria-haspopup','dialog'); been.setAttribute('aria-haspopup','dialog'); top.append(back,more);
    const act = (key,text,path,fn) => { const b = button('',fn,'btn-line'); b.innerHTML = svg(path); b.append(text); b.dataset.pick = key; return b; };
    // 자주 쓰지 않는 결정은 여기에 둔다.
    function openMore() {
      const body = sheet('더 보기'), list = el('div',null,'choices-list'), skip = choice(p)?.state === 'skip', done = () => $('sheet').close();
      list.append(button(skip ? '안 갈 곳에서 빼기' : '안 갈 곳으로 두기',() => { if (!choose(p,skip ? null : 'skip')) return; done(); if (!skip) $('skip-why')?.focus(); notice(skip ? '안 갈 곳에서 뺐어요.' : '안 갈 곳으로 두었어요.'); },'btn-line btn-big'));
      if (isMine(p) && !p.hotel) list.append(button('장소 정보 고치기',() => { done(); editor('장소 정보 고치기',{ mode:'place', place:p }); },'btn-line btn-big'));
      body.append(list);
    }
    // 다녀온 뒤 쓰는 것은 여기서 고른다. 누가 보는지를 함께 적는다.
    function openWent() {
      if (!said.rate && !said.report) return writeVisit(p);
      const body = sheet('다녀왔어요'), asked = said.asks?.request(), ate = said.menus?.ate(), ul = el('ul',null,'items'), draft = window.OwnerGuide.hasDraft(p.id);
      for (const [text,sub,fn] of [said.rate && [said.rate.mine() ? '내 별점 고치기' : '별점 남기기','별점과 한줄평이 모두에게 보여요',said.rate.compose],said.report && ['한 줄 제보하기','문 닫음, 바뀐 이름처럼 알려 줄 것을 적어요',said.report.compose],[draft ? '쓰던 기록 이어 쓰기' : '내 기록 쓰기','사진, 먹은 것, 느낀 점. 나만 봐요',() => { $('sheet').close(); writeVisit(p,undefined,said.menus?.eaten()); }]].filter(Boolean)) ul.append(goRow(button('',fn),text,sub));
      body.append(...[asked,ate].filter(Boolean),ul);
    }
    function paintLone() {
      const parts = [said.rate,said.report].filter(Boolean); if (!parts.length) { lone.hidden = true; return; }
      const what = said.report ? '별점과 제보' : '별점', waiting = parts.some(x => x.loading()), old = parts.map(x => x.stale()).filter(Boolean);
      lone.hidden = parts.some(x => x.shown()) || !records.hidden; // 하나라도 있으면 없다는 말을 하지 않는다.
      lone.textContent = old.length ? navigator.onLine ? old[0] : `${what}${said.report ? '는' : '은'} 인터넷에 연결되면 볼 수 있어요.` : waiting ? `${what}${said.report ? '를' : '을'} 불러오고 있어요.` : `아직 ${what}${said.report ? '가' : '이'} 없어요. 다녀왔다면 처음으로 남겨 주세요.`;
    }
    function paint() {
      p = find(place.id) || p;
      info.replaceChildren(el('h1',p.ko)); if (p.cn && p.cn !== p.ko) info.append(paren(p.cn,'sub')); if (spoken(p)) info.append(el('p',`중국어 발음 ${p.say}`,'sub'));
      info.append(el('p',where(p) + (isMine(p) && !p.hotel ? '. 내가 등록한 장소' : ''),'place-where'),score,warn);
      const typing = document.activeElement.id === 'skip-why' && pick.contains(document.activeElement), pressed = pick.contains(document.activeElement) && document.activeElement.dataset.pick;
      if (!typing) {
        const c = choice(p), pair = el('div',null,'choices'), on = c?.state === 'want', planned = inTrip(p);
        const want = act('want','가볼 곳','<path d="M6 3.5h12V21l-6-4.5L6 21z"/>',() => toggleWant(p)); want.setAttribute('aria-pressed',String(on));
        pair.append(want,act('trip',planned ? plan ? holding(p).length ? planText(p) : '날짜 정하기' : '일정에서 빼기' : '일정에 담기',planned && !plan ? '<path d="M5 12h14"/>' : '<path d="M12 5v14M5 12h14"/>',() => { toggleTrip(p); paint(); }),act('note',window.OwnerGuide.hasDraft(p.id) ? '이어 쓰기' : '기록하기','<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',() => writeVisit(p)));
        pair.className = 'choices picks'; pair.setAttribute('role','group'); pair.setAttribute('aria-label','내 결정'); pick.replaceChildren(pair);
        if (on && c.why) { const memo = el('div',null,'want-why'), fix = button('고치기',() => writeWhy(p),'btn-text'); fix.setAttribute('aria-label','가볼 곳 메모 고치기'); memo.append(el('p',c.why),fix); pick.append(memo); }
        if (c?.state === 'skip') {
          const label = el('label','안 갈 곳으로 두었어요. 이유 (선택)','field'), why = el('input'); why.id = 'skip-why'; why.maxLength = 200; why.value = c.why; why.enterKeyHint = 'done';
          why.onchange = () => { if (choice(p)?.state === 'skip') choose(p,'skip',why.value) && notice('이유를 저장했어요.'); };
          why.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) why.blur(); };
          label.append(why); pick.append(label);
        }
        if (pressed) pick.querySelector(`[data-pick="${pressed}"]`)?.focus({ preventScroll:true });
      }
      const mine = visitsOf(p).sort(newest), kept = records.querySelector('details')?.open, solo = !said.rate && !said.report, draft = window.OwnerGuide.hasDraft(p.id);
      records.replaceChildren(); records.hidden = !mine.length;
      if (mine.length) { const head = el('div',null,'beside'); head.append(el('h3','내 기록'),el('span','나만 봐요')); records.append(head,visitCard(p,mine[0])); }
      if (mine.length > 1) { const old = el('details'); old.open = kept; old.append(el('summary',`이전 기록 ${mine.length-1}건`),...mine.slice(1).map(v => visitCard(p,v))); records.append(old); }
      been.textContent = draft && solo ? '쓰던 기록 이어 쓰기' : '다녀왔어요'; paintLone(); paid.replaceChildren(goRow(button('',() => writeSpend({ place:p })),'여기서 쓴 돈 적기',spentAt(p)));
      const guide = guideTo(p,said.menus && menus); lead.replaceChildren(...advice(p) ? [rich('p',advice(p),'pre')] : [],...guide.lead);
      about.replaceChildren(...guide.rest); if (advice(p) && (coords(p) || !isMine(p))) about.append(el('p',coords(p) && !p.inside && !p.by ? '지도 위치는 대략적이에요. 출입구와 운영 시간은 현장에서 확인하세요.' : '지금 영업하는지 확인하지 못했어요. 가기 전에 고덕지도에서 확인하세요.','sub after'));
      if (advice(p) && p.inside && p.cn) about.append(amapFind(p,'고덕지도에서 가게 찾기','btn-text undo'));
      if (advice(p) && p.by && p.cn) { if (pickText(p)) about.append(el('p',pickText(p),'sub after')); about.append(amapFind(p,'고덕지도에서 이름으로 찾기','btn-text undo')); }
      paintPaths();
      const local = p.cn || p.address, tell = () => button('중국어로 보여주기',() => go('/show/' + p.id),(coords(p) || p.cn ? 'btn-line' : 'btn-fill') + ' btn-big');
      const port = gate(p), from = cityOf(p) === city ? originOf() : null, close = from && (from.me || history.state?.near) && from.id !== p.id && coords(p) && !port && onFoot(legKm(from,p));
      dock.replaceChildren(...[local && tell(),port ? amap(port,'배 타는 곳 길찾기','btn-fill btn-big') : close ? roadTo(p,from,'btn-fill btn-big') : coords(p) ? amap(p,'길찾기','btn-fill btn-big') : p.cn && amapFind(p,'고덕지도에서 찾기','btn-fill btn-big'),!local && !coords(p) && button('주소와 위치 채우기',() => editor('장소 정보 고치기',{ mode:'place', place:p }),'btn-fill btn-big')].filter(Boolean));
      dock.prepend(...startFrom());
      if (port) dock.prepend(el('p',`배로만 들어가는 섬이에요. 길찾기를 누르면 ‘${port.ko}’까지 가요.`,'sub'));
      else if (p.inside) dock.prepend(el('p',`${insideText(p)}. ${close ? '걸어가기' : '길찾기'}를 누르면 건물까지 가요.`,'sub'));
      else if (p.by) dock.prepend(el('p',`${byText(p)}. ${NEARLY}`,'sub'));
      else if (close) dock.prepend(el('p',`${originName(from)}에서 걸어서 약 ${walkMinutes(legKm(from,p))}분이에요.`,'sub'));
      else if (vague(p) && coords(p)) dock.prepend(el('p','같은 이름의 지점이 여럿이에요. 이름보다 길찾기로 가세요.','sub'));
      else if (!coords(p) && local) dock.prepend(el('p',p.cn ? `지도 위치가 없어 중국어 이름으로 찾아요. 출발지는 고덕지도에서 바꿔요. ${pickText(p) || '여러 곳이 나오면 주소를 맞춰 보세요.'}` : '지도 위치가 없어 길찾기를 열 수 없어요.','sub'));
    }
    // 큰 길찾기는 지금 있는 곳에서 출발한다. 다른 출발지는 바로 위에서 고른다.
    function startFrom() {
      const code = cityOf(p), bed = stayOf(code), at = stayAt(code), port = gate(p), to = port || p;
      if (!coords(to) || isBed(bed)) return [];
      const row = el('div',null,'dock-from'), other = button('다른 곳에서 출발',() => openWay(to),'btn-text');
      if (at) row.append(amap(to,'숙소에서 출발','btn-text',{ from:bed, mode:!port && onFoot(distance(at,to)) ? 'walk' : 'car' }));
      else if (!p.hotel) row.append(button('숙소에서 출발',() => { if (!bed) return pickStay(code,() => { paint(); dock.querySelector('.dock-from > *')?.focus({ preventScroll:true }); }); if (city !== code) switchCity(code); openStay(); },'btn-text'));
      row.setAttribute('role','group'); row.setAttribute('aria-label','출발지'); row.append(other); return [row];
    }
    const isBed = bed => p.hotel && bed && bed.ko === p.ko && bed.cn === p.cn && (bed.near || !coords(p) || distance(bed,p) < .1);
    // 가는 길. 한 줄에 하나씩 두고, 숙소에서 걸리는 거리는 그 줄에 적는다.
    function paintPaths() {
      const bed = stayOf(cityOf(p)), port = gate(p), to = port || p, at = stayAt(cityOf(p)), ul = el('ul',null,'items'), row = (...a) => ul.append(goRow(...a)), mine = isBed(bed);
      pick.querySelector('.bed')?.remove();
      if (p.hotel) {
        const box = el('div',null,'bed'); pick.append(box);
        if (mine) box.append(el('p','내 숙소로 등록한 곳이에요.','sub paths-note'),button('첫날 준비 보기',() => { if (city !== cityOf(p)) switchCity(cityOf(p)); go('/first'); },'btn-line btn-big btn-wide'));
        else box.append(button(bed ? '내 숙소를 여기로 바꾸기' : '내 숙소로 등록',() => useStay(cityOf(p),p,() => { paint(); $('detail').focus({ preventScroll:true }); }),'btn-line btn-big btn-wide'));
      }
      if (coords(to) && !mine) {
        const km = at && distance(at,to), gap = at && `${bed.ko}${bed.near ? ' 근처' : ''}에서 ${port ? '배 타는 곳까지 ' : ''}직선거리 ${far(km)}${km <= NEAR ? `, 걸어서 약 ${walkMinutes(km)}분` : ''}`;
        if (at) row(amap(to,'','',{ from:bed, mode:!port && onFoot(km) ? 'walk' : 'car' }),port ? '숙소에서 배 타는 곳까지' : p.hotel ? '내 숙소에서 가기' : '숙소에서 가기',gap);
        else if (!p.hotel) bed ? row(button('',() => { if (city !== cityOf(p)) switchCity(cityOf(p)); openStay(); }),'숙소에서 가기','숙소의 지도 위치를 몰라요. 가까운 곳을 정하면 찾을 수 있어요') : row(button('',() => pickStay(cityOf(p),() => { paint(); paths.querySelector('.place')?.focus({ preventScroll:true }); })),'숙소에서 가기','숙소를 한 번 등록하면 바로 길을 찾아요');
        row(button('',() => openWay(to)),port ? '다른 곳에서 배 타는 곳까지' : '다른 곳에서 가기');
      }
      if (coords(p)) row(button('',() => { if (cityOf(p) !== city) switchCity(cityOf(p)); origin = { id:p.id }; go('/near'); }),'이 근처 둘러보기');
      if (!isMine(p)) row(button('',() => writeMeet(p)),'일행 합류 카드','만날 시각과 자리를 링크로 보내요');
      row(button('',() => go('/talk/reply')),'택시 답장','기사가 보낸 말에 중국어로 답해요');
      if (p.hotel) row(button('',() => go('/talk/hotel')),'호텔에서 쓰는 말');
      paths.replaceChildren(el('h2','가는 길'),ul);
    }
    others.append(el('h2','여행자 후기'));
    // 제보가 있으면 후기 칸은 이 기기에 예전 후기가 남은 장소에만 둔다.
    const report = !isMine(p) && !p.hotel && window.Reports, reviews = !p.hotel && !isMine(p) && (!report || leftReviews(p));
    const content = el('div',null,'detail-body');
    if (landed === place.id) { const intro = el('p',null,'landed'); intro.append(el('span','중국여행 장소를 한국어로 찾는 앱, 고답이'),button('다른 곳도 보기',() => go('/find'),'btn-text')); content.append(intro); }
    const rate = !isMine(p) && window.Ratings?.usable, focus = () => been.focus({ preventScroll:true });
    went.append(el('h2',rate || report ? '다녀온 사람들' : '내 기록'),lone,...(rate ? [ratings] : []),...(report ? [reports] : []),records,been,paid); ratings.hidden = reports.hidden = records.hidden = true;
    content.append(info,...photoOf(p),lead,pick,about,paths,...(!isMine(p) && window.Asks?.usable ? [asks] : []),went,...(reviews ? [others] : []));
    $('detail').tabIndex = -1; $('detail').replaceChildren(top,content,dock); $('detail').scrollTop = 0;
    warn.hidden = score.hidden = true;
    if (rate) said.rate = window.Ratings.mount(ratings,{ place:p, city:cityOf(p), score, focus, changed:() => paintLone(), openSheet:sheet, closeSheet:() => $('sheet').close(), notice });
    if (!isMine(p) && !p.hotel) {
      if (report) said.report = report.mount(reports,{ place:p, city:cityOf(p), warn, focus, changed:() => paintLone(), openSheet:sheet, closeSheet:() => $('sheet').close(), notice, copy });
      const host = el('div'); others.append(host);
      if (reviews) try { window.Reviews.mount(host,p.id,id => visits.some(v => v.id === id)); } catch { host.replaceChildren(el('p','여행자 후기를 읽을 수 없어요.','status is-error')); }
      window.Membership?.offers(content,p.id);
    }
    const dishes = !isMine(p) && !p.hotel && detailOf(p);
    if (dishes && (dishes.menu.length || /식당|카페/.test(p.category))) said.menus = window.Menus.mount(menus,{ place:p, city:cityOf(p), menu:dishes.menu, usual:dishes.usual, options:new Set(dishes.menu.map((_,i) => i).filter(i => !window.Food.dishesOf(dishes.menu).some(r => r.i === i))),
      records:() => visitsOf(p).filter(v => v.photo).sort(newest).map(v => ({ ...v, photo:Album.peek(v.id)?.[0]?.data || v.photo })), show:i => go(`/show/${p.id}/${i}`), openSheet:sheet, closeSheet:() => $('sheet').close(), notice });
    if (asks.isConnected) said.asks = window.Asks.mount(asks,{ place:p, city:cityOf(p), openSheet:sheet, closeSheet:() => $('sheet').close(), notice });
    openPlace = { id:p.id, paint, asks:said.asks }; paint();
  }
  function renderShow(p, dish) {
    const top = el('div',null,'detail-top'), face = el('div',null,'plate'), foot = el('div',null,'dock');
    const back = button('',() => history.state?.d > 0 ? history.back() : go(p.stay ? '/trip' : p.hub ? '/find' : '/place/' + p.id,true),'btn-text back'); back.innerHTML = `${svg('<path d="M6 6l12 12M18 6 6 18"/>')}닫기`;
    if (dish) {
      const { usual } = detailOf(p), shot = window.Menus?.first(cityOf(p),p.id,dish.ko);
      top.append(back,el('p','식당 직원에게 보여 주세요','sub')); if (shot) { const img = el('img',null,'plate-shot'); img.alt = `${dish.ko} 사진`; img.onerror = () => img.remove(); img.src = shot; face.append(img); } face.append(zh('p',dish.cn,'plate-name'),zh('p',usual ? '有这个吗？' : '我想点这个','plate-branch'));
      foot.append(el('p',`‘${dish.ko}’ 메뉴${usual ? '가 있는지 묻는' : '를 주문하고 싶다는'} 말이에요.`,'sub'),button('중국어 메뉴 이름 복사',() => copy(dish.cn),'btn-line btn-big'));
      $('show').tabIndex = -1; $('show').replaceChildren(top,face,foot); return;
    }
    top.append(back,el('p','기사나 행인에게 보여 주세요','sub'));
    const [name,branch] = (p.cn || '').split(/[（(]/); 
    if (name) face.append(zh('p',name,'plate-name')); if (branch) face.append(zh('p',branch.replace(/[）)]/,''),'plate-branch'));
    if (p.address) face.append(zh('p',p.address,'plate-address'));
    if (!name && !p.address) face.append(el('p','중국어 이름과 주소가 아직 없어요.'));
    foot.append(el('p',`${p.ko}의 ${[p.cn && '이름',p.address && '주소'].filter(Boolean).join('과 ')}${p.address ? '예요' : '이에요'}.${p.say ? ` 중국어 발음은 ${p.say}.` : ''}`,'sub'));
    if (vague(p)) {
      foot.append(el('p','같은 이름의 지점이 여럿이고 주소를 몰라요. 이름만 보여 주면 다른 지점으로 갈 수 있으니 고덕지도의 길찾기 화면을 보여 주세요.','sub'),coords(p) ? amap(p,'길찾기 열기','btn-fill btn-big') : amapFind(p,'고덕지도에서 찾기','btn-fill btn-big'));
    }
    if (p.address) foot.append(button('중국어 주소 복사',() => copy(p.address),'btn-line btn-big'));
    else if (p.cn) foot.append(button('중국어 이름 복사',() => copy(p.cn),'btn-line btn-big'));
    $('show').tabIndex = -1; $('show').replaceChildren(top,face,foot);
  }

  /* 자주 쓰는 말(talk.js). 목록은 한국어만, 고르면 중국어를 크게 보여 준다. */
  let talkGroup = 'food', people = 2;
  function renderTalk(a) {
    if (a === 'reply') return renderReply();
    if (a === 'find') return renderUrgent(here.path.split('/')[3]);
    if (a === 'massage') return renderMassage(here.path.split('/')[3]);
    if (a === 'photo') return renderPhoto(here.path.split('/')[3]);
    const { GROUPS, phrase } = window.Talk; if (GROUPS.some(g => g[0] === a)) talkGroup = a;
    const top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), pills = el('div',null,'pills'), ul = el('ul',null,'items'), group = GROUPS.find(g => g[0] === talkGroup), box = $('talk'), held = box.contains(document.activeElement) && document.activeElement.closest('.pills');
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); pills.setAttribute('role','group'); pills.setAttribute('aria-label','상황');
    for (const [id,name] of GROUPS) { const b = button(name,() => go('/talk/' + id,true)); b.setAttribute('aria-pressed',String(id === talkGroup)); pills.append(b); }
    ul.append(...group[2].map((_,i) => {
      const s = phrase(talkGroup,i,people), li = el('li',null,'item'), row = button('',() => go(`/say/${talkGroup}/${i}`),'place'), text = el('span',null,'names');
      text.append(el('strong',s.ko)); if (s.note) text.append(el('span',s.note,'sub')); row.append(text); li.append(row); return li;
    }));
    box.tabIndex = -1; box.replaceChildren(top,el('h1','자주 쓰는 말'),el('p','누르면 상대에게 보여 줄 중국어가 크게 나와요.','sub'),pills,...(talkGroup === 'taxi' ? [button('기사에게 보낼 답장 고르기',() => go('/talk/reply'),'btn-line btn-big btn-wide gap')] : talkGroup === 'street' ? [button('사진 부탁하기',() => go('/talk/photo'),'btn-line btn-big btn-wide gap'),button('마사지 받을 때 쓰는 말',() => go('/talk/massage'),'btn-line btn-big btn-wide gap')] : []),ul);
    if (held) pills.querySelector('[aria-pressed=true]').focus({ preventScroll:true });
  }
  /* 마사지 받을 때(massage.js). 고르기, 관리사에게 보여주기, 받는 중. 고른 것은 저장하지 않고 창을 닫으면 사라진다. */
  const Massage = window.Massage, Snap = window.Snap;
  const SETS = { massage:[Massage,'/talk/massage/during'], photo:[Snap,'/talk/photo/again'] }; // 자주 쓰는 말 밖의 말 묶음과 돌아갈 화면
  const sayOf = (group,i) => Object.hasOwn(SETS,group) ? SETS[group][0].word(i) : window.Talk.phrase(group,i,people);
  // 누르면 크게 보이고 바로 소리로 말하는 버튼들. 앞의 여섯은 그림이 있는 큰 버튼이다.
  function sayBoard(group,rows) {
    const say = ([id,label,,cn,,,icon],cls) => { const b = button('',() => { if (chinese()) speak(cn); go(`/say/${group}/${id}`); },cls); if (icon) b.innerHTML = svg(icon); b.append(label); return b; };
    const big = el('div',null,'rub-now'), more = el('div',null,'choices-list'), about = el('p',null,'sub');
    const tell = () => { about.textContent = chinese() ? '누르면 중국어로 크게 보이고 소리로도 말해요.' : '누르면 중국어로 크게 보여요.'; }; tell();
    if (!chinese() && 'speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged',tell,{ once:true });
    big.append(...rows.slice(0,6).map(r => say(r,r[0] === 'hurt' ? 'btn-line is-hurt' : 'btn-line'))); more.append(...rows.slice(6).map(r => say(r,'btn-line btn-big')));
    return [about,big,more];
  }
  let rub = Massage.fresh();
  const massageRow = () => goRow(button('',() => go('/talk/massage')),'마사지 받을 때','세게 받을 곳과 건드리면 안 되는 곳을 골라 관리사에게 보여 줘요.');
  function renderMassage(step) {
    const box = $('talk'), top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), dock = el('div',null,'dock rub-dock');
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); box.tabIndex = -1;
    if (step === 'show') {
      const list = el('ul',null,'rub-lines'), add = (tone,cn,ko) => { const li = el('li',null,tone && 'is-' + tone); li.append(zh('p',cn.join('\n')),el('p',ko,'rub-ko')); list.append(li); };
      for (const l of Massage.lines(rub)) add(l.tone,l.cn,l.ko); add('',['我不会说中文'],'중국어를 못해요');
      dock.append(button('시작했어요',() => go('/talk/massage/during'),'btn-fill btn-big'));
      box.replaceChildren(top,el('h1','이 화면을 보여 주세요'),list,dock); return;
    }
    if (step === 'during') {
      box.replaceChildren(top,el('h1','받는 중'),...sayBoard('massage',Massage.DURING)); return;
    }
    const body = el('div',null,'rub-body'), asks = el('div',null,'choices'), clear = button('모두 지우기',() => { rub = Massage.fresh(); renderMassage(); box.focus({ preventScroll:true }); },'btn-text');
    const show = button('관리사에게 보여주기',() => Massage.any(rub) ? go('/talk/massage/show') : notice('부탁할 곳을 먼저 눌러 주세요.'),'btn-fill btn-big');
    const after = () => { clear.hidden = !Massage.any(rub); };
    body.setAttribute('role','group'); body.setAttribute('aria-label','뒤에서 본 몸');
    body.innerHTML = '<svg viewBox="0 0 240 420" aria-hidden="true"><circle cx="120" cy="24" r="22"/><path d="M106 42h28v34c0 10 8 14 22 15 22 2 34 12 35 32l5 106a11 11 0 0 1-22 2l-7-86v63c0 12 5 24 5 42l-5 142a14 14 0 0 1-14 14h-12a12 12 0 0 1-12-12l-6-124h-6l-6 124a12 12 0 0 1-12 12H87a14 14 0 0 1-14-14L68 250c0-18 5-30 5-42v-63l-7 86a11 11 0 0 1-22-2l5-106c1-20 13-30 35-32 14-1 22-5 22-15z"/></svg>';
    body.append(...Massage.SPOTS.map(([id,ko]) => {
      const b = button('',() => { rub.spots[id] = Massage.next(rub.spots[id]); paint(); after(); }), paint = () => { const level = Massage.LEVELS.find(l => l[0] === rub.spots[id]); b.dataset.level = level?.[0] || ''; b.textContent = level ? `${ko} ${level[1]}` : ko; b.setAttribute('aria-label',`${ko}, ${level ? level[2] : '고르지 않음'}`); };
      b.dataset.spot = id; paint(); return b;
    }));
    asks.append(...Massage.ASKS.map(([id,ko]) => { const b = button(ko,() => { rub.asks = rub.asks.includes(id) ? rub.asks.filter(x => x !== id) : [...rub.asks,id]; b.setAttribute('aria-pressed',String(rub.asks.includes(id))); after(); },'btn-line'); b.setAttribute('aria-pressed',String(rub.asks.includes(id))); return b; }));
    top.append(clear); after(); dock.append(show,button('이미 받는 중이에요',() => go('/talk/massage/during'),'btn-line btn-big'));
    box.replaceChildren(top,el('h1','마사지 받을 때'),el('p','몸을 누를 때마다 세게, 살살, 안 돼요로 바뀌어요.','sub'),body,asks,dock);
  }
  /* 사진 부탁하기(snap.js). 마지막에 고른 구도는 이 기기에 기억한다. */
  const SNAP = 'china.fieldnotes.snap.v1';
  let snap; try { snap = Snap.clean(JSON.parse(localStorage.getItem(SNAP))); } catch { snap = Snap.clean(); }
  const photoRow = () => goRow(button('',() => go('/talk/photo')),'사진 부탁하기','원하는 구도를 그림으로 보여 줘요');
  function renderPhoto(step) {
    const box = $('talk'), top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), dock = el('div',null,'dock rub-dock');
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); box.tabIndex = -1;
    if (step === 'again') { box.replaceChildren(top,el('h1','한 번 더 부탁하기'),...sayBoard('photo',Snap.AGAIN)); return; }
    if (step === 'show') {
      const card = el('div',null,'snap-card'), art = el('div',null,'snap-big'), says = Snap.lines(snap), want = zh('p',null,'snap-want');
      art.innerHTML = Snap.scene(snap); want.append(...says.cn.map(t => el('span',t))); card.append(zh('p',Snap.HELLO.join('\n'),'snap-hello'),art,want,el('p',says.ko,'sub'));
      dock.append(button('사진 보고 다시 부탁하기',() => go('/talk/photo/again'),'btn-fill btn-big'));
      box.replaceChildren(top,el('h1','이 화면을 보여 주세요'),el('p','보여 준 다음 카메라를 켜서 건네세요.','sub'),card,dock); return;
    }
    const frames = el('div',null,'snap-frames'), ways = el('div',null,'choices'), more = el('div',null,'choices'), paints = [];
    const keep = v => { snap = Snap.clean({ ...snap, ...v }); try { localStorage.setItem(SNAP,JSON.stringify(snap)); } catch { /* 이번만 쓴다. */ } paints.forEach(f => f()); };
    const choice = (label,on,press) => { const b = button(label,press,'btn-line'); paints.push(() => b.setAttribute('aria-pressed',String(on()))); return b; };
    const group = (name,node) => { node.setAttribute('role','group'); node.setAttribute('aria-label',name); return [el('h2',name,'area'),node]; };
    frames.append(...Snap.FRAMES.map(([id,ko]) => { const b = choice('',() => snap.frame === id,() => keep({ frame:id })), art = el('span'); b.append(art,ko); paints.push(() => { art.innerHTML = Snap.scene({ ...snap, frame:id }); }); return b; }));
    ways.append(...Snap.WAYS.map(([id,ko]) => choice(ko,() => snap.way === id,() => keep({ way:id }))));
    more.append(...Snap.MORE.map(([id,ko]) => choice(ko,() => snap.more.includes(id),() => keep({ more:snap.more.includes(id) ? snap.more.filter(x => x !== id) : [...snap.more,id] }))));
    paints.forEach(f => f()); dock.append(button('찍어 줄 사람에게 보여주기',() => go('/talk/photo/show'),'btn-fill btn-big'));
    box.replaceChildren(top,el('h1','사진 부탁하기'),...group('어떻게 나오면 좋아요?',frames),...group('방향',ways),...group('더 부탁하기',more),dock);
  }
  /* 쓴 돈(spend.js). 날짜별로 적고 모아 본다. 이 기기에만 저장하고 백업에 넣는다. */
  const Spend = window.Spend, Purse = window.Purse;
  const dayNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const shortDay = s => { const [,m,d] = s.split('-'); return `${+m}월 ${+d}일`; };
  const tripName = t => t.cities.map(c => cities.get(c) || c).join(', '), tripSpan = t => t.from === t.to ? shortDay(t.from) : `${shortDay(t.from)}부터 ${shortDay(t.to)}까지`;
  let spendTrip = ''; // 보고 있는 여행의 첫날. 비어 있으면 가장 최근 여행.
  const readSpend = () => { try { return Spend.read(); } catch (e) { return { rate:0, items:[], error:e.message }; } };
  const readPurse = () => { try { return Purse.read(); } catch (e) { return { budgets:[], cash:[], error:e.message }; } };
  const spentAt = p => { const last = Spend.trips(readSpend().items).flatMap(t => t.items).find(r => r.place === p.id); return last ? `지난번에 여기서 ${Spend.yuan(last.fen)}위안 (${shortDay(last.date)})` : ''; };
  const saveSpend = run => { try { run(); } catch (e) { notice(e.message); return false; } window.dispatchEvent(new Event('owner-guide-change')); return true; };
  // 금액 한 칸. 읽은 값(펀)을 돌려주고, 읽을 수 없으면 칸 아래에 알린다.
  function moneyField(title,fen,{ zero = false } = {}) {
    const label = el('label',title,'field spend-money'), input = el('input'), wrong = el('span',null,'error'); input.type = 'text'; input.inputMode = 'decimal'; input.maxLength = 12; input.autocomplete = 'off'; input.placeholder = '0'; input.value = fen ? Spend.yuan(fen) : '';
    wrong.hidden = true; wrong.setAttribute('role','alert'); input.addEventListener('input',() => { wrong.hidden = true; input.removeAttribute('aria-invalid'); }); label.append(input,wrong);
    const say = text => { wrong.textContent = text; wrong.hidden = false; input.setAttribute('aria-invalid','true'); input.focus(); };
    return { label, input, say, get() { const n = zero && /^0+$/.test(input.value.trim()) ? 0 : Spend.amount(input.value); if (n === null) say('금액을 숫자로 적어 주세요.'); return n; } };
  }
  const budgetLine = s => s.left >= 0 ? `예산 ${Spend.yuan(s.left)}위안 남았어요` : `예산보다 ${Spend.yuan(-s.left)}위안 더 썼어요`;
  const cashLine = s => s.left >= 0 ? `현금 ${Spend.yuan(s.left)}위안 남았어요` : `적은 현금보다 ${Spend.yuan(-s.left)}위안 더 썼어요`;
  // 쓴 돈 위의 예산과 현금. 지난 여행을 볼 때는 그 여행의 예산만 보인다.
  function purseRows(t,latest,items) {
    const { budgets, cash, error } = readPurse(); if (error) return [el('p',error,'error')];
    const today = dayNow(), shown = [...new Set([Purse.budgetFor(budgets,t),latest && Purse.budgetNext(budgets,today)])].filter(Boolean), ul = el('ul',null,'items purse');
    for (const b of shown) {
      const s = Purse.budgetState(b,items,today), li = goRow(button('',() => writeBudget(b,t)),budgetLine(s),`${tripSpan(b)}, ${Spend.yuan(b.fen)}위안 중 ${Spend.yuan(s.spent)}위안 썼어요`), names = li.querySelector('.names'), bar = el('span',null,'spend-bar'), fill = el('span');
      fill.style.width = `${Math.min(100,s.spent / b.fen * 100)}%`; bar.classList.toggle('is-over',s.left < 0); bar.append(fill); names.append(bar);
      if (s.when === 'during' && s.left > 0) { const free = Math.floor(s.today / 100) * 100; names.append(el('span',`${s.remain > 1 ? `오늘까지 넣어 ${s.remain}일 남았어요. ` : '오늘이 마지막 날이에요. '}${free > 0 ? `오늘 ${Spend.yuan(free)}위안 더 쓸 수 있어요.` : '오늘 몫은 다 썼어요.'}`,'sub')); }
      ul.append(li);
    }
    if (latest) {
      if (!shown.some(b => b.to >= today)) ul.append(goRow(button('',() => writeBudget(null,t)),shown.length ? '다음 여행 예산 정하기' : '여행 예산 정하기','남은 돈과 오늘 더 쓸 수 있는 돈을 보여 줘요'));
      const c = Purse.cashState(cash,items); ul.append(goRow(button('',() => writeCash()),c ? cashLine(c) : '환전한 현금 적기',c ? `넣은 ${Spend.yuan(Math.max(0,c.put))}위안 중 현금으로 ${Spend.yuan(c.spent)}위안 썼어요` : '현금으로 쓴 돈을 빼서 남은 현금을 보여 줘요'));
    }
    return ul.children.length ? [ul] : [];
  }
  function writeBudget(row,t) {
    const { budgets, error } = readPurse(); if (error) return notice(error);
    const body = sheet(row ? '예산 고치기' : '예산 정하기'), form = el('form'), { rate } = readSpend(), money = moneyField('이번 여행에 얼마까지 쓸까요? (위안)',row?.fen), worth = el('p',null,'sub'), pair = el('div',null,'meet-when'), late = el('span',null,'error'), today = dayNow();
    // 날짜는 여행 날짜, 지금 적고 있는 여행, 오늘부터 나흘 순서로 채운다.
    const free = x => x && x.to >= today && !budgets.some(b => b.from <= x.to && x.from <= b.to) && x, span = row || free(plan) || t && free({ from:t.from, to:t.to < today ? Plan.addDays(t.to,7) >= today ? today : t.to : t.to }) || { from:today, to:Plan.addDays(today,3) };
    const day = (title,value) => { const label = el('label',title,'field'), n = el('input'); n.type = 'date'; n.value = value; n.onchange = () => { late.hidden = true; }; label.append(n); pair.append(label); return n; }, from = day('가는 날',span.from), to = day('오는 날',span.to);
    const paint = () => { const fen = Spend.amount(money.input.value); worth.textContent = fen ? Spend.won(fen,rate) : ''; }; money.input.addEventListener('input',paint); paint(); worth.hidden = !rate; late.hidden = true; late.setAttribute('role','alert');
    const save = button('저장',null,'btn-fill btn-big btn-wide spend-save'); save.type = 'submit'; form.noValidate = true;
    form.onsubmit = e => {
      e.preventDefault(); const fen = money.get(); if (fen === null) return; const bad = Purse.wrong(from.value,to.value); if (bad) { late.textContent = bad; late.hidden = false; to.focus(); return; }
      if (saveSpend(() => Purse.putBudget({ id:row?.id || `budget-${newUuid()}`, from:from.value, to:to.value, fen }))) { $('sheet').close(); notice(`예산을 ${Spend.yuan(fen)}위안으로 정했어요.`); }
    };
    form.append(money.label,worth,pair,late,el('p','이 날짜 사이에 쓴 돈만 예산에서 빼요.','sub purse-note'));
    if (row) form.append(button('예산 지우기',() => { if (!confirm('이 예산을 지울까요? 쓴 돈은 그대로 남아요.')) return; if (saveSpend(() => Purse.drop(row.id))) { $('sheet').close(); notice('예산을 지웠어요.'); } },'btn-text btn-danger btn-wide'));
    form.append(save); body.append(form); money.input.focus();
  }
  // 현금 지갑. 환전하거나 뽑은 돈을 넣고, 세어 본 돈과 다르면 맞춘다.
  function writeCash() {
    const { cash, error } = readPurse(), { items, error:broken } = readSpend(); if (error || broken) return notice(error || broken);
    const body = sheet('현금'), s = Purse.cashState(cash,items), form = el('form'), money = moneyField('환전하거나 뽑은 돈 (위안)'), when = el('label','날짜','field'), date = el('input'); date.type = 'date'; date.value = dayNow(); when.append(date);
    const put = (fen,kind,day,text) => { if (saveSpend(() => Purse.putCash({ id:`cash-${newUuid()}`, date:day, fen, kind }))) { writeCash(); notice(text); } };
    const save = button('현금 넣기',null,'btn-fill btn-big btn-wide'); save.type = 'submit'; form.noValidate = true;
    form.onsubmit = e => { e.preventDefault(); const fen = money.get(); if (fen === null) return; if (!Purse.isDate(date.value)) { notice('날짜를 골라 주세요.'); date.focus(); return; } put(fen,'in',date.value,`현금 ${Spend.yuan(fen)}위안을 넣었어요.`); };
    form.append(money.label,when,save);
    if (s) body.append(el('p',cashLine(s),'purse-left'),el('p',`${shortDay(s.since)}부터 현금으로 쓴 돈을 빼요.`,'sub'));
    else body.append(el('p','환전한 돈을 넣어 두고 쓴 돈을 적을 때 결제에서 현금을 고르면, 남은 현금을 셈해 줘요.','sub'));
    body.append(form);
    if (s) {
      const fix = el('form'), count = moneyField('지금 지갑에 있는 돈 (위안)',0,{ zero:true }), set = button('이 금액으로 맞추기',null,'btn-line btn-big btn-wide'), more = el('details',null,'purse-more'); set.type = 'submit'; fix.noValidate = true;
      fix.onsubmit = e => { e.preventDefault(); const fen = count.get(); if (fen === null) return; if (fen === s.left) { notice('이미 맞아요.'); return; } put(fen - s.left,'fix',dayNow(),`남은 현금을 ${Spend.yuan(fen)}위안으로 맞췄어요.`); };
      fix.append(count.label,set); more.append(el('summary','세어 본 돈과 다를 때'),fix); body.append(more);
      const ul = el('ul',null,'items purse-log'); ul.append(...[...cash].sort((a,b) => a.date < b.date ? 1 : -1).map(c => { const li = el('li',null,'item'), text = el('span',null,'names'), what = c.kind === 'in' ? '넣은 돈' : '맞춘 돈', much = `${c.fen < 0 ? '-' : ''}${Spend.yuan(Math.abs(c.fen))}위안`, del = button('지우기',() => { if (!confirm(`${shortDay(c.date)}에 ${what} ${much}을 지울까요?`)) return; if (saveSpend(() => Purse.drop(c.id))) { writeCash(); notice('지웠어요.'); } },'btn-text btn-danger'); text.append(el('strong',much),el('span',`${shortDay(c.date)}, ${what}`,'sub')); del.setAttribute('aria-label',`${shortDay(c.date)} ${what} ${much} 지우기`); li.append(text,del); return li; }));
      body.append(el('h3','넣은 기록','area'),ul);
    }
    if (!s) money.input.focus();
  }
  // 지출에 붙인 사진. 넓은 자리에만 두므로 읽기 전에는 종류 그림이 보인다.
  function thumbOf(r,face) {
    if (!Album.ids(r.id).length) return;
    const put = list => { const d = list?.[0]?.data; if (!goodShot(d)) return; const img = el('img'); img.alt = ''; img.src = d; face.replaceChildren(img); face.classList.add('has-photo'); }, now = Album.peek(r.id);
    if (now) return put(now); face.fill = () => Album.load(r.id).then(put).catch(() => { /* 종류 그림이 그대로 보인다. */ }); if (near) near.observe(face); else face.fill();
  }
  function renderSpend(tab) {
    const box = $('spend'), top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), dock = el('div',null,'dock'), { rate, items, error } = readSpend(), list = Spend.trips(items), t = list.find(t => t.from === spendTrip) || list[0], all = tab === 'all';
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); box.tabIndex = -1;
    if (error) { box.replaceChildren(top,el('h1','쓴 돈'),el('p',error,'error')); return; }
    if (all && t) {
      const days = Spend.days(t.items), mean = Math.max(1,Math.round(t.total / days.length / 100)) * 100, bars = el('ul',null,'spend-bars'), label = el('label','1위안을 몇 원으로 계산할까요?','field'), input = el('input'), wrong = el('span',null,'error');
      for (const k of Spend.kinds(t.items)) { const li = el('li'), head = el('div'), bar = el('span',null,'spend-bar'), fill = el('span'); head.append(el('span',k.ko),el('strong',`${Spend.yuan(k.total)}위안`)); fill.style.width = `${Math.max(1,k.part * 100)}%`; bar.append(fill); li.append(head,bar); bars.append(li); }
      input.inputMode = 'decimal'; input.maxLength = 8; input.autocomplete = 'off'; input.placeholder = '환전한 값, 비우면 위안만 보여요'; input.value = rate || ''; input.enterKeyHint = 'done'; wrong.hidden = true; wrong.setAttribute('role','alert');
      input.onchange = () => { const n = Spend.rateOf(input.value); if (n === null) { wrong.textContent = '숫자로 적어 주세요. 예: 200'; wrong.hidden = false; input.setAttribute('aria-invalid','true'); return; } if (saveSpend(() => Spend.rate(n))) notice(n ? `1위안을 ${n}원으로 계산해요.` : '위안만 보여 줘요.'); };
      input.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) input.blur(); };
      label.append(input,wrong);
      box.replaceChildren(top,el('h1','모아 보기'),el('p',`${tripName(t)}, ${tripSpan(t)}`,'sub'),el('p','하루 평균','sub gap'),el('p',`약 ${Spend.yuan(mean)}위안`,'spend-total'),el('p',[Spend.won(mean,rate),`적은 날 ${days.length}일 기준`].filter(Boolean).join(', '),'sub'),el('h2','어디에 썼나','area'),bars,label,button('글로 복사하기',() => copy(Spend.report(t,rate,tripName(t))),'btn-line btn-big btn-wide')); return;
    }
    dock.append(button('쓴 돈 적기',() => writeSpend(),'btn-fill btn-big'));
    if (!t) { box.replaceChildren(top,el('h1','쓴 돈'),el('p','금액만 적으면 날짜별로 모아 더해 줘요. 이 기기에만 저장해요.','sub'),...purseRows(null,true,items),dock); return; }
    top.append(button('모아 보기',() => go('/spend/all'),'btn-text'));
    const parts = [top,el('h1','쓴 돈')];
    if (list.length > 1) { const label = el('label',null,'field spend-trip'), pick = el('select'); pick.setAttribute('aria-label','여행 고르기'); pick.append(...list.map(x => { const o = el('option',`${tripName(x)}, ${x.from.slice(0,4)}년 ${tripSpan(x)}`); o.value = x.from; return o; })); pick.value = t.from; pick.onchange = () => { spendTrip = pick.value; renderSpend(); $('spend').querySelector('select').focus(); }; label.append(pick); parts.push(label); }
    else parts.push(el('p',`${tripName(t)}, ${tripSpan(t)}`,'sub'));
    parts.push(el('p',`${Spend.yuan(t.total)}위안`,'spend-total'),rate ? el('p',Spend.won(t.total,rate),'sub') : button('원으로도 보기',() => go('/spend/all'),'btn-text undo'),...purseRows(t,t === list[0],items));
    for (const d of Spend.days(t.items)) {
      const h = el('h2',d.date === dayNow() ? `오늘, ${Spend.dayText(d.date)}` : Spend.dayText(d.date),'area spend-day'), ul = el('ul',null,'items'); h.append(el('span',`${Spend.yuan(d.total)}위안`));
      ul.append(...d.items.map(r => { const li = el('li',null,'item'), row = button('',() => writeSpend({ row:r }),'place'), face = el('span',null,'cat'), text = el('span',null,'names'); face.innerHTML = svg(Spend.KINDS.find(k => k[0] === r.kind)[2]); thumbOf(r,face); text.append(el('strong',Spend.titleOf(r)),el('span',Spend.about(r),'sub')); row.append(face,text,el('span',Spend.yuan(r.fen),'end spend-sum')); row.setAttribute('aria-label',`${Spend.titleOf(r)}, ${Spend.yuan(r.fen)}위안, ${Spend.about(r)}. 고치기`); li.append(row); return li; })); parts.push(h,ul);
    }
    box.replaceChildren(...parts,dock);
  }
  // 적기와 고치기. 금액만 적으면 저장된다.
  function writeSpend({ row = null, place = null, day = '' } = {}) {
    const doc = readSpend(); if (doc.error) return notice(doc.error);
    const body = sheet(row ? '쓴 돈 고치기' : '쓴 돈 적기'), form = el('form'), money = el('label','얼마 썼어요? (위안)','field spend-money'), input = el('input'), worth = el('p',null,'sub'), wrong = el('span',null,'error'), ops = el('div',null,'spend-ops');
    const last = doc.items.at(-1), code = row ? row.city : place ? cityOf(place) : city, draft = row ? { ...row } : { kind:Spend.kindFor(place?.category) || 'eat', pay:last?.pay || 'alipay', place:place?.id || '', name:place?.ko || '', memo:'', date:day || dayNow() };
    let touched = Boolean(row || place); worth.setAttribute('aria-live','polite');
    input.type = 'text'; input.inputMode = 'decimal'; input.maxLength = 60; input.autocomplete = 'off'; input.placeholder = '0'; input.value = row ? Spend.yuan(row.fen) : ''; wrong.hidden = true; wrong.setAttribute('role','alert');
    const paintWorth = () => { const fen = Spend.calc(input.value); worth.textContent = fen ? [Spend.isSum(input.value) && `= ${Spend.yuan(fen)}위안`,Spend.won(fen,doc.rate)].filter(Boolean).join(', ') : ''; }; input.oninput = () => { wrong.hidden = true; input.removeAttribute('aria-invalid'); paintWorth(); }; paintWorth(); money.append(input,wrong);
    // 휴대폰의 숫자 자판에는 셈 부호가 없어 버튼으로 넣는다. 자판이 내려가지 않게 칸의 초점을 지킨다.
    ops.setAttribute('role','group'); ops.setAttribute('aria-label','셈하기');
    for (const [sign,name] of [['+','더하기'],['-','빼기'],['×','곱하기'],['÷','나누기']]) { const b = button(sign === '-' ? '−' : sign,() => { const s = input.value.trim().replace(/[+\-−×x*÷/]+$/i,''); if (s) input.value = s + sign; input.focus(); input.setSelectionRange(input.value.length,input.value.length); input.oninput(); },'btn-line'); b.setAttribute('aria-label',name); b.onpointerdown = e => e.preventDefault(); ops.append(b); }
    // 사진 한 장. 새로 고르거나 뺐을 때만 저장할 때 건드린다.
    const pics = el('div',null,'spend-photo'), had = row ? Album.ids(row.id).length > 0 : false; let shot = null, swapped = false, url = '';
    const paintShot = () => {
      const src = shot?.file ? url ||= URL.createObjectURL(shot.file) : shot?.data, label = el('label',src ? '사진 바꾸기' : '영수증이나 산 것 사진 넣기','pick-add is-wide'), file = el('input'); file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp'; label.append(file);
      const drop = () => { if (url) URL.revokeObjectURL(url); url = ''; }; file.onchange = () => { if (!file.files[0]) return; drop(); shot = { file:file.files[0] }; swapped = true; paintShot(); }; if (!src) { pics.replaceChildren(label); return; }
      const img = el('img'); img.src = src; img.alt = '이 지출의 사진'; img.onerror = () => { if (!shot?.file) return; drop(); shot = null; paintShot(); notice('사진을 열 수 없어요.'); }; pics.replaceChildren(img,label,button('사진 빼기',() => { drop(); shot = null; swapped = true; paintShot(); pics.querySelector('input').focus(); },'btn-text'));
    };
    if (Album.usable) { paintShot(); if (had) Album.load(row.id).then(list => { if (!swapped && list[0]) { shot = list[0]; paintShot(); } }).catch(() => { /* 사진을 못 읽어도 금액은 고칠 수 있다. */ }); }
    const chips = (name,list,key) => { const box = el('div',null,'choices'), all = list.map(([id,ko,icon]) => { const b = button('',() => { draft[key] = id; if (key === 'kind') touched = true; paint(); },'btn-line'); if (icon) b.innerHTML = svg(icon); b.append(ko); b.dataset.id = id; return b; }), paint = () => all.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.id === draft[key]))); box.setAttribute('role','group'); box.setAttribute('aria-label',name); box.append(...all); paint(); return [box,paint]; };
    const [kinds,paintKinds] = chips('종류',Spend.KINDS,'kind'), [pays] = chips('결제',Spend.PAYS,'pay'); kinds.classList.add('spend-kinds');
    // 어디서: 일정과 가볼 곳에서 고른다. 장소에서 열었으면 그 장소가 들어 있다.
    const where = el('label','어디서','field'), pick = el('select'), spots = new Map(), planned = current(code).ids.map(find).filter(Boolean), bed = stayOf(code);
    if (draft.place) spots.set(draft.place,draft.name || find(draft.place)?.ko || '');
    const add = (title,ps) => { const rows = ps.filter(p => p.ko && !spots.has(p.id)); if (!rows.length) return; const g = el('optgroup'); g.label = title; for (const p of rows) { spots.set(p.id,p.ko); const o = el('option',p.ko); o.value = p.id; g.append(o); } pick.append(g); };
    const blank = el('option','고르지 않음'); blank.value = ''; pick.append(blank); if (draft.place) { const o = el('option',spots.get(draft.place)); o.value = draft.place; pick.append(o); }
    add('지금 일정',planned); add('숙소',bed ? [bed] : []); add('가볼 곳',mineToo().filter(p => cityOf(p) === code && choice(p)?.state === 'want')); pick.value = draft.place;
    pick.onchange = () => { draft.place = pick.value; draft.name = spots.get(pick.value) || ''; const p = pick.value && (find(pick.value) || (bed?.id === pick.value ? bed : null)), kind = p && Spend.kindFor(p.category); if (kind && !touched) { draft.kind = kind; paintKinds(); } }; where.append(pick);
    const when = el('label','날짜','field'), date = el('input'); date.type = 'date'; date.required = true; date.value = draft.date; date.onchange = () => { draft.date = date.value; }; when.append(date);
    const memo = el('label','메모 (안 적어도 돼요)','field'), note = el('input'); note.maxLength = 100; note.autocomplete = 'off'; note.value = draft.memo; memo.append(note);
    const save = button('저장',null,'btn-fill btn-big btn-wide spend-save'); save.type = 'submit'; form.noValidate = true;
    form.onsubmit = async e => {
      e.preventDefault(); if (save.disabled) return; const fen = Spend.calc(input.value);
      if (!fen) { wrong.textContent = '쓴 금액을 숫자로 적어 주세요.'; wrong.hidden = false; input.setAttribute('aria-invalid','true'); input.focus(); return; }
      if (!date.value) { notice('날짜를 골라 주세요.'); date.focus(); return; }
      const next = { id:row?.id || `spend-${newUuid()}`, city:code, date:date.value, fen, kind:draft.kind, pay:draft.pay, place:draft.place, name:draft.name, memo:note.value.trim() };
      let album = null;
      if (swapped && (shot || had)) {
        save.disabled = true; save.textContent = '사진을 담고 있어요';
        try { album = await Album.put(next.id,shot ? [{ data:await window.OwnerGuide.resizePhoto(shot.file) }] : []); } catch (err) { save.disabled = false; save.textContent = '저장'; notice(err.message); return; }
      }
      if (!saveSpend(() => Spend.put(next))) { try { await album?.undo(); } catch { /* 남은 사진은 여행 기록을 열 때 치운다. */ } save.disabled = false; save.textContent = '저장'; return; }
      await album?.done(); if (form.isConnected) $('sheet').close(); if (here.name === 'spend') { spendTrip = Spend.trips(readSpend().items).find(t => t.items.some(r => r.id === next.id))?.from || ''; renderSpend(); } 
      const { budgets, cash } = readPurse(), rows = readSpend().items, b = budgets.find(x => x.from <= next.date && next.date <= x.to), c = next.pay === 'cash' && Purse.cashState(cash,rows);
      notice([row ? `${Spend.yuan(fen)}위안으로 고쳤어요.` : `${Spend.yuan(fen)}위안을 적었어요.`,b && `${budgetLine(Purse.budgetState(b,rows,dayNow()))}.`,c && `${cashLine(c)}.`].filter(Boolean).join(' '));
    };
    form.append(money,ops,worth,kinds,where,when,el('p','결제','spend-pay'),pays,memo,...Album.usable ? [pics] : []);
    if (row) form.append(button('지우기',() => { if (!confirm(`‘${Spend.titleOf(row)}’ ${Spend.yuan(row.fen)}위안을 지울까요?`)) return; $('sheet').close(); if (saveSpend(() => Spend.drop(row.id))) { Album.drop(row.id).catch(() => { /* 남은 사진은 여행 기록을 열 때 치운다. */ }); notice('지웠어요.'); } },'btn-text btn-danger btn-wide'));
    form.append(save); body.append(form); input.focus();
  }
  const newUuid = () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = Array.from(b,x => x.toString(16).padStart(2,'0')).join(''); return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`; };
  /* 택시 답장(reply.js). 고르면 중국어를 복사한다. 번호와 붙여 넣은 말은 저장하지 않는다. */
  const reply = { heard:'', last:'', values:{}, city:'', picked:false };
  function renderReply() {
    const { SLOTS, GROUPS, write, read } = window.Reply, box = $('talk'), top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), label = el('label','기사가 보낸 말','field'), input = el('input'), heard = el('div'), lists = el('div');
    if (reply.city !== city) { reply.city = city; reply.picked = false; reply.last = ''; }
    const o = originOf(), usable = p => p && !p.me && p.cn ? { ko:p.ko, cn:p.cn } : null, bed = stayOf(city);
    // 내 위치가 기준이면 숙소 앞에 있다고 넘겨짚지 않는다. 숙소에서 200m 안일 때만 숙소를 넣는다.
    if (!reply.picked) reply.values.place = o?.me ? bed && coords(bed) && distance(o,bed) <= .2 ? usable(bed) : null : usable(o) || usable(bed);
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back);
    const send = async id => {
      const s = write(id,reply.values);
      if (!s.cn) { if (s.slot === 'place') pickPlace(id); else { lists.querySelector('[data-slot="tail"]')?.focus(); notice('끝 네 자리를 먼저 적어 주세요.'); } return; }
      reply.last = id; paint(); const row = [...box.querySelectorAll(`[data-reply="${id}"]`)].find(n => n.offsetParent); row?.focus({ preventScroll:true });
      try { await navigator.clipboard.writeText(s.cn); notice('복사했어요. 기사 대화창에 붙여 넣으세요.'); } catch { copy(s.cn); }
    };
    const pickPlace = id => {
      const body = sheet('어디 앞에 있나요?'), find = el('label',null,'field'), q = el('input'), list = el('div'), pool = [...hubs.filter(h => cityOf(h) === city),...mineToo().filter(p => cityOf(p) === city && !p.hotel)].filter(p => p.cn);
      q.type = 'search'; q.placeholder = '장소, 호텔, 역 이름으로 찾기'; q.autocomplete = 'off'; q.setAttribute('aria-label','지금 있는 곳 찾기'); find.append(q);
      const show = () => {
        const typed = q.value.trim(), saved = pool.filter(p => choice(p)?.state === 'want' || inTrip(p)), by = new Map(o?.me ? byKm([...bed ? [bed] : [],...pool],o).filter(r => r.km <= 1).slice(0,8).map(r => [r.p,r.km]) : []), hits = norm(typed) ? [...search(pool,typed),...findHotels(hotelsIn(city).filter(p => p.cn),typed)].sort((a,b) => a.rank - b.rank).slice(0,40).map(r => r.p) : [...new Set([...by.keys(),bed,...saved])].filter(p => p?.cn), ul = el('ul',null,'items');
        list.replaceChildren(); if (!hits.length) { list.append(el('p',typed ? `${cities.get(city)}에서 ‘${typed}’에 맞는 곳을 찾지 못했어요.` : '지금 있는 건물이나 가게 이름을 적어 주세요.','none')); return; }
        ul.append(...hits.map(p => { const li = el('li',null,'item'), row = button('',() => { reply.values.place = { ko:p.ko, cn:p.cn }; reply.picked = true; $('sheet').close(); send(id); },'place'), text = el('span',null,'names'); text.append(el('strong',p.ko),el('span',[by.has(p) && `내 위치에서 ${far(by.get(p))}`,p.stay ? '내 숙소' : p.area,p.category].filter(Boolean).join(', '),'sub')); row.append(catIcon(p),text); li.append(row); return li; })); list.append(ul);
      };
      q.oninput = show; show(); body.append(find,list);
    };
    const line = id => {
      const s = write(id,reply.values), li = el('li',null,'item reply'), row = button('',() => send(id),'place'), text = el('span',null,'names'); row.dataset.reply = id;
      text.append(el('strong',s.ko)); row.append(text,el('span',reply.last === id ? '다시 복사' : '복사','end')); li.append(row);
      if (s.slot === 'place') li.append(button(reply.values.place ? '다른 곳 고르기' : '있는 곳 고르기',() => pickPlace(id),'btn-line reply-slot'));
      else if (s.slot === 'tail') { const n = el('input',null,'reply-slot'); n.type = 'text'; n.inputMode = 'numeric'; n.maxLength = 4; n.autocomplete = 'off'; n.placeholder = '0000'; n.value = reply.values.tail || ''; n.dataset.slot = 'tail'; n.setAttribute('aria-label','휴대폰 번호 끝 네 자리'); n.oninput = () => { n.value = reply.values.tail = n.value.replace(/\D/g,''); text.querySelector('strong').textContent = write(id,reply.values).ko; }; li.append(n); }
      else if (s.slot) { const pick = el('select',null,'reply-slot'), [name,list,first] = SLOTS[s.slot]; pick.setAttribute('aria-label',name); pick.append(...list.map(([v,ko]) => { const n = el('option',ko); n.value = v; return n; })); pick.value = reply.values[s.slot] || first; pick.onchange = () => { reply.values[s.slot] = pick.value; text.querySelector('strong').textContent = write(id,reply.values).ko; }; li.append(pick); }
      if (reply.last === id && s.cn) { const done = el('div',null,'reply-done'); done.append(zh('p',s.cn)); if (chinese()) done.append(button('소리로 들려주기',() => speak(s.cn),'btn-text')); li.append(done); }
      return li;
    };
    const paintHeard = () => {
      const typed = reply.heard.trim(), { means, replies, chinese:han } = read(typed); heard.replaceChildren(); if (!typed) return;
      if (!means.length) { heard.append(el('p',han ? '앱이 아는 말이 없어요. 번역 앱에 붙여 넣어 보세요. 급하면 아래에서 바로 답장하세요.' : '기사가 보낸 중국어를 그대로 붙여 넣어 주세요.','none')); return; }
      const ul = el('ul',null,'reply-means'); ul.append(...means.map(m => el('li',m))); heard.append(el('p','이런 말이 들어 있어요. 글 전체를 번역한 것은 아니에요.','sub'),ul);
      if (replies.length) { const list = el('ul',null,'items'); list.append(...replies.map(line)); heard.append(el('h2','이렇게 답해 보세요','area'),list); }
    };
    const paint = () => { paintHeard(); lists.replaceChildren(...GROUPS.flatMap(([title,rows]) => { const ul = el('ul',null,'items'); ul.append(...rows.map(r => line(r[0]))); return [el('h2',title,'area'),ul]; })); };
    input.type = 'search'; input.value = reply.heard; input.placeholder = '여기에 붙여 넣으면 뜻을 알려 줘요'; input.autocomplete = 'off'; input.oninput = () => { reply.heard = input.value; paintHeard(); }; label.append(input);
    paint(); box.tabIndex = -1; box.replaceChildren(top,el('h1','택시 답장'),el('p','누르면 중국어가 복사돼요. 기사 대화창에 붙여 넣으세요.','sub'),label,heard,lists);
  }
  // 휴대폰에 중국어 목소리가 있을 때만 소리로 들려준다. 목록이 늦게 오면 그때 버튼을 보인다.
  const chinese = () => { try { return speechSynthesis.getVoices().find(v => /^(zh|cmn)([-_](CN|Hans)|$)/i.test(v.lang)); } catch { return null; } };
  function speak(text) { const u = new SpeechSynthesisUtterance(text); u.voice = chinese(); u.lang = 'zh-CN'; u.rate = .85; speechSynthesis.cancel(); speechSynthesis.speak(u); }
  function renderSay(group,i) {
    const s = sayOf(group,i), top = el('div',null,'detail-top'), face = el('div',null,group === 'massage' && i === 'hurt' ? 'plate is-hurt' : 'plate'), foot = el('div',null,'dock');
    const back = button('',() => history.state?.d > 0 ? history.back() : go(Object.hasOwn(SETS,group) ? SETS[group][1] : '/talk/' + group,true),'btn-text back'); back.innerHTML = `${svg('<path d="M6 6l12 12M18 6 6 18"/>')}닫기`;
    top.append(back,el('p','상대에게 화면을 보여 주세요','sub')); face.append(zh('p',s.cn.replace(/。(?=.)/g,'。\n'),s.cn.length > 6 ? 'plate-name is-long' : 'plate-name'));
    if (s.ask.length) { const asks = el('div',null,'plate-asks'), row = el('div'); row.append(...s.ask.map(([cn,ko]) => { const n = el('span'); n.append(zh('b',cn),ko); return n; })); asks.append(zh('p','请用手指一下您的回答'),row); face.append(asks); }
    if (s.counts) {
      const row = el('div',null,'talk-count'), step = (label,path,by) => { const b = iconButton(label,path,() => { people += by; renderSay(group,i); [...$('show').querySelectorAll('.talk-count button')].find(b => b.title === label && !b.disabled)?.focus(); }); b.disabled = people + by < 1 || people + by > window.Talk.MOST; return b; };
      const count = el('strong',`${people}명`); count.setAttribute('aria-live','polite'); row.append(step('한 명 줄이기','M6 12h12',-1),count,step('한 명 늘리기','M6 12h12M12 6v12',1)); foot.append(row);
    }
    foot.append(el('p',s.ko,'talk-ko'),el('p',`이렇게 읽어요: ${s.say}`,'sub')); if (s.ask.length) foot.append(el('p','상대가 대답을 손가락으로 가리켜 줄 거예요.','sub')); if (s.note) foot.append(el('p',s.note,'sub'));
    const voice = button('중국어 소리로 들려주기',() => speak(s.cn),'btn-line btn-big'); voice.hidden = !chinese(); foot.append(voice,button('중국어 복사',() => copy(s.cn),'btn-line btn-big'));
    if (voice.hidden && 'speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged',() => { voice.hidden = !chinese(); },{ once:true });
    $('show').tabIndex = -1; $('show').replaceChildren(top,face,foot);
  }

  /* 길찾기 화면(#/way). 출발지와 도착지를 골라 고덕지도로 넘긴다. 경로는 고덕지도가 찾는다. */
  const HERE = { id:'here', ko:'현재 위치' }, hubs = Array.isArray(window.HUBS) ? window.HUBS : [];
  const MODES = [['car','택시·자동차'],['bus','대중교통'],['walk','걷기'],['ride','자전거']];
  let way = null; // null이면 숙소나 현재 위치에서 출발하는 새 화면으로 시작한다.
  const freshWay = () => ({ from:stayAt(city) || HERE, to:null, mode:null });
  const sameAsPlace = h => places.some(p => p.cn === h.cn && cityOf(p) === cityOf(h)); // 장소로도 있는 선착장은 찾기에 한 번만 나온다.
  const spot = id => find(id) || hubs.find(h => h.id === id);
  // 배로만 들어가는 섬의 장소면 배 타는 곳을 돌려준다. 길찾기는 섬이 아니라 그곳으로 연다.
  const gate = p => { const g = p && window.FERRY && Object.hasOwn(window.FERRY,p.area || '') && spot(window.FERRY[p.area]); return g && cityOf(g) === cityOf(p) ? g : null; };
  const crosses = (a,b) => Boolean(gate(a)) !== Boolean(gate(b));
  // 두 곳 사이의 거리. 배로 건너는 구간은 배 타는 곳까지만 센다.
  const legKm = (a,b) => crosses(a,b) ? distance(gate(a) || a,gate(b) || b) : distance(a,b);
  // 한 건물이나 같은 길에 있는 두 곳. 위치가 같으므로 거리 대신 그렇게 알린다.
  const together = (a,b) => (a.inside || b.inside) && (a.inside || a) === (b.inside || b) ? '같은 건물에 있어요' : (a.by || b.by) && (a.by || a) === (b.by || b) ? '바로 근처예요' : '';
  const far = km => km < .995 ? `${Math.max(10,Math.round(km*100)*10)}m` : `${km.toFixed(1)}km`;
  const NEAR = 1.5; // 이 거리(km)까지는 걷는 시간도 알려 준다.

  /* 숙소. 도시마다 한 곳을 정해 두고 길찾기 화면의 출발지로 쓴다. */
  const areaNear = (p,within = 3) => { let best = null, least = within; for (const q of places) if (cityOf(q) === cityOf(p) && q.area && coords(q)) { const km = distance(p,q); if (km < least) { least = km; best = q; } } return best ? `${best.area} 근처` : ''; };
  function stayOf(code) { const s = Object.hasOwn(stays,code) ? stays[code] : null; return s && { ...s, id:'stay-' + code, city:code, category:'숙소', stay:true }; }
  const stayLine = s => s.near ? `${spot(s.near)?.ko || '가까운 장소'} 근처로 등록했어요` : !coords(s) ? '지도 위치는 몰라요. 이름으로 찾아요' : areaNear(s) || '등록한 숙소';
  function saveStay(code, p, after) {
    try { window.OwnerGuide.setStay(code,p && { ko:p.ko.trim(), cn:(p.cn || '').trim(), address:(p.address || '').trim(), lon:p.lon ?? null, lat:p.lat ?? null, near:p.near || '' }); }
    catch (e) { notice(e.message || '숙소를 저장하지 못했어요.'); return; }
    $('sheet').close(); notice(p ? '숙소를 등록했어요.' : '숙소를 지웠어요.'); after?.();
  }
  function renderStay() {
    const bed = stayOf(city), row = button('',() => bed ? openStay() : pickStay(city,() => $('stay').querySelector('button')?.focus({ preventScroll:true })),'place'), text = el('span',null,'names');
    row.setAttribute('aria-haspopup','dialog');
    text.append(el('strong',bed ? bed.ko : '숙소 등록하기'),el('span',bed ? `숙소, ${stayLine(bed)}` : '등록하면 장소마다 숙소에서 가는 길을 찾을 수 있어요','sub'));
    row.append(catIcon({ category:'숙소' }),text); $('stay').replaceChildren(row);
  }
  function openStay() {
    const bed = stayOf(city), code = city, body = sheet(bed.ko), acts = el('div',null,'choices-list');
    if (bed.cn) body.append(paren(bed.cn,'sub')); body.append(el('p',stayLine(bed),'sub'));
    if (coords(bed)) acts.append(button('숙소로 가는 길',() => { way = { from:HERE, to:bed, mode:null }; go('/way'); },'btn-fill btn-big')); else { if (bed.cn) acts.append(amapFind(bed,'고덕지도에서 찾기','btn-fill btn-big')); acts.append(button('가까운 곳 정하기',() => writeStay(code,bed.ko,null,bed),'btn-line btn-big')); }
    if (bed.cn || bed.address) acts.append(button('중국어로 보여주기',() => go('/show/' + bed.id),'btn-line btn-big'));
    acts.append(button('첫날 준비',() => go('/first'),'btn-line btn-big'),button('다른 숙소로 바꾸기',() => pickStay(code),'btn-line btn-big'),button('숙소 지우기',() => { if (confirm(`‘${bed.ko}’ 숙소 등록을 지울까요?`)) saveStay(code,null); },'btn-text btn-danger btn-wide'));
    acts.classList.add('gap'); body.append(acts);
  }
  // 지도 위치가 없는 호텔도 이름과 주소로 등록한다. 거리와 길찾기의 출발지로는 쓰지 않는다. 가까운 곳은 나중에 정할 수 있다.
  const useStay = (code,p,after) => saveStay(code,p,after), stayAt = code => { const s = stayOf(code); return s && coords(s) ? s : null; };
  function pickStay(code, after) {
    const body = sheet(`${cities.get(code)} 숙소 고르기`), label = el('label',null,'field'), input = el('input'), list = el('div',null,'after');
    input.type = 'search'; input.placeholder = '한국어, 영어, 중국어 이름'; input.autocomplete = 'off'; input.setAttribute('aria-label','숙소 이름으로 찾기'); label.append(input);
    const pool = [...personal.filter(p => cityOf(p) === code && coords(p)),...hotelsIn(code)], FIRST = 20;
    const paint = () => {
      const q = norm(input.value).replace(/호텔$/,'') || norm(input.value), ul = el('ul',null,'items'); list.replaceChildren();
      const hits = q ? [...search(pool.filter(p => !p.hotel),input.value),...findHotels(hotelsIn(code),input.value.trim().replace(/\s*호텔$/,'') || '호텔')].sort((a,b) => !norm(a.p.ko).includes(norm(input.value)) - !norm(b.p.ko).includes(norm(input.value)) || a.rank - b.rank).map(r => r.p) : pool.slice(0,FIRST);
      for (const p of hits.slice(0,60)) {
        const li = el('li',null,'item'), row = button('',() => useStay(code,p,after),'place'), text = el('span',null,'names');
        text.append(el('strong',p.ko)); if (p.cn && p.cn !== p.ko) text.append(paren(p.cn,'sub')); const at = p.hotel ? p.area : areaNear(p); if (at) text.append(el('span',at,'sub'));
        row.append(catIcon(p),text); li.append(row); ul.append(li);
      }
      if (hits.length) list.append(ul); else list.append(el('p',`‘${input.value.trim()}’에 맞는 숙소가 목록에 없어요. 직접 적어 주세요.`,'none'));
      if (!q && pool.length > FIRST) list.append(el('p',`이름을 적으면 ${pool.length}곳에서 찾아요.`,'sub after'));
    };
    input.oninput = paint; paint();
    body.append(label,button('목록에 없으면 직접 적기',() => writeStay(code,input.value.trim(),after),'btn-line btn-wide'),list);
  }
  function writeStay(code, name, after, from = {}) {
    const body = sheet('숙소 직접 적기'), form = el('form'), make = (text,help,node) => { const l = el('label',text,'field'); l.append(node); if (help) l.append(el('span',help,'help')); form.append(l); return node; };
    const ko = make('숙소 이름','',el('input')), cn = make('중국어 이름 (선택)','예약 확인서에 있는 이름을 붙여 넣으세요. 택시 기사에게 보여 줄 수 있어요.',el('input')), address = make('중국어 주소 (선택)','',el('input'));
    const near = make('숙소와 가장 가까운 곳 (선택)','고르면 이곳에서 잰 거리와 길을 보여 줘요. 모르면 비워 두세요. 이름으로 찾아요.',el('select')), blank = el('option','고르기'), error = el('p',null,'error');
    ko.value = name; cn.value = from.cn || ''; address.value = from.address || ''; ko.maxLength = cn.maxLength = 120; address.maxLength = 400; ko.required = true; blank.value = ''; near.append(blank); error.setAttribute('role','alert');
    const groups = new Map([['역, 공항, 여객터미널',hubs.filter(h => cityOf(h) === code)]]);
    for (const p of [...places,...personal]) if (cityOf(p) === code && coords(p)) { const k = p.area || '그 밖의 장소'; if (!groups.has(k)) groups.set(k,[]); groups.get(k).push(p); }
    for (const [title,ps] of groups) if (ps.length) { const g = el('optgroup'); g.label = title; for (const p of ps) { const o = el('option',p.ko); o.value = p.id; g.append(o); } near.append(g); }
    near.value = from.near || ''; form.noValidate = true;
    form.onsubmit = e => {
      e.preventDefault(); const p = spot(near.value), bad = !ko.value.trim() ? [ko,'숙소 이름을 적어 주세요.'] : null;
      ko.removeAttribute('aria-invalid'); near.removeAttribute('aria-invalid');
      if (bad) { error.textContent = bad[1]; bad[0].setAttribute('aria-invalid','true'); bad[0].focus(); return; }
      saveStay(code,{ ko:ko.value, cn:cn.value, address:address.value, lon:p?.lon, lat:p?.lat, near:p?.id },after);
    };
    const send = el('button','숙소로 등록','btn-fill btn-big btn-wide'); send.type = 'submit'; const holder = el('div',null,'field'); holder.append(error); form.append(holder,send);
    body.append(form); ko.focus();
  }
  function openWay(to) {
    if (to && cityOf(to) !== city) switchCity(cityOf(to));
    way ||= freshWay();
    if (to) way = { from:!way.from || way.from.id === to.id ? stayAt(city) || HERE : way.from, to, mode:null };
    go('/way');
  }
  $('eat-open').onclick = () => go('/eat'); $('way-open').onclick = () => openWay();
  function renderWay() {
    way ||= freshWay();
    const { from, to } = way, both = from && to && from !== HERE && to !== HERE, km = both ? legKm(from,to) : 0;
    const mode = way.mode || 'car', sea = both && crosses(from,to) || from === HERE && mode !== 'walk' && gate(to);
    const top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'); back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back);
    const box = el('div',null,'way-box'), ends = el('div',null,'way-ends');
    for (const [side,label] of [['from','출발'],['to','도착']]) {
      const p = way[side], b = button('',() => pickEnd(side),'way-end'); b.dataset.side = side;
      b.append(el('span',label,'way-label'),el('strong',p ? p.ko : `${label}지 고르기`)); if (!p) b.classList.add('is-empty'); ends.append(b);
    }
    const swap = iconButton('출발과 도착 바꾸기','M8 4v15M4.500 15.500 8 19l3.500-3.500M16 20V5M12.500 8.500 16 5l3.500 3.500',() => { way = { ...way, from:to, to:from }; renderWay(); $('way').querySelector('.btn-icon').focus({ preventScroll:true }); });
    swap.disabled = from === HERE; // 고덕지도 링크는 현재 위치를 도착지로 받지 못한다.
    box.append(ends,swap);
    const modes = el('div',null,'pills way-modes'); modes.setAttribute('role','group'); modes.setAttribute('aria-label','이동 방법');
    for (const [code,name] of MODES) { const b = button(name,() => { way.mode = code; renderWay(); $('way').querySelector('.way-modes [aria-pressed=true]').focus({ preventScroll:true }); }); b.setAttribute('aria-pressed',String(code === mode)); modes.append(b); }
    const info = el('div',null,'way-info');
    if (both) info.append(el('strong',`직선거리 ${far(km)}`),el('p',mode === 'walk' ? `걸어서 약 ${walkMinutes(km)}분 걸려요. 실제 길은 더 길 수 있어요.` : `걸리는 시간과 길은 고덕지도에서 확인하세요.${km <= NEAR ? ` 걸으면 약 ${walkMinutes(km)}분이에요.` : ''}`,'sub'));
    if (sea) info.append(el('p',gate(to) ? `배로만 들어가는 섬이에요. ‘${gate(to).ko}’까지 길을 찾아요.` : `섬에서 배로 나온 뒤 ‘${gate(from).ko}’에서 길을 찾아요.`,'sub'));
    if (from === HERE) info.append(el('p','현재 위치는 휴대폰의 고덕지도가 찾아요. PC에서는 출발지를 골라 주세요.','sub'));
    for (const p of [from,to]) if (p?.by) info.append(el('p',`${p.ko}의 위치는 ‘${p.by.ko}’ 근처로 셈해요.`,'sub')); else if (p?.near) info.append(el('p',`${p.ko}의 위치는 ${spot(p.near)?.ko || '가까운 장소'} 근처로 셈해요.`,'sub'));
    if (mode === 'ride') info.append(el('p','자전거 길찾기는 휴대폰에서만 열려요.','sub'));
    const dock = el('div',null,'dock');
    if (from && to) {
      // 고덕지도는 비어 있는 쪽을 현재 위치로 본다.
      if (to.cn || to.address) dock.append(button('도착지 중국어로',() => go('/show/' + to.id),'btn-line btn-big'));
      const start = sea && gate(from) || from, end = sea && gate(to) || to;
      if (start.id !== end.id) dock.append(amap(end,'고덕지도로 보기','btn-fill btn-big',{ from:start === HERE ? null : start, mode }));
    } else dock.append(button(`${to ? '출발' : '도착'}지 고르기`,() => pickEnd(to ? 'from' : 'to'),'btn-fill btn-big'));
    $('way').tabIndex = -1; $('way').replaceChildren(top,el('h1','길찾기'),el('p',`${cities.get(city)} 안에서 찾아요.`,'sub'),box,modes,info,dock);
  }
  function pickEnd(side) {
    const other = way[side === 'from' ? 'to' : 'from'], body = sheet(side === 'from' ? '출발지 고르기' : '도착지 고르기');
    const label = el('label',null,'field'), input = el('input'), list = el('div'), here = mineToo().filter(p => cityOf(p) === city);
    input.type = 'search'; input.placeholder = '장소, 호텔, 역, 공항 이름으로 찾기'; input.autocomplete = 'off'; input.setAttribute('aria-label','장소 찾기'); label.append(input); body.append(label,list);
    const pick = p => {
      const same = other && other.id === p.id; // 같은 곳을 고르면 두 곳을 맞바꾼다.
      way = { ...way, [side]:p, ...(same && { [side === 'from' ? 'to' : 'from']:way[side] }) };
      if (way.to === HERE) way.to = null;
      $('sheet').close(); renderWay(); $('way').querySelector(`[data-side="${side}"]`)?.focus({ preventScroll:true });
    };
    const group = (title,ps) => {
      if (!ps.length) return;
      const ul = el('ul',null,'items');
      for (const p of ps) {
        const li = el('li',null,'item'), row = button('',() => pick(p),'place'), text = el('span',null,'names'), no = p !== HERE && !coords(p);
        text.append(el('strong',p.ko),el('span',p === HERE ? '고덕지도가 지금 있는 곳을 찾아요' : p.stay ? `숙소, ${stayLine(p)}` : [p.area,p.category].filter(Boolean).join(', ') || '내가 등록한 장소','sub'));
        row.append(catIcon(p),text); if (no) { row.disabled = true; row.append(el('span','지도 위치 없음','sub end')); } else if (way[side]?.id === p.id) { row.setAttribute('aria-current','true'); row.append(el('span','고른 곳','sub end')); }
        li.append(row); ul.append(li);
      }
      if (title) list.append(el('h3',title,'area')); list.append(ul);
    };
    const paint = () => {
      const q = norm(input.value), bed = stayOf(city), pool = [...bed ? [bed] : [],...hubs.filter(h => cityOf(h) === city)]; list.replaceChildren();
      if (q) {
        const hits = [...search([...pool,...here.filter(p => !p.hotel)],input.value),...findHotels(hotelsIn(city),input.value)].sort((a,b) => !coords(a.p) - !coords(b.p) || a.rank - b.rank).map(r => r.p);
        group('',hits); if (!hits.length) list.append(el('p',`${cities.get(city)}에서 ‘${input.value.trim()}’에 맞는 곳을 찾지 못했어요.`,'none')); return;
      }
      const usable = here.filter(coords), want = usable.filter(p => choice(p)?.state === 'want'), trip = usable.filter(p => inTrip(p) && !want.includes(p));
      group('',[...side === 'from' ? [HERE] : [],...bed ? [bed] : []]);
      if (!bed) list.append(button('숙소 등록하기',() => pickStay(city,() => { const s = stayAt(city); if (s) pick(s); }),'btn-line btn-wide gap'));
      group('역, 공항, 여객터미널',pool.filter(p => !p.stay)); group('가볼 곳',want); group('일정에 담은 곳',trip); group('다른 장소',usable.filter(p => !want.includes(p) && !trip.includes(p)));
    };
    input.oninput = paint; paint();
  }

  /* 거리순과 지금 여기. 기준은 내 위치, 내 숙소, 고른 장소 가운데 하나다. 내 위치는 누를 때만 한 번 읽고 이 창에만 둔다. 계산은 near.js. */
  const Near = window.Near, REACH = 60; // 이 거리(km) 안에 장소가 있어야 그 도시에 있는 것으로 본다.
  let origin = null, byDistance = false, slot = null, locating = false, lostWhy = '';
  // 숙소를 등록했으면 고르지 않아도 숙소가 기준이다.
  function originOf() {
    if (origin?.me && origin.city === city) return origin;
    const p = origin?.id && spot(origin.id); if (p && cityOf(p) === city && coords(p)) return p;
    const bed = stayOf(city); return bed && coords(bed) ? bed : null;
  }
  const originName = o => o.me ? '내 위치' : o.stay ? '내 숙소' : o.ko;
  const byKm = (ps,o) => ps.filter(p => coords(p) && p.id !== o.id).map(p => ({ p, km:legKm(o,p) })).sort((a,b) => a.km - b.km);
  function howFar({ p, km },o) {
    const way = km < .03 ? '' : km <= NEAR ? `걸어서 약 ${walkMinutes(km)}분` : `직선거리 ${far(km)}`;
    return crosses(o,p) ? `배 타는 곳까지 ${way || '바로'}` : (p.by ? `${p.by.ko} 근처${way && ', ' + way}` : way) || (p.inside || o.inside ? '같은 건물에 있어요' : '바로 앞이에요');
  }
  // 위치를 읽고 그 도시로 옮긴다. 근처에 아는 장소가 없으면(한국에서 열었을 때) 기준으로 쓰지 않는다.
  async function findMe(done) {
    if (locating) return;
    locating = true; lostWhy = ''; done(false);
    try {
      const at = await Near.locate(navigator.geolocation), best = byKm([...places],{ ...at, id:'me' })[0];
      if (!best || distance(at,best.p) > REACH) throw Error('내 위치 근처에는 등록된 도시가 없어요. 여행 전이라면 숙소나 장소를 기준으로 보세요.');
      // 섬 안에 있으면 섬의 동네를 물려받아 배를 타지 않는 거리로 센다.
      origin = { ...at, id:'me', me:true, ko:'내 위치', city:cityOf(best.p), area:gate(best.p) && distance(at,best.p) < 1.5 ? best.p.area : '' };
      locating = false; if (origin.city !== city) { notice(`${cities.get(origin.city)}에 있어서 도시를 바꿨어요.`); switchCity(origin.city); }
      done(true);
    } catch (e) { locating = false; lostWhy = e.message; done(false); }
  }
  function pickOrigin(after) {
    const body = sheet('어디를 기준으로 볼까요?'), label = el('label',null,'field'), input = el('input'), list = el('div'), first = el('div',null,'stack'), why = el('p',null,'error'), bed = stayOf(city);
    const choose = p => { origin = p.stay ? null : { id:p.id }; lostWhy = ''; $('sheet').close(); after(); };
    const me = button('내 위치로 찾기',() => findMe(ok => { if (ok) { if (body.contains(me) && $('sheet').open) $('sheet').close(); after(); return; } me.disabled = locating; me.textContent = locating ? '위치를 찾고 있어요' : '내 위치로 찾기'; why.textContent = lostWhy; }),'btn-fill btn-big');
    why.setAttribute('role','alert'); first.append(me,why,bed && coords(bed) ? button(`내 숙소 (${bed.ko})`,() => choose(bed),'btn-line btn-big') : bed ? button('내 숙소와 가까운 곳 정하기',() => writeStay(city,bed.ko,() => { origin = null; after(); },bed),'btn-line btn-big') : button('숙소 등록하기',() => pickStay(city,() => { origin = null; after(); }),'btn-line btn-big'));
    input.type = 'search'; input.placeholder = '장소, 호텔, 역 이름으로 찾기'; input.autocomplete = 'off'; input.setAttribute('aria-label','기준으로 삼을 곳 찾기'); label.append(input);
    const paint = () => {
      const typed = input.value.trim(), here = mineToo().filter(p => cityOf(p) === city && !p.hotel && coords(p)), saved = here.filter(p => choice(p)?.state === 'want' || inTrip(p));
      const hits = norm(typed) ? [...search([...hubs.filter(h => cityOf(h) === city),...here],typed),...findHotels(hotelsIn(city).filter(coords),typed)].sort((a,b) => a.rank - b.rank).slice(0,60).map(r => r.p) : saved, ul = el('ul',null,'items');
      list.replaceChildren(); if (!hits.length) { if (typed) list.append(el('p',`${cities.get(city)}에서 ‘${typed}’에 맞고 위치를 아는 곳을 찾지 못했어요.`,'none')); return; }
      if (!typed) list.append(el('h3','담아 둔 곳','area'));
      ul.append(...hits.map(p => { const li = el('li',null,'item'), row = button('',() => choose(p),'place'), text = el('span',null,'names'); text.append(el('strong',p.ko),el('span',[p.area,p.category].filter(Boolean).join(', '),'sub')); row.append(catIcon(p),text); li.append(row); return li; }));
      list.append(ul);
    };
    input.oninput = paint; paint(); body.append(first,el('p','내 위치는 누를 때만 읽고, 저장하거나 보내지 않아요.','sub after'),label,list);
  }
  function renderOrder(around) {
    const hide = $('find-tools').hidden; $('eat-row').hidden = hide || filter !== '식당'; $('origin-open').hidden = !around; if (hide) return;
    // 평소에는 동네별이다. 누르면 가까운 순, 다시 누르면 동네별로 돌아온다.
    $('by-km').setAttribute('aria-pressed',String(Boolean(around)));
    $('by-km').onclick = () => { byDistance = !around; if (around || originOf()) renderFind(); else pickOrigin(renderFind); };
    if (around) { $('origin-open').textContent = `기준: ${originName(around)}`; $('origin-open').onclick = () => pickOrigin(() => { renderFind(); $('origin-open').focus({ preventScroll:true }); }); }
  }
  // 거리마다 묶는다. 위치를 모르는 곳은 동네가 가까운 순서로 맨 뒤에 둔다.
  function paintAround(box,ps,o) {
    const rows = byKm(ps,o), towns = new Map(), group = (title,items) => { if (!items.length) return; const h = el('h2',title,'area'), ul = el('ul',null,'items'); h.append(el('span',String(items.length))); ul.append(...items); box.append(h,ul); };
    for (const { p, km } of byKm(places.filter(p => cityOf(p) === city),o)) if (p.area && !towns.has(p.area)) towns.set(p.area,km);
    let from = -1; for (const [to,title] of Near.BANDS) { group(title,rows.filter(r => r.km > from && r.km <= to).map(r => item(r.p,{ line:firstLine(r.p) || where(r.p), note:[howFar(r,o),status(r.p)].filter(Boolean).join('. '), end:keepButton(r.p) }))); from = to; }
    const town = p => p.area === '그 밖의 곳' ? Infinity : towns.get(p.area) ?? Infinity;
    group('거리를 모르는 곳',ps.filter(p => !coords(p)).sort((a,b) => town(a) === town(b) ? 0 : town(a) - town(b)).map(p => item(p,{ line:firstLine(p), note:[p.area,status(p)].filter(Boolean).join('. '), end:keepButton(p) })));
  }
  // 섬으로 건너가야 하면 배 타는 곳으로 길을 연다.
  // 걸어서 15분 안쪽이면 걷기로, 그보다 멀거나 거리를 모르면 자동차로 연다.
  const onFoot = km => Number.isFinite(km) && walkMinutes(km) <= 15;
  function roadTo(p, o, cls = 'btn-text') {
    const to = o && gate(p) && crosses(o,p) ? gate(p) : p, foot = o && coords(o) && coords(to) && to === p && onFoot(legKm(o,p)), a = coords(to) ? amap(to,foot ? '걸어가기' : '길찾기',cls,{ ...(o && !o.me && { from:o }), mode:foot ? 'walk' : 'car' }) : amapFind(p,'이름으로 찾기',cls); a.setAttribute('aria-label',`${p.ko} ${a.textContent}`); if (p.by && !/btn-big/.test(cls)) a.textContent = a.textContent.replace('근처까지 ',''); return a; // 목록에는 옆에 ‘신위부로 근처’가 적혀 있다.
  }
  const paintNear = () => basePath === '/eat' ? renderEat() : basePath === '/first' ? renderFirst() : renderNear();
  /* 첫날 준비. 숙소 하나로 도착 첫날에 쓸 것을 모은다. 도착하는 곳은 이 기기에만 기억한다. */
  const ARRIVE = 'china.fieldnotes.arrival.v1', LOCAL_PORT = ['hub-yt-penglai-port','hub-yt-changdao-port','hub-wh-liugongdao']; // 섬으로만 가는 배
  const arrivals = code => hubs.filter(h => cityOf(h) === code && !LOCAL_PORT.includes(h.id)).sort((a,b) => (b.category === '공항') - (a.category === '공항') || (b.category === '여객터미널') - (a.category === '여객터미널'));
  let arrived = {}; try { const v = JSON.parse(localStorage.getItem(ARRIVE)); if (v && typeof v === 'object' && !Array.isArray(v)) arrived = v; } catch { /* 처음부터 고른다. */ }
  function renderFirst() {
    const box = $('near'), bed = stayOf(city), held = box.contains(document.activeElement) && document.activeElement.dataset, tag = (b,name) => { b.dataset.at = name; return b; };
    const top = el('div',null,'detail-top'), back = button('',() => history.state?.d > 0 ? history.back() : go('/find',true),'btn-text back'), part = (title,...nodes) => { const s = el('section',null,'near-part first-part'); s.append(el('h2',title),...nodes); box.append(s); };
    const again = () => { switchCity(city); $('near').querySelector('[data-at="stay"]')?.focus({ preventScroll:true }); }, pick = (text,cls) => tag(button(text,() => pickStay(city,again),cls),'stay');
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); box.replaceChildren(top,el('h1','첫날 준비'));
    if (!bed) {
      const list = el('ul',null,'first-list'); list.append(...['공항이나 항구에서 숙소까지 가는 길','택시 기사에게 보여 줄 중국어 이름과 주소','호텔에서 할 말','숙소 근처에서 첫 끼 먹을 곳'].map(t => el('li',t)));
      box.append(el('p',`${cities.get(city)} 숙소만 고르면 도착해서 바로 쓸 것을 모아 줘요.`),list,stack(pick('숙소 고르기','btn-fill btn-big')),el('p','고른 숙소는 이 기기에만 저장해요.','sub after'));
    } else {
      const name = el('div',null,'first-stay'), text = el('div'); text.append(el('strong',bed.ko),el('span',stayLine(bed),'sub')); name.append(text,pick('바꾸기','btn-text')); box.append(name);
      const gates = arrivals(city), from = gates.find(h => h.id === arrived[city]) || gates[0], ready = coords(bed), label = el('label','도착하는 곳','field'), select = tag(el('select'),'from');
      select.append(...gates.map(h => { const o = el('option',h.ko); o.value = h.id; return o; })); select.value = from.id; label.append(select);
      select.onchange = () => { arrived = { ...arrived, [city]:select.value }; try { localStorage.setItem(ARRIVE,JSON.stringify(arrived)); } catch { /* 이번 방문에는 기억한다. */ } renderFirst(); };
      if (ready) { const acts = el('div',null,'choices'); acts.append(amap(bed,'택시로 가는 길','btn-fill',{ from }),amap(bed,'대중교통으로','btn-line',{ from, mode:'bus' })); part('숙소까지 가기',label,el('p',`직선거리 ${far(distance(from,bed))}예요. 실제 길은 더 길어요.${bed.near ? ` 숙소의 정확한 위치를 몰라서 ${spot(bed.near)?.ko || '가까운 장소'}까지 안내해요. 기사에게는 아래 중국어 화면을 보여 주세요.` : ''}`,'sub'),acts,el('p','걸리는 시간과 택시비는 고덕지도에 나와요.','sub after')); }
      else part('숙소까지 가기',el('p','숙소의 지도 위치를 몰라서 이름으로 찾아야 해요.','sub'),...(bed.cn ? [amapFind(bed,'고덕지도에서 찾기','btn-fill btn-big btn-wide gap')] : []),button('숙소와 가까운 곳 정하기',() => writeStay(city,bed.ko,again,bed),'btn-line btn-big btn-wide gap'),el('p','아는 곳이 있으면 정해 주세요. 공항에서 가는 길과 근처 식당도 나와요.','sub after'));
      const known = [bed.cn && '이름',bed.address && '주소'].filter(Boolean).join('과 ');
      part('택시에서 보여 주기',el('p',!known ? '숙소의 중국어 이름과 주소가 없어요. 예약 확인서에서 찾아 넣어 주세요.' : bed.address ? '숙소의 중국어 이름과 주소가 큰 글씨로 나와요.' : '숙소의 중국어 이름이 큰 글씨로 나와요. 주소는 몰라요. 같은 이름의 지점이 많으면 길찾기 화면도 함께 보여 주세요.','sub'),
        stack(known ? button('중국어로 크게 보여주기',() => go('/show/' + bed.id),'btn-fill btn-big') : button('직접 적기',() => writeStay(city,bed.ko,again),'btn-fill btn-big'),button('기사가 연락하면: 택시 답장',() => go('/talk/reply'),'btn-line btn-big')));
      const say = el('ul',null,'items'); say.append(...[0,1,2].map(i => { const li = el('li',null,'item'), b = button('',() => go('/say/hotel/' + i),'place'), n = el('span',null,'names'); n.append(el('strong',window.Talk.phrase('hotel',i).ko)); b.append(n,el('span','보여주기','end')); li.append(b); return li; }));
      part('호텔에서 할 말',say,button('호텔에서 쓰는 말 모두 보기',() => go('/talk/hotel'),'btn-text undo'));
      const meals = ready ? Near.pick(byKm(places.filter(p => cityOf(p) === city && p.category === '식당' && choice(p)?.state !== 'skip'),bed).map(r => ({ ...r, building:r.p.inside?.id, last:window.Food.isChain(r.p) })),null,1,3) : [];
      const close = meals.some(r => r.km <= 3);
      if (meals.length) { const ul = el('ul',null,'items'); ul.append(...meals.map(r => { const hits = window.Food.dishesOf(detailOf(r.p)?.menu); return item(r.p,{ line:hits.length ? `${detailOf(r.p).usual ? '보통 파는 메뉴' : '메뉴'}: ${dishNames(hits)}` : firstLine(r.p), note:howFar(r,bed), end:roadTo(r.p,bed) }); })); part(close ? '숙소 근처 첫 끼' : '첫 끼 먹을 곳',...(close ? [] : [el('p','숙소 3km 안에는 등록된 식당이 없어요. 그다음으로 가까운 곳이에요.','sub')]),...(bed.near ? [el('p',`${spot(bed.near)?.ko || '가까운 장소'}에서 잰 거리예요.`,'sub')] : []),ul,button('음식으로 더 찾기',() => { origin = null; go('/eat'); },'btn-line btn-big btn-wide gap')); }
      else if (ready) part('숙소 근처 첫 끼',el('p','이 숙소 근처에는 등록된 식당이 없어요.','sub'));
      box.append(el('p','인터넷이 끊겨도 이 화면과 중국어 화면은 열려요. 길찾기는 인터넷이 필요해요.','sub first-note'));
    }
    if (held?.at) box.querySelector(`[data-at="${held.at}"]`)?.focus({ preventScroll:true }); else if (held?.id) box.querySelector(`[data-id="${CSS.escape(held.id)}"]`)?.focus({ preventScroll:true });
    markRows();
  }
  /* 뭐 먹지?(food.js). 먹고 싶은 음식으로 이 도시의 식당을 찾는다. */
  const eat = { kind:'', word:'', mild:false, more:20, seen:new Set(), pick:null, city:'' };
  function renderEat() {
    const { KINDS, dishesOf, popular, choose } = window.Food, box = $('near'), o = originOf(), held = box.contains(document.activeElement) && document.activeElement.dataset, tag = (b,name) => { b.dataset.at = name; return b; };
    if (eat.city !== city) Object.assign(eat,{ kind:'', word:'', more:20, seen:new Set(), pick:null, city });
    const here = [...places,...personal].filter(p => cityOf(p) === city && p.category === '식당' && choice(p)?.state !== 'skip'), far = o ? new Map(byKm(here,o).map(r => [r.p.id,r.km])) : new Map();
    const pool = here.map(p => ({ p, km:far.get(p.id) ?? Infinity, more:detailOf(p), saved:choice(p)?.state === 'want' || inTrip(p), been:visitsOf(p).length > 0 }));
    const find = () => {
      const asked = eat.kind || eat.word.trim() || eat.mild;
      return pool.map(r => ({ ...r, hits:dishesOf(r.more?.menu,eat), sure:Boolean(r.more) && !r.more.usual })).filter(r => !asked || r.hits.length).filter(r => !eat.mild || !r.more.menu.some(d => d.ko === '덜 맵게')).sort((a,b) => o ? a.km - b.km || b.sure - a.sure : b.saved - a.saved || b.sure - a.sure);
    };
    const kinds = KINDS.filter(([id]) => pool.some(r => dishesOf(r.more?.menu,{ kind:id }).length)), change = next => { Object.assign(eat,next,{ more:20, seen:new Set(), pick:null }); renderEat(); };
    const top = el('div',null,'detail-top'), back = button('',() => history.state?.d > 0 ? history.back() : go('/near',true),'btn-text back'), base = el('div',null,'eat-base'), label = el('label',null,'field'), input = el('input'), row = el('div',null,'pills'), quick = el('div',null,'examples'), result = el('div');
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back);
    base.append(el('p',o ? `${originName(o)}에서 가까운 순` : '기준을 정하면 가까운 순으로 보여 줘요.','sub'),tag(button(o ? '기준 바꾸기' : '기준 정하기',() => pickOrigin(() => { eat.seen = new Set(); eat.pick = null; paintNear(); $('near').querySelector('[data-at="base"]')?.focus({ preventScroll:true }); }),'btn-text'),'base'));
    input.type = 'search'; input.value = eat.word; input.placeholder = '양꼬치, 꿔바로우처럼 적기'; input.autocomplete = 'off'; input.enterKeyHint = 'search'; input.dataset.at = 'word'; input.setAttribute('aria-label','먹고 싶은 음식'); label.append(input);
    row.setAttribute('role','group'); row.setAttribute('aria-label','음식 종류');
    for (const [id,name] of [['','전체'],...kinds]) { const b = tag(button(name,() => change({ kind:id, word:'' })),'kind-' + id); b.setAttribute('aria-pressed',String(eat.kind === id)); row.append(b); }
    const mild = tag(button('안 매운 것만',() => change({ mild:!eat.mild }),'btn-line eat-mild'),'mild'); mild.setAttribute('aria-pressed',String(eat.mild));
    const names = popular(pool.map(r => r.more),5); quick.hidden = Boolean(eat.word || eat.kind || eat.pick); if (names.length) { const list = el('div',null,'examples-row'); list.append(...names.map(n => tag(button(n,() => change({ word:n, kind:'' }),'btn-line'),'dish-' + n))); quick.append(el('p',`${cities.get(city)}에서 여러 집이 파는 음식`),list); }
    const dishLine = r => r.hits.length ? `${r.more.usual ? '보통 파는 메뉴' : '메뉴'}: ${dishNames(r.hits)}` : firstLine(r.p) || where(r.p), note = r => [Number.isFinite(r.km) ? howFar(r,o) : r.p.area,status(r.p)].filter(Boolean).join('. ');
    const paint = () => {
      const rows = find(), asked = eat.word.trim() || KINDS.find(k => k[0] === eat.kind)?.[1]; result.replaceChildren();
      if (!rows.length) {
        const empty = el('div',null,'empty'), acts = el('div',null,'actions'); empty.append(el('strong',`${cities.get(city)}에서 ${asked ? `‘${asked}’ 파는` : '이 조건에 맞는'} 식당을 찾지 못했어요`),el('p','다른 이름으로 적거나 종류를 골라 보세요. 메뉴를 모르는 식당은 나오지 않아요.'));
        acts.append(button('모두 보기',() => { change({ kind:'', word:'', mild:false }); $('near').querySelector('[data-at="word"]').focus({ preventScroll:true }); },'btn-fill')); empty.append(acts); result.append(empty); return;
      }
      const chosen = eat.pick && rows.find(r => r.p.id === eat.pick), roll = () => { let next = choose(rows,eat.seen); if (!next) { eat.seen = new Set(rows.length > 1 && eat.pick ? [eat.pick] : []); next = choose(rows,eat.seen); notice('다 보여 드려서 처음부터 다시 골라요.'); } eat.seen.add(next.p.id); eat.pick = next.p.id; quick.hidden = true; paint(); const h = result.querySelector('[data-at="picked"]'); h?.focus({ preventScroll:true }); const card = h?.closest('.eat-pick'); if (card && card.getBoundingClientRect().bottom + scrollY + 72 <= innerHeight) scrollTo(0,0); else card?.scrollIntoView({ block:'nearest' }); };
      if (chosen) {
        const card = el('section',null,'eat-pick'), h = tag(el('h2',chosen.p.ko),'picked'), acts = el('div',null,'choices'), dish = chosen.hits[0]; h.tabIndex = -1;
        card.append(el('p','여기 어때요?','sub'),h,el('p',dishLine(chosen)),el('p',[note(chosen),chosen.saved && '담아 둔 곳이에요'].filter(Boolean).join('. '),'eat-far'));
        acts.append(roadTo(chosen.p,o,'btn-fill'),tag(button('다시 골라 줘',roll,'btn-line'),'roll')); card.append(acts);
        const links = el('div',null,'eat-links'); links.append(button('자세히 보기',() => openDetail(chosen.p),'btn-text')); if (dish) links.append(button('메뉴 중국어로 보여주기',() => go(`/show/${chosen.p.id}/${dish.i}`),'btn-text')); card.append(links,el('p','지금 문을 열었는지는 고덕지도에서 확인하세요.','sub')); result.append(card);
      } else result.append(tag(button('못 고르겠으면 골라 줘',roll,'btn-fill btn-big btn-wide'),'roll'));
      if (eat.mild) { const p = el('p','설명에 맵다고 적힌 메뉴와 맵기를 고르는 식당을 뺐어요. 주문할 때도 한 번 더 말하세요.','sub after'); result.append(p,button('‘안 맵게 해 주세요’ 보여주기',() => go('/say/food/8'),'btn-text undo')); }
      const h = el('h2',asked ? `‘${asked}’ 파는 식당` : '식당','area'), ul = el('ul',null,'items'); h.append(el('span',String(rows.length))); ul.append(...rows.slice(0,eat.more).map(r => item(r.p,{ line:dishLine(r), note:note(r), end:roadTo(r.p,o) }))); result.append(h,ul);
      if (rows.length > eat.more) result.append(button(`${Math.min(20,rows.length - eat.more)}곳 더 보기`,() => { const at = eat.more; eat.more += 20; paint(); result.querySelectorAll('.items .place')[at]?.focus({ preventScroll:true }); },'btn-line btn-big btn-wide gap'));
      markRows();
    };
    input.oninput = () => { Object.assign(eat,{ word:input.value, kind:'', more:20, seen:new Set(), pick:null }); quick.hidden = Boolean(eat.word); for (const b of row.children) b.setAttribute('aria-pressed',String(b.dataset.at === 'kind-')); paint(); };
    paint(); box.replaceChildren(top,el('h1','뭐 먹지?'),base,label,row,mild,quick,result);
    if (held) box.querySelector(held.at ? `[data-at="${CSS.escape(held.at)}"]` : held.id ? `[data-id="${CSS.escape(held.id)}"]` : null)?.focus({ preventScroll:true });
  }
  function renderNear() {
    const box = $('near'), o = originOf(), held = box.contains(document.activeElement) && document.activeElement.dataset, now = Date.now(), month = Near.monthAt(now), nowSlot = Near.slotAt(now), time = slot || nowSlot;
    const back = held && (held.at ? `[data-at="${held.at}"]` : held.id && `[data-id="${CSS.escape(held.id)}"]`), tag = (b,name) => { b.dataset.at = name; return b; };
    const again = () => { if (base === 'near') paintNear(); }, me = cls => { const b = tag(button('',() => findMe(again),cls),'me'); if (o) b.innerHTML = svg('<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3.500M12 18.500V22M2 12h3.500M18.500 12H22"/>'); b.append(o ? locating ? '찾는 중' : o.me ? '다시 찾기' : '내 위치로' : locating ? '위치를 찾고 있어요' : '내 위치로 찾기'); if (o) b.setAttribute('aria-label',o.me ? '내 위치 다시 찾기' : '내 위치로 찾기'); if (locating) b.setAttribute('aria-disabled','true'); return b; };
    const other = tag(button('기준 바꾸기',() => pickOrigin(again),'btn-line'),'other'), top = el('div',null,'near-from'), why = el('p',lostWhy,'error'); why.setAttribute('role','alert'); why.hidden = !lostWhy;
    box.replaceChildren(el('h1','지금 여기'));
    const finish = () => { if (back) box.querySelector(back)?.focus({ preventScroll:true }); markRows(); };
    if (!o) {
      other.textContent = '숙소나 장소로 보기';
      top.append(el('p',`${cities.get(city)}에서 가까운 식당, 카페, 명소를 지금 시간에 맞춰 보여 줘요.`),stack(me('btn-fill btn-big'),other),why,el('p','내 위치는 누를 때만 읽고, 저장하거나 보내지 않아요.','sub after')); other.classList.add('btn-big');
      box.append(top); return finish();
    }
    // 위치가 오래됐을 때만 다시 찾기를 채운다.
    const old = o.me ? Math.floor((now - o.at) / 60000) : 0, acts = el('div',null,'near-base'), named = el('span',`기준: ${o.stay ? o.ko : originName(o)}`);
    other.replaceChildren(named); other.insertAdjacentHTML('beforeend',svg('<path d="m6 9 6 6 6-6"/>')); other.setAttribute('aria-label',`${named.textContent}, 기준 바꾸기`); acts.append(other,me(o.me && old >= 10 ? 'btn-fill' : 'btn-line'));
    top.append(acts); if (o.me) top.append(el('p',[old < 1 ? '방금 찾은 위치예요.' : `${old < 60 ? `${old}분` : `${Math.floor(old / 60)}시간`} 전 위치예요.`,o.rough > 300 && `${far(o.rough / 1000)}쯤 어긋날 수 있어요.`].filter(Boolean).join(' '),'sub after')); top.append(why); box.append(top);
    const pool = byKm([...places.filter(p => cityOf(p) === city),...personal.filter(p => cityOf(p) === city)],o).filter(r => choice(r.p)?.state !== 'skip'), been = r => visitsOf(r.p).length > 0, shown = new Set();
    const line = r => {
      const a = roadTo(r.p,o); shown.add(r.p.id);
      return item(r.p,{ line:firstLine(r.p) || where(r.p), note:[howFar(r,o),status(r.p)].filter(Boolean).join('. '), end:a });
    };
    const part = (title,rows) => { if (!rows.length) return false; const s = el('section',null,'near-part'), ul = el('ul',null,'items'); ul.append(...rows.map(line)); s.append(el('h2',title),ul); box.append(s); return true; };
    if (!pool.length || pool[0].km > 5) box.append(el('p',pool.length ? `이 근처에는 등록된 곳이 없어요. 가장 가까운 곳이 직선거리 ${far(pool[0].km)}예요.` : '이 도시에서 위치를 아는 곳이 없어요.','none'));
    // 담아 둔 곳이 먼저다. 다녀온 곳은 뺀다.
    const saved = pool.filter(r => (choice(r.p)?.state === 'want' || inTrip(r.p)) && !been(r));
    part('담아 둔 곳 중 가까운 곳',saved.slice(0,3));
    if (saved.length > 3) box.append(button(`내 수첩에서 모두 보기`,() => go('/notes/want'),'btn-text undo'));
    const times = el('div',null,'pills near-times'); times.setAttribute('role','group'); times.setAttribute('aria-label','시간대');
    for (const [id,name] of Near.SLOTS) { const b = tag(button(id === nowSlot ? `지금 ${name}` : name,() => { slot = id === nowSlot ? null : id; renderNear(); }),id); b.setAttribute('aria-pressed',String(id === time)); times.append(b); }
    box.append(times); let any = false;
    for (const [title,cats,when] of Near.SLOTS.find(s => s[0] === time)[2]) any = part(title,Near.pick(pool.filter(r => cats.includes(r.p.category) && !shown.has(r.p.id) && !been(r)).map(r => ({ ...r, best:detailOf(r.p)?.best, building:r.p.inside?.id, last:window.Food.isChain(r.p) })),when,month)) || any;
    if (!any) box.append(el('p','이 시간에 권할 만한 곳을 찾지 못했어요. 다른 시간을 고르거나 아래에서 보세요.','none'));
    part('바로 근처',pool.filter(r => !shown.has(r.p.id) && r.km <= 5).sort((a,b) => been(a) - been(b) || a.km - b.km).slice(0,5));
    const town = pool[0]?.p.area, blind = places.filter(p => cityOf(p) === city && !coords(p) && p.area === town).length;
    box.append(tag(button('가까운 순으로 모두 보기',() => { byDistance = true; filter = '전체'; $('query').value = typedBefore = ''; go('/find'); },'btn-line btn-big btn-wide gap'),'all'));
    if (blind && pool[0].km < 5 && town !== '그 밖의 곳') box.append(el('p',`${town}에는 거리를 모르는 곳도 ${blind}곳 있어요. ‘모두 보기’의 맨 아래에 있어요.`,'sub after'));
    finish();
  }

  /* 도구. 매번 쓰지는 않는 기능을 한곳에 모은다. */
  function renderTools() {
    const n = window.Asks?.usable ? window.Asks.waits(askedMe()).length : 0, to = path => () => go(path);
    const groups = [
      ['내 기록',[['여행 기록',to('/diary')],['쓴 돈',to('/spend')],['내 수첩',to('/notes')],['여행 영수증',to('/receipt')],window.Asks?.usable && ['다녀온 곳 질문',to('/answer'),n]]],
      ['급하거나 궁금할 때',[['급하게 찾기',to('/talk/find')],window.Asks?.usable && [`${cities.get(city)}에 물어보기`,to('/ask/' + city)]]],
      ['말이 막힐 때',[['자주 쓰는 말',to('/talk')],['택시 답장',to('/talk/reply')],['사진 부탁하기',to('/talk/photo')],['마사지 받을 때',to('/talk/massage')]]],
      ['가기, 먹기',[['첫날 준비',to('/first')],['길찾기',() => openWay()],['뭐 먹지?',to('/eat')],['일행 합류 카드',() => pickPlace('어디서 만날까요?',p => writeMeet(p))]]]
    ];
    const box = $('tool-list'), held = box.contains(document.activeElement) && document.activeElement.dataset.tool;
    box.replaceChildren(...groups.map(([title,rows]) => {
      const part = el('section',null,'tool-part'), grid = el('div',null,'tool-grid');
      grid.append(...rows.filter(Boolean).map(([name,fn,count]) => { const b = button(name,fn); b.dataset.tool = name; if (count) { b.append(el('span',String(count),'tool-count')); b.setAttribute('aria-label',`${name}, 답을 기다리는 질문 ${count}개`); } return b; }));
      part.append(el('h2',title),grid); return part;
    }));
    if (held) [...box.querySelectorAll('button')].find(b => b.dataset.tool === held)?.focus({ preventScroll:true });
  }
  /* 내 수첩 */
  const cola = { sheet, close:() => $('sheet').close() };
  /* 일행 합류 카드. 양식은 모달, 카드는 받은 사람도 여는 전체 화면이다. */
  const Meetup = window.Meetup; let myMeet = ''; // 이 창에서 만든 카드의 주소. 만든 사람에게는 보내기를 앞에 둔다.
  function writeMeet(p, old) {
    const body = sheet('일행 합류 카드'), form = el('form'), start = old?.time && !Meetup.past(old.time) ? old.time : Meetup.soon(), wrong = el('span',null,'error'), bad = el('span',null,'error');
    const day = el('label','날짜','field'), date = el('input'), hour = el('label','시각 (중국 시각)','field'), time = el('input'), pair = el('div',null,'meet-when'), where = el('label','만날 자리','field'), point = el('input'), quick = el('div',null,'examples-row');
    date.type = 'date'; date.value = start.slice(0,10); date.min = Meetup.now().slice(0,10); time.type = 'time'; time.value = start.slice(11); point.maxLength = Meetup.MOST; point.autocomplete = 'off'; point.placeholder = '예: 1층 정문 오른쪽'; point.value = old?.point || '';
    for (const n of [wrong,bad]) { n.hidden = true; n.setAttribute('role','alert'); } day.append(date); hour.append(time); pair.append(day,hour); where.append(point,bad);
    quick.append(...Meetup.SPOTS.map(t => button(t,() => { point.value = t; bad.hidden = true; point.removeAttribute('aria-invalid'); point.focus(); },'btn-line')));
    const save = button('카드 만들기',null,'btn-fill btn-big btn-wide gap'); save.type = 'submit'; form.noValidate = true;
    form.oninput = e => { e.target.removeAttribute('aria-invalid'); (e.target === point ? bad : wrong).hidden = true; };
    form.onsubmit = e => {
      e.preventDefault(); const at = `${date.value}T${time.value.slice(0,5)}`, text = point.value.trim(), no = Meetup.wrong(at,text);
      if (no) { const [box,n] = no[0] === 'time' ? [wrong,time] : [bad,point]; box.textContent = no[1]; box.hidden = false; n.setAttribute('aria-invalid','true'); n.focus(); return; }
      myMeet = Meetup.pathOf(p.id,at,text); if (here.name !== 'meet') return go(myMeet);
      window.addEventListener('popstate',() => go(myMeet,true),{ once:true }); $('sheet').close(); // 고친 카드가 앞의 카드 자리에 들어간다.
    };
    form.append(pair,wrong,where,quick,el('p','카드는 링크로 보내요. 링크를 받은 사람은 누구나 시각과 자리를 볼 수 있어요.','help after'),save); body.append(el('p',p.ko,'ask-title'),form); if (!old) point.focus();
  }
  async function sendMeet(p, c) {
    const url = new URL(location.href); url.search = '';
    const text = `${p.ko} ${c.point}\n${Meetup.dayText(c.time).replace(/^(오늘|내일), /,'')} ${Meetup.hourText(c.time)} (중국 시각)`;
    if (navigator.share) { try { await navigator.share({ title:'여기서 만나요', text, url:url.href }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    copy(`${text}\n${url.href}`);
  }
  function renderMeet(p, c, path) {
    const top = el('div',null,'detail-top'), face = el('div',null,'plate meet'), foot = el('div',null,'dock'), mine = path === myMeet, port = gate(p), gone = Meetup.past(c.time);
    const back = button('',() => history.state?.d > 0 ? history.back() : go('/place/' + p.id,true),'btn-text back'); back.innerHTML = history.state?.d > 0 ? `${svg('<path d="M6 6l12 12M18 6 6 18"/>')}닫기` : `${svg('<path d="m15 5-7 7 7 7"/>')}장소 보기`; top.append(back);
    if (mine) top.append(button('고치기',() => writeMeet(p,c),'btn-text')); else top.append(el('p','고답이 합류 카드','sub'));
    const name = el('p',p.ko,'meet-name'), when = el('time',null,'meet-time'); when.dateTime = c.time + ':00+08:00'; when.append(el('span',Meetup.dayText(c.time)),el('strong',Meetup.hourText(c.time)));
    if (p.cn) name.append(' ',zh('span',`(${p.cn.replace(/[（(]/g,' ').replace(/[）)]/g,'').trim()})`));
    face.append(el('p',gone ? '지난 약속이에요' : '여기서 만나요','meet-lead'),when,el('p','중국 시각이에요. 한국은 1시간 빨라요.','meet-note'),el('p',c.point,'meet-point'),name);
    if (port) foot.append(el('p',`배로만 들어가는 섬이에요. 길찾기를 누르면 ‘${port.ko}’까지 가요.`,'sub')); else if (p.inside) foot.append(el('p',`${insideText(p)}. 길찾기를 누르면 건물까지 가요.`,'sub')); else if (p.by) foot.append(el('p',`${byText(p)}. ${NEARLY}`,'sub'));
    const main = mine ? 'btn-line btn-big' : 'btn-fill btn-big', road = port ? amap(port,'배 타는 곳 길찾기',main) : coords(p) ? amap(p,'길찾기',main) : p.cn && amapFind(p,'고덕지도에서 찾기',main), send = button(mine ? '일행에게 보내기' : '다른 일행에게 보내기',() => sendMeet(p,c),mine ? 'btn-fill btn-big' : 'btn-line btn-big');
    foot.append(...(mine ? [send,road] : [road]).filter(Boolean)); if (p.cn || p.address) foot.append(button('기사에게 보여주기',() => go('/show/' + p.id),'btn-line btn-big')); if (!mine) foot.append(send);
    $('show').tabIndex = -1; $('show').replaceChildren(top,face,foot);
  }

  /* 여행 영수증. 다녀온 곳을 직접 고르고 그림 한 장으로 남긴다. */
  const Receipt = window.Receipt; let memoOn = ''; // 그림에 메모를 넣기로 한 영수증. 화면을 다시 열면 뺀 것이 기본이다.
  const readReceipts = () => { try { return { items:Receipt.newest(Receipt.read().items) }; } catch (e) { return { items:[], error:e.message }; } };
  function saveReceipt(run) { try { run(); } catch (e) { notice(e.message); return false; } window.dispatchEvent(new Event('owner-guide-change')); return true; }
  function renderReceipt(id) {
    const box = $('receipt'), top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), { items, error } = readReceipts(), r = items.find(r => r.id === id);
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); box.tabIndex = -1;
    if (error) { box.replaceChildren(top,el('h1','여행 영수증'),el('p',error,'error')); return; }
    if (r) return renderReceiptOne(box,top,r);
    memoOn = ''; const dock = el('div',null,'dock'), ul = el('ul',null,'items gap'); dock.append(button('영수증 만들기',() => writeReceipt(),'btn-fill btn-big'));
    ul.append(...items.map(r => goRow(button('',() => go('/receipt/' + r.id)),`${cities.get(r.city) || r.city}, ${Receipt.spanText(r)}`,`${r.places.length}곳, 가장 좋았던 곳은 ${Receipt.bestOf(r)}`)));
    box.replaceChildren(top,el('h1','여행 영수증'),el('p','다녀온 곳과 가장 좋았던 한 곳을 그림 한 장으로 남겨요. 이 기기에만 저장해요.','sub'),...(items.length ? [ul] : []),dock);
  }
  function renderReceiptOne(box,top,r) {
    const city = cities.get(r.city) || r.city, img = el('img',null,'receipt-image'), dock = el('div',null,'dock'), parts = [top,el('h1','여행 영수증'),img]; let file = null;
    top.append(button('고치기',() => writeReceipt(r),'btn-text'));
    const save = button('그림 저장',() => { if (!file) return; const a = el('a'), url = URL.createObjectURL(file); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url),30000); },'btn-line btn-big'), send = button('보내기',async () => { try { await navigator.share({ files:[file] }); } catch (e) { if (e.name !== 'AbortError') notice('보내지 못했어요. 그림을 저장해서 보내 주세요.'); } },'btn-fill btn-big');
    async function paint() {
      const memo = memoOn === r.id; try { await Promise.all([document.fonts.load("400 24px 'Pretendard Variable'",'여행'),document.fonts.load("800 60px 'Pretendard Variable'",'여행')]); } catch { /* 글꼴을 못 받아도 기본 글꼴로 그린다. */ }
      const canvas = Receipt.draw(r,{ city, memo, kind:id => find(id)?.category || '' }), blob = await new Promise(ok => canvas.toBlob(ok,'image/png')); if (!img.isConnected || memo !== (memoOn === r.id)) return;
      if (!blob) { notice('그림을 만들지 못했어요.'); return; }
      file = new File([blob],`여행영수증-${city}-${r.from}.png`,{ type:'image/png' }); if (img.src) URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(blob); img.alt = Receipt.words(r,city,memo);
      const can = Boolean(navigator.canShare?.({ files:[file] })); dock.replaceChildren(...(can ? [save,send] : [save])); save.className = can ? 'btn-line btn-big' : 'btn-fill btn-big';
    }
    if (r.memo) { const label = el('label','그림에 메모 넣기','field'), on = el('input'); on.type = 'checkbox'; on.checked = memoOn === r.id; on.onchange = () => { memoOn = on.checked ? r.id : ''; paint(); }; label.append(on); parts.push(label,el('p',r.memo,'pre receipt-memo'),el('p','메모는 나만 봐요. 위를 고르면 그림에도 들어가요.','help')); }
    parts.push(button('지우기',() => { if (!confirm('이 영수증을 지울까요? 되돌릴 수 없어요.')) return; if (!saveReceipt(() => Receipt.drop(r.id))) return; notice('지웠어요.'); if (history.state?.d > 0) history.back(); else go('/receipt',true); },'btn-text btn-danger btn-wide gap'),dock);
    img.width = 720; dock.append(save); box.replaceChildren(...parts); paint();
  }
  function writeReceipt(row) {
    const old = readReceipts(); if (old.error) return notice(old.error);
    const code = row?.city || city, inCity = p => p && cityOf(p) === code && !p.hotel, seen = diary().filter(v => inCity(find(v.placeId))), late = Receipt.lately(seen.map(v => v.date)), used = plan && Plan.when(plan,today()).state !== 'before' ? plan : null;
    const span = row || used || late || { from:today(), to:today() }, went = [...new Set(seen.map(v => v.placeId))].map(find), rows = new Map(), picked = new Set(row ? row.places.map(p => p.id) : seen.filter(v => v.date >= span.from && v.date <= span.to).map(v => v.placeId));
    const plans = tripsOf(code).trips.flatMap(t => t.ids).map(find), wants = mineToo().filter(p => choice(p)?.state === 'want');
    const body = sheet(row ? '영수증 고치기' : '영수증 만들기'), form = el('form'), groups = [];
    const group = (title,list) => {
      const fresh = list.filter(p => !rows.has(p.id)); if (!fresh.length) return; const set = el('fieldset',null,'field receipt-places'); set.append(el('legend',title));
      for (const p of fresh) { if (rows.has(p.id)) continue; rows.set(p.id,p.ko); const label = el('label',p.ko,'field'), on = el('input'); on.type = 'checkbox'; on.checked = picked.has(p.id); on.onchange = () => { if (on.checked) picked.add(p.id); else picked.delete(p.id); bad.hidden = true; fill(); }; label.append(on); set.append(label); }
      groups.push(set);
    };
    if (row) group('영수증에 있는 곳',row.places); group('다녀왔다고 남긴 곳',went.filter(inCity)); group('일정에 있는 곳',plans.filter(inCity)); group('가볼 곳',wants.filter(inCity));
    if (!rows.size) { body.append(el('p',`${cities.get(code)}에서 다녀온 곳이 아직 없어요. 일정이나 가볼 곳에 담으면 여기서 고를 수 있어요.`),button('장소 찾기',() => go('/find'),'btn-fill btn-big btn-wide gap')); return; }
    const pair = el('div',null,'meet-when'), day = (title,value) => { const label = el('label',title,'field'), n = el('input'); n.type = 'date'; n.value = value; label.append(n); pair.append(label); return n; }, from = day('시작한 날',span.from), to = day('끝난 날',span.to), late1 = el('span',null,'error'), bad = el('span',null,'error');
    const best = el('label','가장 좋았던 한 곳','field'), pick = el('select'), none = el('span',null,'error'), memo = el('label','나만의 메모 (안 적어도 돼요)','field'), note = el('textarea',null,'one-line'); note.maxLength = Receipt.MEMO; note.value = row?.memo || ''; memo.append(note); best.append(pick,none);
    for (const n of [late1,bad,none]) { n.hidden = true; n.setAttribute('role','alert'); }
    let love = row?.best || ''; pick.onchange = () => { love = pick.value; none.hidden = true; };
    function fill() { const first = el('option',picked.size ? '골라 주세요' : '다녀온 곳을 먼저 골라 주세요'); first.value = ''; pick.replaceChildren(first,...[...rows].filter(([id]) => picked.has(id)).map(([id,ko]) => { const o = el('option',ko); o.value = id; return o; })); if (!picked.has(love)) love = ''; pick.value = love; pick.disabled = !picked.size; }
    const save = button(row ? '고친 영수증 저장' : '영수증 만들기',null,'btn-fill btn-big btn-wide spend-save'); save.type = 'submit'; form.noValidate = true; from.onchange = to.onchange = () => { late1.hidden = true; };
    form.onsubmit = e => {
      e.preventDefault(); const next = { id:row?.id || `receipt-${newUuid()}`, city:code, from:from.value, to:to.value, places:[...rows].filter(([id]) => picked.has(id)).map(([id,ko]) => ({ id, ko })), best:love, memo:note.value.replace(/\r\n?/g,'\n').replace(/\t/g,' ').trim() }, no = Receipt.wrong(next);
      if (no) { const [box,n] = { date:[late1,to], places:[bad,form.querySelector('[type=checkbox]')], best:[none,pick] }[no[0]]; box.textContent = no[1]; box.hidden = false; n.focus(); box.scrollIntoView({ block:'center' }); return; }
      if (!saveReceipt(() => Receipt.put(next))) return; if (row) { $('sheet').close(); notice('영수증을 고쳤어요.'); } else go('/receipt/' + next.id);
    };
    fill(); form.append(el('p',`${cities.get(code)}에서 진짜 다녀온 곳만 골라 주세요.${row ? '' : ' 다른 도시는 위에서 도시를 바꾼 뒤 만들어요.'}`,'sub'),pair,late1,bad,...groups,best,memo,save); body.append(form);
  }
  /* 여행 기록(diary.js, album.js). 다녀온 기록과 쓴 돈을 날짜로 잇고, 여행마다 동그란 하이라이트로 넘겨 본다. */
  const placeCity = id => { const p = find(id); return p ? cityOf(p) : ''; }, nameOf = v => find(v.placeId)?.ko || '이 기기에 없는 장소';
  const monthText = t => `${t.from.slice(0,4) === dayNow().slice(0,4) ? '' : `${t.from.slice(0,4)}년 `}${+t.from.slice(5,7)}월`;
  const journeyName = t => tripName(t) || '여행';
  const record = (day = '') => pickPlace('어디를 다녀왔어요?',p => { $('sheet').close(); writeVisit(p,undefined,'',day); },true);
  let swept = false;
  function renderDiary() {
    const box = $('diary'), top = el('div',null,'detail-top'), back = button('',goBack,'btn-text back'), dock = el('div',null,'dock'), { items, rate } = readSpend(), list = Diary.trips(visits,items,placeCity), loose = Diary.undated(visits);
    const opened = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.from)), held = box.contains(document.activeElement);
    back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`; top.append(back); box.tabIndex = -1; dock.append(button('기록 남기기',() => record(),'btn-fill btn-big'));
    if (!list.length && !loose.length) {
      const none = el('div',null,'empty'); none.append(el('strong','아직 남긴 기록이 없어요'),el('p','다녀온 곳에 사진과 한 줄을 남기면 날짜별로 모여요. 쓴 돈도 그날에 함께 보여요.'));
      box.replaceChildren(top,el('h1','여행 기록'),none,dock); return;
    }
    const parts = [top,el('h1','여행 기록')], rings = list.filter(t => t.visits.length);
    if (rings.length) {
      const row = el('ul',null,'rings');
      row.append(...rings.map(t => {
        const li = el('li'), b = button('',() => go(`/story/${t.from}/${t.to}`)), face = el('span',null,'ring'), first = t.visits.find(safePhoto);
        if (first) face.append(photo(first.photo,'')); else face.innerHTML = svg(ICONS['명소']);
        b.append(face,el('strong',journeyName(t)),el('span',monthText(t),'sub')); b.setAttribute('aria-label',`${journeyName(t)}, ${tripSpan(t)} 여행을 넘겨 보기`); li.append(b); return li;
      })); parts.push(row);
    }
    const dayPart = (d,t) => {
      const part = el('section',null,'diary-day'), head = el('div',null,'beside'), begin = plan && plan.from <= d.date && d.date <= plan.to ? plan.from : t.from, ul = el('ol',null,'diary-list');
      const when = el('h3',d.date === dayNow() ? `오늘, ${Spend.dayText(d.date)}` : Spend.dayText(d.date)); when.append(el('span',`${Diary.nth(d.date,begin)}일째`)); head.append(when);
      if (d.visits.length) { const play = button('넘겨 보기',() => go(`/story/${d.date}/${d.date}`),'btn-text'); play.setAttribute('aria-label',`${shortDay(d.date)} 기록 넘겨 보기`); head.append(play); }
      ul.append(...d.visits.map(entryOf)); part.append(head); if (d.visits.length) part.append(ul);
      const foot = el('div',null,'diary-foot'), sum = d.paid.reduce((a,r) => a + r.fen,0);
      if (sum) foot.append(button(`쓴 돈 ${Spend.yuan(sum)}위안${rate ? `, ${Spend.won(sum,rate)}` : ''}`,() => { spendTrip = Spend.trips(items).find(x => x.items.some(r => r.id === d.paid[0].id))?.from || ''; go('/spend'); },'btn-text'));
      const add = button('기록 더하기',() => record(d.date),'btn-text'); add.setAttribute('aria-label',`${shortDay(d.date)}에 기록 더하기`); foot.append(add); part.append(foot); return part;
    };
    const entryOf = v => {
      const li = el('li'), p = find(v.placeId), head = el('div',null,'beside'), name = p ? button('',() => openDetail(p),'diary-place') : el('span',null,'diary-place'), tail = [spent(v),AGAIN[answers[v.id]]].filter(Boolean).join(', ');
      name.append(...p ? [catIcon(p)] : [],el('strong',nameOf(v))); head.append(name); if (p) { const fix = button('고치기',() => writeVisit(p,v.id),'btn-text'); fix.setAttribute('aria-label',`${p.ko} 기록 고치기`); head.append(fix); }
      li.append(head,...shotsOf(v,nameOf(v))); for (const x of [v.text,v.menu,v.advice]) if (x) li.append(el('p',x,'pre')); if (tail) li.append(el('p',tail,'sub')); return li;
    };
    const tripPart = t => t.days.map(d => dayPart(d,t));
    list.forEach((t,i) => {
      const title = `${journeyName(t)}, ${t.from.slice(0,4) === dayNow().slice(0,4) ? '' : `${t.from.slice(0,4)}년 `}${tripSpan(t)}`, what = [t.visits.length && `기록 ${t.visits.length}건`,t.visits.reduce((n,v) => n + shotCount(v),0) && `사진 ${t.visits.reduce((n,v) => n + shotCount(v),0)}장`].filter(Boolean).join(', ');
      if (!i) { parts.push(el('h2',title,'diary-trip'),...what ? [el('p',what,'sub')] : [],...tripPart(t)); return; }
      const old = el('details',null,'diary-old'), body = el('div'), fill = () => { if (old.open && !body.firstChild) body.append(...tripPart(t)); }; old.dataset.from = t.from; old.append(el('summary',title),body); old.ontoggle = fill; if (opened.has(t.from)) { old.open = true; fill(); } parts.push(old);
    });
    if (loose.length) { const ul = el('ol',null,'diary-list'); ul.append(...loose.map(entryOf)); parts.push(el('h2','날짜 없는 기록','diary-trip'),ul); }
    box.replaceChildren(...parts,dock); if (held) box.focus({ preventScroll:true });
    if (!swept) { swept = true; Album.sweep().catch(() => { /* 다음에 치운다. */ }); }
  }
  /* 하이라이트. 한 장씩 저절로 넘어가고, 왼쪽과 오른쪽을 눌러 넘긴다. 주소는 /story/첫날/끝날 또는 /story/기록/몇째 사진. */
  let story = null;
  function storyAt(a,b) {
    const one = visits.find(v => v.id === a), rows = one ? [one] : Diary.isDate(a) && Diary.isDate(b) ? Diary.span(visits,a,b) : [];
    const slides = Diary.slides(rows,shotCount); return slides.length ? { slides, at:one ? Math.min(Math.max(0,Number.parseInt(b,10) || 0),slides.length - 1) : 0, still:Boolean(one) } : null;
  }
  function stopStory() { if (!story) return; clearTimeout(story.timer); document.removeEventListener('keydown',story.key); document.removeEventListener('visibilitychange',story.eye); story = null; }
  function renderStory({ slides, at, still }) {
    const box = $('show'), root = el('div',null,'story'), bars = el('div',null,'story-bars'), head = el('div',null,'story-head'), name = el('strong'), date = el('span'), title = el('div'), stage = el('div',null,'story-stage'), words = el('div',null,'story-words'), live = el('p',null,'visually-hidden');
    const STAY = 4500, me = story = { timer:0, paused:still || matchMedia('(prefers-reduced-motion: reduce)').matches }; let i = at, left = STAY, since = 0;
    const leave = () => history.state?.d > 0 ? history.back() : go('/diary',true), many = slides.length > 30;
    const icon = path => svg(path), pause = button('',() => { me.paused = !me.paused; run(); },'btn-icon'), close = button('',leave,'btn-icon'); close.innerHTML = icon('<path d="M6 6l12 12M18 6 6 18"/>'); close.setAttribute('aria-label','닫기');
    const prev = button('',() => step(-1),'story-side'), next = button('',() => step(1),'story-side is-next'); prev.setAttribute('aria-label','이전'); next.setAttribute('aria-label','다음'); live.setAttribute('aria-live','polite');
    if (!many) bars.append(...slides.map(() => { const n = el('span'); n.append(el('i')); return n; })); bars.setAttribute('aria-hidden','true');
    title.append(name,date); head.append(title,...slides.length > 1 ? [pause] : [],close); root.append(bars,head,stage,words,prev,next,live); box.replaceChildren(root); box.tabIndex = -1;
    function run() {
      clearTimeout(me.timer); pause.innerHTML = icon(me.paused ? '<path d="M8 5.500v13l10-6.500z"/>' : '<path d="M8.500 5v14M15.500 5v14"/>'); pause.setAttribute('aria-label',me.paused ? '저절로 넘기기' : '멈추기'); root.classList.toggle('is-still',me.paused || document.hidden);
      if (me.paused || document.hidden) { if (since) left = Math.max(300,left - (Date.now() - since)); since = 0; return; }
      since = Date.now(); me.timer = setTimeout(() => step(1),left);
    }
    function step(n) { const to = i + n; if (to >= slides.length) return leave(); i = Math.max(0,to); show(); }
    async function show() {
      const s = slides[i], v = s.v, my = i; left = STAY; since = 0; clearTimeout(me.timer);
      [...bars.children].forEach((n,k) => { n.className = k < i ? 'is-done' : ''; }); if (bars.children[i]) { void bars.offsetWidth; bars.children[i].className = 'is-now'; } if (many) bars.textContent = `${i + 1} / ${slides.length}`;
      name.textContent = nameOf(v); date.textContent = v.date ? Spend.dayText(v.date) : '';
      words.replaceChildren(...s.photo ? [v.text,v.menu].filter(Boolean).slice(0,s.i ? 0 : 2).map(x => el('p',x)) : []); live.textContent = `${i + 1} / ${slides.length}, ${nameOf(v)}`; prev.disabled = !i;
      const card = () => { const n = el('div',null,'story-card'), p = find(v.placeId); n.style.background = `var(--hero-${placeCity(v.placeId) || city})`; if (p) n.append(catIcon(p)); n.append(el('strong',nameOf(v)),...[v.text,v.menu].filter(Boolean).map(x => el('p',x))); return n; };
      if (!s.photo) stage.replaceChildren(card());
      else {
        const list = Album.peek(v.id) || await Album.load(v.id).catch(() => []); if (story !== me || my !== i) return;
        const d = list[s.i]?.data || (list.length ? '' : s.i ? '' : v.photo); if (goodShot(d)) { const img = el('img'); img.src = d; img.alt = `${nameOf(v)} 사진 ${s.i + 1}`; stage.replaceChildren(img); } else stage.replaceChildren(card());
        const after = slides[i + 1]; if (after?.photo && after.v !== v) Album.load(after.v.id).catch(() => { /* 넘길 때 다시 읽는다. */ });
      }
      run();
    }
    me.key = e => { if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'Escape') leave(); };
    me.eye = run; document.addEventListener('keydown',me.key); document.addEventListener('visibilitychange',me.eye); show();
  }
  const NOTE_TABS = [['want','가볼 곳'],['been','다녀온 곳'],['skip','안 갈 곳'],['mine','등록']];
  let noteTab = 'want';
  function diary() {
    let old = []; try { old = window.Reviews.all().filter(r => !r.visitId || !visits.some(v => v.id === r.visitId)); } catch { /* 후기를 못 읽어도 방문 기록은 보여 준다. */ }
    return [...visits,...old.map(r => ({ id:r.id, placeId:r.placeId, date:r.date, menu:r.menu, price:r.spend, text:r.text, review:true }))].sort(newest);
  }
  function renderNotes(tab = noteTab) {
    noteTab = NOTE_TABS.some(([id]) => id === tab) ? tab : 'want';
    const all = mineToo(), chosen = state => all.filter(p => choice(p)?.state === state), days = diary();
    const counts = { want:chosen('want').length, been:days.length, skip:chosen('skip').length, mine:personal.length };
    const tabs = $('note-tabs'), focused = tabs.contains(document.activeElement);
    tabs.replaceChildren(...NOTE_TABS.map(([id,text]) => { const b = button(text,() => go('/notes/' + id,true)); b.setAttribute('aria-pressed',String(id === noteTab)); b.append(el('span',String(counts[id]))); return b; }));
    if (focused) tabs.querySelector('[aria-pressed=true]').focus();
    renderAskBack();
    const box = $('note-list'); box.replaceChildren();
    const none = (title,text,label,fn) => { const e = el('div',null,'empty'), acts = el('div',null,'actions'); acts.append(button(label,fn,'btn-fill')); e.append(el('strong',title),el('p',text),acts); box.append(e); };
    const byCity = (ps,make) => { for (const [code,name] of cities) { const mine = ps.filter(p => cityOf(p) === code); if (!mine.length) continue; const h = el('h2',name,'area'), ul = el('ul',null,'items'); h.append(el('span',String(mine.length))); ul.append(...mine.map(make)); box.append(h,ul); } };
    if (noteTab === 'want') {
      byCity(chosen('want'),p => {
        const on = inTrip(p), end = button(plan ? on ? '바꾸기' : '날짜 정하기' : on ? '빼기' : '담기',() => { toggleTrip(p); renderNotes(); $('note-list').querySelector(`[data-id="${CSS.escape(p.id)}"]`)?.focus(); },'btn-text');
        end.setAttribute('aria-label',plan ? `${p.ko} 며칠째에 갈지 고르기` : on ? `${p.ko} 일정에서 빼기` : `${p.ko} 일정에 담기`);
        return item(p,{ line:[p.area,p.category].filter(Boolean).join(', ') || '내가 등록한 장소', note:[choice(p).why,on && planText(p),status(p)].filter(Boolean).join('. '), end });
      });
      if (!counts.want) none('아직 가볼 곳이 없어요','마음에 드는 장소의 책갈피를 누르면 여기에 모여요.','장소 찾기',() => go('/find'));
    }
    if (noteTab === 'skip') {
      byCity(chosen('skip'),p => item(p,{ line:choice(p).why || [p.area,p.category].filter(Boolean).join(', ') }));
      if (!counts.skip) none('안 가기로 한 곳이 없어요','장소의 ‘더 보기’에서 안 갈 곳으로 두면 이유와 함께 여기에 남아요.','장소 찾기',() => go('/find'));
    }
    if (noteTab === 'mine') {
      byCity(personal,p => { const gaps = [!p.address && '주소',!coords(p) && '지도 위치'].filter(Boolean); return item(p,{ line:[p.area,p.category].filter(Boolean).join(', '), note:gaps.length ? `${gaps.join('와 ')}가 비어 있어요` : '' }); });
      if (counts.mine) box.append(button('장소 등록',() => register(),'btn-line gap')); else none('등록한 장소가 없어요','블로그에서 본 가게처럼 목록에 없는 곳을 직접 적어 두세요.','장소 등록',() => register());
    }
    if (noteTab === 'been') {
      const ul = el('ul',null,'been-list'); if (days.length) box.append(button('날짜별 여행 기록 보기',() => go('/diary'),'btn-line btn-big btn-wide gap'));
      for (const v of days) {
        const p = find(v.placeId), li = el('li'), row = p ? button('',() => openDetail(p),'place day') : el('div',null,'day'), text = el('span',null,'names');
        if (p) row.dataset.id = p.id;
        text.append(el('span',dateText(v.date) + (v.review ? ' 후기' : ''),'sub'),el('strong',p ? p.ko : '이 기기에 없는 장소'));
        for (const t of [v.menu,v.text]) if (t) text.append(el('span',t,'line'));
        const tail = [spent(v),AGAIN[answers[v.id]]].filter(Boolean).join(', '); if (tail) text.append(el('span',tail,'sub'));
        row.append(text); if (safePhoto(v)) row.append(photo(v.photo,'')); li.append(row); ul.append(li);
      }
      if (days.length) box.append(ul); else none('아직 다녀온 기록이 없어요','장소에서 ‘다녀왔어요’를 누르면 먹은 것과 느낀 점이 날짜순으로 모여요.','장소 찾기',() => go('/find'));
    }
    if (window.Cola?.usable && !$('note-cola').firstChild) $('note-cola').append(window.Cola.row(cola));
    const foot = $('note-backup'); foot.replaceChildren();
    try {
      const s = window.OwnerGuide.backupState();
      if (s.total) { const b = el('div',null,'keep-box'); b.append(el('p',s.pending ? `백업하지 않은 내용 ${s.pending}건` : `${new Date(s.at).toLocaleDateString('ko-KR',{ dateStyle:'long' })}에 모두 백업했어요`),button(s.pending ? '백업하기' : '설정 보기',() => go('/settings'),'btn-line')); foot.append(b); }
    } catch { /* 읽지 못한 자료는 위쪽 안내에서 알린다. */ }
  }
  function refreshAll() {
    readPersonal(); syncTrips(); if (base === 'find') renderFind(); if (base === 'near') paintNear(); if (base === 'notes') renderNotes(noteTab); if (here.name === 'tools') renderTools(); if (base === 'trip') renderTrip(); if (here.name === 'walk') renderWalk();
    if (openPlace && find(openPlace.id)) openPlace.paint();
    if (way?.from?.stay) way.from = stayAt(cityOf(way.from)) || HERE;
    if (way?.to?.stay) way.to = stayAt(cityOf(way.to));
    if (way && !way.to) way.from = way.from === HERE ? stayAt(city) || HERE : way.from;
    if (here.name === 'way') renderWay();
    if (here.name === 'spend') renderSpend(here.path.split('/')[2]);
    if (here.name === 'receipt') renderReceipt(here.path.split('/')[2]);
    if (here.name === 'diary') renderDiary();
  }
  window.addEventListener('owner-guide-change',refreshAll);
  for (const name of ['ratings-change','asks-change']) window.addEventListener(name,() => { if (base === 'find') renderFind(); if (base === 'near') paintNear(); if (here.name === 'notes') renderAskBack(); if (here.name === 'tools') renderTools(); });

  /* 일정. 평소에는 읽기만 하고, 순서와 빼기는 편집을 눌렀을 때만 나온다. */
  function distance(a,b) { const r = Math.PI/180, h = Math.sin((b.lat-a.lat)*r/2)**2 + Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2; return 12742*Math.asin(Math.sqrt(Math.min(1,h))); }
  const walkMinutes = km => Math.ceil(km*15), length = ps => ps.reduce((n,p,i) => n+(i ? legKm(ps[i-1],p) : 0),0);
  // 5km가 넘으면 걷는 시간이 뜻이 없어 거리만 알리고 택시를 권한다. 코스와 일정이 같이 쓴다.
  const FAR = 5, sails = ps => ps.some((p,i) => i && crosses(ps[i-1],p)) ? ', 배 타는 시간은 별도' : '';
  const summary = ps => { const km = length(ps); return (km > FAR ? `택시로 이동, 직선거리 ${far(km)}` : `걸어서 약 ${walkMinutes(km)}분`) + sails(ps); };
  const lost = id => ({ id, ko:'이 기기에 없는 장소', lost:true });
  let editing = false;
  const editButton = () => $('route').querySelector('.edit');
  function renderTrip() {
    if (base !== 'trip') return; // 다른 화면에 있을 때는 돌아올 때 그린다.
    let view = viewOf(basePath);
    if (view.kind === 'free' && plan && !isFree(city,tripsOf(city).active)) { const s = tripsOf(city), i = s.trips.findLastIndex((_,i) => isFree(city,i)); if (i < 0) view = { kind:'all' }; else s.active = i; }
    if (view.kind === 'day') { const s = tripsOf(city), i = dayIndex(city,view.date); if (i >= 0 && s.active !== i) { s.active = i; if (s.canSave) save(''); } }
    const all = view.kind === 'all'; $('stay').hidden = $('summary').hidden = $('route').parentElement.hidden = all;
    renderDays(view); $('trip-day').replaceChildren(); if (all) return renderPlan();
    renderStay();
    if (view.kind === 'day' && dayIndex(city,view.date) < 0) { $('summary').replaceChildren(); $('route-map').hidden = true; editing = false; emptyDay(view); renderDayFoot(view); return; }
    const state = tripsOf(city), t = current(), box = $('route'), sum = $('summary'), ps = t.ids.map(id => stop(id) || lost(id)), known = ps.filter(p => !p.lost && !p.stay);
    const bed = ps.length ? stayOf(city) : null, start = bed && t.out, end = bed && t.back, seq = [...start ? [bed] : [],...ps,...end ? [bed] : []];
    if (!ps.length) editing = false;
    const name = $('trip-name');
    if (view.kind === 'day') name.textContent = dayTitle(view.n);
    else if (state.trips.filter((_,i) => !plan || isFree(city,i)).length > 1) { const b = button('',chooseTrip); b.setAttribute('aria-haspopup','dialog'); b.innerHTML = svg('<path d="m6 9 6 6 6-6"/>'); b.prepend(t.title); name.replaceChildren(b); }
    else name.textContent = t.title;
    box.replaceChildren(); sum.replaceChildren();
    window.WalkMap.render($('route-map'),[...start ? [{place:bed,n:'숙'}] : [],...ps.map((place,i) => ({place,n:i+1})),...end && !start ? [{place:bed,n:'숙'}] : []],{route:true,closed:start && end,onPick:p => p.stay ? openStay() : openDetail(p)});
    if (!ps.length && view.kind === 'day') { emptyDay(view); renderDayFoot(view); return; }
    if (!ps.length) {
      const empty = el('div',null,'empty'), acts = el('div',null,'actions'), wants = mineToo().some(p => cityOf(p) === city && choice(p)?.state === 'want');
      acts.append(...wants ? [button('가볼 곳에서 고르기',addPlaces,'btn-fill'),button('추천 코스 보기',coursesFromTrip,'btn-line')] : [button('추천 코스 보기',coursesFromTrip,'btn-fill'),button('장소 더하기',addPlaces,'btn-line')]);
      if (received) for (const b of acts.children) b.className = 'btn-line';
      if (received) acts.prepend(button('받은 일정 다시 보기',() => receive(received),'btn-fill'));
      empty.append(el('strong','아직 담은 장소가 없어요'),el('p','장소를 하나씩 담거나 추천 코스로 시작하세요.'),acts);
      box.append(empty); return;
    }
    // 위치를 모르는 곳은 빼고, 아는 곳끼리 이어서 셈한다.
    const sure = seq.filter(coords), unsure = seq.length - sure.length, km = length(sure), count = `${seq.length > ps.length ? '숙소와 ' : ''}${ps.length}곳`;
    if (sure.length > 1 && km) {
      sum.append(el('strong',`${count}, ${km > FAR ? '' : `${km.toFixed(1)}km, `}${summary(sure)}`));
      sum.append(el('p',`직선거리로 셈했어요. ${unsure ? `지도 위치를 모르는 ${unsure}곳은 빠졌어요.` : '실제 길은 더 걸려요.'}`,'sub'));
    } else { sum.append(el('strong',count)); if (seq.length > 1) sum.append(el('p',unsure ? '지도 위치를 아는 곳이 적어 거리를 셈할 수 없어요.' : '모두 한 건물에 있어요.','sub')); }
    const done = walkOf().done, went = id => done.some(d => d.id === id), seen = id => went(id) || view.kind === 'day' && visits.some(v => v.placeId === id && v.date === view.date);
    if (!editing && known.length) {
      const n = known.filter(p => went(p.id)).length, far = km > FAR;
      sum.append(button(!n ? '출발하기' : n < known.length ? '이어서 가기' : '다녀온 결과 보기',() => go('/walk'),`${far ? 'btn-line' : 'btn-fill'} btn-big btn-wide`));
    }
    // 섬의 장소는 배 타는 곳으로 바꾸고, 이어진 같은 곳은 하나로 친다.
    const mapped = seq.map(p => gate(p) || pinOf(p)).filter((p,i,all) => coords(p) && p !== all[i-1]), blanks = seq.filter(p => !coords(p) && !gate(p)).length;
    if (!editing && ps.some(p => coords(p) || gate(p)) && mapped.length > 1) {
      const whole = amapRoute(mapped,'전체 경로 길찾기','btn-line btn-big btn-wide'), left = blanks, note = [], walk = sum.querySelector('button');
      // 택시로 다닐 일정이면 전체 경로를 먼저 권한다.
      if (whole && walk?.classList.contains('btn-line')) { whole.classList.replace('btn-line','btn-fill'); walk.before(whole); }
      else if (whole) sum.append(whole); else { const b = button('전체 경로 길찾기',null,'btn-line btn-big btn-wide'); b.disabled = true; sum.append(b); note.push('경유지가 2곳 이상이면 휴대폰의 고덕지도 앱에서만 열려요. PC에서는 아래 구간별 길찾기를 쓰세요.'); }
      if (left) note.push(`지도 위치가 없는 ${left}곳은 빼고 찾아요.`);
      if (note.length) sum.append(el('p',note.join(' '),'sub'));
    }
    const head = el('div',null,'head'), edit = button(editing ? '완료' : '편집',() => { editing = !editing; renderTrip(); editButton()?.focus(); },'btn-text edit'), legs = el('ol');
    head.append(el('h2',editing ? '순서 바꾸기' : '순서'),edit); box.append(head); if (editing && ps.length > 2) box.append(el('p','번호를 누르면 원하는 자리로 바로 옮겨요.','sub'));
    // 구간. 다음 곳까지의 거리나 시간과 그 구간의 길찾기.
    const gapTo = (p,next) => {
      const gap = el('div',null,'walk'), to = next.stay ? '숙소까지' : '다음 장소까지';
      const port = crosses(p,next) && (gate(p) || gate(next));
      if (port) {
        const out = Boolean(gate(p)), far0 = out ? next : p, there = out ? '배로 나와요' : '배를 타고 들어가요';
        gap.append(el('span',far0 === port ? there : out ? `${there}. ${port.ko}에서 가요` : `${there}. ${port.ko}까지 가요`));
        if (far0 !== port && coords(far0)) { const open = out ? amap(next,'길찾기','btn-line btn-small',{ from:port }) : amap(port,'길찾기','btn-line btn-small',{ from:p }); open.setAttribute('aria-label',out ? `${port.ko}에서 ${next.ko}까지 길찾기` : `${p.ko}에서 ${port.ko}까지 길찾기`); gap.append(open); }
      } else if (together(p,next)) gap.append(el('span',together(p,next)));
      else if (coords(p) && coords(next)) {
        const km = distance(p,next), foot = onFoot(km), open = amap(next,foot ? '걸어가기' : '길찾기','btn-line btn-small',{ from:p, mode:foot ? 'walk' : 'car' }); open.setAttribute('aria-label',`${p.ko}에서 ${next.ko}까지 ${foot ? '걸어가기' : '길찾기'}`);
        gap.append(el('span',km <= NEAR ? `${to} 걸어서 약 ${walkMinutes(km)}분` : `${to} 직선거리 ${far(km)}`),open);
      } else if (!coords(next) && next.cn) { const open = amapFind(next,'이름으로 찾기','btn-line btn-small'); open.setAttribute('aria-label',`${next.ko} 고덕지도에서 이름으로 찾기`); gap.append(el('span',`${to} 거리를 알 수 없어요`),open); }
      else if (coords(next)) { const open = amap(next,'길찾기','btn-line btn-small'); open.setAttribute('aria-label',`현재 위치에서 ${next.ko}까지 길찾기`); gap.append(el('span','다음 장소는 지금 있는 곳에서 찾아요'),open); }
      else gap.append(el('span','지도 위치가 없어 이 구간은 길을 찾을 수 없어요'));
      return gap;
    };
    const bedLeg = side => {
      const leg = el('li',null,'leg'), num = el('span',null,'num'), row = editing ? el('div',null,'names') : button('',openStay,'place names'), what = side === 'out' ? '숙소에서 출발' : '숙소로 돌아오기';
      num.innerHTML = svg(ICONS['숙소']); num.setAttribute('aria-hidden','true'); row.append(el('strong',bed.ko),el('span',what,'sub')); leg.append(num,row);
      if (editing) { const order = el('span',null,'order'); order.append(iconButton(`${what} 빼기`,'M6 6l12 12M18 6 6 18',() => { delete t[side]; save('일정에서 숙소를 뺐어요.'); renderTrip(); editButton()?.focus({ preventScroll:true }); })); leg.append(order); }
      else if (side === 'out') leg.append(gapTo(bed,ps[0]));
      return leg;
    };
    if (start) legs.append(bedLeg('out'));
    ps.forEach((p,i) => {
      const leg = el('li',null,'leg'), num = editing && ps.length > 2 ? button(String(i+1),() => moveTo(p,i),'num') : el('span',String(i+1),'num'), row = p.lost || editing ? el('div',null,'names') : button('',() => p.stay ? openStay() : openDetail(p),'place names');
      if (num.type) { num.setAttribute('aria-label',`${p.ko}, 지금 ${i+1}번째. 다른 자리로 옮기기`); num.setAttribute('aria-haspopup','dialog'); num.dataset.at = p.id; } else num.setAttribute('aria-hidden','true');
      row.append(el('strong',p.ko),el('span',p.lost ? '편집에서 뺄 수 있어요' : p.stay ? '숙소에 들르기' : [p.area,p.category].filter(Boolean).join(', ') || '내가 등록한 장소','sub'));
      if (!editing && seen(p.id)) row.append(el('span','다녀왔어요','note-line'));
      if (row.type) row.dataset.id = p.id;
      leg.append(num,row);
      if (editing) {
        const order = el('span',null,'order');
        for (const [label,delta,path] of [['위로',-1,'m6 14 6-6 6 6'],['아래로',1,'m6 10 6 6 6-6'],['빼기',0,'M6 6l12 12M18 6 6 18']]) {
          const b = iconButton(`${p.ko} ${label}`,path,() => {
            if (delta) [t.ids[i],t.ids[i+delta]] = [t.ids[i+delta],t.ids[i]]; else { t.ids.splice(i,1); forgetWalk(p.id); }
            save(delta ? '장소 순서를 바꿨어요.' : '일정에서 뺐어요.'); renderTrip(); openPlace?.paint();
            const next = delta && $('route').querySelector(`[data-move="${CSS.escape(p.id + delta)}"]`);
            (next && !next.disabled ? next : editButton() || $('main')).focus({ preventScroll:!delta });
          });
          b.dataset.move = p.id + delta; b.disabled = Boolean(delta) && (i+delta < 0 || i+delta >= ps.length); order.append(b);
        }
        leg.append(order);
      } else if (ps[i+1] || end) leg.append(gapTo(p,ps[i+1] || bed));
      legs.append(leg);
    });
    if (end) legs.append(bedLeg('back'));
    const adds = el('div',null,'actions'); adds.append(button('장소 더하기',addPlaces,'btn-line'));
    if (!start || !end) adds.append(button('숙소 넣기',addStay,'btn-line'));
    if (stayOf(city) && ps.length > 1 && !t.ids.includes('stay-' + city)) adds.append(button('중간에 숙소 들르기',visitStay,'btn-line'));
    box.append(legs,adds); if (view.kind === 'day') renderDayFoot(view);
  }
  /* 날짜별 여행. 여행 날짜는 plan.js가, 하루의 갈 곳은 일정의 day가 갖는다. 설계는 SCREENS.md 4.5-1. */
  // 보고 있는 곳. all은 여행 전체, day는 하루, free는 날짜 없는 일정(날짜를 안 정했으면 늘 이것).
  function viewOf(path) {
    if (!plan) return { kind:'free' };
    const a = path.split('/')[2] || '', now = Plan.when(plan,today()), n = /^\d+$/.test(a) ? +a : !a && now.state === 'during' ? now.n : 0;
    if (a === 'free') return { kind:'free' };
    return n > 0 && n <= Plan.size(plan) ? { kind:'day', n, date:Plan.dateOf(plan,n) } : { kind:'all' };
  }
  // 지금 고른 일정이 보이는 주소.
  function tripPath() { if (!plan) return '/trip'; const s = tripsOf(city), i = s.active; return isFree(city,i) ? '/trip/free' : `/trip/${Plan.dayNo(plan,s.trips[i].day)}`; }
  const dayTitle = n => Plan.dateOf(plan,n) === today() ? `오늘은 ${n}일째` : `${n}일째`;
  // 그날 다른 도시에만 갈 곳이 있으면 그 도시로 바꿔 보여 준다.
  function enterDay() { const v = viewOf(basePath); if (v.kind !== 'day') return; const rows = filled(v.date); if (rows.length && !rows.some(r => r.code === city)) switchCity(rows[0].code,false); }
  // 그날의 일정이 없으면 만들고, 지금 고른 일정으로 삼는다. 저장은 부른 쪽에서 한다.
  function dayTrip(code,date) {
    const s = tripsOf(code), at = dayIndex(code,date); if (at >= 0) return at;
    if (s.trips.length === 1 && untouched(s.trips[0],code)) s.trips.pop();
    return s.trips.push({ title:Plan.title(cities.get(code),date), ids:[], day:date }) - 1;
  }
  function openDay() { const v = base === 'trip' ? viewOf(basePath) : {}; if (v.kind !== 'day') return; const at = dayTrip(city,v.date); tripsOf(city).active = at; }
  // 날짜 줄. 여행 날짜를 안 정했으면 정하는 한 줄만 보인다.
  function renderDays(view) {
    const box = $('trip-plan');
    if (!plan) { const ul = el('ul',null,'items'), b = button('',() => planDates()); ul.append(goRow(b,'여행 날짜 정하기','가는 날과 오는 날을 정하면 하루씩 나눠 봐요')); b.setAttribute('aria-haspopup','dialog'); box.replaceChildren(ul); return; }
    if (view.kind === 'all') return;
    const line = el('div',null,'days'), held = box.contains(document.activeElement), left = box.querySelector('.days')?.scrollLeft; line.setAttribute('role','group'); line.setAttribute('aria-label','날짜 고르기');
    const chip = (text,sub,on,path) => { const b = button('',() => go(path,true)); b.append(el('strong',text),el('span',sub)); b.setAttribute('aria-pressed',String(on)); line.append(b); return b; };
    chip('전체',`${Plan.size(plan)}일`,false,'/trip/all');
    for (let n = 1; n <= Plan.size(plan); n++) { const d = Plan.dateOf(plan,n), b = chip(`${n}일째`,`${+d.slice(8)}일 ${Plan.week(d)}`,view.n === n,`/trip/${n}`); if (d === today()) b.setAttribute('aria-current','date'); }
    const t = view.kind === 'day' && tripsOf(city).trips[dayIndex(city,view.date)], named = t && t.title !== Plan.title(cities.get(city),view.date) && t.title;
    box.replaceChildren(line,el('p',view.kind === 'day' ? [Plan.long(view.date),cities.get(city),named].filter(Boolean).join(', ') : '날짜를 정하지 않은 일정이에요.','sub'));
    const on = line.querySelector('[aria-pressed=true]'); line.scrollLeft = left ?? 0;
    if (on && (on.offsetLeft < line.scrollLeft || on.offsetLeft + on.offsetWidth > line.scrollLeft + line.clientWidth)) line.scrollLeft = on.offsetLeft - line.clientWidth / 3;
    if (held) (on || line.firstChild).focus({ preventScroll:true });
  }
  const names3 = ps => ps.slice(0,3).join(', ') + (ps.length > 3 ? ` 외 ${ps.length - 3}곳` : '');
  const loose = () => mineToo().filter(p => choice(p)?.state === 'want' && !p.hotel && !holding(p).length);
  function renderPlan() {
    const box = $('trip-plan'), now = Plan.when(plan,today()), size = Plan.size(plan), ul = el('ul',null,'items'), went = new Set(), spends = readSpend().items, rest = loose();
    for (let n = 1; n <= size; n++) {
      const date = Plan.dateOf(plan,n), rows = filled(date), sum = spends.filter(r => r.date === date).reduce((a,r) => a + r.fen,0); rows.forEach(r => went.add(cities.get(r.code)));
      const stops = rows.flatMap(r => r.t.ids.map(id => (stop(id) || lost(id)).ko)), li = goRow(button('',() => go(`/trip/${n}`)),`${date === today() ? '오늘, ' : ''}${n}일째, ${Plan.long(date)}`,stops.length ? names3(stops) : '아직 비어 있어요');
      if (sum) li.querySelector('.names').append(el('span',`쓴 돈 ${Spend.yuan(sum)}위안`,'note-line')); ul.append(li);
    }
    $('trip-name').textContent = `${[...went].join(', ') || cities.get(city)} 여행`;
    const big = now.state === 'before' ? now.left === 1 ? '내일 출발해요' : `출발까지 ${now.left}일` : now.state === 'during' ? `오늘은 ${now.n}일째` : '다녀온 여행이에요', span = el('p',size === 1 ? Plan.long(plan.from) : `${Plan.long(plan.from)}부터 ${Plan.long(plan.to)}까지`,'sub plan-span');
    span.append(button(now.state === 'after' ? '새 여행 정하기' : '고치기',() => planDates(now.state === 'after'),'btn-text'));
    const parts = [el('p',big,'plan-big'),span,ul];
    if (rest.length && now.state !== 'after') parts.push(el('p',`며칠째에 갈지 안 정한 가볼 곳이 ${rest.length}곳 있어요.`,'sub gap'),button('가볼 곳을 날짜에 넣기',placeLoose,'btn-fill btn-big btn-wide'));
    else if (!went.size && now.state !== 'after') parts.push(button('갈 곳 찾아보기',() => go('/find'),'btn-fill btn-big btn-wide gap'));
    if (now.state === 'after') { const keep = el('ul',null,'items gap'); keep.append(goRow(button('',() => go('/receipt')),'여행 영수증','다녀온 곳을 그림 한 장으로 남겨요')); parts.push(keep); }
    // 날짜 없는 일정. 여행 날짜를 정하기 전에 만든 것이 여기에 남는다.
    const free = [...cities].flatMap(([code,name]) => tripsOf(code).trips.map((t,i) => ({ code, name, t, i }))).filter(r => r.t.ids.length && isFree(r.code,r.i));
    if (free.length) { const list = el('ul',null,'items'); list.append(...free.map(r => goRow(button('',() => { if (r.code !== city) switchCity(r.code); showTrip(r.i); save(''); go('/trip/free'); }),r.t.title,`${r.name}, ${r.t.ids.length}곳`))); parts.push(el('h2','날짜 없는 일정','area'),list); }
    box.replaceChildren(...parts);
  }
  function emptyDay(view) {
    $('trip-name').textContent = dayTitle(view.n);
    const empty = el('div',null,'empty'), acts = el('div',null,'actions'), wants = loose().some(p => cityOf(p) === city), other = filled(view.date).filter(r => r.code !== city);
    acts.append(button(wants ? '가볼 곳에서 고르기' : '장소 더하기',addPlaces,'btn-fill'),button('추천 코스 보기',coursesFromTrip,'btn-line'));
    empty.append(el('strong',other.length ? `${cities.get(city)}에서 갈 곳은 아직 없어요` : '이날은 아직 비어 있어요'),el('p',other.length ? '' : '다른 도시에 가는 날이면 위에서 도시를 바꾼 뒤 담으세요.'),acts);
    $('route').replaceChildren(empty,...otherCities(view));
  }
  const otherCities = view => { const rows = filled(view.date).filter(r => r.code !== city); if (!rows.length) return []; const ul = el('ul',null,'items gap'); ul.append(...rows.map(r => goRow(button('',() => { switchCity(r.code); window.scrollTo(0,0); }),`이날 ${cities.get(r.code)}에도 가요`,names3(r.t.ids.map(id => (stop(id) || lost(id)).ko))))); return [ul]; };
  // 하루의 아래쪽. 다른 도시, 쓴 돈, 남긴 기록, 못 간 곳 정리.
  function renderDayFoot(view) {
    if (editing) return;
    const box = $('trip-day'), past = view.date <= today(), that = view.date === today() ? '오늘' : '이날', at = dayIndex(city,view.date), parts = at >= 0 && tripsOf(city).trips[at].ids.length ? otherCities(view) : [];
    if (past && at >= 0 && undone(view).length) parts.push(button(`${that} 못 간 곳 정리하기`,() => settleDay(view),'btn-line btn-big btn-wide gap'));
    const { items } = readSpend(), paid = items.filter(r => r.date === view.date), notes = visits.filter(v => v.date === view.date);
    if (past || paid.length) {
      const h = el('h2',`${that} 쓴 돈`,'area spend-day'), ul = el('ul',null,'items'); if (paid.length) h.append(el('span',`${Spend.yuan(paid.reduce((a,r) => a + r.fen,0))}위안`));
      if (paid.length) ul.append(goRow(button('',() => { spendTrip = Spend.trips(items).find(t => t.items.some(r => r.id === paid[0].id))?.from || ''; go('/spend'); }),Spend.kinds(paid).map(k => `${k.ko} ${Spend.yuan(k.total)}`).join(', '),`${paid.length}건`));
      parts.push(h,...paid.length ? [ul] : [],button('쓴 돈 적기',() => writeSpend({ day:view.date }),'btn-line'));
    }
    if (notes.length) { const h = el('h2',`${that} 남긴 기록`,'area spend-day'), ul = el('ul',null,'items'); h.append(el('span',`${notes.length}건`)); ul.append(...notes.map(v => { const p = find(v.placeId); return goRow(button('',() => p && openDetail(p)),p ? p.ko : '이 기기에 없는 장소',(v.text || v.menu || '').slice(0,60)); })); parts.push(h,ul); }
    box.replaceChildren(...parts);
  }
  // 다녀왔다고 하지 않은 곳. 일정 따라가기와 그날의 방문 기록을 함께 본다.
  function undone(view) {
    const at = dayIndex(city,view.date), t = tripsOf(city).trips[at], w = walks[`${city}/${at}`]; if (!t) return [];
    return t.ids.map(find).filter(p => p && !w?.done.some(d => d.id === p.id) && !visits.some(v => v.placeId === p.id && v.date === view.date));
  }
  function settleDay(view) {
    const body = sheet(`${view.n}일째 정리`), next = view.n < Plan.size(plan) ? view.n + 1 : 0, soon = view.date === today() ? '내일로' : '다음 날로'; let moved = 0; // 옮긴 순서대로 다음 날의 앞에 놓는다.
    const paint = () => {
      const left = undone(view), total = tripsOf(city).trips[dayIndex(city,view.date)].ids.map(find).filter(Boolean).length, ul = el('ul',null,'settle');
      if (!left.length) { const acts = stack(next ? button(`${next}일째 보기`,() => go(`/trip/${next}`),'btn-fill btn-big') : button('닫기',() => $('sheet').close(),'btn-fill btn-big')); body.replaceChildren(el('p',`${view.n}일째를 모두 정리했어요.`),acts); acts.querySelector('button').focus(); return; }
      for (const p of left) {
        const li = el('li'), acts = el('div',null,'choices'), run = fn => () => { fn(); renderTrip(); paint(); body.querySelector('button')?.focus({ preventScroll:true }); };
        acts.append(button('다녀왔어요',run(() => setWalk(x => { x.done = [...x.done.filter(d => d.id !== p.id),{ id:p.id, date:view.date }]; })),'btn-line'));
        if (next) acts.append(button(soon,run(() => putOnDay(p,next,moved++)),'btn-line'));
        acts.append(button('이번엔 빼기',run(() => dropFromTrip(p)),'btn-line')); for (const b of acts.children) b.setAttribute('aria-label',`${p.ko} ${b.textContent}${b.textContent === soon ? ' 옮기기' : ''}`);
        li.append(el('strong',p.ko),acts); ul.append(li);
      }
      body.replaceChildren(el('p',`${total}곳 중 ${total - left.length}곳에 다녀왔어요. 나머지는 어떻게 할까요?`),ul,el('p','빼도 가볼 곳에는 남아요.','sub after'));
    };
    paint();
  }
  // 하루에만 넣어 둔 곳은 옮기고, 아니면 더한다. spot은 그날의 몇 번째 자리에 넣을지이고, 없으면 끝에 넣는다.
  function putOnDay(p,n,spot = Infinity) {
    syncTrips(); const code = cityOf(p), was = holding(p), s = tripsOf(code), seen = s.trips[s.active], to = s.trips[dayTrip(code,Plan.dateOf(plan,n))];
    s.active = Math.max(0,s.trips.indexOf(seen));
    if (!to.ids.includes(p.id)) to.ids.splice(spot,0,p.id);
    const gone = was.length === 1 && was[0].t !== to ? was[0].t : null; if (gone) gone.ids.splice(gone.ids.indexOf(p.id),1);
    if (save(`${p.ko}, ${n}일째${gone ? '로 옮겼어요' : '에 넣었어요'}.`,code) === false) return false;
    if (gone) forgetWalk(p.id,code,s.trips.indexOf(gone)); wantToo([p.id]); return true;
  }
  // 모든 날에서 뺀다. 가볼 곳에는 남는다.
  function takeOff(p) {
    syncTrips(); const code = cityOf(p), s = tripsOf(code), from = new Set([...holding(p).map(r => r.t),...s.trips[s.active].ids.includes(p.id) ? [s.trips[s.active]] : []]);
    for (const t of from) t.ids.splice(t.ids.indexOf(p.id),1);
    if (save('일정에서 뺐어요. 가볼 곳에는 남아 있어요.',code) !== false) for (const t of from) forgetWalk(p.id,code,s.trips.indexOf(t));
  }
  // 며칠째에 갈지 고르기. 그날 가는 곳 가운데 가장 가까운 곳까지의 거리를 함께 보인다.
  function pickDay(p,after) {
    const code = cityOf(p), was = holding(p), planned = inTrip(p), one = was.length === 1 ? was[0].n : 0, body = sheet('며칠째에 갈까요?'), box = el('div',null,'day-picks'), days = [];
    for (let n = 1; n <= Plan.size(plan); n++) {
      const date = Plan.dateOf(plan,n), t = tripsOf(code).trips[dayIndex(code,date)], bed = t?.out && stayOf(code), others = filled(date).filter(r => r.code !== code).map(r => cities.get(r.code));
      const near = coords(p) ? [...bed ? [bed] : [],...(t?.ids || []).map(stop)].filter(x => x && x.id !== p.id && coords(x)).map(x => ({ x, km:distance(p,x) })).sort((a,b) => a.km - b.km)[0] : null, on = t?.ids.includes(p.id);
      days.push({ n, date, on, km:near?.km ?? Infinity, sub:on ? '이날 가기로 했어요' : near ? together(p,near.x) ? `그날 가는 ${near.x.ko}, ${together(p,near.x)}` : `그날 가는 ${near.x.ko}에서 직선거리 ${far(near.km)}` : t?.ids.length ? `${t.ids.length}곳 가는 날이에요` : others.length ? `${others.join(', ')}에 가는 날이에요` : '아직 비어 있어요' });
    }
    const ahead = days.filter(d => d.date >= today()), some = ahead.length ? ahead : days, best = some.reduce((a,d) => d.km < a.km ? d : a,some[0]);
    let pick = one || best.n; const ok = button('',() => {
      if (pick) { if (putOnDay(p,pick) === false) return; } else if (planned) takeOff(p); else if (choice(p)?.state !== 'want' && choose(p,'want')) notice('가볼 곳에 담았어요.');
      if (after) after(); else $('sheet').close(); refreshAll();
    },'btn-fill btn-big btn-wide spend-save');
    const row = (n,text,sub) => { const b = button('',() => { pick = n; paint(); }); b.append(el('strong',text),el('span',sub)); b.dataset.n = n; box.append(b); };
    for (const d of days) row(d.n,`${d.n}일째, ${Plan.long(d.date)}`,d.sub);
    row(0,planned ? '일정에서 빼기' : '날짜는 나중에',planned ? '가볼 곳에는 남아요' : '가볼 곳에만 담아 둬요');
    const paint = () => { for (const b of box.children) b.setAttribute('aria-pressed',String(+b.dataset.n === pick)); const on = days[pick - 1]?.on; ok.disabled = Boolean(on); ok.textContent = on ? '이날 가기로 했어요' : pick ? `${pick}일째${one ? '로 옮기기' : '에 넣기'}` : planned ? '일정에서 빼기' : '가볼 곳에 담기'; };
    box.setAttribute('role','group'); box.setAttribute('aria-label','날짜'); paint(); body.append(el('p',p.ko),box,ok); box.querySelector('[aria-pressed=true]').focus({ preventScroll:true });
  }
  // 날짜를 안 정한 가볼 곳을 하나씩 골라 넣는다. 넣고 나면 이 목록으로 돌아온다.
  function placeLoose() {
    const rest = loose(); if (!rest.length) return $('sheet').close();
    const body = sheet('어디부터 넣을까요?');
    for (const [code,name] of cities) { const mine = rest.filter(p => cityOf(p) === code); if (!mine.length) continue; const ul = el('ul',null,'items'); ul.append(...mine.map(p => goRow(button('',() => pickDay(p,placeLoose)),p.ko,[p.area,p.category].filter(Boolean).join(', ') || '내가 등록한 장소'))); body.append(el('h3',name,'area'),ul); }
  }
  // 날짜 없는 일정을 통째로 하루에 넣는다. 이미 갈 곳이 있는 날은 고를 수 없다.
  function dateTrip() {
    const code = city, t = current(), body = sheet('며칠째에 갈까요?'), box = el('div',null,'day-picks'); body.append(el('p',`‘${t.title}’ 일정, ${t.ids.length}곳`),box);
    for (let n = 1; n <= Plan.size(plan); n++) {
      const date = Plan.dateOf(plan,n), has = tripsOf(code).trips[dayIndex(code,date)], b = button('',() => {
        syncTrips(); const s = tripsOf(code), i = s.trips.findIndex(x => x.title === t.title && x.ids.join() === t.ids.join() && x.day === t.day), old = dayIndex(code,date);
        if (i < 0 || old >= 0 && s.trips[old].ids.length) { $('sheet').close(); return notice('그사이 일정이 바뀌었어요. 다시 골라 주세요.'); }
        const mine = s.trips[i]; mine.day = date; if (old >= 0) s.trips.splice(old,1); s.active = s.trips.indexOf(mine);
        if (save(`${n}일째에 넣었어요.`,code) === false) return; if (old >= 0) shiftWalks(code,old); go(`/trip/${n}`);
      });
      b.append(el('strong',`${n}일째, ${Plan.long(date)}`),el('span',has?.ids.length ? `이미 ${has.ids.length}곳을 넣은 날이에요` : filled(date).length ? `${filled(date).map(r => cities.get(r.code)).join(', ')}에 가는 날이에요` : '아직 비어 있어요')); b.disabled = Boolean(has?.ids.length); box.append(b);
    }
    body.append(button('나중에 정하기',() => $('sheet').close(),'btn-text btn-wide'));
  }
  function undate() { $('sheet').close(); delete current().day; if (save('날짜 없는 일정으로 옮겼어요.') !== false) go('/trip/free'); }
  // 가는 날과 오는 날. fresh는 다녀온 뒤 새 여행을 정할 때이고, 지난 일정의 날짜를 옮기지 않는다.
  function planDates(fresh = false) {
    const old = fresh ? null : plan, body = sheet(old ? '여행 날짜 고치기' : '여행 날짜 정하기'), form = el('form'), wrong = el('p',null,'error'), input = (text,value) => { const label = el('label',text,'field'), i = el('input'); i.type = 'date'; i.value = value; label.append(i); form.append(label); return i; };
    const from = input('가는 날',old?.from || ''), to = input('오는 날',old?.to || ''), submit = button('저장',null,'btn-fill btn-big btn-wide'); submit.type = 'submit'; form.noValidate = true; wrong.hidden = true; wrong.setAttribute('role','alert'); to.min = from.value;
    from.onchange = () => { to.min = from.value; if (from.value && to.value < from.value) to.value = from.value; }; from.oninput = to.oninput = () => { wrong.hidden = true; };
    form.onsubmit = e => {
      e.preventDefault(); const why = Plan.wrong(from.value,to.value); if (why) { wrong.textContent = why; wrong.hidden = false; (from.value ? to : from).focus(); return; }
      syncTrips(); const next = { from:from.value, to:to.value }; let off = 0; try { plan = Plan.write(next.from,next.to); } catch (err) { return notice(err.message); }
      if (old) for (const code of cities.keys()) {
        const s = tripsOf(code); let changed = false; if (!s.canSave) continue;
        for (const t of s.trips) { if (!Plan.dayNo(old,t.day)) continue; const day = Plan.move(old,next,t.day); if (day === t.day) continue; changed = true; if (day && t.title === Plan.title(cities.get(code),t.day)) t.title = Plan.title(cities.get(code),day); if (day) t.day = day; else { delete t.day; if (t.ids.length) off++; } }
        if (changed) save('',code);
      }
      $('sheet').close(); go('/trip/all',here.name === 'trip'); refreshAll(); notice(off ? `여행에서 빠진 날의 일정 ${off}개는 ‘날짜 없는 일정’에 두었어요.` : '여행 날짜를 저장했어요.');
    };
    form.append(wrong,submit); body.append(form); if (!old) body.append(el('p','이미 만든 일정은 그대로 있어요. 날짜를 정한 뒤 며칠째에 갈지 골라 넣을 수 있어요.','sub after')); from.focus();
  }
  function clearDates() {
    if (!confirm('여행 날짜를 지울까요? 만든 일정과 쓴 돈, 기록은 남아요.')) return;
    try { Plan.clear(); } catch (e) { return notice(e.message); }
    plan = null; $('sheet').close(); go('/trip',true); refreshAll(); notice('여행 날짜를 지웠어요. 일정은 도시마다 그대로 있어요.');
  }
  function moveTo(p,from) {
    const body = sheet('몇 번째로 옮길까요?'), t = current(), ul = el('ul',null,'items');
    body.append(el('p',p.ko));
    t.ids.forEach((id,i) => {
      const li = el('li',null,'item'), text = el('span',null,'names'), row = button('',() => {
        const at = t.ids.indexOf(p.id); if (at < 0) return $('sheet').close();
        t.ids.splice(i,0,...t.ids.splice(at,1)); $('sheet').close(); save(`${i+1}번째로 옮겼어요.`); renderTrip(); openPlace?.paint();
        const num = $('route').querySelector(`[data-at="${CSS.escape(p.id)}"]`); num?.focus({ preventScroll:true }); num?.scrollIntoView({ block:'nearest' });
      },'place');
      text.append(el('strong',`${i+1}번째`),el('span',i === from ? '지금 자리' : `지금은 ${(stop(id) || lost(id)).ko}`,'sub')); row.append(text); row.disabled = i === from; li.append(row); ul.append(li);
    });
    body.append(ul);
  }
  function chooseTrip() {
    const body = sheet('일정 고르기'), state = tripsOf(city), ul = el('ul',null,'items');
    state.trips.forEach((t,i) => {
      if (plan && !isFree(city,i)) return; // 날짜가 있는 일정은 그날에서 본다.
      const li = el('li',null,'item'), row = button('',() => { state.active = i; editing = false; save(); $('sheet').close(); renderTrip(); openPlace?.paint(); },'place'), text = el('span',null,'names');
      text.append(el('strong',t.title),el('span',`${t.ids.length}곳`,'sub')); row.append(text);
      if (i === state.active) { row.setAttribute('aria-current','true'); row.append(el('span','보는 중','sub end')); }
      li.append(row); ul.append(li);
    });
    body.append(ul);
  }
  // 한 번에 처음과 끝에 넣는다. 한쪽만 쓰려면 편집에서 뺀다.
  function addStay() {
    const put = () => { if (!stayOf(city)) return; const t = current(); t.out = t.back = true; save('일정 처음과 끝에 숙소를 넣었어요. 편집에서 뺄 수 있어요.'); renderTrip(); editButton()?.focus({ preventScroll:true }); };
    if (stayOf(city)) put(); else pickStay(city,put);
  }
  // 짐을 두거나 쉬러 들르는 숙소. 일정 가운데의 한 곳으로 넣고, 순서는 바로 옮길 수 있게 편집을 연다.
  function visitStay() {
    const ids = current().ids; ids.splice(Math.ceil(ids.length / 2),0,'stay-' + city); editing = true;
    save('숙소를 가운데에 넣었어요. 화살표로 순서를 옮기세요.'); renderTrip(); $('route').querySelector(`[data-move="stay-${city}-1"]`)?.focus();
  }
  function addPlaces() {
    openDay();
    const body = sheet('장소 더하기'), pool = mineToo().filter(p => cityOf(p) === city), state = p => choice(p)?.state;
    const label = el('label',null,'field'), input = el('input'), list = el('div');
    input.type = 'search'; input.placeholder = '장소, 호텔 이름으로 찾기'; input.autocomplete = 'off'; input.setAttribute('aria-label','더할 장소 찾기'); label.append(input); body.append(label,list);
    const group = (title,ps) => {
      if (!ps.length) return;
      const ul = el('ul',null,'items');
      for (const p of ps) {
        const li = el('li',null,'item'), end = el('span',null,'end'), row = button('',() => {
          const ids = current().ids, at = ids.indexOf(p.id); if (at < 0) ids.push(p.id); else ids.splice(at,1);
          if (save(at < 0 ? '일정에 담았어요.' : '일정에서 뺐어요.') !== false && at < 0) wantToo([p.id]); paint(); renderTrip(); openPlace?.paint();
        },'place'), text = el('span',null,'names');
        const paint = () => { const on = current().ids.includes(p.id); row.setAttribute('aria-pressed',String(on)); end.textContent = on ? '담았어요' : '담기'; };
        text.append(el('strong',p.ko),el('span',[p.area,p.category].filter(Boolean).join(', ') || '내가 등록한 장소','sub')); const note = [holding(p).length && !current().ids.includes(p.id) && planText(p),status(p)].filter(Boolean).join('. '); if (note) text.append(el('span',note,'note-line'));
        row.append(catIcon(p),text,end); paint(); li.append(row); ul.append(li);
      }
      if (title) list.append(el('h3',title,'area')); list.append(ul);
    };
    const paintAll = () => {
      list.replaceChildren(); const q = norm(input.value);
      if (q) {
        const hits = [...search(pool.filter(p => !p.hotel),input.value),...findHotels(hotelsIn(city),input.value)].sort((a,b) => a.rank - b.rank).slice(0,60).map(r => r.p);
        group('',hits); if (!hits.length) list.append(el('p',`‘${input.value.trim()}’에 맞는 곳을 찾지 못했어요.`,'none')); return;
      }
      // 이미 담은 곳은 순서 목록에서 보이므로 여기서는 뺀다.
      const rest = pool.filter(p => !current().ids.includes(p.id));
      group('가볼 곳',rest.filter(p => state(p) === 'want')); group('다른 장소',[...rest.filter(p => !state(p)),...rest.filter(p => state(p) === 'skip')]);
      if (!rest.length) list.append(el('p',`${cities.get(city)}의 장소를 모두 담았어요.`,'none'));
    };
    input.oninput = paintAll; paintAll();
    body.append(button('목록에 없는 장소 등록',() => { $('sheet').close(); register('',p => { addToTrip(p); go(tripPath()); }); },'btn-text gap'));
  }
  $('trip-more').onclick = () => {
    const body = sheet('더 보기'), list = el('div',null,'choices-list'), view = viewOf(basePath), one = view.kind === 'free' || view.kind === 'day' && dayIndex(city,view.date) >= 0; body.append(list);
    if (view.kind === 'free') list.append(plan ? button('며칠째에 갈지 정하기',dateTrip,'btn-line btn-big') : button('여행 날짜 정하기',() => planDates(),'btn-line btn-big'));
    else list.append(button('여행 날짜 고치기',() => planDates(),'btn-line btn-big'));
    if (!one) { list.append(button('다른 일정 가져오기',() => importer(),'btn-line btn-big')); if (view.kind === 'all') list.append(button('여행 날짜 지우기',clearDates,'btn-text btn-danger btn-big')); return; }
    const share = button('공유',shareTrip,'btn-line btn-big'); share.disabled = !shared().ids.length;
    if (view.kind === 'free') list.append(button('새 일정 만들기',() => nameTrip(true),'btn-line btn-big')); else list.append(button('이날에서 떼어 두기',undate,'btn-line btn-big'));
    list.append(button('이름 바꾸기',() => nameTrip(false),'btn-line btn-big'),share,button('다른 일정 가져오기',() => importer(),'btn-line btn-big'),button('이 일정 삭제',deleteTrip,'btn-text btn-danger btn-big'));
    if (share.disabled) body.append(el('p',current().ids.length ? '직접 등록한 장소는 공유할 수 없어요.' : '장소를 담으면 공유할 수 있어요.','sub after'));
  };
  function nameTrip(fresh) {
    const body = sheet(fresh ? '새 일정 만들기' : '이름 바꾸기'), form = el('form'), label = el('label','일정 이름','field'), name = el('input'), t = current(), submit = el('button',fresh ? '일정 만들기' : '이름 저장','btn-fill btn-big btn-wide');
    name.value = fresh ? '' : t.title; name.required = true; name.maxLength = 120; label.append(name); form.append(label,submit); body.append(form); name.focus(); name.select();
    form.onsubmit = e => {
      e.preventDefault(); const title = name.value.trim();
      if (!title) { name.value = ''; form.reportValidity(); return; }
      $('sheet').close();
      if (fresh) { addTrip({ title, ids:[] }); return plan ? go('/trip/free',true) : undefined; }
      current().title = title; save('이름을 바꿨어요.'); renderTrip();
    };
  }
  function deleteTrip() {
    const s = tripsOf(city), at = s.active, t = s.trips[at];
    if (!s.canSave) { $('sheet').close(); return save(); } // 저장된 일정을 읽지 못했으면 아무것도 지우지 않는다.
    if (!confirm(`‘${t.title}’ 일정을 삭제할까요? 되돌릴 수 없어요. 장소와 방문 기록은 남아요.`)) return;
    s.trips.splice(at,1); if (!s.trips.length) s.trips.push(blank(city));
    s.active = Math.min(at,s.trips.length - 1); editing = false; $('sheet').close();
    if (save('일정을 삭제했어요.') === false) return;
    shiftWalks(city,at); renderTrip(); openPlace?.paint();
  }
  // 걷기 진행은 일정의 순번으로 찾으므로 뒤쪽 일정의 순번을 하나씩 당긴다.
  function shiftWalks(where,at) {
    loadWalks(); const moved = {};
    for (const [k,w] of Object.entries(walks)) { const [code,n] = k.split('/'); if (code !== where || +n < at) moved[k] = w; else if (+n > at) moved[`${code}/${n - 1}`] = w; }
    walks = moved; storeWalks();
  }
  // 고른 일정이 보이게 한다. 일정 화면이 열려 있으면 다시 그릴 때 오늘로 돌아가지 않게 주소도 맞춘다.
  function showTrip(i) { tripsOf(city).active = i; if (base === 'trip') basePath = tripPath(); }
  const untouched = (t,code) => !t.ids.length && !t.out && !t.back && !t.day && [blank(code).title,'나의 첫 산책'].includes(t.title);
  function addTrip(t) { syncTrips(); const s = tripsOf(city), [only] = s.trips;
    // 손대지 않은 빈 첫 일정은 남기지 않고 새 일정으로 바꾼다.
    if (s.trips.length === 1 && untouched(only,city)) s.trips.pop();
    s.trips.push(clone(t)); showTrip(s.trips.length - 1); editing = false; if (save(t.ids.length ? '새 일정으로 추가했어요.' : '새 일정을 만들었어요.') !== false) wantToo(t.ids); renderTrip(); openPlace?.paint(); }

  /* 걷기. 다음 한 곳만 보여 준다. 진행은 일정마다 이 기기에 저장하고 위치는 추적하지 않는다. */
  const WALK = 'china.fieldnotes.walk.v1';
  let walks = {}, walkSave = true, walkRaw;
  function loadWalks() {
    let raw; try { raw = localStorage.getItem(WALK); } catch { walkSave = false; return false; }
    if (raw === walkRaw) return false;
    walkRaw = raw; walks = {}; walkSave = true;
    if (raw !== null) try {
      const d = JSON.parse(raw), id = v => typeof v === 'string' && /^[\w-]{1,100}$/.test(v);
      if (d.format !== WALK || !Object.values(d.walks).every(w => Array.isArray(w.done) && w.done.every(x => id(x.id) && /^\d{4}-\d\d-\d\d$/.test(x.date)) && (w.here === null || id(w.here)))) throw Error();
      walks = d.walks;
    } catch { walkSave = false; }
    return true;
  }
  loadWalks();
  const walkKey = () => `${city}/${tripsOf(city).active}`;
  const walkOf = () => Object.hasOwn(walks,walkKey()) ? walks[walkKey()] : { done:[], here:null };
  // 일정에서 뺀 곳은 걷기에서도 지운다.
  function forgetWalk(id,code = city,at = tripsOf(code).active) {
    loadWalks(); const w = walks[`${code}/${at}`]; if (!w) return;
    w.done = w.done.filter(d => d.id !== id); if (w.here === id) w.here = null; storeWalks();
  }
  function setWalk(change) {
    loadWalks(); const w = structuredClone(walkOf()); change(w); walks[walkKey()] = w; storeWalks();
  }
  function storeWalks() {
    try { if (!walkSave) throw Error(); const raw = JSON.stringify({ format:WALK, walks }); localStorage.setItem(WALK,raw); walkRaw = raw; } catch { notice('진행을 저장하지 못했어요. 앱을 닫으면 처음부터 시작해요.'); }
  }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const noted = d => visits.some(v => v.placeId === d.id && v.date >= d.date);
  function renderWalk() {
    const box = $('walk'), ps = current().ids.map(find).filter(Boolean), w = walkOf(), done = w.done.filter(d => ps.some(p => p.id === d.id));
    const top = el('div',null,'detail-top'), content = el('div',null,'detail-body'), dock = el('div',null,'dock');
    const back = button('',goBack,'btn-text back'); back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}일정`; top.append(back);
    const step = change => { setWalk(change); renderWalk(); renderTrip(); window.scrollTo(0,0); box.querySelector('h1').focus({ preventScroll:true }); };
    const title = text => { const h = el('h1',text); h.tabIndex = -1; return h; };
    const arrived = done.find(d => d.id === w.here), left = ps.filter(p => !done.some(d => d.id === p.id));
    if (arrived) {
      const p = find(arrived.id), wrote = noted(arrived);
      top.append(el('span',`${ps.length}곳 중 ${done.length}곳 도착`,'sub'));
      content.append(el('p','도착했어요','walk-label'),title(p.ko),el('p',wrote ? '기록을 남겼어요.' : '지금 한 줄 남겨 두면 다음에 고를 때 도움이 돼요. 건너뛰어도 괜찮아요.','gap'),
        button('아직 도착 전이에요',() => step(x => { x.done = x.done.filter(d => d.id !== p.id); x.here = null; }),'btn-text undo'));
      dock.append(button(wrote ? '기록 더 쓰기' : '기록 쓰기',() => writeVisit(p),'btn-line btn-big'),button(left.length ? '다음 장소로' : '마치기',() => step(x => { x.here = null; }),'btn-fill btn-big'));
    } else if (left.length) {
      const p = left[0], last = done.at(-1), from = last && find(last.id), spots = from && coords(from) && coords(p);
      const port = gate(p) && !(from && (gate(from) || from === gate(p))) ? gate(p) : null, ship = from && crosses(from,p), km = spots && legKm(from,p);
      top.append(el('span',`${ps.length}곳 중 ${done.length + 1}번째`,'sub'));
      content.append(el('p',from ? '다음 장소' : '첫 장소','walk-label'),title(p.ko));
      if (p.cn && p.cn !== p.ko) { const sign = paren(p.cn,'sub'); sign.prepend('간판 이름 '); content.append(sign); }
      content.append(el('p',where(p),'place-where'));
      if (spots) { const time = el('p',null,'walk-time'); time.append(...ship ? [el('strong',gate(p) ? '배를 타고 들어가요' : '배로 나와서 가요'),el('span',port ? `먼저 ${port.ko}까지 가세요.` : gate(p) ? '섬에 내린 뒤 길찾기를 누르세요.' : '배에서 내린 뒤 길찾기를 누르세요.','sub')]
        : together(from,p) ? [el('strong',together(from,p))]
        : km <= NEAR ? [el('strong',`걸어서 약 ${walkMinutes(km)}분`),el('span',`${from.ko}에서 직선거리로 셈했어요.`,'sub')]
        : [el('strong',`직선거리 ${far(km)}`),el('span',`${from.ko}에서 걷기엔 멀어요. 길찾기를 누르면 자동차 길로 열려요.`,'sub')]); content.append(time); }
      if (p.inside) content.append(el('p',insideText(p) + '.','sub')); else if (p.by) content.append(el('p',byText(p) + '. 거리는 어림이에요.','sub'));
      if (status(p)) content.append(el('p',status(p),'note-line'));
      if (!spots) content.append(...photoOf(p));
      if (advice(p)) content.append(rich('p',advice(p),'pre gap'));
      if (/식당|카페/.test(p.category)) content.append(button('식당에서 쓰는 말',() => go('/talk/food'),'btn-line'));
      if (/명소|산책/.test(p.category)) content.append(button('사진 부탁하기',() => go('/talk/photo'),'btn-line'));
      content.append(button('장소 정보 보기',() => openDetail(p),'btn-text undo'));
      if (spots && !together(from,p)) { const map = el('figure',null,'map'); content.append(map); window.WalkMap.render(map,[from,p].map(place => ({ place, n:ps.indexOf(place) + 1 })),{ route:true }); }
      const local = p.cn || p.address;
      if (port && !spots) dock.append(el('p',`배로만 들어가는 섬이에요. 먼저 ${port.ko}까지 가세요.`,'sub'));
      else if (!coords(p) && !port) dock.append(el('p',p.cn ? `지도 위치가 없어 중국어 이름으로 찾아요. ${pickText(p) || '여러 곳이 나오면 주소를 맞춰 보세요.'}` : local ? '지도 위치가 없어 길찾기를 열 수 없어요.' : '중국어 이름과 지도 위치가 아직 없어요. 장소 정보에서 채울 수 있어요.','sub'));
      if (local) dock.append(button('중국어로 보여주기',() => go('/show/' + p.id),(coords(p) ? 'btn-line' : 'btn-fill') + ' btn-big'));
      if (port) dock.append(amap(port,'배 타는 곳 길찾기','btn-fill btn-big')); else if (coords(p)) { const foot = gate(p) || onFoot(km); dock.append(amap(p,foot ? '걸어가기' : '길찾기','btn-fill btn-big',{ mode:foot ? 'walk' : 'car' })); } else if (p.cn) dock.append(amapFind(p,'고덕지도에서 찾기','btn-fill btn-big'));
      dock.append(button('도착했어요',() => step(x => { x.done = [...x.done.filter(d => d.id !== p.id),{ id:p.id, date:today() }]; x.here = p.id; }),'btn-line-accent btn-big all'));
    } else {
      const blankOnes = done.filter(d => !noted(d)).length, ul = el('ul',null,'items gap');
      for (const d of done) {
        const p = find(d.id), wrote = noted(d), end = wrote ? el('span','기록했어요','sub end') : button('기록 쓰기',() => writeVisit(p),'btn-text');
        if (!wrote) end.setAttribute('aria-label',`${p.ko} 기록 쓰기`);
        ul.append(item(p,{ line:`${dateText(d.date)} 도착`, end }));
      }
      content.append(title(`${done.length}곳을 모두 다녀왔어요`),el('p',blankOnes ? `기록 안 쓴 곳 ${blankOnes}곳` : '모두 기록했어요.','gap'),ul,button('처음부터 다시',() => step(x => { x.done = []; x.here = null; }),'btn-text undo'));
      if (window.Cola?.usable) content.append(window.Cola.after(cola));
      dock.append(button('일정으로',goBack,'btn-fill btn-big'));
    }
    const acts = [...dock.children].filter(n => n.matches('a, button:not(.all)')); if (acts.length === 1) acts[0].classList.add('all');
    box.replaceChildren(top,content,dock);
  }

  /* 추천 코스 */
  const cityCourses = code => courses.filter(c => cityOf(c) === code && c.ids.length && valid(c,code));
  const courseAt = (code,i) => cities.has(code) && /^\d+$/.test(i || '') ? cityCourses(code)[i] : undefined;
  const courseSummary = ps => { const sure = ps.filter(coords); return sure.length < 2 ? `${ps.length}곳` : `${ps.length}곳, ${summary(sure)}`; };
  // 일정에서 왔으면 돌아가는 버튼을 둔다. 온 곳은 방문 기록에 적어 새로 열어도 남는다.
  const coursesFromTrip = () => { go('/find/courses'); history.replaceState({ ...history.state, trip:true },''); renderFind(); };
  function renderCourses() {
    const back = button('',goBack,'btn-text back'); back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}일정으로 돌아가기`;
    $('courses').replaceChildren(...(history.state?.trip ? [back] : []),...cityCourses(city).map((c,i) => {
      const ps = c.ids.map(id => byId.get(id)), card = button('',() => go(`/course/${city}/${i}`),'hero'), text = el('span',null,'hero-text');
      card.dataset.city = city; text.append(el('strong',c.title),el('span',courseSummary(ps)));
      const map = el('span',null,'hero-map'); map.setAttribute('aria-hidden','true'); card.append(map,text);
      if (ps.every(coords)) window.WalkMap.render(map,ps.map((place,i) => ({place,n:i+1})),{route:true,hero:true});
      return card;
    }));
  }
  function renderCourse(course) {
    const stops = course.ids.map(id => byId.get(id)), box = $('course'), map = el('figure',null,'map'), sum = el('p',null,'gap'), ol = el('ol',null,'stops');
    const back = button('',goBack,'btn-text back'); back.innerHTML = `${svg('<path d="m15 5-7 7 7 7"/>')}뒤로`;
    sum.append(el('strong',courseSummary(stops)),' ',el('span',stops.filter(coords).length < 2 ? '' : stops.every(coords) ? '직선거리 기준이에요.' : `직선거리 기준이고, 지도 위치를 모르는 ${stops.filter(p => !coords(p)).length}곳은 빠졌어요.`,'sub'));
    stops.forEach((p,i) => {
      const li = el('li'), row = button('',() => openDetail(p),'place stop'), names = el('span',null,'names'), num = el('span',String(i+1),'num');
      num.setAttribute('aria-hidden','true'); names.append(el('strong',p.ko),rich('span',advice(p),'sub')); row.append(num,names); li.append(row); ol.append(li);
    });
    box.tabIndex = -1;
    box.replaceChildren(back,el('h1',course.title),sum,map,button('이 코스로 일정 만들기',() => { if (city !== cityOf(course)) switchCity(cityOf(course)); addTrip(course); go(tripPath()); if (plan) dateTrip(); },'btn-fill btn-big btn-wide gap'),el('p','기존 일정은 그대로 두고 새로 추가해요.','sub after'),ol);
    window.WalkMap.render(map,stops.map((place,i) => ({place,n:i+1})),{route:true});
  }

  /* 공유와 가져오기 */
  const marker = '#trip=';
  function shareTrip() {
    const left = current().ids.length - shared().ids.length;
    if (!left) return sendTrip();
    const body = sheet('일정 사본 공유');
    body.append(el('p',`내가 등록한 장소 ${left}곳은 빼고 보내요. 이 기기에만 있는 장소라 받는 사람은 볼 수 없어요.`),button('빼고 공유하기',sendTrip,'btn-fill btn-big btn-wide gap'));
  }
  async function sendTrip() {
    const json = JSON.stringify({v:1,city,...shared()}), url = new URL(location.href); url.search = ''; url.hash = 'trip=' + encodeURIComponent(json);
    const web = /^https?:$/.test(location.protocol);
    if (web && navigator.share) { try { await navigator.share({title:current().title,url:url.href}); $('sheet').close(); return; } catch(e) { if (e.name === 'AbortError') return; } }
    const body = sheet('일정 사본 공유'), value = web ? url.href : json, [label] = textField('받는 사람은 이 시점의 일정을 사본으로 가져와요.',value,true);
    body.append(label,button(web ? '공유 링크 복사' : '일정 코드 복사',() => copy(value),'btn-fill btn-big btn-wide'));
  }
  function parse(raw) { if(raw.length>100000) throw Error(); const s=raw.trim(), i=s.indexOf(marker); const t=JSON.parse(s.startsWith('{') ? s : i>=0 ? decodeURIComponent(s.slice(i+marker.length)) : ''); if(t.v!==1 || !cities.has(cityOf(t)) || !valid(t,cityOf(t)) || !t.ids.length) throw Error(); return t; }
  // 똑같은 일정이 있으면 몇 번째인지. 없으면 -1.
  const sameTrip = t => tripsOf(cityOf(t)).trips.findIndex(x => x.title === t.title && x.ids.join() === t.ids.join());
  function takeTrip(t) {
    received = ''; $('sheet').close(); switchCity(cityOf(t)); syncTrips(); const at = sameTrip(t);
    if (at < 0) addTrip(t); else { showTrip(at); save('이미 가져온 일정을 열었어요.'); renderTrip(); }
    go(tripPath()); if (plan && !current().day) dateTrip();
  }
  // 받은 링크로 연 창. 링크 글자는 보이지 않고 일정의 이름과 장소만 보인다. 닫아도 이 창을 닫기 전에는 빈 일정에서 다시 열 수 있다.
  function receive(raw) {
    let t; try { t = parse(raw); } catch {
      sheet('일정을 열지 못했어요').append(el('p','링크가 잘렸거나 읽을 수 없어요. 보낸 사람에게 링크 전체를 다시 받아 보세요.'),stack(button('링크 직접 붙여 넣기',() => importer(),'btn-line btn-big'))); return;
    }
    received = raw; renderTrip();
    const body = sheet('받은 일정'), have = sameTrip(t) >= 0, ul = el('ul',null,'items'), url = new URL(location.href); url.search = ''; url.hash = raw;
    const open = Hello.app && Hello.outside(url.href,Hello.app,phoneOS()), take = button(have ? '일정 보기' : Hello.app ? '여기서 가져오기' : '내 일정으로 가져오기',() => takeTrip(t),(Hello.app && !have ? 'btn-line' : 'btn-fill') + ' btn-big');
    const outer = Hello.app && !have && (open ? link('브라우저에서 열기',open,'btn-fill btn-big') : button('주소 복사',() => copy(url.href),'btn-fill btn-big'));
    ul.append(...t.ids.map(id => { const p = byId.get(id), li = el('li',null,'item'), row = el('div',null,'place'), text = el('span',null,'names'); text.append(el('strong',p.ko),el('span',[p.area,p.category].filter(Boolean).join(', '),'sub')); row.append(catIcon(p),text); li.append(row); return li; }));
    body.append(el('h3',t.title),el('p',`${cities.get(cityOf(t))}, ${t.ids.length}곳`,'sub'),el('p',have ? '이미 가져온 일정이에요.' : outer ? `여기서 가져오면 ${Hello.app === 'kakao' ? '카카오톡' : '이 앱'} 안에만 남아요. ${open ? '평소 쓰는 브라우저에서 열어 가져오세요.' : '주소를 복사해 평소 쓰는 브라우저에서 여세요.'}` : '지금 있는 일정은 그대로 두고 새로 추가해요.','gap'),stack(...outer ? [outer] : [],take),ul);
  }
  function importer(raw = '') {
    const body = sheet('일정 가져오기'), [label,t] = textField('공유 링크 또는 일정 코드',raw,false), preview = el('p',null,'status'); preview.setAttribute('aria-live','polite');
    const submit = button('새 일정으로 가져오기',() => { let snapshot; try { snapshot = parse(t.value); } catch { return; } takeTrip(snapshot); },'btn-fill btn-big btn-wide');
    function check() {
      try { const s = parse(t.value); preview.textContent = `${cities.get(cityOf(s))}. ${s.title}. ${s.ids.map(id => byId.get(id).ko).join(' → ')}`; submit.disabled = false; preview.classList.remove('is-error'); }
      catch { preview.classList.toggle('is-error',Boolean(t.value)); preview.textContent = t.value ? '읽을 수 없는 일정이에요. 링크 전체와 장소 자료를 확인하세요.' : ''; submit.disabled = true; }
    }
    t.oninput = check; check(); body.append(label,preview,submit,el('p','기존 일정은 그대로 두고 새로 추가해요.','sub after'));
  }

  /* 도시, 계정, 연결 상태 */
  // 도시가 늘어도 화면이 그대로이게 지금 도시만 버튼으로 보이고, 나머지는 창에서 고른다.
  function showCity() {
    $('city-name').textContent = cities.get(city); $('city-open').setAttribute('aria-label',`${cities.get(city)}, 도시 바꾸기`);
    let chosen = true; try { chosen = localStorage.getItem(cityKey) !== null; } catch { /* 읽지 못하면 묻지 않는다. */ }
    // 처음 온 사람에게만 앱 이름과 도시 바꾸기를 보인다.
    const fresh = !chosen && Hello.fresh('city'); $('city-ask').hidden = !fresh; document.body.toggleAttribute('data-new',fresh);
  }
  // 최근에 고른 도시. 앞이 가장 최근이다.
  function recentCities() {
    try { const list = JSON.parse(localStorage.getItem(recentKey)); if (Array.isArray(list)) return [...new Set(list)].filter(c => cities.has(c)).slice(0,3); if (cities.has(localStorage.getItem(cityKey))) return [localStorage.getItem(cityKey)]; } catch { /* 없는 것으로 본다. */ }
    return [];
  }
  function pickCity() {
    $('city-open').focus({ preventScroll:true }); // 창을 닫으면 늘 이 버튼으로 돌아온다.
    const body = sheet('어느 도시를 볼까요?'), label = el('label',null,'field'), input = el('input'), list = el('div'), seen = recentCities();
    Hello.see('city'); showCity();
    const choose = code => { $('sheet').close(); switchCity(code); if (here.name === 'place') go(basePath); if (here.name === 'ask') go('/ask/' + code,true); window.scrollTo(0,0); };
    const row = code => {
      const li = el('li',null,'item'), b = button('',() => choose(code),'place'), text = el('span',null,'names'), count = [...places,...personal].filter(p => cityOf(p) === code).length;
      text.append(el('strong',cities.get(code)),el('span',`${REGION[code]}, 장소 ${count}곳, 호텔 ${hotelsIn(code).length}곳`,'sub')); b.append(text); if (code === city) { b.setAttribute('aria-current','true'); b.append(el('span','지금 도시','end')); } li.append(b); return li;
    };
    const group = (title,codes) => { if (!codes.length) return; const ul = el('ul',null,'items'); ul.append(...codes.map(row)); if (title) list.append(el('h3',title,'area')); list.append(ul); };
    const hits = () => { const q = norm(input.value); return Object.keys(REGION).filter(c => [cities.get(c),c,REGION[c],...cityWords[c]].some(v => norm(v).includes(q))); };
    const paint = () => {
      const found = hits(); list.replaceChildren();
      if (norm(input.value)) { group('',found); if (!found.length) list.append(el('p',`‘${input.value.trim()}’에 맞는 도시가 아직 없어요. 지금은 ${cities.size}곳을 볼 수 있어요.`,'none')); return; }
      group(seen.length ? '최근에 본 도시' : '',seen); group(seen.length ? '다른 도시' : '',found.filter(c => !seen.includes(c)));
    };
    input.type = 'search'; input.placeholder = '도시 이름으로 찾기'; input.autocomplete = 'off'; input.setAttribute('aria-label','도시 이름으로 찾기'); label.append(input);
    input.oninput = paint; input.onkeydown = ev => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); const found = hits(); if (norm(input.value) && found.length === 1) choose(found[0]); } };
    paint(); body.append(label,list);
  }
  // 링크로 연 도시. 직접 고른 도시가 없을 때만 다음에 열 때 쓴다. 고른 도시와 최근 도시는 바꾸지 않는다.
  function visitCity(code) { try { localStorage.setItem(linkKey,code); } catch { /* 이번 방문에는 그대로 쓸 수 있다. */ } switchCity(code,false); }
  function switchCity(next, remember = true) {
    if (!cities.has(next)) return;
    city = next;
    if (remember) try { const seen = recentCities(); localStorage.setItem(cityKey,city); localStorage.setItem(recentKey,JSON.stringify([city,...seen.filter(c => c !== city)].slice(0,3))); } catch { notice('이 기기에 도시 선택을 저장할 수 없어요.'); }
    showCity();
    $('query').value = ''; filter = '전체'; area = ''; editing = false; way = null;
    renderFind(); renderTrip(); if (base === 'near') paintNear(); window.Ratings?.load(city); window.Asks?.load(city);
    $('save-warning').textContent = tripsOf(city).canSave ? '' : '저장된 일정을 읽지 못했어요. 원본은 덮어쓰지 않으며, 지금 바꾼 내용은 저장되지 않아요.';
  }
  $('city-open').onclick = $('city-ask').onclick = pickCity;
  function network() { $('network').textContent = navigator.onLine ? '' : '오프라인이에요. 저장된 장소와 일정, 수첩은 쓸 수 있어요. 지도 앱과 공개 후기는 연결된 뒤에 쓸 수 있어요.'; }
  window.addEventListener('online',network); window.addEventListener('offline',network); network();
  if (window.Membership) window.Membership.init({
    snapshot: () => ({city, ...shared()}),
    leftOut: () => current().ids.length - shared().ids.length,
    cityName: code => cities.get(code) || code,
    importTrip(t) {
      if (!cities.has(t.city) || !valid(t,t.city) || !t.ids.length) return false;
      $('account').close(); switchCity(t.city); addTrip(t); go(tripPath());
      return true;
    }
  });
  else $('account-open').onclick = () => { $('account-status').classList.add('is-error'); $('account-status').textContent = '회원 기능을 불러올 수 없어요. 온라인 서버에서 다시 열어 주세요.'; $('account').showModal(); };
  readPersonal(); switchCity(city,false); route();
  if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
    // 저장해 둔 예전 버전으로 열렸고 그사이 새 버전을 받았으면 바로 새로 연다. 열고 나서 10초가 지났거나 쓰는 중이면 다음에 열 때 바뀐다.
    let old = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange',() => {
      if (old && performance.now() < 10000 && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input, textarea, select')) location.reload();
      old = true;
    });
    navigator.serviceWorker.register('./sw.js').catch(() => notice('오프라인 준비를 완료하지 못했어요.'));
  }
})();
