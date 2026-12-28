'use strict';
(() => {
  const prefix='shanghai.fieldnotes.review.v1.';
  const el=(tag,text,cls)=>{ const n=document.createElement(tag); if(text!=null) n.textContent=text; if(cls) n.className=cls; return n; };
  const field=(title,input)=>{ const l=el('label',title,'field'); l.append(input); return l; };
  const input=(type,attrs={})=>Object.assign(el('input'),{type},attrs);
  const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');
  const save=r=>localStorage.setItem(prefix+r.id,JSON.stringify(r));
  // 고장 난 글 하나 때문에 목록 전체가 비지 않게 읽을 수 있는 것만 모은다.
  function all() {
    const rows=[]; for(let i=0;i<localStorage.length;i++) {
      const k=localStorage.key(i); if(!k?.startsWith(prefix)) continue;
      try { const r=JSON.parse(localStorage.getItem(k)); if(r && typeof r.placeId==='string' && k===prefix+r.id) rows.push(r); } catch { /* 건너뛴다. */ }
    } return rows;
  }
  function mine(placeId) {
    const rows=[]; for(let i=0;i<localStorage.length;i++) {
      const k=localStorage.key(i); if(!k?.startsWith(prefix)) continue;
      const r=JSON.parse(localStorage.getItem(k)); if(r?.placeId===placeId && k===prefix+r.id) rows.push(r);
    } return rows.sort((a,b)=>b.created-a.created);
  }
  // 수첩의 JPEG를 서버가 받는 작은 PNG로 바꾼다.
  async function picture(src) {
    if(!src) return '';
    const img=new Image(), c=el('canvas');
    img.src=src; try { await img.decode(); } catch { throw Error('사진을 읽을 수 없어요. 사진을 빼고 보내 주세요.'); }
    for(const edge of [800,600,440,320]) {
      const scale=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight));
      c.width=Math.max(1,Math.round(img.naturalWidth*scale)); c.height=Math.max(1,Math.round(img.naturalHeight*scale));
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      const s=c.toDataURL('image/png'); if(s.startsWith('data:image/png;base64,') && s.length<=680000) return s;
    }
    throw Error('사진을 보낼 크기로 줄일 수 없어요. 사진을 빼고 보내 주세요.');
  }
  async function api(tail,method='GET',data) {
    let res; try { res=await fetch('/api/reviews'+tail,{method,credentials:'omit',cache:'no-store',redirect:'error',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined}); }
    catch { throw Error('데모 서버에 연결하지 못했어요. 내 수첩은 그대로예요.'); }
    if(!res.ok) throw Object.assign(Error(`데모 서버 요청 실패 (${res.status}).`),{status:res.status});
    try { return await res.json(); } catch { throw Error('이 주소에는 후기 데모 서버가 없어요.'); }
  }
  // 공개 요청. 수첩의 기록을 바탕으로 보낼 글을 따로 확인하고 보낸다. 저장은 게시 동의가 아니다.
  const usable=location.protocol==='http:' && ['127.0.0.1','localhost'].includes(location.hostname);
  const linked=visitId=>all().find(r=>r.visitId===visitId);
  const STATES={pending:'공개 전 검토 중이에요.',approved:'승인되어 공개됐어요.',reported:'신고되어 다시 검토 중이에요.'};
  const hello=async placeId=>{ const r=await api('?place='+encodeURIComponent(placeId)); if(r.demo!==1) throw Error('후기 데모 서버가 아니에요.'); };
  const announce=()=>window.dispatchEvent(new Event('owner-guide-change'));
  async function send(id) {
    if(!navigator.locks) throw Error('이 브라우저에서는 공개를 요청할 수 없어요.');
    return navigator.locks.request(prefix+id,async()=>{
      const r=JSON.parse(localStorage.getItem(prefix+id)); if(!r) throw Error('이미 삭제한 글이에요.');
      const {key,placeId,stars,date,menu,spend,text,photo}=r; // 기록 번호 같은 개인 자료는 보내지 않는다.
      const result=await api('','POST',{id,key,placeId,stars,date,menu,spend,text,photo,consent:true});
      r.state=Object.hasOwn(STATES,result.state)?result.state:''; save(r); return r;
    });
  }
  function publish(container,{visit,place,done}) {
    const status=el('p',null,'status'), panel=el('div'); status.setAttribute('role','status'); container.replaceChildren(status,panel);
    const tell=(text,bad)=>{ status.textContent=text; status.classList.toggle('is-error',Boolean(bad)); if(bad) status.scrollIntoView({block:'nearest'}); };
    const run=async fn=>{ panel.inert=true; tell(''); try { await fn(); } catch(e) { tell(e.name==='QuotaExceededError'?'저장 공간이 부족해 보내지 않았어요. 사진을 빼고 다시 해 보세요.':e.message || '작업을 완료하지 못했어요.',true); } finally { panel.inert=false; } };
    const agree=()=>Object.assign(input('checkbox'),{required:true}), consentText='위 내용을 데모 서버에 보내고, 승인되면 공개하는 데 동의해요.';
    const button=(text,fn,cls)=>{ const b=el('button',text,cls); b.type='button'; b.onclick=fn; return b; };
    function sent(r) {
      const form=el('form'), consent=agree(), meta=[r.date,r.menu,r.spend && `${r.spend}위안`].filter(Boolean), entry=el('article',null,'entry');
      entry.append(el('strong',`별점 ${r.stars} / 5`)); if(meta.length) entry.append(el('p',meta.join(', '),'sub')); entry.append(el('p',r.text,'pre'));
      if(r.photo) { const img=el('img'); img.src=r.photo; img.alt='함께 보낸 사진'; entry.append(img); }
      form.append(el('p',STATES[r.state] || '요청이 서버에 닿았는지 확인하지 못했어요. 서버에 연결된 뒤 다시 요청해 주세요.'),entry,
        el('p','상태를 확인할 때 서버에 글이 없으면 같은 내용으로 다시 요청해요.','help'),field(consentText,consent),Object.assign(el('button','상태 확인 · 다시 요청','btn-line btn-big btn-wide'),{type:'submit'}),
        button('서버 사본 삭제',()=>{ if(confirm('검토 중이거나 공개된 서버 사본을 삭제할까요? 내 수첩의 기록은 남아요.')) run(async()=>{
          await hello(r.placeId);
          try { await api('/'+r.id,'DELETE',{key:r.key}); } catch(e) { if(e.status!==404) throw e; }
          localStorage.removeItem(prefix+r.id); announce(); done('서버 사본을 삭제했어요. 내 기록은 남아 있어요.');
        }); },'btn-text btn-danger btn-wide after'));
      form.onsubmit=e=>{ e.preventDefault(); run(async()=>{ const now=await send(r.id); announce(); sent(now); tell('상태를 확인했어요.'); }); };
      panel.replaceChildren(form);
    }
    function compose() {
      const form=el('form'), stars=Object.assign(el('select'),{required:true}), consent=agree(), withPhoto=input('checkbox',{checked:true});
      stars.append(new Option('별점 선택','')); for(let i=1;i<=5;i++) stars.append(new Option(`${i}점`,String(i)));
      const price=/^\d{1,6}(\.\d{1,2})?$/.test(visit.price)?visit.price:'';
      const text=Object.assign(el('textarea'),{required:true,maxLength:2400,value:visit.text.slice(0,2400)}), menu=input('text',{maxLength:80,value:visit.menu.slice(0,80)}), spend=input('text',{inputMode:'decimal',maxLength:9,pattern:'[0-9]{1,6}([.][0-9]{1,2})?',value:price}), date=input('date',{value:visit.date});
      form.append(el('p',`${place.ko}의 여행자 후기로 보내요. 여기서 고친 내용은 내 기록에 반영되지 않아요.`,'sub'),field('별점',stars),field('후기, 2,400자까지',text),field('먹은 것 (선택)',menu),field('지출, 위안 (선택)',spend),field('방문일 (선택)',date));
      if(visit.photo) { const img=el('img',null,'shot'); img.src=visit.photo; img.alt='보낼 사진'; form.append(field('사진도 함께 보내기',withPhoto),img); withPhoto.onchange=()=>{ img.hidden=!withPhoto.checked; }; }
      form.append(el('p','동행, 방문 팁, ‘또 갈까요?’는 보내지 않아요. 글과 사진에 개인정보가 보이는지 확인해 주세요. 브라우저 자료를 지우면 보낸 글을 직접 삭제할 수 없어요.','help'),field(consentText,consent),Object.assign(el('button','공개 검토 요청','btn-fill btn-big btn-wide'),{type:'submit'}));
      form.onsubmit=e=>{ e.preventDefault(); run(async()=>{
        if(!text.value.trim()) throw Error('후기 글을 적어 주세요.');
        if(linked(visit.id)) { sent(linked(visit.id)); throw Error('이미 공개를 요청한 기록이에요.'); }
        await hello(visit.placeId); // 연결되지 않으면 보낸 흔적을 남기지 않는다.
        const r={id:hex(16),key:hex(32),created:Date.now(),visitId:visit.id,placeId:visit.placeId,stars:Number(stars.value),date:date.value,menu:menu.value.trim(),spend:spend.value,text:text.value.trim(),photo:visit.photo && withPhoto.checked?await picture(visit.photo):''};
        save(r); // 삭제 열쇠를 먼저 남겨야 보낸 글을 지울 수 있다.
        try { await send(r.id); }
        catch(err) {
          if(err.status) { localStorage.removeItem(prefix+r.id); throw err; } // 서버가 거절했으므로 남은 사본이 없다.
          announce(); sent(r); throw err;
        }
        announce(); done('공개 검토를 요청했어요. 승인되기 전에는 보이지 않아요.');
      }); };
      panel.replaceChildren(form);
    }
    const r=linked(visit.id); if(r) sent(r); else compose();
  }
  function mount(container,placeId,hasVisit=()=>false) {
    if(typeof placeId!=='string' || !/^[\p{L}\p{N}_-]{1,80}$/u.test(placeId)) throw Error('장소 ID를 확인하세요.');
    const status=el('p',null,'status'), local=el('section'), shared=el('div'), remoteBox=el('section');
    const heading=(text,note)=>{ const h=el('div',null,'beside'); h.append(el('h3',text),el('span',note)); return h; };
    let connected=false, revision=0;
    status.setAttribute('role','status');
    function error(e) { status.classList.add('is-error'); status.textContent=['SecurityError','QuotaExceededError'].includes(e.name)?'브라우저 저장 공간이 부족하거나 차단됐어요. 입력 내용은 저장되지 않았어요.':e.message || '작업을 완료하지 못했어요.'; }
    function action(label,fn,cls='btn-line') {
      const b=el('button',label,cls); b.type='button'; b.onclick=async()=>{ b.disabled=true; status.classList.remove('is-error'); try { await fn(); } catch(e) { error(e); } finally { b.disabled=false; } }; return b;
    }
    function card(r,publicItem) {
      const a=el('article',null,'entry'); a.append(el('strong',`별점 ${r.stars} / 5`));
      const meta=[r.date,r.menu,r.spend && `${r.spend}위안`].filter(Boolean); if(meta.length) a.append(el('p',meta.join(' · '),'sub'));
      a.append(el('p',r.text,'pre'));
      if(publicItem ? r.photo===`/api/reviews/${r.id}/photo` : typeof r.photo==='string' && r.photo.startsWith('data:image/png;base64,')) {
        const img=el('img'); img.alt='후기에 첨부한 여행 사진'; img.loading='lazy'; img.src=r.photo; a.append(img);
      } return a;
    }
    function locals() {
      // 새 글은 방문 기록에 쓴다. 여기에는 예전에 쓴 후기와, 기록이 사라진 공개 요청만 남는다.
      const rows=mine(placeId).filter(r=>!r.visitId || !hasVisit(r.visitId)); local.hidden=!rows.length; local.replaceChildren(heading('예전에 쓴 후기','이 기기에만 있어요'));
      for(const r of rows) {
        const a=card(r,false); local.append(a);
        if(r.key) {
          a.append(el('p','공유 요청을 시도한 후기예요. 수첩을 지우기 전에 서버 사본을 먼저 삭제하세요.','sub'));
          a.append(action('서버 사본 삭제',async()=>{
            if(!confirm('검토 중이거나 승인된 서버 사본을 삭제할까요? 내 수첩에는 남아요.')) return;
            try { await api('/'+r.id,'DELETE',{key:r.key}); } catch(e) { if(e.status!==404 || !connected) throw e; }
            delete r.key; save(r); locals(); status.textContent='서버 사본이 없고 내 수첩에는 남아 있어요.'; if(connected) await refresh();
          },'btn-text btn-danger'));
        } else a.append(action('내 수첩에서 삭제',async()=>{
          if(!confirm('이 기기의 후기를 삭제할까요?')) return;
          const erase=()=>{
            const current=JSON.parse(localStorage.getItem(prefix+r.id));
            if(current?.key) { locals(); throw Error('공유 요청을 보낸 후기예요. 서버 사본을 먼저 삭제해 주세요.'); }
            localStorage.removeItem(prefix+r.id); locals(); status.textContent='내 수첩에서 삭제했어요.';
          };
          if(navigator.locks) await navigator.locks.request(prefix+r.id,erase); else erase();
        },'btn-text btn-danger'));
        if(connected) {
          const consent=input('checkbox'); a.append(field('이 글과 사진, 방문 정보 전체를 데모 서버에 보내고 승인 후 공개하는 데 동의해요.',consent));
          a.append(action(r.key?'공유 상태 확인 · 재요청':'공개 검토 요청',async()=>{
            if(!consent.checked) throw Error('공유할 내용을 확인한 뒤 공개에 동의해 주세요.');
            if(!navigator.locks) throw Error('이 브라우저에서는 비공개 수첩만 사용할 수 있어요.');
            await navigator.locks.request(prefix+r.id,async()=>{
              const current=JSON.parse(localStorage.getItem(prefix+r.id));
              if(!current) { locals(); throw Error('이미 삭제한 후기예요.'); }
              if(!current.key) { current.key=hex(32); save(current); }
              try { const result=await api('','POST',{...current,visitId:undefined,consent:true}); status.textContent=({pending:'공개 전 검토 중이에요.',approved:'승인되어 공개됐어요.',reported:'신고되어 다시 검토 중이에요.'})[result.state] || '서버 상태를 확인해 주세요.'; }
              finally { locals(); }
            });
          }));
        }
      }
    }
    async function refresh() {
      const v=++revision, result=await api('?place='+encodeURIComponent(placeId));
      if(v!==revision) return;
      if(result.demo!==1 || !Array.isArray(result.reviews)) throw Error('후기 데모 서버가 아니에요.');
      connected=true; shared.replaceChildren(); locals();
      if(!result.reviews.length) shared.append(el('p','승인된 공개 후기가 아직 없어요.','none'));
      for(const r of result.reviews) {
        if(!/^[a-f0-9]{32}$/.test(r.id) || r.placeId!==placeId) continue;
        const a=card(r,true); a.append(action('신고',async()=>{ if(confirm('이 후기를 숨기고 다시 검토하도록 신고할까요?')) { await api('/'+r.id+'/report','POST',{}); status.textContent='후기를 신고했어요.'; await refresh(); } },'btn-text btn-danger')); shared.append(a);
      }
    }
    if(usable) {
      const load=action('공개 후기 불러오기',async()=>{ status.textContent='불러오고 있어요.'; await refresh(); status.textContent=''; });
      load.classList.add('gap');
      remoteBox.append(heading('공개 후기','승인된 글만 보여요'),shared,load);
    } else remoteBox.append(el('p','이 주소에서는 공개 후기를 볼 수 없어요.','none'));
    const root=el('div',null,'reviews'); root.append(status,remoteBox,local); container.replaceChildren(root);
    try { locals(); } catch(e) { error(e); }
  }
  window.Reviews={mount,all,linked,publish,usable};
})();
