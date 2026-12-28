'use strict';
window.Membership = (() => {
  const base = '/api/account/';
  const online = () => /^https?:$/.test(location.protocol) && navigator.onLine !== false;
  const el = (tag, text) => Object.assign(document.createElement(tag), text == null ? {} : {textContent:text});
  const btn = (text, onclick, className='btn-line') => Object.assign(el('button',text), {type:'button',onclick,className});
  const make = (tag, className, text) => Object.assign(el(tag,text), {className});
  async function request(path, method='GET', payload) {
    if (!online()) throw Error();
    const options = {method, credentials:'same-origin', cache:'no-store', mode:'same-origin', redirect:'error'};
    if (payload !== undefined) {
      options.headers = {'Content-Type':'application/json'};
      options.body = JSON.stringify(payload);
    }
    const r = await fetch(base + path, options);
    if (!r.ok) throw Object.assign(Error(), {status:r.status});
    return r.json();
  }
  async function offers(parent, place) {
    if (!online()) return;
    const section = el('section');
    section.hidden = true;
    parent.append(section);
    try {
      const data = await request('offers?place=' + encodeURIComponent(place));
      if (!section.isConnected) return;
      const links = el('ul');
      for (const o of data.offers) {
        if (!['affiliate','ad'].includes(o.kind) || !/^[1-9]\d{0,14}$/.test(o.id) || !o.label || !o.partner) continue;
        const item = el('li'), link = el('a',o.label);
        link.href = base + 'go/' + o.id;
        link.rel = 'sponsored noreferrer noopener'; link.target = '_blank';
        item.className = 'offer';
        item.append(el('b',o.kind === 'ad' ? '광고' : '제휴'), make('p','sub',o.kind === 'ad' ? '돈을 받고 싣는 광고예요. 링크는 외부 사이트에서 열려요.' : '이 링크로 구매하면 수수료를 받을 수 있어요. 링크는 외부 사이트에서 열려요.'), `${o.partner} · `, link);
        links.append(item);
      }
      if (links.childElementCount) {
        section.className = 'part';
        section.append(el('h3','광고 · 제휴'), links);
        section.hidden = false;
      }
    } catch { /* Place details work without partner offers. */ }
  }
  function init({snapshot,leftOut,cityName,importTrip}) {
    const dialog = document.getElementById('account'), body = document.getElementById('account-body');
    const status = document.getElementById('account-status');
    let version = 0, writing = false;
    const channel = /^https?:$/.test(location.protocol) && typeof BroadcastChannel === 'function' ? new BroadcastChannel('china-trip-account') : null;
    const current = v => dialog.open && v === version;
    function reset(message, bad=false) {
      ++version; body.replaceChildren(); status.textContent = message; status.classList.toggle('is-error',bad);
      return version;
    }
    function unavailable() {
      reset(!online() ? '회원 기능은 인터넷에 연결한 뒤 서버 주소에서 이용해 주세요.' : '계정 서버에 연결할 수 없어요.',true);
      if (online()) body.append(btn('다시 확인',() => refresh()));
    }
    async function refresh(message='', bad=false) {
      const v = reset('계정을 확인하고 있어요.');
      if (!online()) return unavailable();
      if (writing) return;
      try {
        const {user} = await request('me');
        if (!current(v)) return;
        if (user === null) return guest(message,false,bad);
        if (typeof user?.email !== 'string') throw Error();
        const {trips} = await request('trips');
        if (!current(v)) return;
        member(user.email,trips,message,bad);
      } catch (e) {
        if (!current(v)) return;
        if (e.status === 401) guest('세션이 만료됐어요. 다시 로그인해 주세요.',false,true); else unavailable();
      }
    }
    async function write(path,method,data,message) {
      if (writing) return;
      writing = true;
      let bad = false;
      const v = version;
      body.inert = true; status.textContent = '처리하고 있어요.'; status.classList.remove('is-error');
      try {
        const result = await request(path,method,data);
        if (path === 'login' || path === 'signup' || path === 'logout') channel?.postMessage('session');
        if (!(result.ok || result.id || result.user)) throw Error();
      } catch (e) {
        bad = true;
        message = ({400:'입력한 내용과 저장 조건을 확인해 주세요.',401:path === 'login' ? '이메일 또는 비밀번호를 확인해 주세요.' : '다시 로그인해 주세요.',403:'이 서버 주소에서는 요청이 허용되지 않아요.',404:'요청한 항목을 찾을 수 없어요.',409:path === 'signup' ? '이미 사용 중인 이메일이에요.' : '계정에는 일정 사본을 최대 100개까지 저장할 수 있어요.',429:'요청이 많아요. 잠시 후 다시 시도해 주세요.'})[e.status] || '처리 결과를 확인할 수 없어요. 서버 연결을 확인해 주세요.';
        if (current(v) && (path === 'login' || path === 'signup') && e.status && e.status < 500) {
          status.textContent = message; status.classList.add('is-error'); return;
        }
      } finally { writing = false; body.inert = false; }
      if (dialog.open) await refresh(current(v) ? message : '',bad);
    }
    function guest(message='', signup=false, bad=false) {
      reset(message,bad);
      const form = el('form'), email = el('input'), password = el('input');
      const field = (text,input) => { const label = el('label',text); label.className='field'; label.append(input); return label; };
      Object.assign(email,{type:'email',name:'email',autocomplete:'email',required:true,maxLength:254});
      Object.assign(password,{type:'password',name:'password',autocomplete:signup?'new-password':'current-password',required:true,minLength:8});
      const submit = el('button',signup?'회원가입':'로그인'); submit.type='submit'; submit.className='btn-fill btn-big btn-wide';
      form.append(field('이메일',email),field('비밀번호',password),submit);
      if (signup) password.after(make('span','help','8자 이상 적어 주세요.'));
      form.onsubmit = event => {
        event.preventDefault();
        if (new TextEncoder().encode(password.value).length > 256) { status.textContent='비밀번호가 너무 길어요. 영문 기준 256자까지 쓸 수 있어요.'; status.classList.add('is-error'); password.focus(); return; }
        write(signup?'signup':'login','POST',{email:email.value.trim(),password:password.value},signup?'가입했어요.':'로그인했어요.');
      };
      body.append(form,btn(signup?'이미 계정이 있어요':'회원가입',() => { guest('',!signup); body.querySelector('input').focus(); },'btn-text btn-wide after'));
    }
    function member(email,trips,message,bad) {
      reset(message,bad);
      const local = snapshot(), save = btn('이 일정을 계정에 사본 저장',() => write('trips','POST',local,'계정에 사본을 저장했어요.'),'btn-fill btn-big btn-wide gap');
      save.disabled = !local.ids.length || local.ids.length > 64;
      const who = make('div','head'), here = make('section','part'), kept = make('section','part'), rows = make('ul','rows gap');
      who.append(el('strong',email),btn('로그아웃',() => write('logout','POST',{},'로그아웃했어요.'),'btn-text'));
      here.append(el('h3','이 기기의 현재 일정'),make('p','sub',`${cityName(local.city)} · ${local.title} · ${local.ids.length}곳`),save);
      if (leftOut()) save.before(make('p','sub after',`내가 등록한 장소 ${leftOut()}곳은 빼고 저장해요.`));
      if (save.disabled) here.append(make('p','sub after','장소를 1~64곳 담은 일정을 저장할 수 있어요.'));
      kept.append(el('h3','계정에 저장한 사본'),make('p','sub','자동으로 맞춰지지 않아요. 가져온 일정은 로그아웃해도 이 기기에 남아요.'));
      if (!trips.length) kept.append(make('p','none','아직 저장한 사본이 없어요.'));
      for (const t of trips) {
        const row = el('li'), info = el('div');
        info.append(el('strong',t.title),make('p','sub',`${cityName(t.city)} · ${t.ids.length}곳`));
        const take = btn('가져오기',() => {
          if (!importTrip(t)) { status.textContent='이 기기의 장소 자료로 가져올 수 없는 일정이에요.'; status.classList.add('is-error'); }
        }), drop = btn('삭제',() => {
          if (confirm(`계정에서 ‘${t.title}’ 사본을 삭제할까요?`)) write('trips/'+encodeURIComponent(t.id),'DELETE',{},'계정에서 삭제했어요.');
        },'btn-text btn-danger');
        take.setAttribute('aria-label',`${t.title} 가져오기`); drop.setAttribute('aria-label',`${t.title} 삭제`);
        row.append(info,take,drop); rows.append(row);
      }
      kept.append(rows); body.append(who,here,kept);
    }
    document.getElementById('account-open').onclick = () => { dialog.showModal(); refresh(); };
    dialog.addEventListener('close',() => { if (!dialog.open) reset(''); });
    const recheck = () => { if (dialog.open) refresh(); };
    window.addEventListener('offline',recheck); window.addEventListener('online',recheck);
    document.addEventListener('visibilitychange',() => {
      if (dialog.open && document.hidden) reset(''); else recheck();
    });
    if (channel) channel.onmessage = recheck;
  }
  return {init,offers};
})();
