'use strict';
// 시험용 Postgres. 인터넷 없이 이 PC의 메모리에 새로 띄운다. npm install을 하지 않은 컴퓨터에서는 null을 준다.
module.exports = async function postgres() {
  let lib; try { lib = [await import('@electric-sql/pglite'),await import('@electric-sql/pglite-socket')]; } catch { return null; }
  const db = await lib[0].PGlite.create(), server = new lib[1].PGLiteSocketServer({ db, port:0, host:'127.0.0.1', maxConnections:20 });
  let port; server.addEventListener('listening',e => { port = e.detail?.port; }); await server.start();
  return { url:`postgresql://postgres:postgres@127.0.0.1:${port}/postgres`, stop:async () => { await server.stop(); await db.close(); } };
};
