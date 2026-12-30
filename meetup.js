'use strict';
// 일행 합류 카드. 만날 때와 자리를 링크에 담는다. 서버에도 이 기기에도 저장하지 않는다. 화면은 app.js가 그린다. 설계는 SCREENS.md 4.3-8.
// 시각은 모두 중국 시각(UTC+8)이다. 기기의 시간대로 바꾸지 않고 적은 그대로 주고받는다.
(() => {
  const MOST = 60, SPOTS = ['정문 앞','매표소 앞','1층 입구','출구 앞'];
  const okTime = s => { if (typeof s !== 'string' || !/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(s)) return false; const d = new Date(s + ':00Z'); return Number.isFinite(+d) && d.toISOString().slice(0,16) === s; };
  // 줄바꿈과 글자 방향을 바꾸는 문자는 받지 않는다. 링크는 누구나 고쳐 보낼 수 있다.
  const okPoint = s => typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= MOST && !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/.test(s);
  const now = (at = Date.now()) => new Date(at + 8 * 36e5).toISOString().slice(0,16);
  // 처음 채워 둘 시각. 30분 넘게 남은 다음 정각이나 30분.
  const soon = (at = Date.now()) => now(Math.ceil((at + 30 * 6e4) / 18e5) * 18e5);
  const wrong = (time,point,at) => !okTime(time) ? ['time','날짜와 시각을 골라 주세요.'] : time < now(at) ? ['time','이미 지난 시각이에요. 중국 시각으로 골라 주세요.'] : !point ? ['point','만날 자리를 적어 주세요.'] : !okPoint(point) ? ['point',`만날 자리는 ${MOST}자까지 한 줄로 적어 주세요.`] : null;
  const pathOf = (id,time,point) => `/meet/${id}?${new URLSearchParams({ time, point })}`;
  // 주소에서 약속을 읽는다. 읽을 수 없으면 time과 point가 없다.
  function parse(path) {
    const m = /^\/meet\/([\w-]{1,100})(?:\?(.*))?$/.exec(path.length <= 1500 ? path : ''); if (!m) return null;
    const q = new URLSearchParams(m[2] || ''), time = q.get('time'), point = q.get('point');
    return okTime(time) && okPoint(point) ? { id:m[1], time, point } : { id:m[1] };
  }
  const dayText = (time,at) => { const [y,m,d] = time.slice(0,10).split('-').map(Number), today = now(at), days = (Date.UTC(y,m - 1,d) - Date.parse(today.slice(0,10))) / 864e5, near = ['오늘, ','내일, '][days] || ''; return `${near}${String(y) === today.slice(0,4) ? '' : `${y}년 `}${m}월 ${d}일 ${'일월화수목금토'[new Date(Date.UTC(y,m - 1,d)).getUTCDay()]}요일`; };
  const hourText = time => { const [h,m] = time.slice(11).split(':').map(Number); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`; };
  const past = (time,at) => time < now(at);
  const parts = { MOST, SPOTS, now, soon, wrong, pathOf, parse, dayText, hourText, past };
  if (typeof module === 'object') module.exports = parts; else window.Meetup = Object.freeze(parts);
})();
