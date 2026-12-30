'use strict';
// JSON 요청 본문을 8KB까지만 읽는다. 메뉴 사진만 더 크게 받는다(max). 계정과 제보 서버가 함께 쓴다.
const fail = status => { throw Object.assign(new Error(), { status }); };
const check = (value, status = 400) => { if (!value) fail(status); };
async function body(req, optional = false, max = 8192) {
  if (optional && !req.headers['transfer-encoding'] && !Number(req.headers['content-length'])) return {};
  check(req.headers['content-type']?.split(';')[0].trim().toLowerCase() === 'application/json', 415);
  check(!(Number(req.headers['content-length']) > max), 413);
  let size = 0; const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length; check(size <= max, 413); chunks.push(chunk);
  }
  let data;
  try { data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); } catch { fail(400); }
  check(data && typeof data === 'object' && !Array.isArray(data));
  return data;
}
module.exports = body;
