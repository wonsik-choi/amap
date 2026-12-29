'use strict';
// 뭐 먹지?의 계산. 메뉴 이름으로 음식을 나누고, 찾고, 한 곳을 고른다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.3-2.
(() => {
  const plain = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  // 음식이 아니라 주문할 때 고르는 것.
  const OPTION = /^(덜 맵게|덜 달게|얼음 적게|면 추가|가는 면|넓은 면|마늘맛|마라맛|간장맛|깨장|볶음장 소스|푸주|넓적당면)$/;
  const SNACK = /월병|과자|보푸라기|떡$|푸딩|호두죽|깨죽|식빵|케이크/;
  // [id, 화면 이름, 맞는 이름, 빼는 이름]. 새 메뉴를 넣으면 이름으로 저절로 나뉜다.
  const KINDS = [
    ['meat','고기',/고기|갈비|오리|닭|거위|비둘기|삼겹|홍소육|동파육|탕수육|차슈|족발|수육|스테이크|돈가스|꿔바로우|회과육|궁바오|치킨|지파이|햄버거|버거|곱창|내장|등뼈|양뼈|양꼬치|감자탕|찜닭|소꼬리|소갈빗살|돼지볶음|백절계|징장러우쓰|사자머리|전골/,/만두|바오쯔|국수|훈툰|찐빵|빵$|샤오마이|채식/],
    ['sea','해산물',/새우|조개|조갯살|바지락|굴|오징어|개불|해삼|전복|성게|게살|게알|꽃게|털게|게장|재운 게|가재|생선|장어|농어|메기|주꾸미|문어|소라|해물|해산물|가리비|모둠회|회덮밥|연어|참치|조기|삼치|솬차이위|먹물|해파리/,/새우완자/],
    ['noodle','면',/국수|면$|라멘|파스타|스파게티|락사/,/당면/],
    ['dumpling','만두·딤섬',/만두|샤오룽바오|성젠바오|탕바오|바오쯔|딤섬|하가우|샤오마이|훈툰|완탕|창펀|춘권|찐빵/,null],
    ['hotpot','훠궈',/훠궈|스키야키|전골|^(토마토탕|버섯탕|맑은 탕|마라탕 국물)$/,null],
    ['grill','꼬치·구이',/꼬치|^구운|구이$/,/꼬치훠궈|오리구이|거위구이|비둘기구이|식빵/],
    ['rice','밥·죽',/밥|죽$|규동|텐동/,null],
    ['away','중국 음식 말고',/비빔밥|냉면|감자탕|된장찌개|찜닭|떡볶이|간장게장|해물전|솥뚜껑 삼겹살|라멘|초밥|규동|텐동|회덮밥|연어|스키야키|카레밥|수프카레|파스타|스파게티|피자|^햄버거|스테이크|항아리 소고기/,null]
  ];
  // 이름, 중국어, 설명 가운데 하나라도 맵다고 하면 매운 음식으로 본다.
  const HOT = /매운|매콤|마라|얼얼|고추|辣|麻婆|花椒|宫保|回锅|川味|重庆|酸菜鱼|油泼|臊子/;
  // 다르게 부르는 이름: [적은 말, 찾을 메뉴 이름]
  const CALLED = [
    [/^(훠궈|샤브샤브|샤부샤부|핫팟)$/,'hotpot'], [/^(면|국수|면요리)$/,'noodle'], [/^(밥|덮밥)$/,/밥|규동|텐동/], [/^딤섬$/,/딤섬|하가우|샤오마이|창펀/],
    [/^(북경|베이징|페킹)(오리|덕)$|^카오야$/,/오리구이/], [/^(궈바로우|궈바러우|꿔바러우|궈바오러우|찹쌀탕수육)$/,/꿔바로우/], [/^(소롱포|소룡포|샤오롱바오|샤오룡바오)$/,/샤오룽바오/],
    [/^(완탕|훈둔|만둣국|만두국)$/,/완탕|훈툰/], [/^물만두$/,/水饺|饺子/], [/^(회|사시미)$/,/모둠회|회덮밥/], [/^(마라룽샤|마라롱샤)$/,/민물가재/], [/^(짜장면|자장면)$/,/짜장면|자장면/],
    [/^(커피)$/,/라떼|아메리카노|커피|핸드드립|플랫화이트|더티/], [/^(해물|해산물)$/,'sea'], [/^치킨$/,/치킨|닭튀김|통닭|지파이/], [/^(토달볶|토마토계란볶음|토마토달걀볶음)$/,/토마토 달걀볶음/], [/^(뱡뱡면|비앙비앙면)$/,/비앙비앙면/], [/^(홍샤오러우|홍소육)$/,/홍소육/]
  ];
  const isKind = (dish, id) => { const k = KINDS.find(k => k[0] === id); return Boolean(k) && !OPTION.test(dish.ko) && !SNACK.test(dish.ko) && k[2].test(dish.ko) && !k[3]?.test(dish.ko); };
  const spicy = dish => HOT.test(`${dish.ko} ${dish.cn} ${String(dish.what || '').replace(/맵지 않\S*/g,'')}`);
  // 한 글자는 다르게 부르는 이름에 있거나 메뉴 이름과 똑같을 때만 찾는다.
  function called(dish, word) {
    const q = plain(word); if (!q || OPTION.test(dish.ko)) return false;
    const other = CALLED.find(c => c[0].test(q))?.[1];
    if (other) return typeof other === 'string' ? isKind(dish,other) : other.test(dish.ko) || other.test(dish.cn);
    const name = plain(dish.ko); return q.length > 1 ? name.includes(q) || plain(dish.cn).includes(q) : name === q;
  }
  // 고른 조건에 맞는 메뉴를 [{ i, dish }]로 돌려준다. i는 메뉴판에서 몇 번째인지다.
  const dishesOf = (menu, { kind = '', word = '', mild = false } = {}) => (menu || []).map((dish,i) => ({ i, dish })).filter(({ dish }) => !OPTION.test(dish.ko) && (!kind || isKind(dish,kind)) && (!word || called(dish,word)) && !(mild && spicy(dish)));
  // 그 도시에서 여러 집이 파는 음식. 확인한 메뉴만 센다.
  function popular(details, count = 8) {
    const n = new Map(); for (const d of details) if (d && !d.usual) for (const { dish } of dishesOf(d.menu)) if (dish.ko !== '소고기' && KINDS.some(k => isKind(dish,k[0]))) n.set(dish.ko,(n.get(dish.ko) || 0) + 1);
    return [...n].filter(([,c]) => c > 1).sort((a,b) => b[1] - a[1]).slice(0,count).map(([ko]) => ko);
  }
  // 한 곳을 고른다. 가까운 곳에서 먼저 고르고, 담아 둔 곳과 메뉴를 확인한 곳이 더 자주 나온다. 이미 보여 준 곳은 뺀다.
  function choose(rows, seen, random = Math.random) {
    const left = rows.filter(r => !seen.has(r.p.id)); if (!left.length) return null;
    const wide = [1.5,3,8,20].find(km => left.filter(r => r.km <= km).length >= 3), pool = wide ? left.filter(r => r.km <= wide) : left, weight = r => (r.saved ? 3 : 1) * (r.sure ? 2 : 1) * (r.been ? .5 : 1);
    let at = random() * pool.reduce((n,r) => n + weight(r),0); return pool.find(r => (at -= weight(r)) < 0) || pool.at(-1);
  }
  const parts = { KINDS:KINDS.map(([id,name]) => [id,name]), OPTION, isKind, spicy, called, dishesOf, popular, choose };
  if (typeof module === 'object') module.exports = parts;
  else window.Food = Object.freeze(parts);
})();
