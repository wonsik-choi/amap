'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname,'..','owner.js'),'utf8'), spendCode = fs.readFileSync(path.join(__dirname,'..','spend.js'),'utf8'), planCode = fs.readFileSync(path.join(__dirname,'..','plan.js'),'utf8'), receiptCode = fs.readFileSync(path.join(__dirname,'..','receipt.js'),'utf8'), albumCode = fs.readFileSync(path.join(__dirname,'..','album.js'),'utf8'), purseCode = fs.readFileSync(path.join(__dirname,'..','purse.js'),'utf8');
function open(init) {
  const m = new Map(Object.entries(init || {})), localStorage = { getItem:k => m.has(k) ? m.get(k) : null, setItem:(k,v) => m.set(k,v), removeItem:k => m.delete(k) };
  const window = { localStorage, addEventListener() {}, dispatchEvent() {} };
  vm.runInNewContext(planCode,{ window },{ filename:'plan.js' });
  vm.runInNewContext(spendCode,{ window },{ filename:'spend.js' });
  vm.runInNewContext(receiptCode,{ window },{ filename:'receipt.js' });
  vm.runInNewContext(albumCode,{ window, crypto:globalThis.crypto },{ filename:'album.js' });
  vm.runInNewContext(purseCode,{ window },{ filename:'purse.js' });
  vm.runInNewContext(code,{ window, crypto:globalThis.crypto, Event:class {} },{ filename:'owner.js' });
  return { spend:window.Spend, receipt:window.Receipt, guide:window.OwnerGuide, get:k => JSON.parse(m.get(k)) };
}
const plain = v => JSON.parse(JSON.stringify(v));
const owner = { format:'china.fieldnotes.owner.v1', places:[], entries:[] }, items = { bund:{ state:'want', why:'', at:1 } };
const choices = { format:'china.fieldnotes.choices.v1', items }, again = { format:'china.fieldnotes.again.v1', items:{} }, stays = { format:'china.fieldnotes.stays.v1', items:{} };
const trip = { title:'첫날', ids:['a','b'], out:true }, trips = { format:'china.fieldnotes.trips.v1', items:{ weihai:[trip] } };
const KEY = 'weihai.fieldnotes.itineraries.v1';

const none = { format:'china.fieldnotes.spend.v1', rate:0, items:[] }, paid = { ...none, rate:200, items:[{ id:'spend-00000000-0000-4000-8000-000000000001', city:'weihai', date:'2026-12-30', fen:18600, kind:'eat', pay:'alipay', place:'wh-wego', name:'점심', memo:'' }] };

const noCards = { format:'china.fieldnotes.receipt.v1', items:[] }, card = { id:'receipt-00000000-0000-4000-8000-000000000001', city:'weihai', from:'2026-12-29', to:'2026-12-30', places:[{ id:'wh-wego', ko:'위고광장' }], best:'wh-wego', memo:'' };
test('새 백업과 예전 형식을 모두 읽는다', () => {
  const { guide } = open(), read = doc => plain(guide.parseBackup(JSON.stringify(doc)));
  assert.deepEqual(read(owner),{ owner, items:{}, more:{}, beds:{}, plans:{}, spent:none, cards:noCards, album:{ format:'china.fieldnotes.album.v1', items:{} }, purse:{ format:'china.fieldnotes.purse.v1', budgets:[], cash:[] } });
  assert.deepEqual(read({ format:'china.fieldnotes.backup.v2', owner, choices }).items,items);
  assert.deepEqual(read({ format:'china.fieldnotes.backup.v3', owner, choices, again }).items,items);
  assert.deepEqual(read({ format:'china.fieldnotes.backup.v4', owner, choices, again, stays }).plans,{});
  assert.deepEqual(read({ format:'china.fieldnotes.backup.v5', owner, choices, again, stays, trips }).plans,{ weihai:[trip] });
  assert.deepEqual(read({ format:'china.fieldnotes.backup.v5', owner, choices, again, stays, trips }).spent,none);
  assert.deepEqual(read({ format:'china.fieldnotes.backup.v6', owner, choices, again, stays, trips, spend:paid }).spent,paid);
  assert.throws(() => read({ format:'china.fieldnotes.backup.v6', owner, choices, again, stays, trips }));
  assert.throws(() => read({ format:'china.fieldnotes.backup.v6', owner, choices, again, stays, trips, spend:{ ...paid, items:[{ ...paid.items[0], fen:-1 }] } }));
  assert.throws(() => read({ format:'china.fieldnotes.backup.v5', owner, choices, again, stays, trips:{ ...trips, items:{ paris:[trip] } } }));
});
test('지도 위치를 모르는 숙소도 저장하고 백업에서 읽는다. 한쪽만 비면 받지 않는다', () => {
  const { guide } = open(), bed = { ko:'숙소', cn:'酒店', address:'', lon:null, lat:null, near:'' }, read = s => plain(guide.parseBackup(JSON.stringify({ format:'china.fieldnotes.backup.v4', owner, choices, again, stays:{ ...stays, items:{ weihai:s } } })).beds);
  assert.deepEqual(read(bed),{ weihai:bed }); assert.throws(() => read({ ...bed, lon:122 })); assert.throws(() => read({ ...bed, near:'wh-wego' }));
});
test('일정에 담은 곳은 가볼 곳에 들어가고, 이미 정한 곳은 그대로 둔다', () => {
  const skip = { state:'skip', why:'멀어요', at:1 }, { guide, get } = open({ 'china.fieldnotes.choices.v1':JSON.stringify({ ...choices, items:{ yuyuan:skip } }) });
  guide.wantAll(['bund','bund','yuyuan']); const saved = get('china.fieldnotes.choices.v1').items;
  assert.equal(saved.bund.state,'want'); assert.deepEqual(saved.yuyuan,skip); assert.equal(Object.keys(saved).length,2);
});
test('일정도 백업할 것으로 센다. 빈 일정은 세지 않는다', () => {
  assert.equal(open({ [KEY]:JSON.stringify({ trips:[{ title:'나의 첫 산책', ids:[] }], active:0 }) }).guide.backupState().pending,0);
  assert.equal(open({ [KEY]:JSON.stringify({ trips:[trip], active:0 }) }).guide.backupState().pending,1);
});
test('가져온 일정은 기존 일정 뒤에 더하고, 두 번 가져와도 늘지 않는다', () => {
  const mine = { title:'첫날', ids:['c'] }, { guide, get } = open({ [KEY]:JSON.stringify({ trips:[mine], active:0 }) });
  const add = guide.newTrips({ weihai:[mine] },{ weihai:[trip] }); guide.addTrips(add);
  assert.deepEqual(get(KEY),{ trips:[mine,{ ...trip, title:'첫날 (백업)' }], active:0 });
  assert.deepEqual(plain(guide.newTrips({ weihai:get(KEY).trips },{ weihai:[trip] })),{});
  const blank = open({ [KEY]:JSON.stringify({ trips:[{ title:'나의 첫 산책', ids:[] }], active:0 }) }); blank.guide.addTrips({ weihai:[trip] });
  assert.deepEqual(blank.get(KEY).trips,[trip]);
});
test('여행 날짜와 일정의 날짜를 백업에 담고 읽는다. 틀린 날짜는 받지 않는다', () => {
  const plan = { format:'china.fieldnotes.plan.v1', from:'2027-01-15', to:'2027-01-18' }, dated = { ...trip, day:'2027-01-15' }, doc = { format:'china.fieldnotes.backup.v7', owner, choices, again, stays, trips:{ ...trips, items:{ weihai:[dated] } }, spend:paid, plan };
  const { guide, get } = open({ 'china.fieldnotes.plan.v1':JSON.stringify(plan), [KEY]:JSON.stringify({ trips:[trip], active:0 }) }), read = d => plain(guide.parseBackup(JSON.stringify(d)));
  assert.deepEqual(read(doc).dates,plan); assert.deepEqual(read(doc).plans,{ weihai:[dated] }); assert.equal(read({ ...doc, plan:null }).dates,null); assert.equal(guide.backupState().pending,2);
  assert.throws(() => read({ ...doc, plan:{ ...plan, to:'2027-01-01' } })); assert.deepEqual(read({ ...doc, trips:{ ...trips, items:{ weihai:[{ ...trip, day:'언젠가' }] } } }).plans,{ weihai:[trip] });
  const other = open(); other.guide.addTrips({ weihai:[dated] }); assert.deepEqual(other.get(KEY).trips,[dated]);
});
test('쓴 돈도 백업할 것으로 센다', () => {
  assert.equal(open({ 'china.fieldnotes.spend.v1':JSON.stringify(paid) }).guide.backupState().pending,1); assert.equal(open({ 'china.fieldnotes.spend.v1':JSON.stringify(none) }).guide.backupState().pending,0);
});
test('여행 영수증을 백업에 담고, 영수증이 없던 형식 7도 읽는다', () => {
  const cards = { ...noCards, items:[card] }, doc = { format:'china.fieldnotes.backup.v8', owner, choices, again, stays, trips, spend:paid, plan:null, receipt:cards }, { receipt:_, ...old } = doc;
  const { guide, receipt } = open(), read = d => plain(guide.parseBackup(JSON.stringify(d)));
  assert.deepEqual(read(doc).cards,cards); assert.deepEqual(read({ ...old, format:'china.fieldnotes.backup.v7' }).cards,noCards); assert.throws(() => read(old)); assert.throws(() => read({ ...doc, receipt:{ ...cards, items:[{ ...card, best:'없는 곳' }] } }));
  assert.equal(receipt.add(cards),1); assert.equal(receipt.add(cards),0); assert.equal(guide.backupState().pending,1);
});
test('사진을 백업에 담고, 사진이 없던 형식 8도 읽는다', () => {
  const v = 'visit-00000000-0000-4000-8000-000000000001', shot = { id:'shot-00000000-0000-4000-8000-000000000001', data:'data:image/jpeg;base64,/9j/AAAA' }, album = { format:'china.fieldnotes.album.v1', items:{ [v]:[shot] } };
  const doc = { format:'china.fieldnotes.backup.v9', owner, choices, again, stays, trips, spend:paid, plan:null, receipt:noCards, album }, { album:_, ...old } = doc, { guide } = open(), read = d => plain(guide.parseBackup(JSON.stringify(d)));
  assert.deepEqual(read(doc).album,album); assert.deepEqual(read({ ...old, format:'china.fieldnotes.backup.v8' }).album.items,{}); assert.deepEqual(read(owner).album.items,{});
  assert.throws(() => read(old)); assert.throws(() => read({ ...doc, album:{ ...album, items:{ [v]:[{ ...shot, data:'data:text/html,x' }] } } }));
});
test('사진을 더 넣은 기록은 백업할 것으로 다시 세고, 예전에 백업한 기록은 그대로다', () => {
  const v = 'visit-00000000-0000-4000-8000-000000000001', entry = { id:v, placeId:'wh-wego', date:'2026-12-30', menu:'', price:'', party:'', advice:'', text:'좋았어요', photo:'' }, mine = { 'china.fieldnotes.owner.v1':JSON.stringify({ ...owner, entries:[entry] }) };
  const t = JSON.stringify(entry); let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; // 사진 자리가 생기기 전의 지문
  const saved = { 'china.fieldnotes.backup-state.v1':JSON.stringify({ at:1, seen:{ [v]:h.toString(36) } }) }, table = { 'china.fieldnotes.album.v1':JSON.stringify({ format:'china.fieldnotes.album.v1', items:{ [v]:['shot-00000000-0000-4000-8000-000000000001'] } }) };
  assert.equal(open({ ...mine, ...saved }).guide.backupState().pending,0); assert.equal(open({ ...mine, ...saved, ...table }).guide.backupState().pending,1);
});
test('예산과 현금, 지출 사진을 백업에 담고, 예산이 없던 형식 9도 읽는다', () => {
  const u = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`, purse = { format:'china.fieldnotes.purse.v1', budgets:[{ id:`budget-${u(1)}`, from:'2026-12-29', to:'2026-12-31', fen:200000 }], cash:[{ id:`cash-${u(1)}`, date:'2026-12-29', fen:50000, kind:'in' }] };
  const album = { format:'china.fieldnotes.album.v1', items:{ [paid.items[0].id]:[{ id:`shot-${u(1)}`, data:'data:image/jpeg;base64,/9j/AAAA' }] } }, doc = { format:'china.fieldnotes.backup.v10', owner, choices, again, stays, trips, spend:paid, plan:null, receipt:noCards, album, purse }, { purse:_, ...old } = doc, { guide } = open(), read = d => plain(guide.parseBackup(JSON.stringify(d)));
  assert.deepEqual(read(doc).purse,purse); assert.deepEqual(read(doc).album,album); assert.deepEqual(read({ ...old, format:'china.fieldnotes.backup.v9' }).purse.budgets,[]); assert.throws(() => read(old)); assert.throws(() => read({ ...doc, purse:{ ...purse, budgets:[{ ...purse.budgets[0], fen:0 }] } }));
  const raw = { 'china.fieldnotes.spend.v1':JSON.stringify(paid) }, t = JSON.stringify(paid.items[0]); let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; // 지출 사진이 생기기 전의 지문
  const saved = { 'china.fieldnotes.backup-state.v1':JSON.stringify({ at:1, seen:{ [paid.items[0].id]:h.toString(36) } }) }, table = { 'china.fieldnotes.album.v1':JSON.stringify({ format:album.format, items:{ [paid.items[0].id]:[`shot-${u(1)}`] } }) };
  assert.equal(open({ ...raw, ...saved }).guide.backupState().pending,0); assert.equal(open({ ...raw, ...saved, ...table }).guide.backupState().pending,1); assert.equal(open({ ...raw, ...saved, 'china.fieldnotes.purse.v1':JSON.stringify(purse) }).guide.backupState().pending,2);
});
