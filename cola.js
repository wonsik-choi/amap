'use strict';
// 제로콜라 한 잔 사 주기(후원). 설계는 SCREENS.md 4.9-1.
(() => {
  // 송금 링크(https로 시작)를 여기에 넣으면 실제 주소에도 나온다. 공개 저장소이니 계좌번호와 실명은 적지 않는다.
  const LINK = 'https://qr.kakaopay.com/Ej9CsnRsG';
  const NAME = '제로콜라 한 잔 사 주기';
  const linked = link => /^https:\/\/\S+$/.test(link);
  // 링크가 없으면 이 PC에서 켠 데모에서만 보인다.
  const usable = (link, host) => linked(link) || ['127.0.0.1','localhost'].includes(host);
  if (typeof module === 'object') { module.exports = { LINK, linked, usable }; return; }
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
  // 상표 없는 캔.
  function can(size) { const n = el('span',null,'can'); n.innerHTML = `<svg viewBox="0 0 26 40" width="${size * .65}" height="${size}" aria-hidden="true"><path class="can-body" d="M5 1h16l3 5v28l-3 5H5l-3-5V6z"/><path class="can-rim" d="M2 6h22M2 34h22"/><ellipse class="can-zero" cx="13" cy="20" rx="4.500" ry="7.500"/></svg>`; return n; }
  // sheet(제목)은 창을 열고 본문을 돌려준다. close는 창을 닫는다.
  function open({ sheet, close }) {
    const body = sheet(NAME), later = el('button','다음에','btn-line btn-big'), send = el(LINK ? 'a' : 'button','한 잔 보내기','btn-fill btn-big'), acts = el('div',null,'stack');
    later.type = 'button'; later.onclick = close;
    if (LINK) { send.href = LINK; send.target = '_blank'; send.rel = 'noopener noreferrer'; } else send.type = 'button';
    // 실제로 보냈는지는 알 수 없다. 링크가 열린 뒤에 바꿔야 이동이 끊기지 않는다.
    send.onclick = () => setTimeout(() => {
      if (!send.isConnected) return;
      const ok = el('button','닫기','btn-fill btn-big'), foot = el('div',null,'stack'); ok.type = 'button'; ok.onclick = close; foot.append(ok);
      body.replaceChildren(can(72),el('p','보냈다면 정말 고마워요. 시원하게 마시고 계속 고칠게요.','gap'),...(LINK ? [] : [el('p','데모예요. 송금 링크를 넣으면 송금 화면이 먼저 열려요.','sub after')]),foot); ok.focus();
    },LINK ? 600 : 0);
    acts.append(send,later);
    body.append(can(72),el('p','고답이는 고덕지도가 답답해서 혼자 만들었어요. 여행이 조금 덜 답답했다면 제로콜라 한 잔 사 주세요.','gap'),el('p','금액은 마음대로 정하세요. 휴대폰의 카카오페이로 열려요. 사 주지 않아도 모든 기능은 똑같이 무료예요.','sub after'),acts);
  }
  function opener(cls, tools) { const b = el('button',null,cls); b.type = 'button'; b.setAttribute('aria-haspopup','dialog'); b.onclick = () => open(tools); return b; }
  window.Cola = Object.freeze({
    usable: usable(LINK,location.hostname),
    // 내 수첩 맨 아래의 한 줄
    row(tools) { const b = opener('cola-row',tools), text = el('span',null,'names'); text.append(el('strong',NAME),el('span','고답이가 도움이 됐다면','sub')); b.append(can(40),text); return b; },
    // 걸은 결과 아래
    after(tools) { const box = el('div',null,'cola-after'), b = opener('btn-line',tools); b.append(can(24),NAME); box.append(el('p','오늘 잘 다녀왔나요? 고답이도 목이 막혀요.'),b); return box; }
  });
})();
