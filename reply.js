'use strict';
// 택시 답장. 기사에게 보낼 말을 한국어로 고르면 중국어를 복사하고, 기사가 보낸 말에서 아는 표현을 찾아 뜻을 알려 준다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.4-1.
(() => {
  // 바꿔 넣는 칸: [이름, [[값, 한국어, 중국어], ...], 처음 값]. place와 tail은 화면에서 받는다.
  const range = (nums,unit) => nums.map(n => [String(n),`${n}${unit}`,String(n)]);
  const SLOTS = {
    min:['몇 분',range([1,2,3,5,10],'분'),'3'], gate:['어느 문',[['e','동문','东门'],['w','서문','西门'],['s','남문','南门'],['n','북문','北门']],'e'], exit:['몇 번 출구',range([1,2,3,4,5,6,7,8],'번'),'1'],
    color:['옷 색',[['black','검은색','黑色'],['white','흰색','白色'],['gray','회색','灰色'],['blue','파란색','蓝色'],['red','빨간색','红色'],['green','초록색','绿色'],['yellow','노란색','黄色'],['beige','베이지색','米色'],['pink','분홍색','粉色']],'black'],
    people:['몇 명',range([1,2,3,4,5,6],'명'),'2'], bags:['몇 개',range([1,2,3,4,5,6],'개'),'2']
  };
  // 한 줄: [id, 한국어, 중국어]. {칸}은 고른 값으로 바꾼다.
  const GROUPS = [
    ['내가 있는 곳',[
      ['place','{place} 앞에 있어요','我在{place}门口。'],
      ['spot','앱에 표시된 출발 위치에 있어요','我就在软件上显示的上车点。'],
      ['main','정문 앞에 있어요','我在正门门口。'],
      ['gate','{gate}에 있어요','我在{gate}。'],
      ['exit','지하철 {exit} 출구에 있어요','我在地铁站{exit}号口。'],
      ['across','길 건너편에 있어요','我在马路对面。'],
      ['color','{color} 옷을 입고 있어요','我穿着{color}的衣服。']
    ]],
    ['기다림',[
      ['wait','{min}만 기다려 주세요','请等我{min}分钟，谢谢。'],
      ['soon','지금 가고 있어요. 금방 도착해요','我正在过去，马上就到。'],
      ['slow','천천히 오세요','不着急，您慢慢开。'],
      ['where','지금 어디쯤이세요?','您现在到哪里了？']
    ]],
    ['서로 못 찾을 때',[
      ['nocall','한국인이라 중국어 통화를 못 해요. 문자로 보내 주세요','我是韩国人，不会说中文，不方便接电话。请给我发文字消息，谢谢。'],
      ['lost','차를 못 찾겠어요. 그 자리에서 기다려 주세요','我找不到您的车，请在原地等我一下。'],
      ['photo','지금 계신 곳을 사진으로 보내 주세요','请拍一张您周围的照片发给我。'],
      ['walk','제가 그쪽으로 갈게요','我走过去找您，请等我一下。'],
      ['come','제가 있는 곳으로 와 주실 수 있어요?','您可以开到我这边来吗？'],
      ['point','어디로 가면 돼요?','请问我应该到哪里上车？'],
      ['lights','비상등을 켜 주세요','请打开双闪灯，谢谢。']
    ]],
    ['그 밖에',[
      ['ok','네, 알겠어요. 고마워요','好的，谢谢。'],
      ['tail','휴대폰 번호 끝 네 자리는 {tail}이에요','我的手机尾号是{tail}。'],
      ['people','모두 {people}이에요','我们一共{people}个人。'],
      ['bags','여행 가방이 {bags} 있어요','我有{bags}个行李箱。'],
      ['cancel','죄송하지만 취소할게요','不好意思，我要取消订单。'],
      ['left','차에 물건을 두고 내렸어요. 확인해 주세요','我有东西落在您车上了，请帮我看一下，谢谢。']
    ]]
  ];
  const all = GROUPS.flatMap(g => g[1]);
  const slotOf = id => /\{(\w+)\}/.exec(all.find(r => r[0] === id)?.[1] || '')?.[1] || '';
  // values의 place는 { ko, cn }, tail은 숫자 네 자리다. 아직 채우지 않았으면 cn이 빈다.
  function write(id, values = {}) {
    const row = all.find(r => r[0] === id); if (!row) return null;
    const slot = slotOf(id); if (!slot) return { ko:row[1], cn:row[2], slot };
    let ko = '○○', cn = '';
    if (slot === 'place') { if (values.place?.cn) ({ ko, cn } = values.place); }
    else if (slot === 'tail') { if (/^\d{4}$/.test(values.tail || '')) ko = cn = values.tail; }
    else { const [, list, first] = SLOTS[slot]; [, ko, cn] = list.find(v => v[0] === values[slot]) || list.find(v => v[0] === first); }
    return { ko:row[1].replace(`{${slot}}`,ko), cn:cn && row[2].replace(`{${slot}}`,cn), slot };
  }
  // 기사가 자주 보내는 말: [맞는 말, 한국어 뜻, 권할 답장]. 앞에 있는 것이 먼저 나온다. 글 전체를 번역하지는 않는다.
  const HEARD = [
    [/(哪个|几号|哪一个|什么)(门|口|出口)/,'어느 문이나 출구인지 물어요',['gate','exit','main']],
    [/尾号|后四位|手机号/,'휴대폰 번호 끝자리를 물어요',['tail']],
    [/(你|您|人|乘客)[^，。？?!！]{0,6}(在哪|哪里|哪儿|什么位置|什么地方)|在哪(里|儿)?(呢|啊|呀)?[？?]?$|位置(在哪|发)|发[^，。]{0,3}位置/,'어디에 있는지 물어요',['place','spot','color']],
    [/快到|马上(就)?到|就到|即将到/,'곧 도착해요',['ok','color']],
    [/(?<!快|马上|就|即将|没|没有|还没)(?<!马上就)(?:我?已经?到|到了|到达|到上车点|到位置)/,'도착했어요',['soon','wait','lost']],
    [/(\d+|[一二两三四五六七八九十]+)\s*分钟/,'{n}분을 이야기해요',['ok']],
    [/堵车|堵着|很堵|有点堵|堵死/,'길이 막혀요',['slow','ok']],
    [/(不能|不让|不可以|没法|无法|不好)(停|进)|停不了|进不去|开不进/,'그곳에 차를 세우거나 들어갈 수 없대요',['walk','point']],
    [/对面/,'길 건너편을 이야기해요',['walk','come']],
    [/(走|过)(过来|来)|走到|往前走|出来/,'그쪽으로 걸어오거나 나와 달래요',['walk','point']],
    [/掉头|调头/,'차를 돌려야 한대요',['slow','ok']],
    [/几个人|几位|多少人/,'몇 명인지 물어요',['people']],
    [/行李|箱子/,'짐을 이야기해요',['bags']],
    [/电话/,'전화를 이야기해요',['nocall']],
    [/取消/,'주문 취소를 이야기해요',['ok','cancel']],
    [/双闪/,'비상등을 이야기해요',['ok']],
    [/高速|过路费|过桥费/,'고속도로나 통행료를 이야기해요',['ok']],
    [/车牌/,'차 번호판을 이야기해요',['ok']],
    [/稍等|等一下|等会|等我|等等/,'잠깐 기다려 달래요',['slow','ok']],
    [/快点|快一点|超时|等很久|等了/,'기다리고 있으니 서둘러 달래요',['soon','wait']],
    [/不见你|没看(到|见)|找不到(你|您)/,'손님이 보이지 않는대요',['color','place','lost']],
    [/红灯/,'신호에 걸려 있대요',['slow','ok']],
    [/^(好的?|收到|行|嗯+|ok|没问题)[，。!！~\s]*$/i,'알겠대요',[]],
    [/您?好|在吗/,'인사하거나 부르는 말이에요',['ok']]
  ];
  const DIGIT = { 一:1, 二:2, 两:2, 三:3, 四:4, 五:5, 六:6, 七:7, 八:8, 九:9 };
  const number = s => { if (/^\d+$/.test(s)) return +s; const [a,b] = s.split('十'); return s.includes('十') ? (DIGIT[a] || 1) * 10 + (DIGIT[b] || 0) : DIGIT[s] || 0; };
  function read(text) {
    const s = String(text || '').normalize('NFKC').replace(/\s+/g,' ').trim(), means = [], replies = [];
    for (const [test,ko,ids] of HEARD) {
      const m = test.exec(s); if (!m || means.length && /^(알겠대요|인사)/.test(ko)) continue;
      const n = ko.includes('{n}') ? number(m[1]) : 1; if (!n) continue;
      means.push(ko.replace('{n}',n)); for (const id of ids) if (!replies.includes(id)) replies.push(id);
    }
    return { means:means.slice(0,4), replies:replies.slice(0,4), chinese:/\p{Script=Han}/u.test(s) };
  }
  const parts = { SLOTS, GROUPS, HEARD, slotOf, write, read };
  if (typeof module === 'object') module.exports = parts;
  else window.Reply = Object.freeze(parts);
})();
