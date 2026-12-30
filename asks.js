'use strict';
// 물어보기 화면. 장소와 도시에 짧게 묻고 다녀온 사람이 답한다. 서버와 기기 열쇠는 한 줄 제보와 같이 쓴다. 설계는 SCREENS.md 4.3-5.
(() => {
  const { ASK, LIMIT, REASONS, tidy, size, askProblem, quickAnswers, alike, ABOUT, cityPlace, cityAsk, aboutOf } = window.ReportRules, { api, read, deviceKey, hasKey, usable } = window.Reports, KEY = 'china.fieldnotes.asks.v1';
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, fn, cls) => { const b = el('button',text,cls); b.type = 'button'; b.onclick = fn; return b; };
  const HIDDEN = { hidden:'신고를 받아 다시 확인하고 있어요. 나에게만 보여요.', rejected:'공개하지 않기로 했어요. 나에게만 보여요.' };
  const COMMON = { 식당:['얼마나 기다려요?','카드 돼요?','혼자 가도 돼요?','많이 매워요?'], 카페:['자리가 많아요?','카드 돼요?','와이파이 돼요?'], 숙소:['짐 맡길 수 있어요?','조식 괜찮아요?','근처에 편의점 있어요?'], '':['입구가 어디예요?','많이 기다려요?','어떻게 결제해요?','예약해야 해요?','얼마나 걸려요?','아이와 가도 돼요?','화장실 있어요?'] };

  /* 이 기기에 두는 것: 도시별로 마지막에 받은 질문, 내 질문과 답, 누른 것, 본 답, 넘긴 질문, 쓰던 글. */
  const id = v => /^[a-f0-9]{32}$/.test(v), day = v => /^\d{4}-\d\d-\d\d$/.test(v), answered = v => Array.isArray(v) ? v.filter(a => a && id(a.id) && typeof a.text === 'string' && day(a.day)) : [];
  const list = v => Array.isArray(v) ? v.filter(q => q && id(q.id) && typeof q.place === 'string' && typeof q.text === 'string' && day(q.day)).map(q => ({ ...q, same:Number(q.same) || 0, answers:answered(q.answers) })) : [];
  const ids = v => Array.isArray(v) ? v.filter(id) : [];
  let kept = { format:KEY, cities:{}, mine:[], replies:[], same:[], seen:[], skipped:[], draft:null };
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.format === KEY && d.cities && typeof d.cities === 'object') kept = { ...kept, cities:d.cities, mine:list(d.mine), replies:Array.isArray(d.replies) ? d.replies.filter(r => r && id(r.up)) : [], same:ids(d.same), seen:ids(d.seen), skipped:ids(d.skipped), draft:d.draft && typeof d.draft === 'object' ? d.draft : null }; } catch { /* 다시 받으면 되는 자료다. */ }
  function keep(change) { Object.assign(kept,change); try { localStorage.setItem(KEY,JSON.stringify(kept)); } catch { /* 이번 방문에는 그대로 쓴다. */ } }
  const face = () => JSON.stringify([Object.values(kept.cities).map(c => c?.items),kept.mine,kept.seen]);
  async function pull(city) {
    const before = face(), [open, mine] = await Promise.all([read('asks',city), hasKey() ? api('asks/mine','POST',{ key:deviceKey() }) : { items:[], answers:[], same:[] }]);
    const own = list(mine.items), live = new Set(own.flatMap(q => q.answers.map(a => a.id)));
    keep({ cities:{ ...kept.cities, [city]:{ at:Date.now(), items:list(open.items) } }, mine:own, replies:(mine.answers || []).filter(r => r && id(r.up)), same:ids(mine.same), seen:kept.seen.filter(a => live.has(a)) });
    if (face() !== before) window.dispatchEvent(new Event('asks-change'));
  }
  const load = city => { if (usable) pull(city).catch(() => { /* 오프라인이면 마지막에 받은 것을 쓴다. */ }); };
  // 내가 답한 것은 새 소식이 아니다.
  const fresh = q => { const my = new Set(kept.replies.map(r => r.id)); return q.answers.filter(a => !kept.seen.includes(a.id) && !my.has(a.id)); };
  const news = () => kept.mine.filter(q => !HIDDEN[q.state] && fresh(q).length).map(q => ({ id:q.id, place:q.place, city:cityAsk(q.place)?.city, text:q.text, count:fresh(q).length }));
  function saw(here) { const now = kept.mine.filter(here).flatMap(q => q.answers.map(a => a.id)).filter(a => !kept.seen.includes(a)); if (!now.length) return; keep({ seen:[...kept.seen,...now] }); window.dispatchEvent(new Event('asks-change')); }
  // 장소마다 답이 몇 개인지. 목록에 적는다.
  let counts = new Map(), countedAt = null;
  function label(place) {
    if (countedAt !== kept.cities) { countedAt = kept.cities; counts = new Map(); for (const c of Object.values(kept.cities)) for (const q of list(c?.items)) counts.set(q.place,(counts.get(q.place) || 0) + q.answers.length); }
    const n = counts.get(place); return n ? `답 ${n}개` : '';
  }
  function ago(d) {
    const now = new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10), n = Math.max(0,Math.round((Date.parse(now) - Date.parse(d)) / 86400000));
    return n < 1 ? '오늘' : n < 2 ? '어제' : n < 14 ? `${n}일 전` : n < 60 ? `${Math.floor(n / 7)}주 전` : n < 730 ? `${Math.floor(n / 30)}달 전` : `${Math.floor(n / 365)}년 전`;
  }

  const openIn = city => list(kept.cities[city]?.items), lately = q => q.answers.at(-1)?.day || q.day;
  // 찾기의 한 줄. 가장 최근에 답이 달린 질문, 없으면 가장 최근 질문을 보여 준다.
  function peek(city) {
    const all = openIn(city), q = all.filter(q => q.answers.length).sort((a,b) => lately(b).localeCompare(lately(a)))[0] || all[0];
    return q ? `${q.text} ${q.answers.length ? `답 ${q.answers.length}개` : '답을 기다려요'}` : '궁금한 것을 물어보세요';
  }
  const mineOf = q => kept.mine.some(m => m.id === q.id), replyTo = q => kept.replies.find(r => r.up === q.id), sendAnswer = (q, text) => api('asks/answer','POST',{ id:q.id, text, key:deviceKey() });

  // 묻는 창과 답하는 창이 함께 쓰는 한 줄 양식.
  function lineForm({ title, max, value, hint, sendText, help, wrong, store, send, extra }) {
    const form = el('form'), wrap = el('label',null,'field'), text = el('textarea',null,'one-line'), count = el('span',null,'help count'), bad = el('span',null,'error'), status = el('p',null,'status gap'), ok = el('button',sendText,'btn-fill btn-big btn-wide gap');
    ok.type = 'submit'; bad.id = 'ask-wrong'; bad.setAttribute('role','alert'); status.setAttribute('role','status'); text.rows = 2; text.value = value; text.placeholder = hint; text.enterKeyHint = 'send'; wrap.append(el('span',title),text,count,bad);
    const change = () => { bad.textContent = ''; text.removeAttribute('aria-invalid'); text.removeAttribute('aria-describedby'); const n = size(tidy(text.value)); count.textContent = `${n}/${max}`; count.classList.toggle('is-over',n > max); store(text.value); extra?.change(text.value); };
    text.oninput = change; text.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
    form.append(wrap,...(extra ? [extra.node] : []),el('p',help,'help after'),status,ok); form.noValidate = true;
    form.onsubmit = async e => {
      e.preventDefault(); status.textContent = ''; status.classList.remove('is-error'); const line = tidy(text.value), no = wrong(line);
      if (no) { bad.textContent = no; text.setAttribute('aria-invalid','true'); text.setAttribute('aria-describedby',bad.id); text.focus(); return; }
      form.inert = true; ok.textContent = '보내는 중';
      try { await send(line); } catch (err) { status.classList.add('is-error'); status.textContent = err.message + (err.offline ? ' 쓴 글은 그대로 두었어요.' : ''); status.scrollIntoView({ block:'nearest' }); }
      finally { form.inert = false; ok.textContent = sendText; }
    };
    change(); return { form, text, change };
  }
  function replySheet(q, { openSheet, closeSheet, notice }, done) {
    const body = openSheet('답하기'), old = replyTo(q), draft = kept.draft?.up === q.id ? kept.draft.text : '', quick = !old && quickAnswers(q.text);
    const f = lineForm({ title:'답', max:LIMIT, value:String(draft || old?.text || ''), hint:'예: 저녁은 40분쯤 기다렸어요', sendText:old ? '고친 답 보내기' : '답 보내기', help:'다녀온 분만 답해 주세요. 이름 없이 바로 모두에게 보여요. 연락처는 적지 마세요.', wrong:t => askProblem(t,true), store:text => keep({ draft:text && text !== old?.text ? { place:q.place, up:q.id, text } : null }), send:async text => { await sendAnswer(q,text); keep({ draft:null }); closeSheet(); await done(); notice('답을 보냈어요. 고마워요.'); } });
    if (quick) { const pair = el('div',null,'choices'); pair.append(...quick.map(t => button(t,() => { f.text.value = t; f.change(); f.text.focus(); },'btn-line btn-big'))); f.form.prepend(pair); }
    body.append(el('p',q.text,'ask-title'),f.form);
  }
  // 다녀온 사람에게 답 없는 질문 하나를 부탁한다. 누르면 바로 보낸다.
  function favor(q, title, ctx, done, skipped) {
    const box = el('section',null,'ask-tip'), acts = el('div',null,'choices'), quick = quickAnswers(q.text), status = el('p',null,'status'); status.setAttribute('role','status'); box.setAttribute('aria-label',title);
    const send = text => async () => { box.inert = true; try { await sendAnswer(q,text); await done(); ctx.notice('답을 보냈어요. 고마워요.'); } catch (e) { status.classList.add('is-error'); status.textContent = e.message; } finally { box.inert = false; } };
    box.append(el('p',title,'sub'),el('strong',q.text)); if (quick) acts.append(...quick.map(t => button(t,send(t),'btn-line')));
    acts.append(button('몰라요',() => { keep({ skipped:[...kept.skipped,q.id].slice(-300) }); skipped(); },'btn-line')); box.append(acts,button('글로 답하기',() => replySheet(q,ctx,done),'btn-text'),status); return box;
  }
  // 내 수첩. 다녀온 도시의 질문이나 다녀온 장소의 질문 가운데 답이 없는 것을 하나 고른다. 어디를 다녀왔는지는 보내지 않는다.
  const waits = ({ cities, been }) => cities.flatMap(city => openIn(city).filter(q => !HIDDEN[q.state] && !mineOf(q) && !q.answers.length && !replyTo(q) && !kept.skipped.includes(q.id) && (cityAsk(q.place) || been.has(q.place))).map(q => ({ q, city }))).sort((a,b) => b.q.same - a.q.same || a.q.day.localeCompare(b.q.day));
  const askTitle = (q,city,{ cityName, find }) => `${cityAsk(q.place) ? cityName(city) : find(q.place)?.ko || cityName(city)}, 다녀온 분께 물어요`;
  // 다녀온 곳에 남은 질문을 모두 모아 보여 준다. 먼저 다녀온 장소의 질문, 그다음 도시의 질문.
  async function waiting(host, me) {
    let state = me.cities.length ? '질문을 불러오고 있어요.' : '';
    const fetchAll = async () => { const got = await Promise.allSettled(me.cities.map(pull)); state = got.some(r => r.status === 'rejected') ? '인터넷이 끊겨 마지막에 받은 질문을 보여 줘요.' : ''; if (host.isConnected) paint(); };
    function paint() {
      const all = waits(me).sort((a,b) => Boolean(cityAsk(a.q.place)) - Boolean(cityAsk(b.q.place))), again = () => { paint(); (host.querySelector('button') || host.closest('section')).focus({ preventScroll:true }); };
      host.replaceChildren(...(state ? [el('p',state,'sub')] : []),...all.slice(0,20).map(({ q, city }) => favor(q,askTitle(q,city,me),me,async () => { await pull(city).catch(() => {}); again(); },again)));
      if (!all.length && !state) host.append(el('p',me.cities.length ? '지금은 답을 기다리는 질문이 없어요.' : '장소에서 ‘다녀왔어요’를 남기거나 여행 영수증을 만들면 그곳의 질문이 여기에 모여요.','none'));
    }
    paint(); if (me.cities.length) await fetchAll();
  }
  let helped = false; // 한 번 답하면 앱을 다시 열 때까지 더 부탁하지 않는다.
  function askBack(host, me) {
    const { cities } = me, next = () => {
      const first = waits(me).sort((a,b) => cities.indexOf(a.city) - cities.indexOf(b.city))[0]; if (!first) return host.replaceChildren(); const { q, city } = first;
      host.replaceChildren(favor(q,askTitle(q,city,me),me,async () => { helped = true; host.replaceChildren(); await pull(city).catch(() => {}); },() => { next(); (host.querySelector('button') || document.getElementById('main')).focus({ preventScroll:true }); }));
    };
    if (helped) return host.replaceChildren();
    if (host.contains(document.activeElement)) return; // 쓰는 동안 바꾸지 않는다.
    next(); for (const city of cities.slice(0,3)) if (Date.now() - (kept.cities[city]?.at || 0) > 60000) load(city);
  }

  /* 질문 목록. place가 있으면 장소 상세의 칸, 없으면 도시의 모든 질문이다. */
  function mount(host, { place, city, openSheet, closeSheet, notice, cityOf, find, goPlace, pickPlace, cityName }) {
    const ctx = { openSheet, closeSheet, notice }, here = q => place ? q.place === place.id : (cityAsk(q.place)?.city || cityOf(q.place)) === city; let tab = 'all';
    let stale = '', loaded = false, busy = false;
    const hot = new Set(kept.mine.filter(here).flatMap(q => fresh(q).map(a => a.id)));
    function rows() {
      const open = openIn(city).filter(q => !place || q.place === place.id), own = kept.mine.filter(here);
      const all = [...own.map(q => { const o = open.find(o => o.id === q.id); return { ...q, same:Math.max(q.same,o?.same || 0) }; }),...open.filter(q => !own.some(o => o.id === q.id))];
      // 새 답이 온 내 질문, 답이 있는 질문, 내 질문, 답 없는 질문 순서. 답 없는 질문만 앞에 쌓이지 않게 한다.
      const rank = q => q.answers.some(a => hot.has(a.id)) ? 0 : q.answers.length ? 1 : mineOf(q) ? 2 : 3;
      return all.sort((a,b) => rank(a) - rank(b) || (place ? b.same - a.same : lately(b).localeCompare(lately(a))) || b.day.localeCompare(a.day));
    }
    const say = async (fn, done) => { if (busy) return; busy = true; try { await fn(); await refresh(); if (done) notice(done); } catch (e) { notice(e.message); if (e.status === 404) refresh(); } finally { busy = false; } };
    function answerRow(a) {
      const box = el('div',null,'answer'), foot = el('div',null,'entry-foot'), my = kept.replies.some(r => r.id === a.id); box.append(el('p',a.text));
      foot.append(el('span',`${a.desk ? '고답이가 답했어요' : my ? '내 답' : '다녀온 사람'}, ${ago(a.day)}${hot.has(a.id) ? '. 새 답이에요' : ''}`,'sub'),my ? button('지우기',() => erase(a.id,'이 답을 지울까요? 되돌릴 수 없어요.','답을 지웠어요.'),'btn-text btn-danger') : button('신고',() => flag(a),'btn-text btn-quiet')); box.append(foot); return box;
    }
    function entry(q) {
      const a = el('article',null,'entry ask'), mine = mineOf(q), foot = el('div',null,'entry-foot'), acts = el('div',null,'actions'), held = HIDDEN[q.state]; a.dataset.ask = q.id; a.tabIndex = -1;
      if (!place) { const whole = cityAsk(q.place), spot = !whole && find(q.place); a.append(spot ? button(spot.ko,() => goPlace(spot,q.id),'btn-text ask-where') : el('p',whole ? ABOUT[whole.about] : '이 기기에 없는 장소','sub')); }
      a.append(el('strong',q.text)); const few = place ? 2 : 1; if (held) a.append(el('p',held,'help'));
      if (!held) { a.append(...q.answers.slice(0,few).map(answerRow)); if (q.answers.length > few) { const more = el('details'); more.append(el('summary',`답 ${q.answers.length - few}개 더 보기`),...q.answers.slice(few).map(answerRow)); a.append(more); } }
      if (!held && !q.answers.length) a.append(el('p',`${mine ? '내 질문이에요. ' : ''}아직 답이 없어요.`,'sub'));
      if (mine) foot.append(el('span',[q.answers.length && '내 질문',q.same && `${q.same}명도 궁금해해요`].filter(Boolean).join('. ') || ago(q.day),'sub'));
      else { const on = kept.same.includes(q.id), b = button(`나도 궁금했어요${q.same ? ` ${q.same}` : ''}`,() => say(() => api('asks/same','POST',{ id:q.id, key:deviceKey(), on:!on })),'btn-text same'); b.dataset.same = q.id; b.setAttribute('aria-pressed',String(on)); foot.append(b); }
      if (mine) acts.append(button('지우기',() => erase(q.id,q.answers.length ? '이 질문을 지울까요? 받은 답도 함께 사라져요.' : '이 질문을 지울까요? 되돌릴 수 없어요.','질문을 지웠어요.'),'btn-text btn-danger'));
      else acts.append(button('신고',() => flag(q),'btn-text btn-quiet'),button(replyTo(q) ? '내 답 고치기' : '답하기',() => replySheet(q,ctx,async () => { await refresh(); show(q.id); }),'btn-text'));
      foot.append(acts); a.append(foot); return a;
    }
    // 도시 화면. 묻기 버튼을 위에 두고, 답 없는 것과 내 것을 나눠 본다.
    function paintCity() {
      const all = rows(), waits = q => !q.answers.length && !HIDDEN[q.state], groups = { all, wait:all.filter(waits).sort((a,b) => b.same - a.same || a.day.localeCompare(b.day)), mine:all.filter(mineOf) }, at = host.contains(document.activeElement) ? document.activeElement.dataset : {}, wasOpen = host.querySelector(':scope > details')?.open;
      const go = button('궁금한 것 물어보기',compose,'btn-fill btn-big btn-wide'), tabs = el('div',null,'pills'); go.dataset.ask = 'new'; go.setAttribute('aria-haspopup','dialog'); tabs.setAttribute('role','group'); tabs.setAttribute('aria-label','질문 나누기');
      for (const [k,name] of [['all','전체'],['wait','답 기다려요'],['mine','내 질문']]) { const b = button(name,() => { tab = k; paintCity(); }); b.append(el('span',String(groups[k].length))); b.dataset.tab = k; b.setAttribute('aria-pressed',String(tab === k)); tabs.append(b); }
      host.replaceChildren(go,tabs); if (stale) host.append(el('p',stale,'sub'));
      const now = groups[tab]; if (!now.length && !stale) host.append(el('p',!loaded && !kept.cities[city] ? '질문을 불러오고 있어요.' : { all:'아직 질문이 없어요. 여행 전에 궁금한 것을 처음으로 물어보세요.', wait:'답을 기다리는 질문이 없어요.', mine:'아직 물어본 것이 없어요.' }[tab],'none'));
      host.append(...now.slice(0,20).map(entry)); if (now.length > 20) { const more = el('details'); more.open = Boolean(wasOpen); more.append(el('summary',`질문 ${now.length - 20}개 더 보기`),...now.slice(20).map(entry)); host.append(more); }
      const back = at.same ? `[data-same="${at.same}"]` : at.ask ? `[data-ask="${at.ask}"]` : at.tab && `[data-tab="${at.tab}"]`; if (back) (host.querySelector(back) || go).focus({ preventScroll:true });
    }
    function paint() {
      if (!place) return paintCity();
      const all = rows(), held = host.contains(document.activeElement) && (document.activeElement.dataset.same ? `[data-same="${document.activeElement.dataset.same}"]` : document.activeElement.dataset.ask && `[data-ask="${document.activeElement.dataset.ask}"]`), wasOpen = host.querySelector(':scope > details')?.open;
      const head = el('div',null,'beside'); head.append(el('h2','물어보기')); if (all.length) head.append(el('span',`${all.length}개`)); host.replaceChildren(head);
      if (stale) host.append(el('p',stale,'sub')); else if (!all.length) host.append(el('p',loaded || kept.cities[city] ? '궁금한 것을 남기면 다녀온 사람이 답해요.' : '질문을 불러오고 있어요.','none'));
      host.append(...all.slice(0,3).map(entry));
      if (all.length > 3) { const more = el('details'); more.open = Boolean(wasOpen); more.append(el('summary',`질문 ${all.length - 3}개 더 보기`),...all.slice(3).map(entry)); host.append(more); }
      const go = button('궁금한 것 물어보기',compose,'btn-line btn-big btn-wide'); go.dataset.ask = 'new'; go.setAttribute('aria-haspopup','dialog'); host.append(go);
      if (held) host.querySelector(held)?.focus({ preventScroll:true });
    }
    async function refresh() {
      try { await pull(city); stale = ''; loaded = true; for (const q of kept.mine) if (here(q)) for (const a of fresh(q)) hot.add(a.id); }
      catch (e) { stale = !e.offline ? e.message : kept.cities[city] ? '인터넷이 끊겨 마지막에 받은 질문을 보여 줘요.' : '질문과 답은 인터넷에 연결되면 볼 수 있어요.'; }
      if (host.isConnected) { paint(); if (host.offsetParent) saw(here); }
    }
    function show(q) { if (!place && !host.querySelector(`[data-ask="${q}"]`)) { tab = 'all'; paint(); } const n = host.querySelector(`[data-ask="${q}"]`); if (!n) return; const d = n.closest('details'); if (d) d.open = true; n.focus({ preventScroll:true }); n.scrollIntoView({ block:'center' }); }
    function erase(which, ask, done) { if (confirm(ask)) say(async () => { try { await api('asks?id=' + which,'DELETE',{ key:deviceKey() }); } catch (e) { if (e.status !== 404) throw e; } },done).then(() => host.querySelector('[data-ask="new"]')?.focus({ preventScroll:true })); }
    function flag(r) {
      const body = openSheet('신고'), status = el('p',null,'status'), acts = el('div',null,'choices-list gap'); status.setAttribute('role','status');
      body.append(status,el('p',r.text),el('p','무엇이 문제인가요? 여러 사람이 신고하면 확인할 때까지 숨겨요.','sub after'),acts);
      for (const [reason,name] of Object.entries(REASONS)) acts.append(button(name,async () => {
        acts.inert = true;
        try { await api('asks/flag','POST',{ id:r.id, key:deviceKey(), reason }); closeSheet(); notice('신고했어요. 확인해 볼게요.'); await refresh(); }
        catch (e) { status.classList.add('is-error'); status.textContent = e.message; } finally { acts.inert = false; }
      },'btn-line btn-big btn-wide'));
    }
    function compose() {
      const body = openSheet('무엇이 궁금해요?'), box = el('div'), chips = el('div',null,'examples-row ask-chips'), near = el('div',null,'ask-near'), key = place ? place.id : '@' + city, draft = kept.draft?.place === key && !kept.draft.up ? kept.draft.text : ''; let about = '', chose = false;
      near.setAttribute('aria-live','polite'); box.append(el('p',place ? '많이 묻는 말' : '무엇에 대한 건가요?','help'),chips,near);
      if (!place) { chips.setAttribute('role','group'); chips.setAttribute('aria-label','무엇에 대한 질문인지'); }
      const choose = k => { about = k; for (const b of chips.children) b.setAttribute('aria-pressed',String(b.dataset.about === k)); };
      const f = lineForm({ title:place ? place.ko : cityName(city), max:ASK, value:String(draft || ''), hint:place ? '예: 혼자 가도 자리 줘요?' : '예: 12월에 얼마나 추워요?', sendText:'물어보기', help:'이름 없이 바로 모두에게 보여요. 답이 오면 앱을 열 때 알려 드려요. 연락처는 적지 마세요.', wrong:t => askProblem(t), store:text => keep({ draft:text ? { place:key, text } : null }),
        extra:{ node:box, change:value => {
          if (!place && !chose) choose(tidy(value) ? aboutOf(value) : '');
          const same = size(tidy(value)) < 3 ? [] : alike(tidy(value),rows().filter(q => !HIDDEN[q.state])).slice(0,2); near.replaceChildren(); if (!same.length) return;
          near.append(el('strong','비슷한 질문이 있어요'),...same.map(q => { const b = button('',() => { closeSheet(); show(q.id); },'ask-same'); b.append(el('span',q.text),el('span',q.answers.length ? `답 ${q.answers.length}개` : '아직 답 없음','sub')); return b; }));
        } },
        send:async text => { const got = await api('asks','POST',{ place:place ? place.id : cityPlace(city,about || 'etc'), text, key:deviceKey() }); keep({ draft:null }); closeSheet(); await refresh(); show(got.id); notice('물어봤어요. 답이 오면 앱을 열 때 알려 드려요.'); } });
      if (!place) {
        for (const [k,name] of Object.entries(ABOUT)) { const b = button(name,() => { chose = true; choose(k); },'btn-line'); b.dataset.about = k; chips.append(b); } choose(draft ? aboutOf(draft) : '');
        const row = el('div',null,'ask-pick'); row.append(el('span','한 장소에 대한 질문이면','sub'),button('장소 고르기',() => pickPlace(f.text.value),'btn-text')); near.after(row);
      }
      else for (const t of COMMON[place.hotel ? '숙소' : place.category] || COMMON['']) chips.append(button(t,() => { f.text.value = t; f.change(); f.text.focus(); },'btn-line'));
      body.append(f.form);
    }
    // 다녀왔어요를 누른 사람에게 답 없는 질문을 하나만 부탁한다.
    function request() {
      const q = rows().filter(q => !mineOf(q) && !q.answers.length && !replyTo(q) && !kept.skipped.includes(q.id)).sort((a,b) => b.same - a.same || a.day.localeCompare(b.day))[0]; if (!q) return null;
      const box = favor(q,'다녀온 분께 물어요',ctx,async () => { closeSheet(); await refresh(); },() => box.remove()); return box;
    }
    paint(); refresh();
    // 알림을 눌러 들어오면 그 질문으로 간다. 이미 열어 둔 장소라도 새 답을 표시한다.
    return { request, compose, open(q) { for (const m of kept.mine) if (here(m)) for (const a of fresh(m)) hot.add(a.id); paint(); requestAnimationFrame(() => { show(q); saw(here); }); refresh(); } };
  }
  window.Asks = { usable, mount, askBack, waits, waiting, load, label, news, peek, draft:(place, text) => keep({ draft:text ? { place, text } : null }) };
})();
