'use strict';
// 사진 부탁하기. 구도를 고르면 찍어 줄 사람에게 보여 줄 예시 그림과 중국어가 된다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.4-5.
(() => {
  // [id, 한국어, 중국어]
  const FRAMES = [['full','발끝까지','全身都要拍到，包括脚'],['half','허리 위로','拍腰部以上'],['wide','배경 크게','人小一点，背景大一点']];
  const WAYS = [['tall','세로로','竖着拍'],['flat','가로로','横着拍']];
  const MORE = [['building','뒤 건물도 다 나오게','后面的建筑也要拍全'],['many','여러 장','请多拍几张'],['side','가운데 말고 옆에','人不要在正中间，靠边一点'],['flash','플래시 끄고','请关掉闪光灯']];
  const HELLO = ['可以帮我拍张照吗？','请照这样拍'];
  // 찍은 사진을 보고 누르는 말. 칸의 순서는 massage.js의 DURING과 같다. 앞의 여섯은 큰 버튼이다.
  const AGAIN = [
    ['once','한 장만 더요','한 장만 더 찍어 주세요','请再拍一张。','칭 짜이 파이 이 장',[],'<path d="M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 10.500v6M9 13.500h6"/>'],
    ['closer','더 가까이요','더 가까이에서 찍어 주세요','请靠近一点拍。','칭 카오진 이뎬 파이',[],'<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500M11 8v6M8 11h6"/>'],
    ['farther','더 멀리서요','더 멀리서 찍어 주세요','请离远一点拍。','칭 리 위안 이뎬 파이',[],'<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500M8 11h6"/>'],
    ['feet','발이 잘렸어요','발이 잘렸어요. 한 장만 더 찍어 주세요','脚没拍到。请再拍一张。','자오 메이 파이다오. 칭 짜이 파이 이 장',[],'<circle cx="12" cy="5" r="2"/><path d="M12 7v7M8.500 10h7M12 14l-2 3M12 14l2 3M4 19.500h2.500M9 19.500h2M13 19.500h2M17.500 19.500H20"/>'],
    ['roof','건물이 잘렸어요','뒤 건물이 잘렸어요. 한 장만 더 찍어 주세요','后面的建筑没拍全。请再拍一张。','허우몐 더 젠주 메이 파이취안. 칭 짜이 파이 이 장',[],'<path d="M6 21V8l6-4 6 4v13M4 21h16M10 21v-4h4v4M9.500 11h.500M14 11h.500"/>'],
    ['offer','저도 찍어 드릴까요?','저도 한 장 찍어 드릴까요?','我也帮您拍一张，好吗？','워 예 방 닌 파이 이 장, 하오 마?',[['好的','좋아요'],['不用了','괜찮아요']],'<path d="M4 8h4l1.500-2.500h5L16 8h4v11H4z"/><circle cx="12" cy="13" r="3.500"/>'],
    ['thanks','고마워요, 잘 나왔어요','고마워요. 잘 나왔어요','拍得很好，谢谢您！','파이 더 헌 하오, 셰셰 닌',[]]
  ];
  const has = (list,id) => list.some(r => r[0] === id), pick = (list,id) => list.find(r => r[0] === id);
  // 저장해 둔 값이 이상하면 처음 값으로 돌린다.
  function clean(v) {
    const s = v && typeof v === 'object' ? v : {};
    return { frame:has(FRAMES,s.frame) ? s.frame : 'full', way:has(WAYS,s.way) ? s.way : 'tall', more:Array.isArray(s.more) ? MORE.map(m => m[0]).filter(id => s.more.includes(id)) : ['many'] };
  }
  function lines(s) {
    const rows = [pick(WAYS,s.way),pick(FRAMES,s.frame),...MORE.filter(m => s.more.includes(m[0]))];
    return { cn:rows.map(r => r[2]), ko:rows.map(r => r[1]).join(', ') };
  }
  // 예시 그림의 자리. 사람은 키 51에 발이 0, 건물은 높이 76에 폭 56이고 바닥이 0이다.
  function layout(s) {
    const [w,h] = s.way === 'flat' ? [240,180] : [180,240], building = s.more.includes('building') || s.frame === 'wide';
    const size = h * { full:.56, half:.93, wide:.3 }[s.frame] / 51, foot = s.frame === 'half' ? h + 17 * size : h * .94;
    const big = Math.min(h * .84 / 76,w * .9 / 56), man = { x:w * (s.more.includes('side') ? .3 : .5), y:foot, k:size };
    return { w, h, man, building:building ? { x:w / 2, y:h * .9, k:big } : null };
  }
  function scene(s) {
    const { w, h, man, building } = layout(s), at = o => `translate(${o.x.toFixed(1)} ${o.y.toFixed(1)}) scale(${o.k.toFixed(3)})`, c = 10, l = 16;
    return `<svg class="snap-art${s.way === 'flat' ? ' is-flat' : ''}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="snap-sky" d="M0 0h${w}v${h}H0z"/><path class="snap-floor" d="M0 ${h * .84}h${w}V${h}H0z"/>`
      + (building ? `<path class="snap-house" transform="${at(building)}" d="M-22 0v-34h44V0zM-28-34h56l-9-11h-38zM-15-45v-14h30v14zM-21-59h42L0-76z"/>` : '')
      + `<g class="snap-man" transform="${at(man)}"><circle cy="-44" r="7"/><path d="M-9-35H9a3 3 0 0 1 3 3v16H7.500V0h-6v-13h-3V0h-6v-16H-12v-16a3 3 0 0 1 3-3z"/></g>`
      + `<path class="snap-edge" d="M${c} ${c + l}V${c}h${l}M${w - c - l} ${c}h${l}v${l}M${w - c} ${h - c - l}v${l}h${-l}M${c + l} ${h - c}H${c}v${-l}"/></svg>`;
  }
  // talk.js의 phrase와 같은 모양이라 같은 화면에서 크게 보인다.
  function word(id) { const r = AGAIN.find(r => r[0] === id); return r ? { ko:r[2], cn:r[3], say:r[4], note:'', ask:r[5], counts:false } : null; }
  const parts = { FRAMES, WAYS, MORE, HELLO, AGAIN, clean, lines, layout, scene, word };
  if (typeof module === 'object') module.exports = parts;
  else window.Snap = Object.freeze(parts);
})();
