// node --use-system-ca tools/check-live.mjs : 푸시한 뒤 새 버전이 뜰 때까지 기다렸다가(최대 75초) dist와 비교한다.
import fs from 'node:fs';
import path from 'node:path';
const base = 'https://amap-khaki.vercel.app/', dist = path.join(import.meta.dirname, '../dist');
const get = p => fetch(base + p, { cache:'no-store', redirect:'manual', signal:AbortSignal.timeout(25000) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const name = s => s.match(/web-[0-9a-f]+/)?.[0];
const want = name(fs.readFileSync(path.join(dist, 'sw.js'), 'utf8')), end = Date.now() + 75000;
let live; while ((live = name(await (await get('sw.js')).text())) !== want && Date.now() < end) await wait(4000);
console.log(live === want ? '새 버전이 떴어요.' : '아직 새 버전이 아니에요.', live);

// 줄바꿈(CRLF)은 컴퓨터마다 달라 비교에서 뺀다. 배포 직후에는 일부 파일이 늦으므로 다른 것만 다시 본다.
const lf = b => Buffer.from(b.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
let files = fs.readdirSync(dist, { recursive:true }).filter(f => fs.statSync(path.join(dist, f)).isFile()).map(f => f.replaceAll('\\', '/'));
const total = files.length;
for (let i = 0; i < 4 && files.length; i++) {
  if (i) await wait(4000);
  const same = []; // 사진이 많아 24개씩 받는다.
  for (let k = 0; k < files.length; k += 24) same.push(...await Promise.all(files.slice(k, k + 24).map(async f => { const r = await get(f); return r.status === 200 && lf(Buffer.from(await r.arrayBuffer())).equals(lf(fs.readFileSync(path.join(dist, f)))); })));
  files = files.filter((_, i) => !same[i]);
}
console.log(`파일 ${total}개 중 ${total - files.length}개가 같아요.`, files.length ? '다른 파일: ' + files.join(', ') : '');

const hidden = ['server.cjs','accounts.cjs','membership.js','reports.cjs','catalog.cjs','body.cjs','package.json','api/index.mjs','AGENTS.md','STATUS.md','REPORTS.md','SERVICE.md','tests/data.test.cjs','tools/check-live.mjs','.git/config','.env'];
const open = (await Promise.all(hidden.map(async p => [p, (await get(p)).status]))).filter(([, s]) => s !== 404);
console.log(open.length ? '열리면 안 되는 파일: ' + open.join(' ') : '배포하지 않는 파일은 모두 막혀 있어요.');
// 별점 서버: 읽기는 되고, 운영자 자료는 잠겨 있어야 한다. 503이면 DB나 비밀번호가 아직 없다.
const state = async p => { const r = await get(p); return [r.status, await r.json().catch(() => null)]; };
const [[rate, data], [desk]] = await Promise.all([state('api/ratings?city=weihai'), state('api/desk')]);
const server = rate === 200 && Array.isArray(data?.totals) && desk === 401;
console.log(server ? '별점 서버와 DB가 답하고, 운영자 화면은 잠겨 있어요.' : `별점 서버를 확인해 주세요. 별점 ${rate}, 운영자 ${desk}`);
process.exitCode = live === want && !files.length && !open.length && server ? 0 : 1;
