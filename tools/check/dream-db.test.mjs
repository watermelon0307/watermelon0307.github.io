// 夢境的存檔搬進資料庫（dl_lines、dl_msgs；HANDOVER 7ax）：node tools/check/dream-db.test.mjs
// 跑 index.app.js 裡真的 ywDreamStore（從原始碼切出來，放進 node:sqlite 的資料庫）＋真的 os/dream-store.js＋真的 /api/export、/api/dream/* 路由，
// 和 yw-cloud-save.js 真的 lsExport／lsApply（同 tools/cloud-save-test/cloud-save.test.mjs 的切法）。
// 斷言：搬移前後條數、句數、內容一樣，localStorage 原檔一個字都沒動；搬不成功＝資料庫什麼都沒留下、照舊用 localStorage、照實說原因；
// 之後的寫入只改資料庫；封存／拿回同一個交易；刪掉的不會從舊的那份加回來；別台的新夢只「加進來」；
// /api/export 帶 dl_*，匯出再匯入（另一個身分）一模一樣；兩個身分互相看不到；使用者確認後才移除 localStorage 原檔（先核對）；
// 回滾：資料庫 → localStorage 內容完整、原本那裡不一樣的先另存，才 DROP；回滾寫不進去時什麼都不動；雲端存檔搬了就不上傳夢的 localStorage、也不刪這台的。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import vm from 'node:vm';

const app = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
const STORE = readFileSync(new URL('../../os/dream-store.js', import.meta.url), 'utf8');
const CLOUD = readFileSync(new URL('../../yw-cloud-save.js', import.meta.url), 'utf8');
const VAULT = readFileSync(new URL('../../os/mcp-vault.js', import.meta.url), 'utf8');
function section(src, start, stop) {
  const i = src.indexOf(start), j = src.indexOf(stop, i + start.length);
  assert.ok(i >= 0 && j > i, '找不到 ' + start);
  return src.slice(i, j);
}

let passed = 0;
const ok = (cond, name, extra) => { assert.ok(cond, name + (extra !== undefined ? '：' + JSON.stringify(extra).slice(0, 400) : '')); passed++; console.log('  ✓ ' + name); };
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
// 內容一樣（物件欄位順序不算）
function same(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => k in b && same(a[k], b[k]));
}

// ---------- 假的 localStorage（可以指定哪個鍵寫不進去） ----------
function mkLS(init) {
  const m = new Map(Object.entries(init || {}));
  return {
    m, failKey: null, reads: 0,
    get length() { return m.size; },
    key(i) { return [...m.keys()][i] ?? null; },
    getItem(k) { this.reads++; return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { if (this.failKey && this.failKey(k)) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } m.set(k, String(v)); },
    removeItem(k) { m.delete(k); }
  };
}
// ---------- 一個身分的資料庫（node:sqlite）＋ index.app.js 的 ywDreamStore ----------
const EXPORT_TABLES = ['characters', 'relations', 'conversations', 'messages', 'turns', 'memories', 'rules', 'unresolved', 'plans', 'posts', 'comments', 'journal', 'stickers', 'period_logs', 'trackers', 'wallet_tx', 'collection', 'relationship', 'char_state', 'inner_state', 'footprints', 'user_facts', 'lore', 'stickers_ai', 'ai_photos', 'letters', 'quotes', 'npc_state', 'sticker_cats'];
// 只執行資料庫與存取器。後方的分享路由和應用載入器屬於瀏覽器模組。
const BLOCK = section(app, '// ---------- 夢境的存檔搬進資料庫：dl_lines、dl_msgs', '\nasync function ywDreamSharing(');
const ROUTES = section(app, '  // 夢境的存檔（dl_lines、dl_msgs，見 ywDreamStore）', '  i.put("/api/world-studio"');
const EXPORT = section(app, 'i.get("/api/export", (c) => {', '}), i.get("/api/events"') + '})';
function mkDB() {
  const sql = new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT);' + EXPORT_TABLES.map((t) => `CREATE TABLE ${t}(id TEXT);`).join(''));
  let depth = 0;
  const db = {
    sql, failRun: null,
    get: (q, ...a) => sql.prepare(q).get(...a),
    all: (q, ...a) => sql.prepare(q).all(...a),
    run(q, ...a) { if (db.failRun && db.failRun(q)) throw new Error('模擬寫入失敗'); return sql.prepare(q).run(...a); },
    tx(fn) {
      const sp = depth ? 'sp' + depth : '';
      sql.exec(sp ? 'SAVEPOINT ' + sp : 'BEGIN'); depth++;
      try { const r = fn(); sql.exec(sp ? 'RELEASE ' + sp : 'COMMIT'); return r; }
      catch (e) { sql.exec(sp ? `ROLLBACK TO ${sp}; RELEASE ${sp}` : 'ROLLBACK'); throw e; }
      finally { depth--; }
    },
    getSetting(k, d) { const r = sql.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; },
    setSetting(k, v) { sql.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v)); }
  };
  return db;
}
function identity(lsInit) {
  const ls = mkLS(lsInit), db = mkDB(), A = { db };
  const ctx = { JSON, Math, Date, Object, Array, String, Number, Set, Map, WeakMap, Error, Promise };
  ctx.globalThis = ctx; ctx.localStorage = ls;
  vm.createContext(ctx);
  vm.runInContext(BLOCK + '\nglobalThis.__S = ywDreamDB; globalThis.__store = ywDreamStore;', ctx);
  // 路由：只收 i.get／i.post 登記的處理函式
  const routes = {};
  const i = { get: (p, h) => (routes['GET ' + p] = h), post: (p, h) => (routes['POST ' + p] = h) };
  ctx.i = i; ctx.A = A; ctx.ot = () => ({ name: '你' });
  vm.runInContext('[' + ROUTES + ']; ' + EXPORT, ctx);
  const call = async (key, body) => {
    let out = { status: 200, body: null, headers: {} };
    const c = { req: { json: async () => (body === undefined ? null : body) }, json: (o, s) => { out.body = plain(o); out.status = s || 200; return out; }, header: (k, v) => { out.headers[k] = v; } };
    await routes[key](c);
    return out;
  };
  const S = ctx.__S(A);
  // 這個身分的夢境畫面用的 YWDream（真的 os/dream-store.js；window.YWDreamDB＝外殼掛上去的那一個）
  const dream = (withDb = true) => { const window = { localStorage: ls }; if (withDb) window.YWDreamDB = S; vm.runInNewContext(STORE, { window, Date, JSON, Math, Promise, Error }); return window.YWDream; };
  return { ls, db, A, S, ctx, call, routes, dream, fresh: (opt) => ctx.__store(A, { ls: () => ls, ...(opt || {}) }) };
}
const cnt = (db, q) => Number(db.get(q).n);

// ---------- 測試資料：41 個夢（一個 401 句）、3 個封存（一個跟「我的夢」同 id）、隱約記得、讀不懂的舊項目 ----------
const msg = (d, i) => ({ id: d + '_m' + i, r: i % 2 ? 'a' : 'u', t: '第 ' + i + ' 句', at: 1700000000000 + i, ...(i === 3 ? { alt: '舊版本', alts: ['更舊'] } : {}), ...(i === 5 ? { demo: true } : {}) });
const dreamOf = (i, cid, n, extra) => ({ id: 'd' + i, cid, cname: cid === 'c1' ? '阿默' : '林見', at: 1700000000000 + i * 1000, upd: 1700000000000 + i * 1000, len: 'daily', wall: 'abyss', hue: '170,160,240',
  world: { tpl: i % 2 ? 'campus' : 'modern', name: '世界 ' + i, desc: '描述', me: '我', ta: 'TA', open: '開場', style: 'soft' }, msgs: Array.from({ length: n }, (_, k) => msg('d' + i, k)),
  ...(i === 2 ? { saga: { text: '經歷', upto: 4, at: 1, by: 'ai' }, rel: { text: '關係', upto: 4, at: 1, by: 'user' }, persona: { ver: 'chat', mix: 'none' }, unknownField: { keep: [1, 2] } } : {}),
  ...(i === 3 ? { from: { id: 'd2', n: 2 }, seen: 1700000009999 } : {}), ...(extra || {}) });
const MAIN = { v: 1, dreams: Array.from({ length: 41 }, (_, i) => dreamOf(i, i % 3 ? 'c1' : 'c2', i === 7 ? 401 : (i % 5) + 1)).concat([{ id: '', bad: true }]),
  other: [{ weird: 1 }], mem: { c1: [{ id: 'd1', at: Date.now() - 3600000, name: '世界 1', me: '我', ta: 'TA', gist: '海邊', turns: 0 }] } };
const ARCH = { v: 1, dreams: [dreamOf(90, 'c1', 3, { arc: 1700000500000 }), dreamOf(91, 'c2', 2, { arc: 1700000600000 }), dreamOf(5, 'c1', 4, { arc: 1700000700000, world: { tpl: 'ancient', name: '同 id 的封存', desc: '', me: '', ta: '', open: '', style: '' } })] };
const RAW = JSON.stringify(MAIN), RAWA = JSON.stringify(ARCH);
{
  const P=identity({'warmth.dream.v1':RAW,'warmth.dream.archive.v1':RAWA});
  ok(P.S.where()==='db' && same(P.S.binding('d2'),{cid:'c1',kind:'modern'}),'搬入後世界書由目前資料庫核對世界線');
  ok(!P.S.binding('d91') && !P.S.binding('absent'),'封存與不存在的世界線不能拿取詞條');
  P.db.run("UPDATE dl_lines SET arc=1 WHERE id='d2'");
  ok(!P.S.binding('d2'),'資料庫已封存，原本留在舊存檔的資料不能再授權');
}
const validMsgs = MAIN.dreams.filter((d) => d.id).reduce((n, d) => n + d.msgs.length, 0) + ARCH.dreams.reduce((n, d) => n + d.msgs.length, 0);

console.log('\n0. 只看（peek，雲端存檔用）不會搬、不會動資料庫');
{
  const Pk = identity({ 'warmth.dream.v1': RAW });
  ok(same(Pk.S.binding('d1'),{cid:'c1',kind:'campus'}) && !Pk.S.binding('d90'), '舊存檔只讀現有世界線的角色與世界');
  ok(Pk.S.peek() === 'ls' && !Pk.db.get("SELECT name FROM sqlite_master WHERE name = 'dl_lines'") && !Pk.db.get('SELECT key FROM settings'), 'peek()：說還在 localStorage，資料庫一列都沒寫');
}

console.log('\n1. 第一次用到：搬進資料庫，條數、句數、內容一樣，localStorage 原檔沒動');
const P = identity({ 'warmth.dream.v1': RAW, 'warmth.dream.archive.v1': RAWA, 'warmth.theme': 'x' });
{
  ok(P.S.where() === 'db', '搬好了：改讀資料庫', P.S.info());
  ok(cnt(P.db, 'SELECT COUNT(*) AS n FROM dl_lines WHERE arc IS NULL') === 41, '「我的夢」41 條（讀不懂的那一項不算一條）');
  ok(cnt(P.db, 'SELECT COUNT(*) AS n FROM dl_lines WHERE arc IS NOT NULL') === 3, '封存 3 條');
  ok(cnt(P.db, 'SELECT COUNT(*) AS n FROM dl_msgs') === validMsgs, '句數一樣（' + validMsgs + ' 句，含 401 句的那一條）');
  ok(cnt(P.db, "SELECT COUNT(*) AS n FROM dl_msgs WHERE line_id = 'd7'") === 401, '401 句的那一條一句不少');
  const st = P.S.info();
  ok(st.moved.lines === 41 && st.moved.arch === 3 && st.moved.msgs === validMsgs && st.local.lines === 41 && st.local.arch === 3 && st.local.msgs === validMsgs, '搬移紀錄的條數跟 localStorage 那份一樣', st);
  ok(P.ls.m.get('warmth.dream.v1') === RAW && P.ls.m.get('warmth.dream.archive.v1') === RAWA, 'localStorage 的原檔一個字都沒動');
  const back = JSON.parse(P.S.storage.getItem('warmth.dream.v1'));
  ok(same(back.dreams.slice(0, 41), MAIN.dreams.slice(0, 41)) && same(back.dreams[41], MAIN.dreams[41]) && same(back.mem, MAIN.mem) && same(back.other, MAIN.other), '從資料庫讀回來跟原本的一模一樣（含 alt、alts、demo、saga、rel、persona、不認得的欄位、隱約記得、讀不懂的項目）');
  const backA = JSON.parse(P.S.storage.getItem('warmth.dream.archive.v1'));
  ok(backA.dreams.length === 3 && backA.dreams[2].id === 'd5~arc' && backA.dreams[2].world.name === '同 id 的封存' && same(backA.dreams[0], ARCH.dreams[0]), '封存的也一樣；跟「我的夢」同 id 的那條換成新 id、兩份都留');
  ok(back.dreams.slice(0, 41).map((d) => d.id).join() === MAIN.dreams.slice(0, 41).map((d) => d.id).join(), 'id 不變（世界書的綁定用它）、順序不變');
  ok(P.S.storage.getItem('warmth.theme') === 'x', '其他鍵照舊在 localStorage');
}

console.log('\n2. 夢境（真的 os/dream-store.js）讀寫資料庫，localStorage 原檔還是沒動');
{
  const D = P.dream();
  ok(D.where() === 'db' && D.load().dreams.length === 41 && D.loadArchive().dreams.length === 3, 'YWDream.load()／loadArchive() 讀資料庫');
  const L = D.lines('c1');
  const L2 = D.lines('c2');
  ok(L.count === 27 && L2.count === 14 && L2.lines.find((l) => l.id === 'd3').from.id === 'd2', 'YWDream.lines：照角色整理，分支記著從哪一條分出來', { count: L.count, c2: L2.count });
  const db = D.load(); const d = db.dreams.find((x) => x.id === 'd2'); d.msgs.push({ id: 'new1', r: 'u', t: '新的一句', at: Date.now() }); d.upd = Date.now();
  const r = D.save(db);
  ok(r.ok && D.load().dreams.find((x) => x.id === 'd2').msgs.slice(-1)[0].t === '新的一句', '說一句：存進資料庫');
  ok(cnt(P.db, "SELECT COUNT(*) AS n FROM dl_msgs WHERE line_id = 'd2'") === 4, '只多了那一句');
  ok(P.ls.m.get('warmth.dream.v1') === RAW, '存檔之後 localStorage 原檔照樣沒動');
  const m = D.setMemo('d4', { saga: { text: '新的經歷', upto: 1, by: 'user' } });
  ok(m.ok && D.memoOf(D.load().dreams.find((x) => x.id === 'd4')).saga.text === '新的經歷', 'setMemo 照常');
  ok(D.note('c1').indexOf('海邊') >= 0 && D.load().mem.c1[0].turns === 1, '主線聊天的「隱約記得」照常，記在資料庫那份');
  const a = D.archive(['d9']);
  ok(a.ok && a.moved === 1 && cnt(P.db, "SELECT COUNT(*) AS n FROM dl_lines WHERE id = 'd9' AND arc IS NOT NULL") === 1 && !D.load().dreams.some((x) => x.id === 'd9'), '封存：同一列改成封存（兩邊同一個交易）');
  const rs = D.restore(['d9']);
  ok(rs.ok && rs.moved === 1 && D.load().dreams.some((x) => x.id === 'd9') && cnt(P.db, "SELECT COUNT(*) AS n FROM dl_lines WHERE id = 'd9' AND arc IS NULL") === 1, '拿回來');
  ok(cnt(P.db, "SELECT COUNT(*) AS n FROM dl_msgs WHERE line_id = 'd9'") === 5, '封存來回句子一句不少');
  const all = D.load(); all.dreams = all.dreams.filter((x) => x.id !== 'd11'); const del = D.save(all);
  ok(del.ok && !D.load().dreams.some((x) => x.id === 'd11') && P.db.getSetting('dl:gone', []).includes('d11'), '刪掉一條：資料庫沒有了，記進 dl:gone');
  const D2 = P.dream();
  ok(D2.load().dreams.length === 40 && D2.load().dreams.find((x) => x.id === 'd2').msgs.length === 4, '另一個畫面（iframe）的 YWDream 讀到同一份');
  ok(P.ls.m.get('warmth.dream.v1') === RAW && P.ls.m.get('warmth.dream.archive.v1') === RAWA, '這些都做完，localStorage 原檔還是一個字都沒動');
}

console.log('\n3. /api/export 帶 dl_*；匯出再匯入另一個身分，一模一樣；兩個身分互相看不到');
let EXP;
{
  const r = await P.call('GET /api/export');
  EXP = r.body;
  ok(Array.isArray(EXP.dl_lines) && Array.isArray(EXP.dl_msgs), '/api/export 有 dl_lines、dl_msgs');
  ok(EXP.dl_lines.length === 43 && EXP.dl_msgs.length === cnt(P.db, 'SELECT COUNT(*) AS n FROM dl_msgs'), '筆數跟資料庫一樣', { lines: EXP.dl_lines.length, msgs: EXP.dl_msgs.length });
  const Q = identity({});   // 另一個身分：自己的資料庫、自己的 localStorage
  ok(Q.S.where() === 'db' && Q.dream().load().dreams.length === 0, '另一個身分：看不到第一個身分的任何一條夢');
  ok(!Q.ls.m.has('warmth.dream.v1') && P.dream().load().dreams.length === 40, '兩邊各自的');
  const im = await Q.call('POST /api/dream/import', JSON.parse(JSON.stringify(EXP)));
  ok(im.status === 200 && im.body.added === 43 && im.body.skipped === 0, '匯入 /api/export 的檔案：43 條都加進來', im.body);
  ok(Q.S.storage.getItem('warmth.dream.v1') !== null && same(JSON.parse(Q.S.storage.getItem('warmth.dream.v1')).dreams, JSON.parse(P.S.storage.getItem('warmth.dream.v1')).dreams.filter((d) => d.id)), '匯出再匯入：「我的夢」每一條、每一句都一樣');
  ok(same(JSON.parse(Q.S.storage.getItem('warmth.dream.archive.v1')).dreams, JSON.parse(P.S.storage.getItem('warmth.dream.archive.v1')).dreams), '封存的也一樣');
  const again = await Q.call('POST /api/dream/import', JSON.parse(JSON.stringify(EXP)));
  ok(again.body.added === 0 && again.body.skipped === 43, '同一個檔案再匯入一次：已經有的不動、不重複');
  const R = identity({});
  const ex2 = R.dream().importData(JSON.parse(JSON.stringify(P.dream().exportData())));
  ok(ex2.ok && ex2.added === 43 && R.dream().load().dreams.length === 40, '夢境的「匯出 JSON」也能匯入', ex2);
  const bad = await R.call('POST /api/dream/import', { hello: 1 });
  ok(bad.status === 400 && bad.body.error === 'format', '看不懂的檔案：400，什麼都沒改');
}

console.log('\n4. 搬不成功：資料庫什麼都沒留下、照舊用 localStorage、照實說原因');
{
  const F = identity({ 'warmth.dream.v1': RAW });
  let n = 0; F.db.failRun = (q) => /INTO dl_msgs/.test(q) && ++n === 30;
  ok(F.S.where() === 'ls', '寫到一半失敗：照舊用 localStorage');
  const info = F.S.info();
  ok(/搬到資料庫沒有成功/.test(info.err) && /模擬寫入失敗/.test(info.err), '原因照實記下來', info.err);
  ok(!F.db.get("SELECT name FROM sqlite_master WHERE name = 'dl_lines'") && F.db.getSetting('dl:moved', null) === null, '交易整個退回：沒有半套的表、沒有搬移紀錄');
  ok(F.ls.m.get('warmth.dream.v1') === RAW, 'localStorage 沒動');
  const D = F.dream();
  ok(D.where() === 'ls' && D.load().dreams.length === 41, '夢境照舊讀 localStorage 的 41 條');
  const db = D.load(); db.dreams[0].msgs.push({ id: 'x', r: 'u', t: '搬不成功時說的', at: 1 }); ok(D.save(db).ok && /搬不成功時說的/.test(F.ls.m.get('warmth.dream.v1')), '照舊存進 localStorage');
  F.db.failRun = null;
  ok(D.move() === 'db' && F.dream().load().dreams.some((d) => d.msgs.some((m) => m.t === '搬不成功時說的')), '按「再試一次」：搬好了，剛剛那句也在');
  const B = identity({ 'warmth.dream.v1': '{"v":1,"dreams":[{"id":"a"' });
  ok(B.S.where() === 'ls' && /讀不懂/.test(B.S.info().err) && B.dream().where() === 'ls', 'JSON 壞掉的存檔不搬，照實說（照舊由 localStorage 的備份規則處理）');
  const N = identity({ 'warmth.dream.v1': JSON.stringify({ v: 2, dreams: [] }) });
  ok(N.S.where() === 'ls' && /新版/.test(N.S.info().err), '新版 App 寫的存檔不搬');
}

console.log('\n5. 已經搬過：別台裝置／舊版寫進 localStorage 的新夢只「加進來」，刪掉的不加回來');
{
  const extra = dreamOf(77, 'c1', 6);
  const raw = JSON.parse(RAW); raw.dreams.push(extra);
  P.ls.m.set('warmth.dream.v1', JSON.stringify(raw));
  const S2 = P.fresh();   // 下次打開（新的頁面）
  ok(S2.where() === 'db', '還是資料庫');
  const live = JSON.parse(S2.storage.getItem('warmth.dream.v1')).dreams;
  ok(live.some((d) => d.id === 'd77') && !live.some((d) => d.id === 'd11'), '新的 d77 加進來了；你刪掉的 d11 沒有被舊的那份加回來');
  ok(live.find((d) => d.id === 'd2').msgs.length === 4, '已經有的那條不被舊的那份蓋掉（還是 4 句）');
  ok(S2.info().moved.added === 1, '搬移紀錄寫著加了 1 條');
}

console.log('\n6. 使用者確認後才移除 localStorage 原檔（先核對）');
{
  const D = P.dream();
  const raw = JSON.parse(P.ls.m.get('warmth.dream.v1')); raw.dreams.push(dreamOf(78, 'c2', 2));
  P.ls.m.set('warmth.dream.v1', JSON.stringify(raw));   // 打開之後才出現、資料庫還沒有的一條
  const r = D.dropLocal();
  ok(!r.ok && r.error === 'missing' && r.missing === 1 && P.ls.m.has('warmth.dream.v1'), '舊的那份裡有資料庫沒有的：不移除，照實說幾條', r);
  raw.dreams.pop(); P.ls.m.set('warmth.dream.v1', JSON.stringify(raw));
  const keep = P.ls.m.get('warmth.dream.v1');
  ok(D.info().local && D.info().local.lines === 42, 'info() 說舊的那份還在（幾條）');
  const r2 = D.dropLocal();
  ok(r2.ok && !P.ls.m.has('warmth.dream.v1') && !P.ls.m.has('warmth.dream.archive.v1'), '核對過：移除 localStorage 裡搬家前的那一份');
  ok(D.load().dreams.length === 41 && D.loadArchive().dreams.length === 3 && D.info().local === null && D.info().moved.dropped > 0, '資料庫那份完整，畫面不再提舊的那份');
  P.ls.m.set('warmth.dream.v1.keep', keep);
}

console.log('\n7. 回滾：資料庫 → localStorage（內容完整），原本那裡不一樣的先另存，才 DROP');
{
  const before = { live: P.S.storage.getItem('warmth.dream.v1'), arch: P.S.storage.getItem('warmth.dream.archive.v1') };
  const nLines = cnt(P.db, 'SELECT COUNT(*) AS n FROM dl_lines'), nMsgs = cnt(P.db, 'SELECT COUNT(*) AS n FROM dl_msgs');
  P.ls.m.set('warmth.dream.v1', P.ls.m.get('warmth.dream.v1.keep'));   // 模擬：搬家前的那一份還留著（跟資料庫的不一樣）
  const old = P.ls.m.get('warmth.dream.v1');
  P.ls.failKey = (k) => k === 'warmth.dream.archive.v1';
  const f = P.dream().rollback();
  ok(!f.ok && f.error === 'quota' && P.ls.m.get('warmth.dream.v1') === old && !P.ls.m.has('warmth.dream.rollback.v1'), '回滾寫不進 localStorage：還原成原本的，什麼都沒動', f);
  ok(P.db.get("SELECT name FROM sqlite_master WHERE name = 'dl_lines'") && cnt(P.db, 'SELECT COUNT(*) AS n FROM dl_msgs') === nMsgs, '資料庫的表和每一句都還在');
  P.ls.failKey = null;
  const bad = await P.call('POST /api/dream/rollback', {});
  ok(bad.status === 400 && P.db.get("SELECT name FROM sqlite_master WHERE name = 'dl_lines'"), '路由沒帶確認字：400，不動');
  const r = await P.call('POST /api/dream/rollback', { confirm: '搬回' });
  ok(r.status === 200 && r.body.ok && r.body.lines + r.body.arch === nLines && r.body.msgs === nMsgs, '回滾成功（條數、句數照實回）', r.body);
  ok(P.ls.m.get('warmth.dream.v1') === before.live && P.ls.m.get('warmth.dream.archive.v1') === before.arch, '回滾後 localStorage 的內容跟資料庫那份一字不差');
  const L = JSON.parse(P.ls.m.get('warmth.dream.v1'));
  ok(L.dreams.length === 41 && L.other.some((x) => x.bad) && L.dreams.reduce((n, d) => n + (d.msgs ? d.msgs.length : 0), 0) + JSON.parse(P.ls.m.get('warmth.dream.archive.v1')).dreams.reduce((n, d) => n + d.msgs.length, 0) === nMsgs && same(L.mem.c1[0].gist, '海邊'), '每一條、每一句、隱約記得、讀不懂的舊項目都在');
  const bak = JSON.parse(P.ls.m.get('warmth.dream.rollback.v1'));
  ok(bak.list.length === 1 && bak.list[0].main === old, '原本 localStorage 那份（不一樣的）另存在 warmth.dream.rollback.v1，沒被蓋掉');
  ok(!P.db.get("SELECT name FROM sqlite_master WHERE name IN ('dl_lines','dl_msgs')") && !P.db.get("SELECT key FROM settings WHERE key LIKE 'dl:%'"), 'DROP 了兩張表、刪了 dl:% 設定');
  ok(P.ls.m.get('warmth.dream.stay.v1') === '1', '記下「搬回來了」：新程式不會馬上又搬過去');
  const S3 = P.fresh();
  ok(S3.where() === 'ls' && !P.db.get("SELECT name FROM sqlite_master WHERE name = 'dl_lines'"), '下次打開：照舊用 localStorage');
  const D = P.dream();
  ok(D.where() === 'ls' && D.load().dreams.length === 41 && D.load().dreams.find((d) => d.id === 'd2').msgs.length === 4, '夢境讀 localStorage：回滾前的最新內容都在');
  ok(S3.move() === 'db' && !P.ls.m.has('warmth.dream.stay.v1') && P.dream().load().dreams.length === 41, '再按「搬到資料庫」：又搬回去了，標記拿掉');
}

console.log('\n8. 新使用者：沒有舊存檔，直接存資料庫；localStorage 一個夢都不寫');
{
  const Z = identity({});
  const D = Z.dream();
  ok(D.where() === 'db', '直接用資料庫');
  const db = D.load(); db.dreams.unshift(dreamOf(1, 'c1', 2)); ok(D.save(db).ok, '做一個新夢');
  ok(!Z.ls.m.has('warmth.dream.v1') && cnt(Z.db, 'SELECT COUNT(*) AS n FROM dl_msgs') === 2, '存在資料庫，localStorage 沒有');
  ok(D.info().local === null, '沒有搬家前的那一份要移除');
  const nod = identity({ 'warmth.dream.v1': RAW }).dream(false);
  ok(nod.where() === 'ls' && nod.load().dreams.length === 41, '沒有外殼（獨立打開、測試）：照舊 localStorage');
}

console.log('\n9. 雲端存檔：搬了就不上傳夢的 localStorage、不被雲端的蓋掉；還沒搬的照舊；雲端沒有夢的鍵時不刪這台的');
{
  const cut = (re, name) => { const m = CLOUD.match(re); assert.ok(m, '找不到 ' + name); return m[0]; };
  const inspect = VAULT.match(/^ {2}function inspectUrl\(raw\) \{[\s\S]*?^ {2}\}$/m)?.[0];
  const parts = [inspect, 'W.WMCPVault = {inspectUrl};', cut(/^ {2}const EXCL = .*$/m, 'EXCL'), cut(/^ {2}const SHARED_FALLBACK = .*$/m, 'SHARED_FALLBACK'),
    (CLOUD.match(/^ {2}const SECRET = \{[\s\S]*?^ {2}\};$/m) || ['const SECRET = {};'])[0], cut(/^ {2}function isShared\(k\)[\s\S]*?^ {2}function lsApply\(o\) \{[\s\S]*?^ {2}\}$/m, 'isShared … lsApply')];
  const cloud = (init, where) => {
    const store = new Map(Object.entries(init));
    const localStorage = { get length() { return store.size; }, key(i) { return [...store.keys()][i] ?? null; }, getItem(k) { return store.has(k) ? store.get(k) : null; }, setItem(k, v) { store.set(k, String(v)); }, removeItem(k) { store.delete(k); } };
    const ctx = vm.createContext({ localStorage, W: where ? { YWDreamDB: { peek: () => where, where: () => { throw new Error('雲端存檔不能觸發搬移'); } } } : {}, JSON, Object, Map, Array, String, URL, URLSearchParams });
    vm.runInContext(parts.join('\n') + `
      function mkErr(code) { return Object.assign(new Error(code), {code}); }
      function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
      function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
      function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
      this.api = { lsExport, lsApply };`, ctx);
    return { store, ...ctx.api };
  };
  const mine = { 'warmth.dream.v1': RAW, 'warmth.dream.archive.v1': RAWA, 'warmth.theme': 'a' };
  const inDb = cloud(mine, 'db'), up = inDb.lsExport();
  ok(!('warmth.dream.v1' in up) && !('warmth.dream.archive.v1' in up) && up['warmth.theme'] === 'a', '搬進資料庫了：夢的 localStorage 不上傳（夢跟著資料庫走），其他照常');
  const notYet = cloud(mine, 'ls').lsExport();
  ok(notYet['warmth.dream.v1'] === RAW && notYet['warmth.dream.archive.v1'] === RAWA, '還沒搬（或搬移失敗）：照舊上傳，不會丟');
  const legacy = cloud(mine, null).lsExport();
  ok(legacy['warmth.dream.v1'] === RAW, '舊外殼（沒有 YWDreamDB）：照舊上傳');
  inDb.lsApply({ 'warmth.dream.v1': '{"v":1,"dreams":[]}', 'warmth.theme': 'b' });
  ok(inDb.store.get('warmth.dream.v1') === RAW && inDb.store.get('warmth.theme') === 'b', '搬進資料庫了：取回時不被雲端那份（空的）蓋掉，其他照常');
  const ls2 = cloud(mine, 'ls');
  ls2.lsApply({ 'warmth.theme': 'c' });
  ok(ls2.store.get('warmth.dream.v1') === RAW && ls2.store.get('warmth.dream.archive.v1') === RAWA, '還沒搬：雲端那份沒有夢的鍵（別台已經搬進資料庫）時，不刪這台的');
  ls2.lsApply({ 'warmth.dream.v1': '{"v":1,"dreams":[],"mem":{}}' });
  ok(ls2.store.get('warmth.dream.v1') === '{"v":1,"dreams":[],"mem":{}}', '還沒搬：雲端有夢的鍵就照舊取回（跟以前一樣）');
}

console.log('\n10. 原始碼：/api/export 帶 dl_*；外殼掛 YWDreamDB；dream-store 只換儲存位置');
{
  ok(/Object\.assign\(E, ywDreamDB\(A\)\.exportRows\(\)\)/.test(EXPORT), '/api/export 手動帶 dl_lines、dl_msgs（不符合自動匯出的前綴）');
  ok(/globalThis\.YWDreamDB = ywDreamDB\(e\.ctx\)/.test(app), '外殼開機時掛上 YWDreamDB');
  ok(/CREATE TABLE IF NOT EXISTS dl_lines/.test(BLOCK) && /CREATE TABLE IF NOT EXISTS dl_msgs/.test(BLOCK), 'CREATE TABLE IF NOT EXISTS');
  ok(!/DROP TABLE/.test(BLOCK.replace(/function rollback\(\)[\s\S]*?\n  }\n/, '')), '只有回滾會 DROP');
}

console.log('\n全部通過：' + passed + ' 項');
