'use strict';
// 별점과 한줄평 화면. 한 사람이 장소마다 하나씩 남기고 고친다. 서버와 기기 열쇠는 한 줄 제보와 같이 쓴다. 배포본에는 넣지 않는다(build-web.cjs).
(() => {
  const { LIMIT, NAME, REASONS, tidy, size, ratingProblem } = window.ReportRules, { api, deviceKey, hasKey, monthText, usable } = window.Reports, KEY = 'china.fieldnotes.ratings.v1';
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, fn, cls) => { const b = el('button',text,cls); b.type = 'button'; b.onclick = fn; return b; };
  const STATES = { pending:'별점은 평균에 들어갔어요. 한줄평은 확인한 뒤 모두에게 보여요.', hidden:'한줄평은 신고를 받아 다시 확인하고 있어요.', rejected:'한줄평은 공개하지 않기로 했어요. 별점은 남아 있어요.' };
  const fixed = n => n.toFixed(1);

  /* 이 기기에 두는 것: 별명, 쓰던 글, 도시별로 마지막에 받은 별점, 내 별점. */
  const good = r => r && /^[a-f0-9]{32}$/.test(r.id) && typeof r.place === 'string' && typeof r.stars === 'number' && typeof r.name === 'string' && typeof r.text === 'string' && /^\d{4}-\d\d$/.test(r.month);
  const list = v => Array.isArray(v) ? v.filter(good) : [];
  const sums = v => Array.isArray(v) ? v.filter(t => typeof t?.place === 'string' && t.stars > 0 && t.stars <= 5 && t.count > 0) : [];
  let kept = { format:KEY, name:'', draft:null, cities:{}, mine:[] };
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.format === KEY && typeof d.name === 'string' && d.cities && typeof d.cities === 'object') kept = { ...kept, ...d, mine:list(d.mine) }; } catch { /* 다시 받으면 되는 자료다. */ }
  function keep(change) { Object.assign(kept,change); try { localStorage.setItem(KEY,JSON.stringify(kept)); } catch { /* 이번 방문에는 그대로 쓴다. */ } }
  async function pull(city) {
    const before = JSON.stringify(kept.cities[city]?.totals);
    const [open, mine] = await Promise.all([api('ratings?city=' + encodeURIComponent(city)), hasKey() ? api('ratings/mine','POST',{ key:deviceKey() }) : { items:[] }]);
    keep({ cities:{ ...kept.cities, [city]:{ at:Date.now(), totals:sums(open.totals), items:list(open.items) } }, mine:list(mine.items) });
    if (JSON.stringify(kept.cities[city].totals) !== before) window.dispatchEvent(new Event('ratings-change'));
  }
  const load = city => { if (usable) pull(city).catch(() => { /* 오프라인이면 마지막에 받은 별점을 쓴다. */ }); };
  const total = id => { for (const c of Object.values(kept.cities)) { const t = sums(c?.totals).find(t => t.place === id); if (t) return t; } return null; };
  const label = id => { const t = total(id); return t ? `별점 ${fixed(t.stars)} (${t.count}명)` : ''; };

  // 별 다섯 개. 채운 만큼만 색을 보인다. 숫자를 늘 옆에 적으므로 그림은 읽어 주지 않는다.
  const FIVE = `<svg viewBox="0 0 120 24" aria-hidden="true">${[0,24,48,72,96].map(x => `<path transform="translate(${x})" d="m12 2.6 2.9 5.900 6.500.9-4.700 4.600 1.100 6.500L12 17.400l-5.800 3.100 1.100-6.500L2.600 9.400l6.500-.9z"/>`).join('')}</svg>`;
  function starsOf(n) { const box = el('span',null,'stars'), on = el('span'), off = el('span'); off.innerHTML = on.innerHTML = FIVE; on.style.width = `${n * 20}%`; box.append(off,on); return box; }
  // 손가락으로 누르거나 밀어 반 점씩 고른다. 키보드와 화면 읽기는 안에 숨긴 막대를 쓴다.
  function picker(value, changed) {
    const row = el('div',null,'rate'), box = starsOf(value), bar = el('input'), out = el('output'); let sliding = false;
    Object.assign(bar,{ type:'range', min:0, max:5, step:.5, value }); bar.setAttribute('aria-label','별점, 0.5점 단위');
    const show = () => { const n = Number(bar.value); box.children[1].style.width = `${n * 20}%`; out.textContent = n ? fixed(n) : ''; bar.setAttribute('aria-valuetext',n ? `${fixed(n)}점` : '아직 고르지 않았어요'); };
    const at = e => { const r = box.getBoundingClientRect(), n = Math.min(5,Math.max(.5,Math.ceil((e.clientX - r.left) / r.width * 10) / 2)); if (n !== Number(bar.value)) { bar.value = n; show(); changed(n); } };
    box.onpointerdown = e => { if (e.button) return; sliding = true; box.setPointerCapture(e.pointerId); at(e); };
    box.onpointermove = e => { if (sliding) at(e); }; box.onpointerup = box.onpointercancel = () => { sliding = false; };
    bar.oninput = () => { if (bar.value === '0') bar.value = .5; show(); changed(Number(bar.value)); };
    box.append(bar); row.append(box,out); show(); return { row, bar };
  }

  /* 장소 상세의 별점 칸. score는 장소 이름 아래 평균 자리다. */
  function mount(host, { place, city, score, openSheet, closeSheet, notice }) {
    let stale = '', loaded = false;
    const my = () => kept.mine.find(r => r.place === place.id);
    function entry(r, own) {
      const a = el('article',null,'entry'), head = el('p',null,'entry-head'), foot = el('div',null,'entry-foot'), acts = el('div',null,'actions');
      head.append(starsOf(r.stars),el('strong',fixed(r.stars)),el('span',own ? `${r.name} (나)` : r.name,'sub')); a.append(head);
      if (r.text) a.append(el('p',r.text));
      if (own && r.text && STATES[r.state]) a.append(el('p',STATES[r.state],'help'));
      acts.append(own ? button('지우기',() => erase(r),'btn-text btn-danger') : button('신고',() => flag(r),'btn-text')); foot.append(el('span',monthText(r.month),'sub'),acts); a.append(foot); return a;
    }
    function paint() {
      const mine = my(), sum = total(place.id), others = list(kept.cities[city]?.items).filter(r => r.place === place.id && r.id !== mine?.id), wasOpen = host.querySelector('details')?.open;
      const head = el('div',null,'beside'); head.append(el('h2','별점과 한줄평')); if (sum) head.append(el('span',`${sum.count}명`)); host.replaceChildren(head);
      if (stale) host.append(el('p',stale,'sub'));
      if (sum) { const big = el('p',null,'score-big'); big.append(el('strong',fixed(sum.stars)),starsOf(sum.stars)); host.append(big); }
      if (mine) host.append(entry(mine,true));
      host.append(...others.slice(0,3).map(r => entry(r)));
      if (others.length > 3) { const more = el('details'); more.open = Boolean(wasOpen); more.append(el('summary',`한줄평 ${others.length - 3}개 더 보기`),...others.slice(3).map(r => entry(r))); host.append(more); }
      if (!sum && !mine && !stale) host.append(el('p',loaded || kept.cities[city] ? '아직 별점이 없어요. 다녀왔다면 첫 별점을 남겨 주세요.' : '별점을 불러오고 있어요.','none'));
      const write = button(mine ? '내 별점 고치기' : '별점 남기기',compose,'btn-line'); write.setAttribute('aria-haspopup','dialog'); host.append(write);
      score.hidden = !sum; score.replaceChildren(); if (sum) score.append(starsOf(sum.stars),label(place.id));
    }
    async function refresh() {
      try { await pull(city); stale = ''; loaded = true; }
      catch (e) { stale = !e.offline ? e.message : kept.cities[city] ? '인터넷이 끊겨 마지막에 받은 별점을 보여 줘요.' : '별점은 인터넷에 연결되면 볼 수 있어요.'; }
      if (host.isConnected) paint();
    }
    const back = () => host.querySelector(':scope > .btn-line')?.focus({ preventScroll:true });
    async function erase(r) {
      if (!confirm('내 별점과 한줄평을 지울까요? 되돌릴 수 없어요.')) return;
      try { await api('ratings?id=' + r.id,'DELETE',{ key:deviceKey() }); } catch (e) { if (e.status !== 404) return notice(e.offline ? e.message : '지우지 못했어요. 잠시 뒤 다시 해 주세요.'); }
      keep({ mine:kept.mine.filter(x => x.id !== r.id) }); await refresh(); back(); notice('내 별점을 지웠어요.');
    }
    function flag(r) {
      const body = openSheet('한줄평 신고'), status = el('p',null,'status'), acts = el('div',null,'choices-list gap'); status.setAttribute('role','status');
      body.append(status,el('p',r.text),el('p','무엇이 문제인가요? 여러 사람이 신고하면 확인할 때까지 숨겨요.','sub after'),acts);
      for (const [reason,name] of Object.entries(REASONS)) acts.append(button(name,async () => {
        acts.inert = true;
        try { await api('ratings/flag','POST',{ id:r.id, key:deviceKey(), reason }); closeSheet(); notice('신고했어요. 확인해 볼게요.'); await refresh(); }
        catch (e) { status.classList.add('is-error'); status.textContent = e.message; } finally { acts.inert = false; }
      },'btn-line btn-big btn-wide'));
    }
    function compose() {
      const mine = my(), saved = kept.draft?.place === place.id ? kept.draft : null, start = { stars:0, text:'', name:kept.name, ...mine, ...saved };
      const body = openSheet(mine ? '내 별점 고치기' : '별점 남기기'), form = el('form'), status = el('p',null,'status gap'), send = el('button',mine ? '고친 내용 보내기' : '보내기','btn-fill btn-big btn-wide gap'); send.type = 'submit'; status.setAttribute('role','status');
      let stars = Number(start.stars) || 0; const errors = {};
      const field = (tag, title, key, node) => { const w = el(tag,null,'field'), e = errors[key] = el('span',null,'error'); e.id = 'rating-' + key; e.setAttribute('role','alert'); w.append(el(tag === 'fieldset' ? 'legend' : 'span',title),node,e); form.append(w); return w; };
      const store = () => { clear(); count.textContent = `${size(tidy(text.value))}/${LIMIT}`; keep({ draft:{ place:place.id, stars, text:text.value, name:name.value } }); };
      const clear = () => { for (const e of Object.values(errors)) e.textContent = ''; for (const n of [star.bar,text,name]) { n.removeAttribute('aria-invalid'); n.removeAttribute('aria-describedby'); } };
      const star = picker(stars,n => { stars = n; store(); }), text = el('textarea',null,'one-line'), name = el('input'), count = el('span',null,'help count');
      form.append(el('p',place.ko,'sub')); field('fieldset','별점','stars',star.row);
      text.rows = 2; text.value = start.text; text.placeholder = '예: 저녁 노을이 정말 예뻤어요'; text.enterKeyHint = 'done'; field('label','한줄평 (선택)','text',text).insertBefore(count,errors.text);
      name.value = start.name; name.autocomplete = 'nickname'; field('label',`별명, ${NAME}자까지`,'name',name);
      text.oninput = name.oninput = store; text.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) e.preventDefault(); };
      count.textContent = `${size(tidy(text.value))}/${LIMIT}`;
      form.append(el('p','별점은 바로 평균에 들어가고, 한줄평과 별명은 확인한 뒤 모두에게 보여요. 이름이나 연락처는 적지 마세요.','help after'),status,send);
      form.noValidate = true;
      form.onsubmit = async e => {
        e.preventDefault(); clear(); status.textContent = ''; status.classList.remove('is-error');
        const r = { place:place.id, stars, text:tidy(text.value), name:tidy(name.value) }, bad = ratingProblem(r);
        if (bad) { const n = { stars:star.bar, text, name }[bad[0]]; errors[bad[0]].textContent = bad[1]; n.setAttribute('aria-invalid','true'); n.setAttribute('aria-describedby',errors[bad[0]].id); n.focus(); return; }
        form.inert = true; send.textContent = '보내는 중';
        try {
          await api('ratings','POST',{ ...r, key:deviceKey() }); keep({ draft:null, name:r.name });
          closeSheet(); await refresh(); back(); notice(r.text && my()?.state === 'pending' ? '별점을 남겼어요. 한줄평은 확인한 뒤 보여요.' : '별점을 남겼어요.');
        } catch (err) { status.classList.add('is-error'); status.textContent = err.message + (err.offline ? ' 쓴 글은 그대로 두었어요.' : ''); status.scrollIntoView({ block:'nearest' }); }
        finally { form.inert = false; send.textContent = mine ? '고친 내용 보내기' : '보내기'; }
      };
      body.append(form);
    }
    paint(); refresh();
  }
  window.Ratings = { usable, mount, load, label };
})();
