'use strict';
// node build-web.cjs : 인터넷 배포용 사본을 dist에 만든다. Vercel도 이 명령을 쓴다(vercel.json). 별점과 제보 서버는 api/에서 따로 돈다. 계정, 서버 코드, 설계 문서는 넣지 않는다.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const out = path.join(__dirname, 'dist');
const files = ['index.html','try-amap.html','tokens.css','styles.css','map.js','hello.js','near.js','talk.js','urgent.js','massage.js','snap.js','spend.js','purse.js','meetup.js','receipt.js','plan.js','album.js','diary.js','food.js','reply.js','cola.js','app.js','owner.js','reviews.js','report-rules.js','reports.js','ratings.js','asks.js','menus.js','data.js','destinations.js','cities.js','hotels.js','details.js','details2.js','photos.js','terrain.js','icon.svg','icon-192.png','icon-512.png','manifest.webmanifest','assets/PretendardVariable.woff2','assets/Pretendard-LICENSE.txt',...fs.readdirSync(path.join(__dirname,'photos')).filter(f => f.endsWith('.webp')).sort().map(f => 'photos/' + f)];
const edits = {
  'index.html': [
    ['<title>', '<meta name="robots" content="noindex">\n  <title>'],
    ['  <script defer src="membership.js"></script>\n', ''],
    ['<section class="part"><h2>계정</h2>', '<section class="part" hidden><h2>계정</h2>'],
  ],
};
const bytes = new Map(files.map(f => {
  let b = fs.readFileSync(path.join(__dirname, f));
  for (const [from, to] of edits[f] || []) {
    const s = b.toString('utf8').replaceAll('\r\n', '\n');
    if (s.split(from).length !== 2) throw Error(`${f}에서 바꿀 곳을 찾지 못했어요: ${from}`);
    b = Buffer.from(s.replace(from, () => to));
  }
  return [f, b];
}));
// 내용이 바뀌면 캐시 이름도 바뀌어 휴대폰이 새 파일을 받는다.
const hash = crypto.createHash('sha256'); for (const b of bytes.values()) hash.update(b);
let sw = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');
for (const [re, to] of [[/prefix\+'\d+'/, `prefix+'web-${hash.digest('hex').slice(0, 12)}'`], [/'design-guide\.html',/, ''], [/'membership\.js',/, '']]) {
  if (!re.test(sw)) throw Error('sw.js에서 바꿀 곳을 찾지 못했어요: ' + re);
  sw = sw.replace(re, () => to);
}
bytes.set('sw.js', Buffer.from(sw));
for (const [f, b] of bytes) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), b); }
console.log(`${bytes.size}개 파일을 ${out}에 만들었어요.`);
