'use strict';
// 기록과 쓴 돈에 넣은 사진. 글은 owner.js와 spend.js가 저장하고, 사진은 자리가 넓은 IndexedDB에 둔다. 어느 기록에 어떤 사진이 있는지는 차례표(KEY)가 정한다. 설계는 SCREENS.md 4.7-0.
(() => {
  const KEY = 'china.fieldnotes.album.v1', DB = 'china.fieldnotes.album', STORE = 'shots', EACH = 10, SIZE = 240000, MOST = 3000, DAY = 864e5;
  const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}', visitId = new RegExp(`^(?:visit|spend)-${uuid}$`), shotId = new RegExp(`^shot-${uuid}$`);
  const fail = text => { throw new Error(text); };
  const plain = o => o && typeof o === 'object' && !Array.isArray(o);
  const isPhoto = s => typeof s === 'string' && s.length <= SIZE && /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]*={0,2}$/.test(s);
  function newId() {
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    const h = Array.from(b,x => x.toString(16).padStart(2,'0')).join(''); return `shot-${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
  }
  const empty = () => ({ format:KEY, items:{} });
  // 차례표와 백업은 모양이 같고, 한 칸이 사진 번호인지 사진까지인지만 다르다.
  function check(doc,cell,idOf) {
    if (!plain(doc) || Object.keys(doc).length !== 2 || doc.format !== KEY || !plain(doc.items)) fail('기록의 사진을 읽을 수 없어요.');
    const rows = Object.entries(doc.items), ids = rows.flatMap(([,list]) => Array.isArray(list) ? list.map(idOf) : [null]);
    if (!rows.every(([v,list]) => visitId.test(v) && Array.isArray(list) && list.length > 0 && list.length <= EACH && list.every(cell)) || new Set(ids).size !== ids.length) fail('기록의 사진을 읽을 수 없어요.');
    if (ids.length > MOST) fail(`사진은 모두 ${MOST.toLocaleString('en-US')}장까지 담을 수 있어요.`);
    return doc;
  }
  const isId = s => typeof s === 'string' && shotId.test(s);
  const checkIndex = doc => check(doc,isId,s => s);
  const validate = doc => check(doc,s => plain(s) && Object.keys(s).length === 2 && isId(s.id) && isPhoto(s.data),s => s?.id);

  // storage는 차례표를, box는 사진을 둔다. 시험에서는 둘 다 바꿔 끼운다.
  function open(storage,box) {
    const cache = new Map(); // 한 번 읽은 기록의 사진. 화면을 다시 그릴 때 깜빡이지 않게 한다.
    const hold = (v,list) => { cache.delete(v); cache.set(v,list); while (cache.size > 40) cache.delete(cache.keys().next().value); return list; };
    function index() {
      let raw; try { raw = storage().getItem(KEY); } catch { fail('브라우저가 저장소 읽기를 차단했어요.'); }
      if (raw === null) return {};
      let doc; try { doc = JSON.parse(raw); } catch { fail('기록의 사진을 읽을 수 없어요.'); }
      return checkIndex(doc).items;
    }
    // 저장할 때마다 지금 차례표를 다시 읽어 그 기록의 줄만 바꾼다. 다른 창에서 담은 사진을 지우지 않는다.
    function mark(v,ids) {
      const items = { ...index() }; if (ids.length) items[v] = ids; else delete items[v];
      const raw = JSON.stringify(checkIndex({ format:KEY, items }));
      try { storage().setItem(KEY,raw); } catch { fail('저장 공간이 부족하거나 저장이 차단됐어요.'); }
      cache.delete(v);
    }
    const ids = v => { try { return index()[v] || []; } catch { return []; } };
    async function keep(rows) { try { await box.put(rows); } catch { fail('이 기기에 사진을 담을 자리가 부족해요. 사진을 줄이거나 휴대폰의 저장 공간을 비워 주세요.'); } }
    const toss = list => list.length ? box.del(list).catch(() => { /* 남은 사진은 다음에 치운다. */ }) : Promise.resolve();
    // 사진을 먼저 담고 차례표를 바꾼다. 글 저장이 실패하면 undo, 끝나면 done을 부른다. 빠진 사진은 done에서야 지운다.
    async function put(v,shots) {
      if (!visitId.test(v) || shots.length > EACH) fail(`사진은 기록 하나에 ${EACH}장까지 넣을 수 있어요.`);
      const old = index()[v] || [], rows = shots.map(s => ({ id:isId(s.id) ? s.id : newId(), data:s.data })), fresh = rows.filter(r => !old.includes(r.id));
      if (!rows.every(r => isPhoto(r.data))) fail('사진을 읽을 수 없어요. 다시 골라 주세요.');
      if (fresh.length) await keep(fresh.map(r => ({ ...r, at:Date.now() })));
      const now = rows.map(r => r.id);
      try { mark(v,now); } catch (e) { await toss(fresh.map(r => r.id)); throw e; }
      hold(v,rows);
      return { async undo() { mark(v,old); await toss(fresh.map(r => r.id)); }, done:() => toss(old.filter(id => !now.includes(id))) };
    }
    async function drop(v) { const old = ids(v); if (!old.length) return; mark(v,[]); await toss(old); }
    // 브라우저가 사진을 지웠으면 남은 것만 돌려준다.
    async function load(v) {
      if (cache.has(v)) return cache.get(v);
      const list = ids(v); if (!list.length) return [];
      const rows = (await Promise.all(list.map(id => box.get(id).catch(() => null)))).filter(r => r && isPhoto(r.data)).map(r => ({ id:r.id, data:r.data }));
      return rows.length === list.length ? hold(v,rows) : rows;
    }
    async function copy(known) {
      const items = {}; for (const v of Object.keys(index())) if (known(v)) { const rows = await load(v); if (rows.length) items[v] = rows; }
      return { format:KEY, items };
    }
    // 백업에서 가져오기. 이 기기에 사진이 있는 기록은 그대로 둔다.
    async function add(doc,known) {
      const mine = index(); let n = 0;
      for (const [v,rows] of Object.entries(validate(doc).items)) if (!Object.hasOwn(mine,v) && known(v)) { await (await put(v,rows)).done(); n += rows.length; }
      return n;
    }
    // 어느 기록에도 없는 사진을 치운다. 다른 창에서 막 담는 중일 수 있어 하루가 지난 것만 지운다.
    async function sweep() {
      const used = new Set(Object.values(index()).flat()), gone = [];
      for (const id of await box.keys()) if (!used.has(id)) { const r = await box.get(id); if (!r || !(Date.now() - r.at < DAY)) gone.push(id); }
      await toss(gone); return gone.length;
    }
    return { index, ids, put, drop, load, copy, add, sweep, peek:v => cache.get(v) || null };
  }

  function idb() {
    let ready = null;
    const connect = () => ready ||= new Promise((ok,no) => {
      const q = window.indexedDB.open(DB,1); q.onupgradeneeded = () => q.result.createObjectStore(STORE,{ keyPath:'id' }); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked'));
      q.onsuccess = () => { const db = q.result; db.onversionchange = () => { db.close(); ready = null; }; db.onclose = () => { ready = null; }; ok(db); };
    }).catch(e => { ready = null; throw e; });
    async function run(mode,work,again = true) {
      const db = await connect(); let t;
      try { t = db.transaction(STORE,mode); } catch (e) { ready = null; if (again) return run(mode,work,false); throw e; } // 휴대폰이 앱을 재우면 연결이 끊길 수 있다.
      return new Promise((ok,no) => { const q = work(t.objectStore(STORE)); t.oncomplete = () => ok(q?.result); t.onabort = t.onerror = () => no(t.error || new Error('abort')); });
    }
    return { put:rows => run('readwrite',s => { rows.forEach(r => s.put(r)); }), get:id => run('readonly',s => s.get(id)), del:list => run('readwrite',s => { list.forEach(id => s.delete(id)); }), keys:() => run('readonly',s => s.getAllKeys()) };
  }
  const parts = { KEY, EACH, SIZE, empty, validate, isPhoto, open };
  if (typeof module !== 'undefined') module.exports = parts;
  else { let usable = false; try { usable = Boolean(window.indexedDB); } catch { /* 저장을 막아 둔 브라우저에서는 사진을 한 장만 넣는다. */ } window.Album = Object.freeze({ ...parts, usable, ...open(() => window.localStorage,idb()) }); }
})();
