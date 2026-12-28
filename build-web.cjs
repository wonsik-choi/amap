'use strict';
// node build-web.cjs : 인터넷 배포용 사본을 ../china-trip-web에 만든다. 계정, 후기 서버, 설계 문서는 넣지 않는다.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const out = path.resolve(__dirname, '../china-trip-web');
const files = ['index.html','tokens.css','styles.css','map.js','app.js','owner.js','reviews.js','data.js','destinations.js','icon.svg','icon-192.png','icon-512.png','manifest.webmanifest','assets/PretendardVariable.woff2','assets/Pretendard-LICENSE.txt'];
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
bytes.set('vercel.json', Buffer.from(JSON.stringify({ framework: null, buildCommand: '', installCommand: '', outputDirectory: '.', headers: [
  { source: '/(.*)', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Robots-Tag', value: 'noindex' }] },
  { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
] }, null, 2) + '\n'));
for (const [f, b] of bytes) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), b); }
console.log(`${bytes.size}개 파일을 ${out}에 만들었어요.`);
