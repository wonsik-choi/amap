'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), A = require('../album.js');
const v = n => `visit-00000000-0000-4000-8000-${String(n).padStart(12,'0')}`, jpg = n => 'data:image/jpeg;base64,/9j/' + 'A'.repeat(n);
function shelf() {
  const m = new Map(), rows = new Map(), full = { shelf:false, table:false }, storage = { getItem:k => m.has(k) ? m.get(k) : null, setItem(k,x) { if (full.table) throw Error('quota'); m.set(k,x); } };
  const box = { async put(list) { if (full.shelf) throw Error('quota'); list.forEach(r => rows.set(r.id,r)); }, get:async id => rows.get(id), async del(ids) { ids.forEach(id => rows.delete(id)); }, keys:async () => [...rows.keys()] };
  return { m, rows, full, again:() => A.open(() => storage,box) };
}
test('사진을 차례대로 담고, 뺀 사진만 지운다', async () => {
  const s = shelf(), a = s.again(), first = await a.put(v(1),[{ data:jpg(1) },{ data:jpg(2) }]); await first.done();
  const got = await s.again().load(v(1)); assert.deepEqual(got.map(x => x.data),[jpg(1),jpg(2)]);
  const next = await a.put(v(1),[got[1],{ data:jpg(3) }]); assert.equal(s.rows.size,3); await next.done(); assert.equal(s.rows.size,2);
  assert.deepEqual((await s.again().load(v(1))).map(x => x.data),[jpg(2),jpg(3)]);
  await a.drop(v(1)); assert.equal(s.rows.size,0); assert.deepEqual(a.ids(v(1)),[]);
});
test('글을 저장하지 못하면 사진도 예전으로 돌린다', async () => {
  const s = shelf(), a = s.again(); await (await a.put(v(1),[{ data:jpg(1) }])).done(); const old = await a.load(v(1));
  await (await a.put(v(1),[{ data:jpg(5) }])).undo(); assert.deepEqual(await a.load(v(1)),old); assert.equal(s.rows.size,1);
  s.full.table = true; await assert.rejects(a.put(v(2),[{ data:jpg(1) }])); assert.equal(s.rows.size,1); s.full.table = false;
  s.full.shelf = true; await assert.rejects(a.put(v(2),[{ data:jpg(1) }]),/자리가 부족/); assert.deepEqual(a.ids(v(2)),[]);
});
test('브라우저가 사진을 지워도 남은 것을 보여 주고, 두 창이 서로 지우지 않는다', async () => {
  const s = shelf(), a = s.again(), b = s.again(); await a.put(v(1),[{ data:jpg(1) },{ data:jpg(2) }]); await b.put(v(2),[{ data:jpg(3) }]); await a.put(v(3),[{ data:jpg(4) }]);
  assert.deepEqual(Object.keys(a.index()),[v(1),v(2),v(3)]); s.rows.delete(a.ids(v(1))[0]); assert.deepEqual((await b.load(v(1))).map(x => x.data),[jpg(2)]);
});
test('틀린 사진과 너무 많은 사진은 받지 않는다', async () => {
  const s = shelf(), a = s.again();
  for (const data of ['data:image/png;base64,AAAA','javascript:alert(1)','data:image/jpeg;base64,/9j/"onerror=',jpg(A.SIZE)]) await assert.rejects(a.put(v(1),[{ data }]));
  await assert.rejects(a.put(v(1),Array.from({ length:A.EACH + 1 },() => ({ data:jpg(1) })))); assert.equal(s.rows.size,0);
  s.m.set(A.KEY,'{"format":"other"}'); assert.throws(() => a.index()); assert.deepEqual(a.ids(v(1)),[]); await assert.rejects(a.put(v(1),[{ data:jpg(1) }])); assert.equal(s.m.get(A.KEY),'{"format":"other"}');
});
test('백업에 담고 다른 기기에서 되살린다. 이미 사진이 있는 기록은 그대로 둔다', async () => {
  const s = shelf(), a = s.again(); await a.put(v(1),[{ data:jpg(1) }]); await a.put(v(2),[{ data:jpg(2) },{ data:jpg(3) }]);
  const doc = JSON.parse(JSON.stringify(await a.copy(() => true))); assert.deepEqual(Object.keys((await a.copy(x => x === v(2))).items),[v(2)]);
  const t = shelf(), b = t.again(); await b.put(v(1),[{ data:jpg(9) }]); assert.equal(await b.add(doc,x => x !== v(3)),2); assert.equal(await b.add(doc,() => true),0);
  assert.equal((await b.load(v(1)))[0].data,jpg(9)); assert.equal((await b.load(v(2))).length,2);
  assert.throws(() => A.validate({ ...doc, items:{ [v(1)]:[{ id:'x', data:jpg(1) }] } })); assert.throws(() => A.validate({ ...doc, items:{ [v(1)]:[] } })); assert.deepEqual(A.validate(A.empty()).items,{});
});
test('기록이 없는 사진은 하루가 지나야 치운다', async () => {
  const s = shelf(), a = s.again(); await a.put(v(1),[{ data:jpg(1) }]);
  s.rows.set('old',{ id:'old', data:jpg(1), at:Date.now() - 2 * 864e5 }); s.rows.set('new',{ id:'new', data:jpg(1), at:Date.now() });
  assert.equal(await a.sweep(),1); assert.equal(s.rows.size,2); assert.ok(s.rows.has('new'));
});
