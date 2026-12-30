'use strict';
// 한 줄 제보 화면. 제보 읽기, 쓰기(창), 운영자 확인(#/desk). 이 PC에서는 server.cjs, 온라인에서는 api/index.mjs가 답한다.
(() => {
  const { KINDS, REASONS, LIMIT, tidy, size, problem, askProblem, ABOUT, cityAsk } = window.ReportRules, KEY = 'china.fieldnotes.reports.v1';
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, fn, cls) => { const b = el('button',text,cls); b.type = 'button'; b.onclick = fn; return b; };
  const usable = /^https?:$/.test(location.protocol);
  const monthText = m => `${m.slice(0,4)}년 ${+m.slice(5)}월`;
  const STATES = { pending:'확인 중이에요. 나에게만 보여요.', public:'내가 쓴 제보예요.', hidden:'신고를 받아 다시 확인하고 있어요. 나에게만 보여요.', rejected:'공개하지 않기로 했어요. 나에게만 보여요.' };

  /* 이 기기에 두는 것: 내 제보를 지우는 열쇠, 쓰던 글, 도시별로 마지막에 받은 제보. */
  const row = r => r && /^[a-f0-9]{32}$/.test(r.id) && typeof r.place === 'string' && Object.hasOwn(KINDS,r.kind) && typeof r.text === 'string' && /^\d{4}-\d\d$/.test(r.month);
  const list = v => Array.isArray(v) ? v.filter(row) : [];
  let broken = false, kept = { format:KEY, key:'', draft:null, cities:{}, mine:[], wrote:0 };
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d) { if (d.format !== KEY || !/^([a-f0-9]{64})?$/.test(d.key) || typeof d.cities !== 'object') throw Error(); kept = { ...kept, ...d }; }
  } catch { broken = true; }
  function keep(change) { Object.assign(kept,change); if (broken) return false; try { localStorage.setItem(KEY,JSON.stringify(kept)); return true; } catch { return false; } }
  function deviceKey() {
    if (kept.key) return kept.key;
    const key = Array.from(crypto.getRandomValues(new Uint8Array(32)),b => b.toString(16).padStart(2,'0')).join('');
    if (!keep({ key })) { kept.key = ''; throw Error('이 기기에 저장할 수 없어 제보를 보내지 않았어요. 저장하지 못하면 나중에 지울 수 없어요.'); }
    return key;
  }
  async function api(path, method = 'GET', data) {
    let res, body;
    try { res = await fetch('/api/' + path,{ method, credentials:'same-origin', cache:'no-store', redirect:'error', signal:AbortSignal.timeout(15000), headers:data ? { 'Content-Type':'application/json' } : {}, body:data && JSON.stringify(data) }); body = await res.json(); }
    catch { throw Object.assign(Error('인터넷에 연결한 뒤 다시 해 주세요.'),{ offline:true }); }
    if (res.ok && method !== 'GET' && !path.endsWith('/mine')) keep({ wrote:Date.now() });
    if (!res.ok) throw Object.assign(Error(typeof body?.error === 'string' ? body.error : '처리하지 못했어요. 잠시 뒤 다시 해 주세요.'),{ status:res.status });
    return body;
  }
  // 읽은 답은 서버 앞에서 1분 동안 다시 쓰인다. 내가 쓴 뒤에는 주소를 달리해 새 답을 받는다.
  const read = (what, city) => api(`${what}?city=${encodeURIComponent(city)}${kept.wrote ? `&v=${kept.wrote}` : ''}`);
  async function pull(city) {
    const [open, mine] = await Promise.all([read('reports',city), kept.key ? api('reports/mine','POST',{ key:kept.key }) : { items:[] }]);
    keep({ cities:{ ...kept.cities, [city]:{ at:Date.now(), items:list(open.items) } }, mine:list(mine.items) });
  }

  /* 장소 상세의 고답이 제보 칸. warn은 장소 이름 아래 문 닫음 알림 자리다. */
  function mount(host, { place, city, warn, focus, changed, openSheet, closeSheet, notice, copy }) {
    let stale = '', loaded = false;
    const live = () => host.isConnected;
    function entry(r, own) {
      const a = el('article',null,'entry'), kind = KINDS[r.kind], foot = el('div',null,'entry-foot'), acts = el('div',null,'actions');
      a.append(el('strong',kind.title));
      if (r.kind === 'search') { const p = el('p'), cn = el('span',r.text.replace(/[（(]/g,' ').replace(/[）)]/g,'').trim()); cn.lang = 'zh-Hans'; p.append('(',cn,')'); a.append(p); acts.append(button('이 이름 복사',() => copy(r.text),'btn-text')); }
      else if (r.text) a.append(el('p',r.text));
      if (own) acts.append(button('지우기',() => erase(r),'btn-text btn-danger')); else acts.append(button('신고',() => flag(r),'btn-text'));
      foot.append(el('span',`${monthText(r.month)} 확인`,'sub'),acts); if (own) a.append(el('p',STATES[own.state] || STATES.pending,'help')); a.append(foot); return a;
    }
    function paint() {
      const mine = new Map(kept.mine.filter(r => r.place === place.id).map(r => [r.id,r])), open = list(kept.cities[city]?.items).filter(r => r.place === place.id);
      const rows = [...[...mine.values()].filter(r => !open.some(o => o.id === r.id)),...open], wasOpen = host.querySelector('details')?.open;
      const head = el('div',null,'beside'); head.append(el('h3','고답이 제보')); if (open.length) head.append(el('span',`${open.length}개`));
      host.replaceChildren(head);
      if (stale) host.append(el('p',stale,'sub'));
      const shown = rows.map(r => entry(r,mine.get(r.id)));
      host.append(...shown.slice(0,3)); host.hidden = !shown.length && !broken; // 비었으면 상세의 한 줄이 대신 말한다.
      if (shown.length > 3) { const more = el('details'); more.open = Boolean(wasOpen); more.append(el('summary',`제보 ${shown.length - 3}개 더 보기`),...shown.slice(3)); host.append(more); }
      const shut = open.filter(r => r.kind === 'closed').map(r => r.month).sort().at(-1);
      warn.hidden = !shut; warn.textContent = shut ? `문을 닫았다는 제보가 있어요(${monthText(shut)} 확인). 가기 전에 확인하세요.` : '';
      changed();
    }
    async function refresh() {
      try { await pull(city); stale = ''; loaded = true; }
      catch (e) { const at = kept.cities[city]?.at, d = at && new Date(at); stale = d ? `${d.getMonth() + 1}월 ${d.getDate()}일에 받은 제보예요.${e.offline ? ' 연결되면 새로 받아요.' : ''}` : e.offline ? '제보는 인터넷에 연결되면 볼 수 있어요.' : e.message; }
      if (live()) paint();
    }
    async function erase(r) {
      if (!confirm('이 제보를 지울까요? 되돌릴 수 없어요.')) return;
      try { await api('reports?id=' + r.id,'DELETE',{ key:kept.key }); } catch (e) { if (e.status !== 404) return notice(e.message); }
      const drop = v => list(v).filter(x => x.id !== r.id), c = kept.cities[city];
      keep({ mine:drop(kept.mine), cities:c ? { ...kept.cities, [city]:{ ...c, items:drop(c.items) } } : kept.cities });
      paint(); focus(); notice('제보를 지웠어요.');
    }
    function flag(r) {
      const body = openSheet('제보 신고'), status = el('p',null,'status'), acts = el('div',null,'choices-list'); status.setAttribute('role','status');
      body.append(status,el('p',r.text || KINDS[r.kind].title),el('p','무엇이 문제인가요? 여러 사람이 신고하면 확인할 때까지 숨겨요.','sub after'),acts); acts.classList.add('gap');
      for (const [reason,name] of Object.entries(REASONS)) acts.append(button(name,async () => {
        acts.inert = true;
        try { await api('flags','POST',{ id:r.id, key:deviceKey(), reason }); closeSheet(); notice('신고했어요. 확인해 볼게요.'); await refresh(); }
        catch (e) { status.classList.add('is-error'); status.textContent = e.message; } finally { acts.inert = false; }
      },'btn-line btn-big btn-wide'));
    }
    function compose() {
      const body = openSheet('한 줄 제보'), form = el('form'), status = el('p',null,'status'), kinds = el('fieldset',null,'field'), pair = el('div',null,'choices');
      const wrap = el('label',null,'field'), ask = el('span'), text = el('textarea',null,'one-line'), count = el('span',null,'help count'), wrong = el('span',null,'error');
      const monthWrap = el('label','확인한 달','field'), month = el('select'), send = el('button','보내기','btn-fill btn-big btn-wide'); send.type = 'submit'; status.setAttribute('role','status'); wrong.id = 'report-wrong'; wrong.setAttribute('role','alert');
      const now = new Date(); for (let i = 0; i < 12; i++) { const d = new Date(now.getFullYear(),now.getMonth() - i,1), v = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,'0')}`; month.append(new Option(monthText(v),v)); }
      const saved = kept.draft?.place === place.id ? kept.draft : {}; let kind = Object.hasOwn(KINDS,saved.kind || '') ? saved.kind : '';
      text.value = typeof saved.text === 'string' ? saved.text : ''; text.rows = 2; text.enterKeyHint = 'send';
      const store = () => keep({ draft:kind || text.value ? { place:place.id, kind, text:text.value } : null });
      function show() {
        for (const b of pair.children) b.setAttribute('aria-pressed',String(b.dataset.kind === kind));
        ask.textContent = kind ? KINDS[kind].ask : '한 줄로 적어 주세요'; text.placeholder = kind ? KINDS[kind].hint : '';
        const n = size(tidy(text.value)); count.textContent = `${n}/${LIMIT}`; count.classList.toggle('is-over',n > LIMIT);
      }
      const clear = () => { wrong.textContent = ''; text.removeAttribute('aria-invalid'); text.removeAttribute('aria-describedby'); };
      kinds.append(el('legend','무엇을 알려 줄까요?'),pair);
      for (const [k,v] of Object.entries(KINDS)) { const b = button(v.name,() => { kind = k; clear(); show(); store(); },'btn-line'); b.dataset.kind = k; pair.append(b); }
      wrap.append(ask,text,count,wrong); monthWrap.append(month); text.oninput = () => { clear(); show(); store(); };
      text.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
      form.append(el('p',place.ko,'sub'),kinds,wrap,monthWrap,el('p','확인한 뒤 모두에게 보여요. 이름이나 연락처는 적지 마세요.','help'),status,send); status.classList.add('gap'); send.classList.add('gap');
      form.onsubmit = async e => {
        e.preventDefault(); status.textContent = ''; status.classList.remove('is-error');
        const value = tidy(text.value), bad = problem(kind,value);
        if (bad) { wrong.textContent = bad; if (kind) { text.setAttribute('aria-invalid','true'); text.setAttribute('aria-describedby',wrong.id); text.focus(); } else pair.firstChild.focus(); return; }
        form.inert = true; send.textContent = '보내는 중';
        try {
          const r = { place:place.id, kind, text:value, month:month.value }, got = await api('reports','POST',{ ...r, key:deviceKey() });
          keep({ draft:null, mine:[{ ...r, id:got.id, state:got.state },...kept.mine.filter(x => x.id !== got.id)] });
          closeSheet(); paint(); focus(); notice('보냈어요. 확인한 뒤 모두에게 보여요.');
        } catch (err) { store(); status.classList.add('is-error'); status.textContent = err.message + (err.offline ? ' 쓴 글은 그대로 두었어요.' : ''); status.scrollIntoView({ block:'nearest' }); }
        finally { form.inert = false; send.textContent = '보내기'; }
      };
      show(); body.append(form);
    }
    if (broken) stale = '이 기기의 제보 자료를 읽지 못해 새 제보를 보낼 수 없어요.';
    paint(); refresh();
    return { compose, shown:() => !host.hidden, stale:() => stale, loading:() => !loaded && !kept.cities[city] };
  }

  /* 운영자 화면. 비밀번호는 저장하지 않고, 서버가 준 쿠키로 12시간 열어 둔다. */
  function desk(host, { find, cityName, goPlace, notice }) {
    let tab = 'pending', data = { items:[], blocked:0 };
    const title = () => el('h1','제보 확인');
    function login(message) {
      const form = el('form'), wrap = el('label','운영자 비밀번호','field'), input = el('input'), status = el('p',message || null,'status'), ok = el('button','열기','btn-fill btn-big btn-wide');
      input.type = 'password'; input.autocomplete = 'current-password'; input.required = true; ok.type = 'submit'; status.setAttribute('role','status'); status.classList.toggle('is-error',Boolean(message)); wrap.append(input);
      form.onsubmit = async e => { e.preventDefault(); form.inert = true; try { await api('desk/login','POST',{ password:input.value }); await load(); } catch (err) { status.classList.add('is-error'); status.textContent = err.message; input.value = ''; } finally { form.inert = false; if (input.isConnected) input.focus(); } };
      form.append(status,wrap,ok); host.replaceChildren(title(),form);
    }
    async function load() { try { data = await api('desk'); paint(); } catch (e) { login(e.status === 401 ? '' : e.message); } }
    async function act(body, done) {
      host.inert = true;
      try { await api('desk','POST',body); data = await api('desk'); paint(); notice(done); }
      catch (e) { if (e.status === 401) login('다시 열어 주세요.'); else notice(e.message); }
      finally { host.inert = false; if (!host.contains(document.activeElement)) host.querySelector('.entry button, .pills [aria-pressed="true"]')?.focus({ preventScroll:true }); }
    }
    function card(r) {
      const star = r.of === 'rating', of = star ? { of:'rating' } : {}, a = el('article',null,'entry'), place = find(r.place), pair = el('div',null,'choices'), sent = new Date(r.created);
      a.append(button(place ? `${cityName(place)}, ${place.ko}` : '없어진 장소',() => place && goPlace(place),'btn-text'),el('strong',star ? `별점 ${r.stars.toFixed(1)}, ${r.name}` : KINDS[r.kind]?.name || r.kind));
      if (r.text) { const p = el('p',r.text); if (r.kind === 'search') p.lang = 'zh-Hans'; a.append(p); }
      a.append(el('p',`${star ? '한줄평' : `${monthText(r.month)} 확인`}, ${sent.getMonth() + 1}월 ${sent.getDate()}일에 보냄`,'sub'));
      if (r.flags.length) a.append(el('p',`신고 ${r.flags.length}번: ${[...new Set(r.flags)].map(f => REASONS[f] || f).join(', ')}${r.state === 'hidden' ? '. 지금은 숨겼어요.' : ''}`,'warn-line'));
      pair.append(button(r.state === 'pending' ? '거절' : '내리기',() => act({ ...of, id:r.id, act:'reject' },star ? '한줄평을 숨겼어요. 별점은 남아요.' : '공개하지 않아요. 30일 뒤에 지워요.'),'btn-line btn-big'));
      if (r.state !== 'public' || r.flags.length) pair.append(button(r.state === 'pending' ? '공개' : '문제없어요',() => act({ ...of, id:r.id, act:'publish' },'모두에게 보여요.'),'btn-fill btn-big'));
      a.append(pair,button('이 기기 막기',() => { if (confirm('이 글을 거절하고, 이 기기에서 새 제보와 별점을 받지 않을까요? 기다리는 다른 제보와 한줄평도 거절하고, 이 기기의 별점은 평균에서 빼요.')) act({ ...of, id:r.id, act:'block' },'이 기기를 막았어요.'); },'btn-text btn-danger'));
      return a;
    }
    // 물어보기의 질문과 답. 답 없는 질문에는 운영자가 바로 답할 수 있다.
    function menuCard(r) {
      const a = el('article',null,'entry'), place = find(r.place), pair = el('div',null,'choices'), img = el('img',null,'dish-pick'), sent = new Date(r.created), send = (what,done) => act({ of:'menu', id:r.id, act:what },done);
      img.src = 'api/desk/photo?id=' + r.id; img.alt = `${r.dish} 사진`; img.loading = 'lazy';
      a.append(button(place ? `${cityName(place)}, ${place.ko}` : '없어진 장소',() => place && goPlace(place),'btn-text'),el('strong',`메뉴 사진: ${r.dish}${r.price ? `, ${r.price}위안` : ''}`),img,el('p',`${sent.getMonth() + 1}월 ${sent.getDate()}일에 보냄. 얼굴, 메뉴판, 다른 곳의 사진인지 보세요.`,'sub'));
      if (r.flags.length) a.append(el('p',`신고 ${r.flags.length}번: ${[...new Set(r.flags)].map(f => REASONS[f] || f).join(', ')}${r.state === 'hidden' ? '. 지금은 숨겼어요.' : ''}`,'warn-line'));
      pair.append(button(r.state === 'pending' ? '거절' : '내리기',() => send('reject','공개하지 않아요. 30일 뒤에 지워요.'),'btn-line btn-big')); if (r.state !== 'public' || r.flags.length) pair.append(button(r.state === 'pending' ? '공개' : '문제없어요',() => send('publish','모두에게 보여요.'),'btn-fill btn-big'));
      a.append(pair,button('이 기기 막기',() => { if (confirm('이 기기가 올린 사진, 질문, 답을 모두 내리고, 새 글을 받지 않을까요? 기다리는 제보와 한줄평도 거절하고, 별점은 평균에서 빼요.')) send('block','이 기기를 막았어요.'); },'btn-text btn-danger')); return a;
    }
    function askCard(r) {
      const a = el('article',null,'entry'), whole = cityAsk(r.place), place = whole ? { city:whole.city, ko:ABOUT[whole.about], id:'' } : find(r.place), pair = el('div',null,'choices'), sent = new Date(r.created), send = (act2,done,more) => act({ of:'ask', id:r.id, act:act2, ...more },done);
      a.append(button(place ? `${cityName(place)}, ${place.ko}` : '없어진 장소',() => whole ? location.assign('#/ask/' + whole.city) : place && goPlace(place),'btn-text'),el('strong',r.up ? `답: ${r.text}` : `질문: ${r.text}`));
      if (r.up) a.append(el('p',r.question ? `질문: ${r.question}` : '질문이 지워졌어요.','sub'));
      a.append(el('p',`${r.desk ? '운영자의 답, ' : ''}${sent.getMonth() + 1}월 ${sent.getDate()}일에 보냄${r.up ? '' : `, 답 ${r.answers}개`}`,'sub'));
      if (r.flags.length) a.append(el('p',`신고 ${r.flags.length}번: ${[...new Set(r.flags)].map(f => REASONS[f] || f).join(', ')}${r.state === 'hidden' ? '. 지금은 숨겼어요.' : ''}`,'warn-line'));
      if (!r.up && r.state === 'public') {
        const more = el('details'), form = el('form'), wrap = el('label','답','field'), text = el('textarea',null,'one-line'), bad = el('span',null,'error'), ok = el('button','답 보내기','btn-fill btn-big btn-wide'); ok.type = 'submit'; text.rows = 2; bad.setAttribute('role','alert'); wrap.append(text,bad); form.append(wrap,ok);
        form.onsubmit = e => { e.preventDefault(); const line = tidy(text.value), wrong = askProblem(line,true); bad.textContent = wrong; if (wrong) text.focus(); else send('answer','답을 보냈어요.',{ text:line }); }; more.append(el('summary','답하기'),form); a.append(more);
      }
      pair.append(button('내리기',() => send('reject','내렸어요. 30일 뒤에 지워요.'),'btn-line btn-big')); if (r.state !== 'public' || r.flags.length) pair.append(button('문제없어요',() => send('publish','모두에게 보여요.'),'btn-fill btn-big')); a.append(pair);
      if (!r.desk) a.append(button('이 기기 막기',() => { if (confirm('이 기기가 쓴 질문과 답을 모두 내리고, 새 글을 받지 않을까요? 기다리는 제보와 한줄평도 거절하고, 별점은 평균에서 빼요.')) send('block','이 기기를 막았어요.'); },'btn-text btn-danger'));
      return a;
    }
    function paint() {
      const groups = { asks:data.items.filter(r => r.of === 'ask' && !r.up && r.state === 'public' && !r.answers), pending:data.items.filter(r => r.state === 'pending'), flagged:data.items.filter(r => r.state === 'hidden' || (r.state === 'public' && r.flags.length)), public:data.items.filter(r => r.state === 'public').reverse() };
      const tabs = el('div',null,'pills gap'), rows = el('div'); tabs.setAttribute('role','group'); tabs.setAttribute('aria-label','글 나누기');
      for (const [k,name] of [['pending','기다리는 글'],['asks','답 없는 질문'],['flagged','신고된 글'],['public','공개 중']]) { const b = button(name,() => { tab = k; paint(); host.querySelector('.pills [aria-pressed="true"]').focus({ preventScroll:true }); }); b.append(' ',el('span',groups[k].length)); b.setAttribute('aria-pressed',String(tab === k)); tabs.append(b); }
      if (groups[tab].length) rows.append(...groups[tab].map(r => r.of === 'ask' ? askCard(r) : r.of === 'menu' ? menuCard(r) : card(r))); else rows.append(el('p',{ pending:'기다리는 글이 없어요.', asks:'답을 기다리는 질문이 없어요.', flagged:'신고된 글이 없어요.', public:'공개한 글이 없어요.' }[tab],'none'));
      const foot = el('div',null,'part actions');
      if (data.blocked) foot.append(button(`막은 기기 ${data.blocked}대 모두 풀기`,() => { if (confirm('막은 기기를 모두 풀까요?')) act({ act:'unblock' },'모두 풀었어요.'); },'btn-text undo'));
      foot.append(button('운영자 화면 잠그기',async () => { try { await api('desk/logout','POST',{}); } catch (e) { return notice(e.message); } login(); },'btn-text undo'));
      host.replaceChildren(title(),tabs,rows,foot);
    }
    host.replaceChildren(title(),el('p','불러오고 있어요.','none')); load();
  }
  window.Reports = { usable, mount, desk, api, read, deviceKey, hasKey:() => Boolean(kept.key), monthText };
})();
