// 온라인 별점과 한 줄 제보 서버(Vercel 함수). /api/ 아래의 모든 주소가 여기로 온다(vercel.json). 하는 일은 reports.cjs에 있고, 여기서는 Postgres와 요청만 이어 준다.
// 환경 변수: DATABASE_URL(Vercel이 넣어 준다), DESK_PASSWORD(운영자 비밀번호, 12자 이상). 값은 코드나 기록에 남기지 않는다.
import { Readable } from 'node:stream';
import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import catalog from '../catalog.cjs';
import reports from '../reports.cjs';

const json = (status, error) => Response.json({ error },{ status, headers:{ 'Cache-Control':'no-store' } });
let api;
function start() {
  const pool = new pg.Pool({
    connectionString:process.env.DATABASE_URL, max:4, idleTimeoutMillis:5000, connectionTimeoutMillis:9000, query_timeout:9000,
    types:{ getTypeParser:(id, format) => id === 20 ? Number : pg.types.getTypeParser(id,format) } // 큰 정수(시각, 개수)를 숫자로
  });
  pool.on('error',e => console.error('쉬던 DB 연결이 끊겼어요',e.code || ''));
  attachDatabasePool(pool); // 함수가 쉬기 전에 연결을 닫는다.
  return reports.createReports({ store:reports.postgresStore(pool), ...catalog, password:process.env.DESK_PASSWORD || '', ipOf:req => req.headers['x-real-ip'] || '' });
}
export default {
  async fetch(request) {
    if (!process.env.DATABASE_URL) return json(503,'별점과 제보를 아직 준비하고 있어요.');
    api ??= start();
    const url = new URL(request.url), headers = Object.fromEntries(request.headers);
    const req = Object.assign(request.body ? Readable.fromWeb(request.body) : Readable.from([]),{ method:request.method, url:request.url, headers });
    const out = new Headers(); let status = 200, text = ''; // 글(JSON)이나 사진(Buffer)
    const res = { setHeader:(k,v) => out.set(k,v), writeHead(n,more) { status = n; for (const [k,v] of Object.entries(more)) out.set(k,v); }, end(v) { text = v; } };
    return await api.handle(req,res,url) ? new Response(text,{ status, headers:out }) : json(404,'없는 주소예요.');
  }
};
export const close = async () => { await api?.close(); api = null; }; // 시험이 끝날 때 쓴다.
