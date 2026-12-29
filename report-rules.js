'use strict';
// 한 줄 제보의 규칙. 화면(브라우저)과 서버(Node)가 같은 파일을 쓴다.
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
  const rules = { LIMIT, NAME, KINDS, REASONS, tidy, size, problem, ratingProblem };
  if (typeof module === 'object') module.exports = rules; else window.ReportRules = rules;
})();
