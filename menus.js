'use strict';
// 메뉴 사진과 ‘있었어요’ 화면. 장소의 메뉴 칸, 메뉴 하나를 여는 창, 사진 올리는 창, 다녀온 뒤 먹은 것 고르기. 설계는 SCREENS.md 4.3-7.
(() => {
  const { DISH, SHOT, REASONS, tidy, menuProblem, cleanJpeg } = window.ReportRules, { api, read, deviceKey, hasKey, usable, monthText } = window.Reports, KEY = 'china.fieldnotes.menus.v1';
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, fn, cls) => { const b = el('button',text,cls); b.type = 'button'; b.onclick = fn; return b; };
  const CAMERA = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/></svg>', NEXT = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
  const STATES = { pending:'확인 중이에요. 나에게만 보여요.', hidden:'신고를 받아 다시 확인하고 있어요. 나에게만 보여요.', rejected:'공개하지 않기로 했어요. 나에게만 보여요.' };

  /* 이 기기에 두는 것: 도시별로 마지막에 받은 사진 목록과 ‘있었어요’ 수, 내 사진과 내 답. 사진 자체는 두지 않는다. */
  const id = v => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v), text = v => typeof v === 'string' && v.length < 200;
  const shots = v => Array.isArray(v) ? v.filter(r => r && id(r.id) && text(r.place) && text(r.dish) && (r.price === null || Number.isInteger(r.price)) && /^\d{4}-\d\d$/.test(r.month)) : [];
  const votes = v => Array.isArray(v) ? v.filter(r => r && text(r.place) && text(r.dish)) : [];
  let kept = { format:KEY, cities:{}, mine:[], said:[] };
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.format === KEY && d.cities && typeof d.cities === 'object') kept = { ...kept, cities:d.cities, mine:shots(d.mine), said:votes(d.said) }; } catch { /* 다시 받으면 되는 자료다. */ }
  function keep(change) { Object.assign(kept,change); try { localStorage.setItem(KEY,JSON.stringify(kept)); } catch { /* 이번 방문에는 그대로 쓴다. */ } }
  async function pull(city) {
    const [open, mine] = await Promise.all([read('menus',city), hasKey() ? api('menus/mine','POST',{ key:deviceKey() }) : { items:[], votes:[] }]);
    keep({ cities:{ ...kept.cities, [city]:{ items:shots(open.items), votes:votes(open.votes) } }, mine:shots(mine.items), said:votes(mine.votes) });
  }
  const openShots = (city, place, dish) => shots(kept.cities[city]?.items).filter(r => r.place === place && (dish === undefined || r.dish === dish));
  const urlOf = r => 'api/menus/photo?id=' + r.id;
  const first = (city, place, dish) => openShots(city,place,dish)[0];
  // 사진을 보여 준다. 공개 전인 내 사진은 열쇠로 따로 받는다. 받지 못하면 자리를 비운다.
  function picture(r, alt, lost) {
    const img = el('img'); img.alt = alt; img.decoding = 'async'; img.onerror = () => { img.onerror = null; lost(img); };
    if (r.state && r.state !== 'public') api('menus/mine/photo','POST',{ id:r.id, key:deviceKey() }).then(d => { img.src = 'data:image/jpeg;base64,' + d.photo; }).catch(() => lost(img)); else img.src = urlOf(r);
    return img;
  }
  // 긴 쪽 1000px까지 줄인다. 다시 그리면서 찍은 위치와 기기 정보가 사라진다.
  async function shrink(blob) {
    if (blob.size > 25 * 1024 * 1024) throw Error('사진이 너무 커요. 25MB보다 작은 사진을 골라 주세요.');
    const bitmap = await createImageBitmap(blob).catch(() => { throw Error('사진을 열 수 없어요. 다른 사진을 골라 주세요.'); });
    try {
      if (Math.min(bitmap.width,bitmap.height) < 200) throw Error('사진이 너무 작아요. 더 큰 사진을 골라 주세요.');
      for (const [edge,quality] of [[1000,.78],[1000,.62],[800,.6],[640,.5]]) {
        const scale = Math.min(1,edge / Math.max(bitmap.width,bitmap.height)), c = el('canvas'), ctx = c.getContext('2d'); c.width = Math.round(bitmap.width * scale); c.height = Math.round(bitmap.height * scale);
        if (Math.min(c.width,c.height) < 80) throw Error('너무 길쭉한 사진이에요. 다른 사진을 골라 주세요.');
        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,c.width,c.height); ctx.drawImage(bitmap,0,0,c.width,c.height);
        const url = c.toDataURL('image/jpeg',quality), data = url.split(',')[1] || ''; if (url.startsWith('data:image/jpeg') && data.length <= SHOT * .8) return cleanJpeg(data);
      }
      throw Error('사진을 줄이지 못했어요. 다른 사진을 골라 주세요.');
    } finally { bitmap.close(); }
  }

  /* 장소 상세의 메뉴 칸. menu는 details의 메뉴, options는 ‘덜 맵게’처럼 음식이 아닌 줄의 번호. */
  function mount(host, { place, city, menu, usual, options, records, show, openSheet, closeSheet, notice, focus }) {
    let stale = false;
    const known = menu.map((m,i) => ({ ...m, i, option:options.has(i) })), names = new Set(known.map(m => m.ko));
    const mineOf = dish => kept.mine.filter(r => r.place === place.id && (dish === undefined || r.dish === dish) && r.state !== 'public'), said = dish => kept.said.find(v => v.place === place.id && v.dish === dish)?.had;
    // 목록에 없던 메뉴는 사진이 공개되면 목록에 더한다.
    const dishes = () => [...known,...[...new Set([...openShots(city,place.id),...mineOf()].map(r => r.dish))].filter(d => !names.has(d)).map(ko => ({ ko, what:'다녀온 사람이 알려 준 메뉴', price:'' }))];
    const countOf = dish => { const v = votes(kept.cities[city]?.votes).find(v => v.place === place.id && v.dish === dish); return { yes:Number(v?.yes) || 0, no:Number(v?.no) || 0 }; };
    function counted(dish) { const { yes, no } = countOf(dish); return no > yes ? `없었다는 사람이 더 많아요 (${no}명)` : yes ? `${yes}명이 있었대요` : ''; }
    function priceOf(m) { const r = openShots(city,place.id,m.ko).find(r => r.price); return r ? `${r.price}위안, ${monthText(r.month)} 확인` : m.price || ''; }
    function row(m) {
      const li = el('li'), text = el('span',null,'names');
      if (m.option) { const names = el('div'), b = button('보여주기',() => show(m.i),'btn-text'); b.setAttribute('aria-label',`${m.ko} 중국어로 보여주기`); names.append(el('strong',m.ko),el('span',m.what,'sub')); li.append(names,b); return li; }
      const shot = first(city,place.id,m.ko), own = !shot && mineOf(m.ko).find(r => r.state === 'pending'), open = button('',() => openDish(m.ko),'dish-row'); open.dataset.dish = m.ko; open.setAttribute('aria-haspopup','dialog');
      text.append(el('strong',m.ko),el('span',m.what,'sub')); const price = priceOf(m), n = counted(m.ko); if (price) text.append(el('span',price,'sub price')); if (n) text.append(el('span',n,'sub')); if (own) text.append(el('span','내 사진을 확인하고 있어요','sub'));
      if (shot || own) { const box = el('span',null,'dish-shot'); box.append(picture(shot || own,'',() => { box.replaceChildren(); box.innerHTML = CAMERA; box.classList.add('is-lost'); })); open.append(box); }
      else if (usable) { const up = button('',() => upload(m.ko),'dish-shot dish-add'); up.innerHTML = CAMERA; up.append(el('span','올리기')); up.setAttribute('aria-label',`${m.ko} 사진 올리기`); li.append(up); }
      open.append(text); open.insertAdjacentHTML('beforeend',NEXT); li.append(open); return li;
    }
    function paint() {
      const all = dishes(), n = new Set(openShots(city,place.id).map(r => r.dish)).size, at = host.contains(document.activeElement) && document.activeElement.dataset.dish; host.replaceChildren();
      if (all.length) {
        const head = el('div',null,'beside'), ul = el('ul',null,'rows dishes'); head.append(el('h2',usual ? '이런 집에서 보통 파는 메뉴' : '메뉴')); if (n) head.append(el('span',`사진 있는 메뉴 ${n}개`));
        ul.append(...all.map(row)); host.append(head,el('p',usual ? '이 가게에 있는지는 확인하지 못했어요. 누르면 직원에게 물어볼 수 있어요.' : '누르면 직원에게 보여 줄 중국어 이름이 나와요.','sub'),ul);
      } else host.append(el('h2','메뉴'),el('p','아직 메뉴를 몰라요. 먹은 메뉴의 사진을 올려 주세요.','sub'));
      if (usable) { const b = button(all.length ? '목록에 없는 메뉴 올리기' : '먹은 메뉴 올리기',() => upload(''),'btn-line btn-big btn-wide'); b.dataset.dish = '+'; b.setAttribute('aria-haspopup','dialog'); host.append(b); }
      if (at) [...host.querySelectorAll('[data-dish]')].find(b => b.dataset.dish === at)?.focus({ preventScroll:true });
    }
    async function refresh() { try { await pull(city); stale = false; } catch { stale = true; } if (host.isConnected) paint(); }
    const back = dish => ([...host.querySelectorAll('[data-dish]')].find(b => b.dataset.dish === dish) || host.querySelector('[data-dish]') || document.getElementById('detail')).focus({ preventScroll:true });
    async function vote(dish, had) { await api('menus/had','POST',{ place:place.id, dish, had, key:deviceKey() }); await refresh(); }

    function openDish(dish) {
      const m = dishes().find(m => m.ko === dish) || { ko:dish }, body = openSheet(m.ko), all = [...openShots(city,place.id,dish).map(r => ({ ...r, own:kept.mine.some(o => o.id === r.id) })),...mineOf(dish).map(r => ({ ...r, own:true }))], status = el('p',null,'status'); status.setAttribute('role','status');
      if (all.length) {
        const strip = el('div',null,'dish-strip'); if (all.length > 1) { strip.tabIndex = 0; strip.setAttribute('role','group'); strip.setAttribute('aria-label',`사진 ${all.length}장, 옆으로 넘겨 보세요`); }
        strip.append(...all.map(r => {
          const f = el('figure'), cap = el('figcaption'), foot = el('div',null,'entry-foot'); f.append(picture(r,`${m.ko} 사진`,img => { const p = el('p',navigator.onLine ? '사진을 불러오지 못했어요.' : '사진은 인터넷에 연결되면 볼 수 있어요.','none'); img.replaceWith(p); }));
          foot.append(el('span',r.own ? STATES[r.state] || '내가 올린 사진이에요.' : `다녀온 사람이 찍음, ${monthText(r.month)}`,'sub'),r.own ? button('지우기',() => erase(r),'btn-text btn-danger') : button('신고',() => flag(r),'btn-text btn-quiet')); cap.append(foot); f.append(cap); return f;
        })); body.append(strip); if (all.length > 1) body.append(el('p',`사진 ${all.length}장. 옆으로 넘겨 보세요.`,'help'));
      }
      if (m.what) body.append(el('p',m.what,'after')); const price = priceOf(m); if (price) body.append(el('p',`${price}. 값은 바뀔 수 있어요.`,'sub after'));
      if (m.i !== undefined) body.append(button(usual ? '직원에게 물어보기' : '직원에게 보여주기',() => { closeSheet(); show(m.i); },'btn-fill btn-big btn-wide gap')); else body.append(el('p','중국어 이름은 아직 몰라요. 위 사진을 직원에게 보여 주세요.','sub after'));
      if (!usable) return;
      const ask = el('section',null,'dish-had'), pair = el('div',null,'choices'), paintPair = () => {
        const { yes, no } = countOf(dish), mine = said(dish);
        pair.replaceChildren(...[[true,'있었어요',yes],[false,'없었어요',no]].map(([had,name,n]) => { const b = button(`${name}${n ? ` ${n}` : ''}`,async () => {
          pair.inert = true; status.textContent = ''; status.classList.remove('is-error');
          try { await vote(dish,mine === had ? null : had); paintPair(); pair.children[had ? 0 : 1].focus(); } catch (e) { status.classList.add('is-error'); status.textContent = e.message; } finally { pair.inert = false; }
        },'btn-line btn-big'); b.setAttribute('aria-pressed',String(mine === had)); return b; }));
      };
      paintPair(); ask.append(el('h3','가 보니 이 메뉴가 있었나요?'),pair,status); body.append(ask,button(all.length ? '내 사진도 올리기' : '사진 올리기',() => upload(dish),'btn-line btn-big btn-wide gap'));
    }
    async function erase(r) { if (!confirm('이 사진을 지울까요? 되돌릴 수 없어요.')) return; try { await api('menus?id=' + r.id,'DELETE',{ key:deviceKey() }); } catch (e) { if (e.status !== 404) return notice(e.message); } closeSheet(); await refresh(); back(r.dish); notice('사진을 지웠어요. 한 시간 안에 모두에게서 사라져요.'); }
    function flag(r) {
      const body = openSheet('신고'), status = el('p',null,'status'), acts = el('div',null,'choices-list gap'); status.setAttribute('role','status'); body.append(status,el('p',`${r.dish} 사진`),el('p','무엇이 문제인가요? 여러 사람이 신고하면 확인할 때까지 숨겨요.','sub after'),acts);
      for (const [reason,name] of Object.entries(REASONS)) acts.append(button(reason === 'wrong' ? '다른 메뉴 사진' : name,async () => {
        acts.inert = true; try { await api('menus/flag','POST',{ id:r.id, key:deviceKey(), reason }); closeSheet(); await refresh(); back(r.dish); notice('신고했어요. 확인해 볼게요.'); } catch (e) { status.classList.add('is-error'); status.textContent = e.message; } finally { acts.inert = false; }
      },'btn-line btn-big btn-wide'));
    }

    function upload(dish) {
      const body = openSheet('메뉴 사진 올리기'), form = el('form'), status = el('p',null,'status gap'), ok = el('button','올리기','btn-fill btn-big btn-wide gap'), pickable = dishes().filter(m => !m.option); let data = '', chosen = pickable.some(m => m.ko === dish) ? dish : pickable.length ? '' : null, turn = 0;
      form.noValidate = true; status.setAttribute('role','status'); ok.type = 'submit';
      const error = (name, at) => { const n = el('span',null,'error'); n.id = 'menu-' + name; n.setAttribute('role','alert'); at.setAttribute('aria-describedby',n.id); return n; };
      // 사진
      const wrap = el('label',null,'field'), file = el('input'), shot = el('img',null,'dish-pick'), badShot = error('photo',file); file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp'; shot.hidden = true; shot.alt = '고른 사진'; wrap.append(el('span','사진'),file,badShot);
      const take = async blob => { const my = ++turn; badShot.textContent = ''; data = ''; shot.hidden = true; if (!blob) return; ok.disabled = true; try { const d = await shrink(blob); if (my !== turn) return; data = d; shot.src = 'data:image/jpeg;base64,' + d; shot.hidden = false; } catch (e) { if (my === turn) badShot.textContent = e.message; } finally { if (my === turn) ok.disabled = false; } };
      file.onchange = () => take(file.files[0]); form.append(wrap);
      const past = records(); if (past.length) { const line = el('div',null,'dish-past'); line.setAttribute('role','group'); line.setAttribute('aria-label','내 기록에 넣은 사진'); line.append(...past.slice(0,6).map((v,i) => { const b = button('',async () => { file.value = ''; for (const n of line.children) n.setAttribute('aria-pressed',String(n === b)); take(await (await fetch(v.photo)).blob()); }), img = el('img'); img.src = v.photo; img.alt = `내 기록 사진 ${i + 1}`; b.setAttribute('aria-pressed','false'); b.append(img); return b; })); form.append(el('p','내 기록에 넣은 사진에서 고르기','help'),line); }
      form.append(shot);
      // 메뉴
      const set = el('fieldset',null,'field'), chips = el('div',null,'examples-row ask-chips'), other = el('input'), badDish = error('dish',other); other.type = 'text'; other.maxLength = 40; other.placeholder = '예: 가리비찜'; other.setAttribute('aria-label','메뉴 이름'); other.oninput = () => { badDish.textContent = ''; };
      const choose = ko => { chosen = ko; badDish.textContent = ''; other.hidden = ko !== null; for (const b of chips.children) b.setAttribute('aria-pressed',String((b.dataset.ko ?? null) === ko)); };
      for (const m of pickable) { const b = button(m.ko,() => choose(m.ko),'btn-line'); b.dataset.ko = m.ko; chips.append(b); } if (pickable.length) chips.append(button('직접 적기',() => { choose(null); other.focus(); },'btn-line')); if (!dish && pickable.length) chosen = '';
      set.append(el('legend','어떤 메뉴인가요?'),chips,other,badDish); choose(chosen); form.append(set);
      const priceBox = el('label',null,'field'), price = el('input'), badPrice = error('price',price); price.type = 'text'; price.inputMode = 'numeric'; price.maxLength = 6; price.placeholder = '예: 36'; price.oninput = () => { badPrice.textContent = ''; }; priceBox.append(el('span','가격, 위안 (선택)'),price,badPrice); form.append(priceBox);
      const agree = el('label',null,'dish-own'), own = el('input'), badOwn = error('own',own); own.type = 'checkbox'; own.onchange = () => { badOwn.textContent = ''; }; agree.append(own,el('span','직접 찍은 사진이고, 앱에서 모두에게 보여 줘도 돼요')); form.append(agree,badOwn,el('p','음식만 나오게 찍은 사진을 올려 주세요. 사람 얼굴이나 메뉴판 사진은 공개하지 않아요. 확인한 뒤 모두에게 보여요. 찍은 위치는 지우고 보내요.','help'),status,ok);
      form.onsubmit = async e => {
        e.preventDefault(); if (ok.disabled) return; status.textContent = ''; status.classList.remove('is-error'); const name = chosen === null ? tidy(other.value) : chosen, cost = tidy(price.value).replace(/ ?위안$/,''), wrong = menuProblem({ dish:name, price:cost === '' ? null : /^\d+$/.test(cost) ? Number(cost) : NaN });
        badShot.textContent = data ? '' : badShot.textContent || '사진을 골라 주세요.'; badDish.textContent = wrong?.[0] === 'dish' ? wrong[1] : ''; badPrice.textContent = wrong?.[0] === 'price' ? wrong[1] : ''; badOwn.textContent = own.checked ? '' : '직접 찍은 사진인지 확인해 주세요.';
        const stop = !data ? file : wrong?.[0] === 'dish' ? (chosen === null ? other : chips.firstChild) : wrong ? price : !own.checked ? own : null; if (stop) return stop.focus();
        form.inert = true; ok.textContent = '올리는 중';
        try { await api('menus','POST',{ place:place.id, dish:name, price:cost === '' ? null : Number(cost), photo:data, own:true, key:deviceKey() }); if (said(name) !== true) await api('menus/had','POST',{ place:place.id, dish:name, had:true, key:deviceKey() }).catch(() => {}); closeSheet(); await refresh(); back(name); notice('올렸어요. 확인한 뒤 모두에게 보여요.'); }
        catch (err) { status.classList.add('is-error'); status.textContent = err.message; status.scrollIntoView({ block:'nearest' }); } finally { form.inert = false; ok.textContent = '올리기'; }
      };
      body.append(form);
    }
    // 다녀왔어요 창의 ‘무엇을 먹었어요?’. 누르면 있었어요가 된다.
    function ate() {
      const all = dishes().filter(m => !m.option).slice(0,10); if (!usable || !all.length) return null;
      const box = el('section',null,'ask-tip'), chips = el('div',null,'examples-row ask-chips'), more = el('div'), status = el('p',null,'status'); status.setAttribute('role','status'); box.setAttribute('aria-label','무엇을 먹었어요?');
      const draw = () => {
        const at = chips.contains(document.activeElement) && document.activeElement.textContent;
        chips.replaceChildren(...all.map(m => { const on = said(m.ko) === true, b = button(m.ko,async () => { box.inert = true; status.textContent = ''; try { await vote(m.ko,on ? null : true); } catch (e) { status.classList.add('is-error'); status.textContent = e.message; } finally { box.inert = false; draw(); [...chips.children].find(n => n.textContent === m.ko)?.focus(); } },'btn-line'); b.setAttribute('aria-pressed',String(on)); return b; }));
        const bare = all.find(m => said(m.ko) === true && !first(city,place.id,m.ko) && !mineOf(m.ko).length); more.replaceChildren();
        if (bare) { const line = el('div',null,'ask-pick'); line.append(el('span',`‘${bare.ko}’는 아직 사진이 없어요`),button('사진 올리기',() => upload(bare.ko),'btn-text')); more.append(line); }
        if (at) [...chips.children].find(n => n.textContent === at)?.focus();
      };
      draw(); box.append(el('strong','무엇을 먹었어요?'),el('p','누르면 이 메뉴가 있다고 다음 사람에게 알려 줘요.','sub'),chips,more,status); return box;
    }
    paint(); if (usable) refresh();
    return { ate, eaten:() => dishes().filter(m => said(m.ko) === true).map(m => m.ko).join(', '), stale:() => stale };
  }
  window.Menus = { usable, mount, first:(city, place, dish) => { const r = first(city,place,dish); return r && urlOf(r); } };
})();
