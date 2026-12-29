'use strict';
// 처음 들어온 사람인지, 어떤 안내를 이미 봤는지 기억한다. 설계는 SCREENS.md 4.0.
(() => {
  const KEY = 'china.fieldnotes.hello.v1', MINE = /^(china|shanghai|dalian|yantai|beijing|qingdao|guangzhou|weihai)\.fieldnotes\./;
  // 도시마다 먼저 눌러 볼 만한 곳 [장소 id, 부르는 이름]. 찾기의 예시 줄에 쓴다.
  const EXAMPLES = {
    dalian: [['dl-venice','동방수성'],['dl-xinghai-square','성해광장'],['dl-russian-street','러시아거리']],
    yantai: [['yt-chaoyang','조양가'],['yt-hill','연태산'],['yt-fisher','해창 어인부두']],
    shanghai: [['bund','와이탄'],['yuyuan','예원'],['wukang-road','우캉루']],
    beijing: [['bj-forbidden-city','자금성'],['bj-mutianyu','만리장성'],['bj-nanluoguxiang','남라고항']],
    qingdao: [['qd-zhanqiao','잔교'],['qd-badaguan','팔대관'],['qd-beer-museum','맥주박물관']],
    guangzhou: [['gz-canton-tower','광저우타워'],['gz-shamian','사면도'],['gz-yongqingfang','영경방']],
    weihai: [['wh-xingfumen','행복문'],['wh-liugongdao','유공도'],['wh-hanlefang','한락방']]
  };
  const STORES = { ios:'https://apps.apple.com/kr/app/id461703208', android:'https://play.google.com/store/apps/details?id=com.autonavi.minimap' };
  // 안내는 start(앱에 들어온 적이 있는지. 장소 링크로 처음 온 사람에게 앱 소개 한 줄을 보인다), examples(예시), map(고덕지도 앱), home(홈 화면), city(다른 도시로 가세요?), first(첫날 준비 알림을 닫았는지), browser(다른 앱 안에서 열림)이고 각각 한 번만 나온다.
  // 이미 쓰던 사람에게는 start를 뺀 나머지 안내를 건너뛴다.
  const HINTS = ['examples','map','home','city','browser'];
  function memory(storage) {
    let seen = [];
    const save = () => { try { storage().setItem(KEY,JSON.stringify({ seen })); } catch { /* 저장이 막혀도 이번 방문에는 기억한다. */ } };
    try {
      const s = storage(), raw = s.getItem(KEY);
      if (raw === null) { if (Array.from({ length:s.length },(_,i) => s.key(i)).some(k => MINE.test(k))) seen = [...HINTS]; save(); }
      else try { seen = JSON.parse(raw).seen.filter(v => typeof v === 'string'); } catch { seen = ['start',...HINTS]; }
    } catch { /* 저장소를 읽지 못하면 처음 온 사람으로 본다. */ }
    return { fresh:name => !seen.includes(name), see(name) { if (!seen.includes(name)) { seen.push(name); save(); } } };
  }
  // 인스타그램처럼 다른 앱 안에서 열린 화면인지 본다.
  const inside = ua => /KAKAOTALK/i.test(ua) ? 'kakao' : /Instagram|Barcelona|FBAN|FBAV|NAVER\(inapp|\bLine\//.test(ua) ? 'other' : null;
  // 평소 쓰는 브라우저로 여는 주소. 여는 방법이 없으면 null이고 주소 복사로 안내한다.
  function outside(url, app, os) {
    if (app === 'kakao') return 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
    const m = /^(https?):\/\/(.+)$/.exec(url);
    return os === 'android' && m ? `intent://${m[2]}#Intent;scheme=${m[1]};action=android.intent.action.VIEW;end` : null;
  }
  const parts = { EXAMPLES, STORES, memory, inside, outside };
  if (typeof module === 'object') module.exports = parts;
  else window.Hello = Object.freeze({ ...parts, ...memory(() => window.localStorage), app:inside(navigator.userAgent) });
})();
