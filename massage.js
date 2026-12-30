'use strict';
// 마사지 받을 때. 몸의 자리와 세기를 고르면 관리사에게 보여 줄 중국어가 된다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.4-4.
(() => {
  // [id, 한국어, 중국어]. 순서는 몸의 위에서 아래다.
  const SPOTS = [['neck','목','脖子'],['shoulder','어깨','肩膀'],['back','등','背部'],['waist','허리','腰'],['leg','다리','腿'],['knee','무릎','膝盖'],['foot','발','脚']];
  // [id, 고른 자리에 적는 말, 한국어 뜻, 중국어]. 누를 때마다 이 순서로 바뀌고 마지막 다음에는 고르지 않은 것으로 돌아간다.
  const LEVELS = [['hard','세게','세게 해 주세요','请用力一点'],['soft','살살','살살 해 주세요','请轻一点'],['no','안 돼요','누르지 마세요','请不要按']];
  // 임신은 관리사에게 알리기만 한다. 받아도 되는지는 앱이 판단하지 않는다.
  const ASKS = [['pregnant','임신 중이에요','我怀孕了'],['feet','발만 받을게요','我只做脚部按摩'],['oil','오일 빼 주세요','请不要用精油']];
  // 받는 중에 누르는 말. [id, 버튼, 한국어 뜻, 중국어, 한글 발음, 상대가 고를 대답, 아이콘]. 앞의 여섯은 큰 버튼이다.
  const DURING = [
    ['harder','더 세게','더 세게 해 주세요','请再重一点。','칭 짜이 중 이뎬',[],'<path d="M12 20V5M6 11l6-6 6 6"/>'],
    ['softer','살살','살살 해 주세요','请轻一点。','칭 칭 이뎬',[],'<path d="M12 4v15M6 13l6 6 6-6"/>'],
    ['hurt','아파요','아파요. 살살 해 주세요','有点疼。请轻一点。','유 뎬 텅. 칭 칭 이뎬',[],'<circle cx="12" cy="12" r="9"/><path d="M12 7.500v5.500M12 16v.500"/>'],
    ['good','딱 좋아요','세기가 딱 좋아요','这个力度刚好。','저거 리두 강하오',[],'<path d="m5 12.500 4.500 4.500L19 7.500"/>'],
    ['cold','추워요','추워요. 덮어 주세요','有点冷。请帮我盖一下。','유 뎬 렁. 칭 방 워 가이 이샤',[],'<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>'],
    ['wait','잠깐만요','잠깐만 멈춰 주세요','请等一下。','칭 덩 이샤',[],'<path d="M9 5v14M15 5v14"/>'],
    ['toilet','화장실 다녀올게요','화장실 다녀올게요','我想去一下洗手间。','워 샹 취 이샤 시서우젠',[]],
    ['water','물 주세요','물 주세요','请给我一杯水。','칭 게이 워 이 베이 수이',[]],
    ['left','얼마나 남았어요?','얼마나 남았어요?','还剩多长时间？','하이 성 둬 창 스젠?',[['5分钟','5분'],['10分钟','10분'],['20分钟','20분'],['30分钟以上','30분 넘게']]]
  ];
  const fresh = () => ({ spots:{}, asks:[] });
  const next = level => LEVELS[LEVELS.findIndex(l => l[0] === level) + 1]?.[0] || '';
  const any = s => s.asks.length > 0 || SPOTS.some(p => s.spots[p[0]]);
  const topic = word => (word.charCodeAt(word.length - 1) - 0xac00) % 28 ? '은' : '는';
  // 관리사에게 보여 줄 문장. 고른 것이 없으면 비어 있다. 놓치면 안 되는 임신과 누르지 말 곳이 맨 위다.
  function lines(s) {
    const ask = ([id,ko,cn]) => ({ id, tone:id === 'pregnant' ? 'no' : '', cn:[cn], ko }), asked = ASKS.filter(a => s.asks.includes(a[0]));
    const spots = [LEVELS[2],LEVELS[0],LEVELS[1]].flatMap(([id,,ko,cn]) => {
      const list = SPOTS.filter(p => s.spots[p[0]] === id); if (!list.length) return [];
      const names = list.map(p => p[1]).join(', ');
      return [{ id, tone:id, cn:[list.map(p => p[2]).join('、'),cn], ko:`${names}${topic(names)} ${ko}` }];
    });
    return [...asked.filter(a => a[0] === 'pregnant').map(ask),...spots,...asked.filter(a => a[0] !== 'pregnant').map(ask)];
  }
  // talk.js의 phrase와 같은 모양이라 같은 화면에서 크게 보인다.
  function word(id) { const r = DURING.find(r => r[0] === id); return r ? { ko:r[2], cn:r[3], say:r[4], note:'', ask:r[5], counts:false } : null; }
  const parts = { SPOTS, LEVELS, ASKS, DURING, fresh, next, any, lines, word };
  if (typeof module === 'object') module.exports = parts;
  else window.Massage = Object.freeze(parts);
})();
