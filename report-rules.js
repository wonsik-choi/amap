'use strict';
// 한 줄 제보, 별점, 물어보기, 메뉴 사진의 규칙. 화면(브라우저)과 서버(Node)가 같은 파일을 쓴다.
(() => {
  const LIMIT = 80;
  // name: 고르는 이름, title: 보이는 이름, ask: 쓰는 칸의 이름, hint: 보기 글
  const KINDS = {
    search: { name:'고덕 검색 이름', title:'고덕에서 이렇게 찾아요', ask:'고덕지도에 나온 중국어 이름', hint:'고덕지도에서 이름을 복사해 붙여 넣으세요' },
    closed: { name:'문 닫음', title:'문을 닫았어요', ask:'어떻게 알았나요? (선택)', hint:'예: 간판을 내리고 공사 중이에요', optional:true },
    stop: { name:'내리는 곳', title:'택시 내리는 곳', ask:'어디에서 내리면 되나요?', hint:'예: 길 건너지 말고 정문 앞에서 내리세요' },
    tip: { name:'그 밖의 팁', title:'팁', ask:'다음 사람에게 알려 줄 한 줄', hint:'예: 저녁 6시 전에 가면 덜 기다려요' }
  };
  const REASONS = { wrong:'틀린 정보', abuse:'욕설이나 광고', privacy:'개인정보' };
  // 줄바꿈과 보이지 않는 글자를 없애 한 줄로 만든다.
  const tidy = text => String(text).replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g,'').replace(/[\s\u0000-\u001f\u007f]+/g,' ').trim();
  const size = text => [...text].length;
  function problem(kind, text) {
    if (!Object.hasOwn(KINDS,kind)) return '무엇을 알려 줄지 골라 주세요.';
    if (!text) return KINDS[kind].optional ? '' : '한 줄 적어 주세요.';
    if (size(text) > LIMIT) return `${LIMIT}자까지 쓸 수 있어요.`;
    const s = text.normalize('NFKC'), digits = s.replace(/20\d\d ?[.\-/] ?\d{1,2} ?[.\-/] ?\d{1,2}/g,'');
    if (/\d{2,3}\.\d{3,}\D{1,3}\d{2,3}\.\d{3,}/.test(s)) return '지도 위치 숫자는 받지 않아요. 말로 알려 주세요.';
    if (/(?:\d[ .\-()]{0,2}){8,}/.test(digits)) return '전화번호처럼 보이는 숫자가 있어요. 빼고 보내 주세요.';
    if (/https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|kr|cn|co|io|me|app|shop|link|ly|gl|xyz|top|cc|tv)\b/i.test(s)) return '웹 주소는 적을 수 없어요. 빼고 보내 주세요.';
    if (/@ ?[a-z0-9._-]{2,}/i.test(s) || /(?:카톡|카카오톡|오픈 ?채팅|텔레그램|위챗|웨이신|라인|인스타|微信|wechat|kakao|telegram|weixin) ?(?:아이디|id\b|:|추가|号)/i.test(s)) return '연락처나 아이디는 적을 수 없어요. 빼고 보내 주세요.';
    if (kind === 'search' && (!/\p{Script=Han}/u.test(s) || /\p{Script=Hangul}/u.test(s))) return '고덕지도에 나온 중국어 이름만 붙여 넣어 주세요.';
    if (kind !== 'search' && size(text) < 2) return '조금 더 길게 적어 주세요.';
    return '';
  }
  // 별점과 한줄평. 별점은 0.5점부터 5점까지 반 점씩, 한줄평은 비워도 된다. 틀린 칸과 까닭을 돌려준다.
  const NAME = 10, starOk = n => typeof n === 'number' && Number.isInteger(n * 2) && n >= .5 && n <= 5;
  function ratingProblem({ stars, name, text }) {
    if (!starOk(stars)) return ['stars','별점을 골라 주세요.'];
    if (text && problem('tip',text)) return ['text',problem('tip',text)];
    if (!name) return ['name','별명을 적어 주세요.'];
    if (size(name) > NAME) return ['name',`별명은 ${NAME}자까지 쓸 수 있어요.`];
    return problem('tip',name) ? ['name',problem('tip',name)] : null;
  }
  // 물어보기. 질문과 답은 확인을 기다리지 않고 바로 보이므로 욕설도 거른다. 신고와 운영자 화면이 그다음이다.
  const ASK = 60, RUDE = /씨발|씨팔|시발(?![점역차])|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|개새끼|개색기|지랄|좆|존나|미친 ?(?:놈|년)|섹스|창녀/;
  function askProblem(text, answer) {
    if (!text) return answer ? '답을 적어 주세요.' : '궁금한 것을 적어 주세요.';
    if (!answer && size(text) > ASK) return `${ASK}자까지 쓸 수 있어요.`;
    return problem('tip',text) || (RUDE.test(text.normalize('NFKC').replace(/\s+/g,'')) ? '거친 말이 있어요. 바꿔서 보내 주세요.' : '');
  }
  // 메뉴 사진. dish는 한국어 메뉴 이름이고 이 이름으로 메뉴 목록과 잇는다. 가격은 비워도 된다(위안).
  const DISH = 20, SHOT = 200000; // 사진은 base64 글자 수
  // JPEG(base64)에서 EXIF와 설명 칸을 뗀다. 아이폰은 새로 그린 사진에도 이 칸을 붙인다.
  function cleanJpeg(data) {
    const b = atob(data); let out = b.slice(0,2), i = 2;
    while (i + 4 <= b.length && b.charCodeAt(i) === 0xff && b.charCodeAt(i + 1) !== 0xda) {
      const kind = b.charCodeAt(i + 1), end = i + 2 + b.charCodeAt(i + 2) * 256 + b.charCodeAt(i + 3);
      if (kind !== 0xe1 && kind !== 0xed && kind !== 0xfe) out += b.slice(i,end); i = end;
    }
    return btoa(out + b.slice(i));
  }
  function menuProblem({ dish, price }) {
    if (!dish) return ['dish','메뉴를 골라 주세요.'];
    if (size(dish) > DISH) return ['dish',`메뉴 이름은 ${DISH}자까지 쓸 수 있어요.`];
    const wrong = askProblem(dish,true); if (wrong && size(dish) > 1) return ['dish',wrong];
    return price === null || Number.isInteger(price) && price >= 1 && price <= 9999 ? null : ['price','가격은 1에서 9999 사이 숫자로 적어 주세요.'];
  }
  // 누르기만 해도 되는 질문이면 [그렇다, 아니다]의 답을 준다. ‘얼마나’, ‘어디’처럼 말로 답해야 하면 null.
  function quickAnswers(text) {
    if (/얼마|언제|어디|어느|어떤|어때|어떻|무엇|무슨|뭐|뭘|몇|왜|누구|추천/.test(text)) return null;
    if (/만 ?(?:돼|되|받|있)/.test(text)) return ['네, 맞아요','아니요'];
    if (/있(?:어요|나요|을까요|습니까|어)\s*\??$/.test(text)) return ['있어요','없어요'];
    if (/(?:돼요|되나요|될까요|돼|됩니까)\s*\??$/.test(text)) return ['돼요','안 돼요'];
    return /(?:요|까|나|죠)\s*\?+$/.test(text) ? ['네, 맞아요','아니요'] : null;
  }
  // 같은 것을 묻는 질문을 찾는다. 같은 이야깃거리이거나 두 글자씩 겹치는 곳이 많으면 비슷하다고 본다.
  const TOPICS = [/기다|웨이팅|대기|줄 ?서/,/카드|알리페이|위챗|결제|계산|현금/,/혼자|1인|혼밥/,/매워|매운|맵/,/아이|아기|유아|유모차/,/예약/,/메뉴판|한국어|영어/,/화장실/,/몇 ?시|영업|문 ?(?:열|닫)|언제까지/,/주차/,/포장/,/짐|캐리어/,/입장료|가격|얼마예요|비싸/,/택시|디디/,/날씨|추워|춥|더워|덥|옷차림/,/유심|이심|로밍|와이파이|인터넷/];
  // 도시에 물어보기. 장소가 없는 질문은 place 자리에 ‘@도시/이야깃거리’를 적는다.
  const ABOUT = { taxi:'공항과 교통', weather:'날씨와 옷', money:'돈과 결제', net:'인터넷', stay:'숙소와 동네', etc:'그 밖' };
  const cityPlace = (city, about) => `@${city}/${about}`;
  function cityAsk(place) { const m = /^@([a-z]+)\/([a-z]+)$/.exec(place); return m && Object.hasOwn(ABOUT,m[2]) ? { city:m[1], about:m[2] } : null; }
  // 쓴 말을 보고 이야깃거리를 미리 골라 준다. 모르면 그 밖.
  const WORDS = { net:/와이파이|인터넷|유심|이심|로밍|데이터|VPN|카톡|인스타|구글/i, money:/알리페이|위챗 ?페이|카드|현금|환전|결제|위안|팁|얼마(?!나)|비싸|물가/, weather:/날씨|추워|춥|더워|덥|바람|비 ?(?:오|와|와요|많)|눈 ?(?:오|와)|우산|패딩|옷|기온|미세먼지/, stay:/숙소|호텔|체크인|동네|어디서 ?(?:자|묵)|묵/, taxi:/공항|택시|디디|지하철|버스|기차|고속철|역에서|배편|페리|여객선|터미널|시내까지|얼마나 걸/ };
  function aboutOf(text) { if (/택시|공항|지하철|버스/.test(text)) return 'taxi'; return Object.keys(WORDS).find(k => WORDS[k].test(text)) || 'etc'; }
  const pairs = s => { const v = s.replace(/[^\p{L}\p{N}]/gu,''); return new Set(Array.from({ length:Math.max(0,v.length - 1) },(_,i) => v.slice(i,i + 2))); };
  function alike(text, others) {
    const mine = pairs(text), about = TOPICS.filter(t => t.test(text)); if (mine.size < 2) return [];
    return others.map(q => { const theirs = pairs(q.text), both = [...mine].filter(x => theirs.has(x)).length; return { q, near:both / (mine.size + theirs.size - both || 1) + (about.some(t => t.test(q.text)) ? 1 : 0) }; }).filter(r => r.near >= .35).sort((a,b) => b.near - a.near).map(r => r.q);
  }
  const rules = { LIMIT, NAME, ASK, KINDS, REASONS, tidy, size, problem, ratingProblem, askProblem, quickAnswers, alike, ABOUT, cityPlace, cityAsk, aboutOf, DISH, SHOT, menuProblem, cleanJpeg };
  if (typeof module === 'object') module.exports = rules; else window.ReportRules = rules;
})();
