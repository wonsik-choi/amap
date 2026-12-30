'use strict';
// 급하게 찾기. 한국어로 고르면 고덕지도를 중국어 검색어로 연다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.4-3.
// 한 줄: [id, 한국어, 고덕지도에 넘길 중국어, 설명, 물어보는 말(talk.js의 묶음, 번호), 찾기에 적는 말, 아이콘]. id는 주소(#/talk/find/id)다.
(() => {
  const near = word => new RegExp(`^(근처|가까운|주변)?(${word})(어디|찾기|어디예요\\??)?$`,'i');
  const GROUPS = [
    ['급할 때',[
      ['toilet','화장실','厕所','급할 때 가까운 곳부터 살펴보세요',['help',0],/화장실/,'<path d="M12 4v16"/><circle cx="6.500" cy="5" r="1.700"/><circle cx="17.500" cy="5" r="1.700"/><path d="M4 9h5v5.500H4zM5.200 14.500V20M7.800 14.500V20M17.500 9l-3 6.500h6zM16.300 15.500V20M18.700 15.500V20"/>'],
      ['pharmacy','약국','药店','약을 살 수 있는 곳을 찾아요',['help',5],/약국/,'<path d="M10.200 20.300a4.600 4.600 0 0 1-6.500-6.500L13.800 3.700a4.600 4.600 0 0 1 6.500 6.500zM8.800 8.800l6.500 6.500"/>'],
      ['hospital','병원','医院','가까운 병원을 찾아요',['help',6],near('병원'),'<path d="M4 21V5h16v16M2 21h20M12 8v6M9 11h6M10 21v-4h4v4"/>'],
      ['metro','지하철역','地铁站','가까운 역을 찾아요',['street',0],near('지하철역?|전철역?'),'<path d="M6 4h12a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 11h14M8.500 14h.500M15 14h.500M8 17l-2 4M16 17l2 4"/>'],
      ['bus','버스정류장','公交站','가까운 정류장을 찾아요',['street',1],near('버스정류장|정류장|버스'),'<path d="M4 6h16v11H4zM4 12h16M7 17v2.500M17 17v2.500M7.500 14.500h.500M16 14.500h.500"/>']
    ]],
    ['돈, 휴대폰, 짐',[
      ['battery','보조배터리','充电宝','빌려 쓰는 충전기를 찾아요',['help',3],/보조배터리|충전기/,'<path d="M4 7h14v10H4zM18 10h2.500v4H18M11.500 8.500 9 12.500h4l-2.500 3.500"/>'],
      ['atm','현금인출기','取款机','현금이 필요할 때',['street',2],near('현금인출기|인출기|atm'),'<path d="M3 6h18v12H3zM6 9v6M18 9v6"/><circle cx="12" cy="12" r="2.500"/>'],
      ['store','편의점','便利店','물, 간식, 생활용품을 살 때',['street',3],near('편의점'),'<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6"/>'],
      ['luggage','짐 보관','行李寄存','짐을 잠깐 맡길 곳을 찾아요',['street',4],near('짐보관소?|보관함|물품보관함|짐맡기기'),'<path d="M6 8h12v12H6zM9 8V4h6v4M10 11.500v5M14 11.500v5"/>']
    ]],
    ['쉬고 싶을 때',[
      ['cafe','카페','咖啡店','등록된 카페 말고 근처를 모두 찾아요',['street',5],near('카페|커피'),'<path d="M4 9h13v5.500a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10.500h1.500a2.500 2.500 0 0 1 0 5H17M8.500 6V3.500M12.500 6V3.500"/>'],
      ['massage','마사지','按摩','들어가기 전에 가격을 먼저 물어보세요',['street',6],near('(발|전신)?마사지(샵|숍)?'),'<circle cx="7" cy="8" r="2.500"/><path d="M3 19h18M4 15h9l5-2.500M11 11l3-5 4 1.500"/>'],
      ['nail','네일','美甲','손톱 관리하는 곳을 찾아요',['street',7],near('네일(샵|숍|아트)?'),'<path d="M9 21V8.500a3 3 0 0 1 6 0V21M9 13h6M10.500 13V9M13.500 13V9"/>'],
      ['bath','목욕탕','洗浴','씻고 쉬는 큰 목욕탕을 찾아요',['street',8],near('목욕탕|찜질방|사우나'),'<path d="M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM8 9c0-1.500 1.500-1.500 1.500-3M13 9c0-1.500 1.500-1.500 1.500-3M7 19v2M17 19v2"/>']
    ]]
  ];
  const TOP = ['toilet','battery','pharmacy','store'];
  const NO_METRO = new Set(['yantai','weihai']); // 지하철이 없는 도시는 그 자리에 버스정류장을 둔다.
  const HELP = [['구급차','120'],['경찰','110']];
  const shape = ([id,ko,cn,about,say,,icon]) => ({ id, ko, cn, about, say, icon });
  const rows = GROUPS.flatMap(g => g[1]), byId = id => { const r = rows.find(r => r[0] === id); return r ? shape(r) : null; };
  const groups = city => GROUPS.map(([name,list]) => [name,list.filter(r => r[0] !== (NO_METRO.has(city) ? 'metro' : 'bus')).map(shape)]);
  // 찾기에 적은 말. 장소 이름에 들어 있을 수 있는 말은 통째로 맞을 때만 잇는다.
  const asked = typed => { const word = String(typed || '').replace(/\s+/g,''), r = rows.find(r => r[5].test(word)); return r ? shape(r) : null; };
  // 휴대폰에서는 고덕지도가 있는 자리에서 찾도록 도시를 넣지 않는다. PC의 웹 검색은 도시가 있어야 한다.
  function href(cn, app, cityCn) {
    const word = encodeURIComponent(cn);
    if (app === 'ios') return `iosamap://poi?sourceApplication=webapp&name=${word}&dev=0`;
    if (app) return `androidamap://poi?sourceApplication=webapp&keywords=${word}&dev=0`;
    return 'https://uri.amap.com/search?' + new URLSearchParams({ keyword:cn, city:cityCn, view:'list' });
  }
  const parts = { GROUPS, HELP, top:() => TOP.map(byId), byId, groups, asked, href };
  if (typeof module === 'object') module.exports = parts;
  else window.Urgent = Object.freeze(parts);
})();
