#!/usr/bin/env node
/* 角色生命檔案（2026-12-17）：後端與資料的 Node 測試——不開瀏覽器、不連網路、不叫模型
   用法：node tools/lifefile-test/life-api.test.mjs
   直接跑 index.app.js、os/create.js、os/create-edit.js 裡的程式（照名字切出來），資料庫用 Node 內建的 SQLite，
   資料表結構是 index.app.js 裡的那一份（ECA），再照遷移清單（QCA）補欄位：
   - GET /api/characters/:id/life（ywLifeView）：只讀（不寫資料庫、不叫模型）、經歷分頁（同一毫秒也不漏不重複）、種類篩選、
     固定句只留標題日期、秘密只給說出口的、資料為什麼是空的（engine.why）
   - 誰寫的：生活／作品足跡、TA 眼中的自己記下 ai 或 template；舊資料沒有這欄 → unknown（足跡：生活／作品是 unknown，其餘依資料整理）
   - 人生時間軸：BS 的白名單、背景故事最後那段的讀法（前後端同一套）、建立 → 角色設定 → 再存不會多出第二段、讀不懂的舊背景一個字都不動
   - 成長：目標完成／到期各記一筆（同一個目標只有一筆、不佔每天生活足跡的上限）、興趣每週紀錄（7 天一筆、最多 26 筆）
   - 重置關係：預設留著 TA 自己的生活；clearLife 才整份清掉（只刪引擎寫的足跡，一起做過的事的足跡不動）
   - 遷移與匯出：舊資料庫補上 footprints.src、匯出含足跡 */
import readBuiltin from '../check/builtin-json.cjs';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const src = read('index.app.js') + '\n' + read('yw-role-routes.mjs') + '\n' + read('yw-editor-routes.mjs'), cre = read('os/create.js'), edit = read('os/create-edit.js'), menu = read('os/chat-menu.js');

/* ---------- 結果 ---------- */
let pass = 0, fail = 0, where = '';
const failed = [];
const section = (n) => { where = n; console.log('\n' + n); };
const ok = (c, label, detail) => {
  if (c) { pass++; console.log('  ✓ ' + label); return; }
  fail++; failed.push('〔' + where + '〕' + label);
  console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail))));
};
const J = (x) => JSON.stringify(x);
const eq = (a, b, label) => ok(J(a) === J(b), label, J(a) + '\n      應該：' + J(b));
const count = (s, part) => s.split(part).length - 1;

/* ---------- 從原始碼切出來 ---------- */
function fn(name, text = src) {
  const a = text.indexOf('\nfunction ' + name + '(');
  if (a < 0) throw new Error('找不到 function ' + name);
  return text.slice(a + 1, text.indexOf('\n}', a + 1) + 2);
}
function line(start, text = src) {
  const a = text.indexOf(start);
  if (a < 0) throw new Error('找不到 ' + start);
  return text.slice(a, text.indexOf('\n', a));
}
/** 內建的 tuning.json */
function tuning() {
  const data=readBuiltin(src,'tuning');
  if (!(data?.inner && data.relationship)) throw Error('Incomplete tuning.json');
  return data;
}
const TU = tuning(), TI = TU.inner;

/* ---------- 真的資料表結構＋遷移 ---------- */
const ECA = (() => { const a = src.indexOf('ECA = `'), b = src.indexOf('`, QCA = [', a); if (a < 0 || b < 0) throw new Error('找不到資料表結構'); return src.slice(a + 7, b); })();
const QCA = (() => {
  const a = src.indexOf('QCA = [', src.indexOf('ECA = `')), b = src.indexOf('];', a), ctx = {};
  vm.runInNewContext('var QCA = ' + src.slice(a + 6, b + 1) + ';\n' + [...src.matchAll(/^QCA\.push\((\[[^\n]*?\])\);/gm)].map((m) => 'QCA.push(' + m[1] + ');').join('\n') + '\nthis.Q = QCA;', ctx);
  return ctx.Q;
})();
/** 照 dCA.migrate()：資料表缺的欄位用 ALTER TABLE ADD COLUMN 補上（下面另外核對 migrate() 真的這樣做） */
function migrate(raw) {
  const seen = new Map();
  for (const [t, c, d] of QCA) {
    if (!seen.has(t)) seen.set(t, new Set(raw.prepare(`PRAGMA table_info(${t})`).all().map((r) => r.name)));
    if (!seen.get(t).has(c)) { raw.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`); seen.get(t).add(c); }
  }
}
function mkDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(ECA); migrate(raw);
  let depth = 0;
  const db = {
    raw, writes: [],
    all: (s, ...a) => raw.prepare(s).all(...a).map((r) => ({ ...r })),
    get: (s, ...a) => { const r = raw.prepare(s).get(...a); return r ? { ...r } : r; },
    run: (s, ...a) => { db.writes.push(s); raw.prepare(s).run(...a); },
    tx(f) {
      const nest = depth > 0, sp = 'sp_' + depth;
      raw.exec(nest ? 'SAVEPOINT ' + sp : 'BEGIN'); depth++;
      try { const r = f(); raw.exec(nest ? 'RELEASE ' + sp : 'COMMIT'); return r; }
      catch (e) { raw.exec(nest ? `ROLLBACK TO ${sp}; RELEASE ${sp}` : 'ROLLBACK'); throw e; }
      finally { depth--; }
    }
  };
  db.setSetting = (k, v) => db.run('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, J(v));
  db.getSetting = (k, d) => { const r = db.get('SELECT value FROM settings WHERE key = ?', k); return r ? JSON.parse(r.value) : d; };
  return db;
}
/** 塞一列：沒給的 NOT NULL 欄位（沒有預設值）自動補 0 或 'x' */
function seed(db, table, vals) {
  const cols = db.raw.prepare(`PRAGMA table_info(${table})`).all(), row = { ...vals };
  for (const c of cols) if (row[c.name] === undefined && c.notnull && c.dflt_value == null && !c.pk) row[c.name] = /INT|REAL/i.test(c.type) ? 0 : 'x';
  const ks = Object.keys(row);
  db.raw.prepare(`INSERT INTO ${table}(${ks.join(',')}) VALUES(${ks.map(() => '?').join(',')})`).run(...ks.map((k) => row[k]));
}
const dump = (db) => J(db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((t) => [t.name, db.raw.prepare(`SELECT * FROM "${t.name}"`).all()]));

/* ---------- 後端：照名字切出來的函式＋最少的替身 ---------- */
const SERVER = [
  line('const ywTLHead = '), 'ywClipCP', 'ywTLN', 'ywTLText', 'ywTLSplit', 'ywTLStrip', 'ywTLView',
  line('const ywFpSrcs = '), 'ywFpSrc', 'Wi',
  'ji', 'no', 'au', 'Om', 'YC', 'ywSrcN', line('const ywIntHistMax = '), 'ywIntHistN', 'ywIntSnap', 'y0A', 'LS',
  'ywGoalFp', 'sAA', 'gAA', 'NS', 'Dl', 'RJ', 'z0A', 'pwA', 'dwA', 'QwA', line('const EwA = '), line('const U$ = 36e5'),
  'st', '_m', 'Hm', 'P$', 'ywRelStripInner', 'ywRelReset', 'hAA', 'GJ', 'ywSoulView', 'ywLifeView',
  line('const ywLifeHideMax = '), 'ywLifeHidden', 'ywLifeMemLinks', 'ywLifeSource', 'ywLifeHide', 'ywLifeUnhide', 'ywLifeHiddenView', 'ywScopeList', 'ec'
].map((x) => x.startsWith('const ') ? x : fn(x)).join('\n');
const STUBS = `
let zeN = 0;
function Ze(p = "") { return p + "id" + (++zeN).toString(36).padStart(4, "0"); }
const calls = [];
function Rt(e, id) { return { id: "conv_" + id }; }
function ywWipeConv(e, cid, o) { calls.push(["wipe", cid, o]); return { ok: true }; }
function ywSys(e, ch, text, meta) { calls.push(["sys", text, meta]); }
// vS 的替身：只整理這裡用到的幾份（TA 眼中的自己、作品走真的整理函式，舊資料的來源補成 unknown）
function vS(raw, now, ctx, tu) { return { bornAt: raw.bornAt ?? now, self: pwA(raw.self), artifacts: dwA(raw.artifacts, tu), dreams: au(raw.dreams).map((d) => ({ ...d, src: ywSrcN(d.src) })), interests: raw.interests ?? {}, interestHistory: ywIntHistN(raw.interestHistory), goals: au(raw.goals) }; }
function hg(k) { return k === "npc"; }
function hc(ch) { return ch.kind !== "npc" && !ch.data.emotion?.off; }
function ywInitOf(e, ch) { return e.init ?? { ok: true, why: "" }; }
function ywLifeRel(e, ch) { return { stub: true }; }
// 查看來源／這段不對（L2）用到的：記憶館的本機鎖、長期記憶開關、新增記憶（$s 的替身：照真的欄位寫一列 source user 的記憶）
let memLocks = {};
function ywMemLocal(cid) { return { locks: memLocks }; }
function ywMP(e, cid) { return { longTerm: e.longTerm !== false }; }
function ywMemoryChanged(e, cid) { calls.push(["memChanged", cid]); }
class ZE extends Error {}
function $s(e, cid, t) {
  if (/密碼/.test(t.content)) throw new ZE("這段內容看起來有密碼");
  const id = Ze("mem_");
  e.db.run("INSERT INTO memories(id, character_id, kind, content, state, importance, source, created_at) VALUES(?,?,?,?,?,?,?,?)", id, cid, t.kind, t.content, "", t.importance ?? 3, t.source, e.now().getTime());
  return { id, content: t.content };
}
`;
const S = vm.createContext({ console });
vm.runInContext(STUBS + SERVER + '\nthis.F = { ywTLHead, ywClipCP, ywTLN, ywTLText, ywTLSplit, ywTLStrip, ywTLView, ywFpSrc, Wi, ywSrcN, ywIntHistN, ywIntSnap, ywGoalFp, sAA, gAA, z0A, pwA, dwA, QwA, ywRelStripInner, ywRelReset, ywLifeView, calls, ywIntHistMax, ywIntHistGap, ywLifeHideMax, ywLifeHidden, ywLifeMemLinks, ywLifeSource, ywLifeHide, ywLifeUnhide, ywLifeHiddenView, setLocks: (x) => { memLocks = x; } };', S);
const F = S.F;

/* ---------- 前端：os/create.js 的時間軸、os/create-edit.js 讀回表單那幾行 ---------- */
const C = (() => {
  const a = cre.indexOf('  // ---------- 人生時間軸（2026-12-17，角色生命檔案） ----------'), b = cre.indexOf('  function toPayload(d) {', a);
  if (a < 0 || b < 0) throw new Error('os/create.js 找不到人生時間軸那段');
  const ctx = vm.createContext({});
  vm.runInContext(line('function chars(t)', cre) + '\n' + line('function clip(t, n)', cre) + '\nvar TL_LEN = ' + cre.match(/TL_LEN = (\d+)/)[1] + ';\n' + cre.slice(a, b) +
    '\nthis.C = { TL_HEAD: TL_HEAD, TL_LEN: TL_LEN, tlNodes: tlNodes, tlText: tlText, tlSplit: tlSplit, tlStrip: tlStrip, tlBackground: tlBackground };', ctx);
  const ea = edit.indexOf('    var tlOwn = C.tlNodes(dt.timeline), tlCut;'), eb = edit.indexOf("    d.mode = 'adv'; d.sec = 'basic';", ea);
  if (ea < 0 || eb < 0) throw new Error('os/create-edit.js 找不到讀回時間軸那幾行');
  ctx.C.rebuildTL = vm.runInContext('(function (C, dt, d) {\n' + edit.slice(ea, eb) + '\n  return d;\n})', ctx);
  return ctx.C;
})();
const BLANK = () => [{ p: '童年時期 · 0–6 歲', t: '' }, { p: '成長時期 · 7–12 歲', t: '' }, { p: '少年時期 · 13–18 歲', t: '' }, { p: '成年以後', t: '' }, { p: '現在', t: '' }];
/** 存檔：toPayload 的 background／timeline 兩欄（下面另外核對 toPayload 真的這樣組） */
const payload = (d) => { const tln = C.tlNodes(d.timeline); return { background: C.tlBackground(d.background, tln), timeline: tln.length ? tln : undefined }; };
/** 後端收下：PUT 是合併再過 BS（timeline 走 ywTLN；送 null 等於拿掉） */
const store = (cur, p) => { const m = { ...cur, ...p }; const tl = F.ywTLN(m.timeline === null ? undefined : m.timeline); const o = { background: m.background ?? '' }; if (tl) o.timeline = JSON.parse(J(tl)); return o; };
/** 角色設定打開（沒有這台留的草稿）：fromGen 先放 background，normalize 補上預設節點，再照 create-edit.js 讀回時間軸 */
const rebuild = (data) => JSON.parse(J(C.rebuildTL(C, data, { background: data.background || '', timeline: BLANK() })));

const T0 = Date.UTC(2026, 11, 17, 4, 0, 0), DAY = 864e5;

try {
  section('人生時間軸：後端存的節點（BS 白名單：最多 10 段、時期 40 字、內容 1000 字，照字元算）');
  {
    eq(F.ywTLN(undefined), undefined, '沒有時間軸就不存這欄');
    eq(F.ywTLN([{ p: '童年', t: '   ' }, { p: '空的' }, 'x', null]), undefined, '沒寫內容的節點不算，全空就不存');
    const many = Array.from({ length: 13 }, (_, i) => ({ p: '第' + i + '段', t: '內容' + i, extra: 1 }));
    const n = F.ywTLN(many);
    eq(n.length, 10, '最多 10 段');
    eq(Object.keys(n[0]), ['p', 't'], '只留時期與內容兩欄');
    const long = F.ywTLN([{ p: '😀'.repeat(45), t: '字'.repeat(1003) + '  ' }])[0];
    eq([[...long.p].length, [...long.t].length], [40, 1000], '時期 40 字、內容 1000 字（emoji 算一個字）');
    eq(F.ywTLN([{ p: 3, t: ' 前後空白 ' }]), [{ p: '3', t: '前後空白' }], '時期轉成字、內容去掉前後空白');
    ok(src.includes('background: e.background ?? "", timeline: ywTLN(e.timeline), personality:'), 'BS() 每次讀角色都過一次 ywTLN（白名單）');
    eq(J(C.tlNodes(many)), J(n), '前端 tlNodes 與後端 ywTLN 結果一樣');
  }

  section('人生時間軸：背景故事最後那段的讀法——前後端同一套');
  {
    const cases = [
      '', '只有本文，沒有時間軸', '人生時間軸：\n童年：在海邊長大', '本文\n人生時間軸：\n童年：在海邊長大\n大學：學攝影',
      '本文\n人生時間軸：\n童年：第一行\n第二行\n大學：學攝影', '本文 人生時間軸：\n童年：不在一行的開頭', 'a\n人生時間軸：\n舊：1\n人生時間軸：\n新：2',
      'a\n人生時間軸：\n沒有冒號的一行\n童年：x', 'a\n人生時間軸：\n' + Array.from({ length: 11 }, (_, i) => i + '：x').join('\n'), 'a\n人生時間軸：\n童年：\n大學：x',
      '人生時間軸：\n' + 'x'.repeat(41) + '：y', '人生時間軸：\n' + '😀'.repeat(40) + '：y', '人生時間軸：\n' + '😀'.repeat(41) + '：y', '人生時間軸：\n童年：' + '字'.repeat(1001),
      'a\n人生時間軸：\n童年：x\n', 'a\r\n人生時間軸：\r\n童年：x', '人生時間軸：', 'a\n人生時間軸：\n：沒有時期'
    ];
    const diff = cases.filter((c) => J(F.ywTLSplit(c)) !== J(C.tlSplit(c)));
    eq(diff, [], cases.length + ' 種寫法，前後端讀出來一樣');
    const two = F.ywTLSplit('a\n人生時間軸：\n舊：1\n人生時間軸：\n新：2');
    eq([two.body, two.nodes], ['a\n人生時間軸：\n舊：1', [{ p: '新', t: '2' }]], '兩段的話讀最後那段');
    eq(F.ywTLSplit('本文 人生時間軸：\n童年：x').at, -1, '「人生時間軸：」要在一行的開頭才算');
    eq(F.ywTLSplit('a\n人生時間軸：\n沒有冒號的一行\n童年：x').clean, false, '第一行讀不懂 → 不算（不拆）');
    eq(F.ywTLSplit('a\n人生時間軸：\n' + Array.from({ length: 11 }, (_, i) => i + '：x').join('\n')).clean, false, '超過 10 段 → 不算');
    eq(F.ywTLSplit('a\n人生時間軸：\n童年：\n大學：x').clean, false, '有一段是空的 → 不算');
    eq(F.ywTLSplit('本文\n人生時間軸：\n童年：第一行\n第二行\n大學：學攝影').nodes, [{ p: '童年', t: '第一行\n第二行' }, { p: '大學', t: '學攝影' }], '內容可以有好幾行');
    const strips = [['本文\n人生時間軸：\n童年：x', [{ p: '童年', t: 'x' }]], ['人生時間軸：\n童年：x', [{ p: '童年', t: 'x' }]], ['本文\n人生時間軸：\n童年：y', [{ p: '童年', t: 'x' }]], ['本文', [{ p: '童年', t: 'x' }]], ['本文\n人生時間軸：\n童年：x', []]];
    eq(strips.map(([b, n]) => F.ywTLStrip(b, n)), strips.map(([b, n]) => C.tlStrip(b, n)), '「最後那段是不是同一份」前後端判斷一樣');
    eq(strips.map(([b, n]) => F.ywTLStrip(b, n)), ['本文', '', null, null, null], '同一份才拿掉；不同、沒有、沒有節點都回 null');
  }

  section('人生時間軸：建立 → 角色設定 → 再存（存幾次都只有一段）');
  {
    const d0 = { background: '  在海邊長大，後來去台北念書。\n喜歡夜裡的港口。 ', timeline: [{ p: '童年時期 · 0–6 歲', t: '在外婆家的漁港長大' }, { p: '成長時期 · 7–12 歲', t: '' }, { p: ' 大學・19–22 歲 ', t: '第一次拿起相機\n拍了很多夜景' }, { p: '現在', t: '在咖啡店打工' }] };
    const p1 = payload(d0);
    eq(count(p1.background, '人生時間軸：'), 1, '建立：背景故事後面接一段時間軸');
    ok(p1.background.endsWith('人生時間軸：\n童年時期 · 0–6 歲：在外婆家的漁港長大\n大學・19–22 歲：第一次拿起相機\n拍了很多夜景\n現在：在咖啡店打工'), '每段一行「時期：內容」（空的那段不寫）', p1.background);
    eq(p1.timeline.length, 3, '建立：同一份也存成 data.timeline（3 段）');
    let data = store({}, p1);
    const d1 = rebuild(data);
    eq(d1.timeline, data.timeline, '角色設定：時間軸從 data.timeline 讀回來');
    eq(d1.background, '在海邊長大，後來去台北念書。\n喜歡夜裡的港口。', '角色設定：背景故事欄只剩本文（時間軸那段拿掉，不會在兩個地方各出現一次）');
    let bg = p1.background;
    for (let i = 0; i < 3; i++) { data = store(data, payload(rebuild(data))); }
    eq(data.background, bg, '沒改東西、存三次：背景故事一個字都沒變');
    eq(count(data.background, '人生時間軸：'), 1, '存三次還是只有一段');
    const d2 = rebuild(data); d2.timeline[1].t = '迷上底片相機'; d2.timeline.push({ p: '明年', t: '想開攝影展' });
    data = store(data, payload(d2));
    eq(count(data.background, '人生時間軸：'), 1, '改了時間軸再存：還是只有一段');
    ok(data.background.startsWith('在海邊長大，後來去台北念書。\n喜歡夜裡的港口。\n人生時間軸：\n') && data.background.includes('大學・19–22 歲：迷上底片相機') && data.background.endsWith('明年：想開攝影展'), '本文不動，時間軸換成新的', data.background);
    eq(data.timeline.length, 4, 'data.timeline 跟著更新');
    const v = F.ywTLView(data);
    eq([v.from, v.background, v.timeline.length], ['data', '在海邊長大，後來去台北念書。\n喜歡夜裡的港口。', 4], '生命檔案讀到的：節點來自 data.timeline，背景故事是本文');
    const d3 = rebuild(data); d3.timeline.forEach((x) => { x.t = ''; });
    const p3 = payload(d3);
    eq([p3.background, p3.timeline], ['在海邊長大，後來去台北念書。\n喜歡夜裡的港口。', undefined], '把時間軸全部清空：背景故事只剩本文，data.timeline 送空的');
    data = store(data, { ...p3, timeline: null });
    eq(Object.keys(data), ['background'], '後端收到 null：這欄拿掉');
    // 不管背景故事原本長怎樣：同一份時間軸接兩次，結果跟接一次一樣（不會越存越多段）
    const bodies = ['', '本文', '本文\n人生時間軸：\n童年：x', '人生時間軸：\n童年：x', '本文\n人生時間軸：\n讀不懂的一段', '本文\n人生時間軸：\n童年：舊的\n大學：y', '  前後空白  \n'];
    const lists = [[], [{ p: '童年', t: 'x' }], [{ p: '童年', t: '第一行\n大學：看起來像新的一段' }, { p: '', t: '沒有時期' }], Array.from({ length: 10 }, (_, i) => ({ p: '第' + i + '段', t: '內容' + i }))];
    const bad = [];
    for (const b of bodies) for (const l of lists) {
      const n = C.tlNodes(l), once = C.tlBackground(b, n), twice = C.tlBackground(once, n);
      if (once !== twice || count(once, '人生時間軸：') > Math.max(n.length ? 1 : 0, count(b, '人生時間軸：'))) bad.push([b, l.length, once, twice]);
    }
    eq(bad, [], bodies.length * lists.length + ' 種組合：同一份時間軸再接一次結果不變、標題不會變多');
    eq(C.tlBackground('本文\n人生時間軸：\n童年：x', C.tlNodes([{ p: '童年', t: 'x' }])), '本文\n人生時間軸：\n童年：x', '背景故事裡已經是同一份：整段拿掉再接，只有一段');
    eq(C.tlBackground('人生時間軸：\n童年：x', C.tlNodes([{ p: '童年', t: 'y' }])), '童年：x\n人生時間軸：\n童年：y', '背景故事裡是不同的一份：只拿掉標題那一行，內容照留');
  }

  section('人生時間軸：舊角色（只有背景故事那段文字）');
  {
    const legacy = '在海邊長大。\n人生時間軸：\n童年：在漁港長大\n大學：學攝影\n第二行';
    const d = rebuild({ background: legacy });
    eq([d.background, d.timeline], ['在海邊長大。', [{ p: '童年', t: '在漁港長大' }, { p: '大學', t: '學攝影\n第二行' }]], '整段讀得懂：拆回節點，背景故事欄只剩本文');
    const p = payload(d);
    eq(p.background, legacy, '沒改就存：背景故事跟原本一模一樣');
    eq(p.timeline, [{ p: '童年', t: '在漁港長大' }, { p: '大學', t: '學攝影\n第二行' }], '這時起也存成 data.timeline');
    eq(F.ywTLView({ background: legacy }).from, 'background', '生命檔案：沒有 data.timeline 時從背景故事讀（讀得懂才算）');

    const messy = '本文。\n人生時間軸：\n這段是隨手寫的筆記沒有冒號\n童年：在海邊\n大學：學攝影';
    const m = rebuild({ background: messy });
    eq([m.background, m.timeline], [messy, BLANK()], '讀不懂：背景故事原文整段留著，時間軸是空白的預設');
    eq(payload(m), { background: messy, timeline: undefined }, '沒動時間軸就存：原文一個字都不動');
    eq(F.ywTLView({ background: messy }), { timeline: [], from: null, background: messy }, '生命檔案：讀不懂就照原文，不硬拆');
    m.timeline[0].t = '後來補上的童年';
    const mp = payload(m);
    eq(count(mp.background, '人生時間軸：'), 1, '讀不懂的舊背景又填了時間軸：還是只有一段標題');
    ok(['本文。', '這段是隨手寫的筆記沒有冒號', '童年：在海邊', '大學：學攝影'].every((x) => mp.background.includes(x)) && mp.background.endsWith('人生時間軸：\n童年時期 · 0–6 歲：後來補上的童年'), '原本的內容一行都沒少，新的時間軸接在最後', mp.background);

    const other = rebuild({ background: '本文\n人生時間軸：\n童年：別處改過的', timeline: [{ p: '童年', t: '存的那份' }] });
    eq([other.background, other.timeline], ['本文\n人生時間軸：\n童年：別處改過的', [{ p: '童年', t: '存的那份' }]], '背景故事那段和 data.timeline 對不起來：兩邊都照實顯示，不自動拿掉');
    const op = payload(other);
    ok(count(op.background, '人生時間軸：') === 1 && op.background.includes('童年：別處改過的') && op.background.endsWith('人生時間軸：\n童年：存的那份'), '存的時候：舊的那段內容留著、標題只剩一個', op.background);
  }

  section('人生時間軸：接到真的程式');
  {
    ok(cre.includes('var tln = tlNodes(d.timeline), background = tlBackground(d.background, tln);') && cre.includes('background: background, timeline: tln.length ? tln : undefined,'), 'os/create.js 的 toPayload 用這幾個函式組背景故事與 data.timeline');
    ok(/TL_HEAD: TL_HEAD, tlNodes: tlNodes, tlText: tlText, tlSplit: tlSplit, tlStrip: tlStrip, tlBackground: tlBackground/.test(cre), 'YWCreate 有給角色設定用的時間軸函式');
    ok(!/relWarn|blockReason/.test(cre.slice(cre.indexOf('  // ---------- 人生時間軸（2026-12-17'), cre.indexOf('  function toPayload(d) {'))), '沒有動到年齡／戀愛路線的程式');
  }

  section('誰寫的：足跡的來源（footprints.src）');
  {
    const db = mkDb(), ctx = { db, now: () => new Date(T0) };
    F.Wi(ctx, 'c1', 'life', '散步', '去河堤走了一圈', { id: 'fp_life_c1_a', src: 'ai', at: T0 });
    F.Wi(ctx, 'c1', 'life', '散步', '去河堤走了一圈（第二次）', { id: 'fp_life_c1_a', src: 'template', at: T0 + 1 });
    F.Wi(ctx, 'c1', 'message', '傳了訊息', '', { src: 'whatever' });
    const rows = db.all('SELECT id, kind, detail, src, created_at FROM footprints ORDER BY id');
    eq(rows.length, 2, '同一個編號只寫一次（INSERT OR IGNORE）');
    eq([rows.find((r) => r.id === 'fp_life_c1_a').src, rows.find((r) => r.id === 'fp_life_c1_a').detail], ['ai', '去河堤走了一圈'], '第一筆照原樣留著，記下是模型寫的');
    eq(rows.find((r) => r.kind === 'message').src, null, '不認得的來源不寫（之後讀成依資料整理）');
    eq([F.ywFpSrc({ id: 'fp_life_c1_x', kind: 'life', src: null }), F.ywFpSrc({ id: 'fp_art_c1_g', kind: 'artifact' }), F.ywFpSrc({ id: 'fp_goal_c1_g', kind: 'growth', src: 'record' }), F.ywFpSrc({ id: 'fp_9', kind: 'message', src: null }), F.ywFpSrc({ id: 'fp_9', kind: 'life', src: null }), F.ywFpSrc({ id: 'fp_life_c1_x', kind: 'life', src: 'template' })],
      ['unknown', 'unknown', 'record', 'record', 'record', 'template'], '舊資料：引擎寫的生活／作品足跡算 unknown，其他算依資料整理；有寫的照寫的');
    eq([F.ywSrcN('ai'), F.ywSrcN('template'), F.ywSrcN(undefined), F.ywSrcN('record')], ['ai', 'template', 'unknown', 'unknown'], '內心生活文件裡的來源：沒有記下的一律 unknown');

    // 生活足跡（sAA）：模型寫成 ai；模型沒寫出字、或本來就是固定句 → template
    const mk = (doc) => ({ ctx, ch: { id: 'c1' }, doc, now: T0 + 5, t: TI });
    const L = (id, text) => ({ id, at: T0, day: '2026-12-17', action: 'walk', label: '散步', text, writtenAt: null });
    const doc = { lifeLog: [L('a1', '固定句'), L('a2', '固定句'), L('a3', '固定句')] };
    F.sAA(mk(doc), doc.lifeLog[0], '沿著河堤走，風很大。', 'ai');
    F.sAA(mk(doc), doc.lifeLog[1], '   ', 'ai');
    F.sAA(mk(doc), doc.lifeLog[2], '固定句', 'template');
    eq(doc.lifeLog.map((x) => x.src), ['ai', 'template', 'template'], '生活紀錄記下誰寫的（模型回空的也算固定句）');
    eq(db.all("SELECT id, src FROM footprints WHERE id LIKE 'fp_life_c1_a_' ORDER BY id").map((r) => r.src), ['ai', 'template', 'template'], '生活足跡同樣記下');
    // 作品（gAA）
    const art = { id: 'ar-g1', title: '港口的夜', form: '短文', text: '', at: T0, goalId: 'g1' }, art2 = { ...art, id: 'ar-g2', goalId: 'g2' };
    F.gAA({ ctx, ch: { id: 'c1' } }, art, '那天的港口很安靜。', 'ai'); F.gAA({ ctx, ch: { id: 'c1' } }, art2, '固定句', 'template');
    eq([art.src, art2.src, db.get("SELECT src FROM footprints WHERE id = 'fp_art_c1_g1'").src, db.get("SELECT src FROM footprints WHERE id = 'fp_art_c1_g2'").src], ['ai', 'template', 'ai', 'template'], '作品與作品足跡記下誰寫的');
    // TA 眼中的自己（z0A）
    const self1 = F.z0A([], { base: '我是個慢熱的人', current: '最近比較常笑', unsure: '' }, T0, TI.awareness, 'ai');
    const self2 = F.z0A(self1, { base: '固定的一句', current: '', unsure: '' }, T0 + 1, TI.awareness, 'template');
    eq(self2.map((x) => [x.version, x.src]), [[1, 'ai'], [2, 'template']], 'TA 眼中的自己每一版記下誰寫的');
    // 舊資料讀進來（vS 的整理函式）
    eq(F.pwA([{ version: 1, base: 'a', current: 'b', unsure: '', at: T0 }]).map((x) => x.src), ['unknown'], '舊的「TA 眼中的自己」沒有來源 → unknown');
    eq(F.dwA([{ id: 'ar-1', title: 't', form: '短文', text: '舊作品', at: T0, goalId: 'g', goalType: '創作' }], TI).map((x) => x.src), ['unknown'], '舊作品 → unknown');
    eq(F.QwA([{ at: T0, day: '2026-12-17', action: 'walk', text: '舊足跡' }], TI).map((x) => x.src), ['unknown'], '舊生活紀錄 → unknown');
    ok(/z0A\(e\.doc\.self, A, e\.now, e\.t\.awareness, c\)/.test(src) && src.includes('sAA(e, s, s.text, "template")') && src.includes('gAA(e, s, K$(rAA(s, n.interests), n.interests), "template")') && src.includes('lAA(e, IAA(e), "template")'), '模型沒寫成時補的固定句都標 template');
    ok(src.includes('ywAi = a.name !== "mock" && c !== B.text') && src.includes('ywSrc = B && a.name !== "mock" ? "ai" : "template"') && src.includes('ywSrc = a && ywReal ? "ai" : "template"'), '只有真的模型寫出來才標 ai（離線示範模型回的也是固定句）');
    ok(src.includes('g = lpA(') && /g \|\| \(g = IpA\([^\n]*ywSrc = "template"\)/.test(src) && src.includes('wokeAt: null, src: ywSrc'), '夢也記下誰寫的');
  }

  section('成長：目標完成／到期記一筆（依資料整理，不叫模型）');
  {
    const db = mkDb(), e = { ctx: { db, now: () => new Date(T0) }, ch: { id: 'c1' } };
    const goal = { id: 'goal-abc-1', type: '創作', title: '做一件和攝影有關的小作品', progress: 5, total: 5, deadline: T0 + 14 * DAY, createdAt: T0 };
    F.ywGoalFp(e, goal, T0 + DAY, true); F.ywGoalFp(e, goal, T0 + 2 * DAY, true);
    const late = { ...goal, id: 'goal-abc-2', type: '探索', title: '出門找找和咖啡有關的新東西', progress: 1.7, total: 4 };
    F.ywGoalFp(e, late, late.deadline, false);
    F.ywGoalFp(e, { title: '沒有編號' }, T0, true);
    const rows = db.all("SELECT id, kind, title, detail, created_at, src FROM footprints ORDER BY created_at");
    eq(rows.length, 2, '同一個目標只有一筆；沒有編號的不寫');
    eq(rows[0], { id: 'fp_goal_c1_goal-abc-1', kind: 'growth', title: '完成了目標：做一件和攝影有關的小作品', detail: '創作・5/5', created_at: T0 + DAY, src: 'record' }, '完成：標題、進度、完成的時間');
    eq(rows[1], { id: 'fp_goal_c1_goal-abc-2', kind: 'growth', title: '目標到期，先放下了：出門找找和咖啡有關的新東西', detail: '探索・做到 1/4', created_at: late.deadline, src: 'record' }, '到期：寫做到多少，時間是到期那天');
    // 不佔每天的生活足跡上限：上限只數 lifeLog
    const cap = TI.life.footprintsPerDay, doc = { lifeLog: Array.from({ length: cap + 1 }, (_, i) => ({ id: 'z' + i, at: T0, day: '2026-12-17', action: 'walk', label: '散步', text: 't', writtenAt: i < cap ? T0 : null })) };
    const wrote = F.sAA({ ctx: e.ctx, ch: { id: 'c1' }, doc, now: T0, t: TI }, doc.lifeLog[cap], '多一筆', 'ai');
    F.ywGoalFp(e, { ...goal, id: 'goal-abc-3' }, T0 + 3 * DAY, true);
    ok(!wrote && db.get("SELECT COUNT(*) n FROM footprints WHERE id = 'fp_goal_c1_goal-abc-3'").n === 1, '今天的生活足跡滿了（' + cap + ' 筆），成長足跡照樣記');
    ok(/oAA\(e, A, t\) \{\n  ywGoalFp\(e, A, t, true\);/.test(src) && src.includes('for (const C of ywGx.expired) ywGoalFp(e, C, C.deadline, false);'), '接在目標完成（oAA）與到期（WwA）');
  }

  section('成長：興趣每週紀錄（7 天一筆、最多 26 筆）');
  {
    const doc = { interests: { 攝影: 72.4, 咖啡: 31.6 }, interestHistory: [] };
    eq(F.ywIntSnap(doc, T0, TI.interests), true, '第一次：記一筆');
    eq(doc.interestHistory[0], { at: T0, interests: [{ name: '攝影', value: 72, loved: true }, { name: '咖啡', value: 32, loved: false }] }, '記下熱度（四捨五入）與是不是很喜歡（' + TI.interests.loveAt + ' 以上）');
    eq(F.ywIntSnap(doc, T0 + 6 * DAY, TI.interests), false, '還不到 7 天：不記');
    eq(F.ywIntSnap(doc, T0 + 7 * DAY, TI.interests), true, '滿 7 天：再記一筆');
    for (let w = 2; w < 40; w++) F.ywIntSnap(doc, T0 + w * 7 * DAY, TI.interests);
    eq([doc.interestHistory.length, doc.interestHistory[0].at], [26, T0 + 14 * 7 * DAY], '最多留 26 筆（約半年），舊的先丟');
    eq(F.ywIntSnap({ interests: {}, interestHistory: [] }, T0, TI.interests), false, '還沒有興趣：不記');
    const junk = F.ywIntHistN([{ at: T0 + 2, interests: [{ name: 'b', value: 3.6 }] }, { at: 'x' }, null, { at: T0 + 1, interests: Array.from({ length: 15 }, (_, i) => ({ name: 'n' + i, value: i, loved: i > 10 })) }]);
    eq([junk.length, junk[0].at, junk[0].interests.length, junk[1].interests[0]], [2, T0 + 1, 12, { name: 'b', value: 4, loved: false }], '讀進來時整理：壞的丟掉、照時間排、一筆最多 12 個興趣');
    ok(src.includes('interestHistory: ywIntHistN(n.interestHistory)') && src.includes('ywIntSnap(i, n, s.interests)'), '接在內心生活文件（vS）與每一步（WwA）');
  }

  section('重置關係：預設留著 TA 自己的生活；勾了才整份清掉');
  {
    const doc = {
      version: 1, bornAt: T0, interests: { 攝影: 70 }, interestHistory: [{ at: T0, interests: [{ name: '攝影', value: 70, loved: true }] }], goals: [{ id: 'g', title: '練構圖' }],
      artifacts: [{ id: 'ar-g', title: '港口', text: 'x' }], self: [{ version: 1, base: '我', current: '', unsure: '', at: T0, vetoed: false, src: 'ai' }], dreams: [{ id: 'd1', dream: '夢' }], lifeLog: [{ id: 'l1' }], life: { doing: 'rest' },
      preoccupations: [{ text: '你說工作很累' }], valenceShift: -0.2, awareness: { events: [{ type: 'hurt' }], lastAt: T0, current: { line: '這週…' } }, share: { at: T0, action: 'walk' }, shareTimes: [T0],
      thoughts: { fleeting: [{ text: '不知道「面試」後來怎麼樣了', source: 'hook' }, { text: '想去拍夜景', source: 'interest' }], lingering: [{ text: '想起上次你說的', source: 'memory' }, { text: '那篇日記', source: 'reflection' }] },
      seen: { hooks: ['面試'], hookAt: T0, bondDay: '2026-12-17', postAt: T0, diaryDate: '2026-12-16' }
    };
    const s = F.ywRelStripInner(doc);
    eq([s.interests, s.interestHistory, s.goals, s.artifacts, s.self, s.dreams, s.lifeLog, s.life], [doc.interests, doc.interestHistory, doc.goals, doc.artifacts, doc.self, doc.dreams, doc.lifeLog, doc.life], '興趣、每週紀錄、目標、作品、TA 眼中的自己、夢、生活都留著');
    eq([s.preoccupations, s.valenceShift, s.awareness, s.share, s.shareTimes], [[], 0, { events: [], lastAt: null, current: null }, null, []], '和你有關的心事、情緒紀錄、想跟你分享的事清掉');
    eq([s.thoughts.fleeting.map((x) => x.source), s.thoughts.lingering.map((x) => x.source)], [['interest'], ['reflection']], '念頭：和你有關的（hook、memory）清掉，TA 自己的留著');
    eq(s.seen, { hooks: [], hookAt: 0, bondDay: '', postAt: T0, diaryDate: '2026-12-16' }, '看過你說的哪些事清掉，其餘照舊');

    const fresh = () => {
      const db = mkDb();
      for (const id of ['c1', 'c2']) {
        seed(db, 'relationship', { character_id: id, stage_since: T0 }); seed(db, 'char_state', { character_id: id, data: '{}', updated_at: T0 });
        seed(db, 'plans', { id: 'p_' + id, character_id: id, title: '一起看海', time: '20:00', created_at: T0 }); seed(db, 'unresolved', { id: 'u_' + id, character_id: id, content: '面試', created_at: T0 });
        seed(db, 'memories', { id: 'm_' + id, character_id: id, content: '喜歡貓', created_at: T0 }); seed(db, 'inner_state', { character_id: id, data: J(doc), updated_at: T0 });
        for (const [fid, kind] of [['fp_life_' + id + '_l1', 'life'], ['fp_art_' + id + '_g', 'artifact'], ['fp_goal_' + id + '_g', 'growth'], ['fp_x' + id, 'life'], ['fp_y' + id, 'outing'], ['fp_z' + id, 'gift']]) seed(db, 'footprints', { id: fid, character_id: id, kind, title: 't', created_at: T0 });
      }
      return db;
    };
    const ids = (db, t, col = 'id') => db.all(`SELECT ${col} k FROM ${t} ORDER BY ${col}`).map((r) => r.k);
    let db = fresh(); F.calls.length = 0;
    const r1 = F.ywRelReset({ db, now: () => new Date(T0 + DAY) }, { id: 'c1', name: '阿澈' }, { keepMemory: true });
    eq(r1, { ok: true, life: 'kept' }, '預設：回傳「留著」');
    eq([ids(db, 'relationship', 'character_id'), ids(db, 'char_state', 'character_id'), ids(db, 'plans'), ids(db, 'unresolved')], [['c2'], ['c2'], ['p_c2'], ['u_c2']], '好感與關係進度、情緒、約定、想問你的事清掉（只有這位）');
    const keptRow = db.get("SELECT data FROM inner_state WHERE character_id = 'c1'"), kept = keptRow ? JSON.parse(keptRow.data) : {};
    eq([kept.interests, kept.goals, kept.artifacts, kept.self, kept.dreams, kept.preoccupations], [doc.interests, doc.goals, doc.artifacts, doc.self, doc.dreams, []], '內心生活文件留著 TA 自己的部分，只清和你有關的');
    eq(ids(db, 'footprints').length, 12, '足跡全部留著（生活、作品、成長、一起做過的事）');
    eq(db.all("SELECT retracted_at FROM memories WHERE retracted_at IS NOT NULL").length, 0, '保留 TA 記得的事：記憶不動');
    eq(F.calls.map((c) => c[0] === 'wipe' ? ['wipe', c[1], c[2].forget] : ['sys', c[1]]), [['wipe', 'conv_c1', false], ['sys', '你和阿澈把關係重新來過了，TA 還記得你們說過的事。']], '聊天紀錄照舊清掉、系統訊息照舊');

    db = fresh(); F.calls.length = 0;
    db.setSetting('life:outings:v1:c1',{on:true});
    db.setSetting('life:outings:v1:c2',{on:true});
    const r2 = F.ywRelReset({ db, now: () => new Date(T0 + DAY) }, { id: 'c1', name: '阿澈' }, { keepMemory: false, clearLife: true });
    eq(db.getSetting('life:outings:v1:c1').on,false,'清除自己的生活時同步撤回社交足跡授權');
    eq(db.getSetting('life:outings:v1:c2').on,true,'其他角色授權不變');
    eq(r2, { ok: true, life: 'cleared' }, '勾了「也一起清掉」：回傳「清掉了」');
    eq(ids(db, 'inner_state', 'character_id'), ['c2'], '內心生活文件整份清掉（只有這位）');
    eq(ids(db, 'footprints'), ['fp_art_c2_g', 'fp_goal_c2_g', 'fp_life_c2_l1', 'fp_xc1', 'fp_xc2', 'fp_yc1', 'fp_yc2', 'fp_zc1', 'fp_zc2'], '只刪引擎寫的生活／作品／成長足跡；一起做過的事的足跡、別的角色都不動');
    eq(db.all("SELECT character_id k FROM memories WHERE retracted_at IS NOT NULL").map((r) => r.k), ['c1'], '不保留記憶：只收回這位的');
    ok(F.calls[1][1].endsWith('TA 自己的生活紀錄也一起清掉了。'), '系統訊息寫清楚生活紀錄也清了');
    db = fresh();
    F.ywRelReset({ db, now: () => new Date(T0) }, { id: 'c1', name: '阿澈' }, { keepMemory: true, clearLife: 'yes' });
    eq(ids(db, 'inner_state', 'character_id'), ['c1', 'c2'], 'clearLife 要明確是 true 才清');
    ok(/i\.post\("\/api\/characters\/:id\/reset"[\s\S]{0,300}ywRelReset\(A, d, E\)/.test(src), 'POST /api/characters/:id/reset 把整個 body 交給 ywRelReset');
  }

  section('重置確認（os/chat-menu.js）：預設不清、寫清楚會清掉什麼');
  {
    const a = menu.indexOf('    function resetSheet(who) {'), b = menu.indexOf('    function wipeSheet(who) {', a), sheet = menu.slice(a, b);
    ok(sheet.includes("var keep = true, life = false;"), '「TA 自己的生活紀錄」預設不勾');
    ok(sheet.includes("tg('life', 'TA 自己的生活紀錄（興趣、作品、TA 眼中的自己、夢）也一起清掉'"), '開關的字照規格');
    ok(sheet.includes("body: { keepMemory: keep, clearLife: cleared }"), '送出時帶 clearLife（勾了才是 true）');
    ok(['好感和關係進度', '你們的約定', 'TA 現在的情緒', '聊天紀錄', 'TA 記得的事', '興趣、目標、作品、TA 眼中的自己、夢、生活足跡', '會清掉', '會留著'].every((x) => sheet.includes(x)), '確認畫面列出會清掉與會留著的每一項');
    ok(!/[他她]/.test(sheet.replace(/\/\/[^\n]*/g, '')), '新文案不用他／她');
  }

  section('遷移與匯出');
  {
    eq(QCA.filter((x) => x[0] === 'footprints'), [['footprints', 'src', 'TEXT']], '遷移清單加了 footprints.src（可以是空的）');
    const migrateSrc = src.slice(src.indexOf('  migrate() {'), src.indexOf('  all(A, ...t) {'));
    ok(migrateSrc.includes('for (const [table, column, declaration] of QCA)') && migrateSrc.includes('ALTER TABLE ${table} ADD COLUMN ${column} ${declaration}'), 'dCA.migrate() 照清單補欄位');
    const raw = new DatabaseSync(':memory:');
    raw.exec(ECA);
    // 新建資料表已有 src。只在這份 :memory: 測試庫還原上一版的結構。
    const fresh = raw.prepare('PRAGMA table_info(footprints)').all();
    ok(fresh.some((c) => c.name === 'src'), '新資料庫直接建立來源欄位');
    raw.exec('ALTER TABLE footprints DROP COLUMN src');
    raw.prepare("INSERT INTO footprints(id, character_id, kind, title, detail, created_at) VALUES('fp_life_c1_old', 'c1', 'life', '舊的', '舊足跡', 1)").run();
    ok(!raw.prepare('PRAGMA table_info(footprints)').all().some((c) => c.name === 'src'), '（準備）改版前的資料庫沒有這一欄');
    migrate(raw); migrate(raw);
    eq(raw.prepare('PRAGMA table_info(footprints)').all(), fresh, '升級後與新資料庫的欄位、順序及預設值相同');
    const old = { ...raw.prepare("SELECT * FROM footprints WHERE id = 'fp_life_c1_old'").get() };
    ok(old.src === null && old.detail === '舊足跡', '舊資料庫補上欄位：舊足跡原樣留著、這欄是空的（跑兩次也沒事）', old);
    eq(F.ywFpSrc(old), 'unknown', '讀的時候當成 unknown');
    const ex = src.slice(src.indexOf('i.get("/api/export"'), src.indexOf('i.get("/api/events"'));
    ok(/"inner_state", "footprints"/.test(ex), '匯出（/api/export）含足跡');
  }

  section('GET /api/characters/:id/life：只讀、不叫模型');
  {
    const db = mkDb(), now = T0 + 30 * DAY;
    const doc = {
      bornAt: T0, interests: { 攝影: 70, 咖啡: 20 }, interestHistory: [{ at: T0, interests: [{ name: '攝影', value: 60, loved: true }] }],
      goals: [{ id: 'g1', type: '技能', title: '把攝影練得更好', progress: 2, total: 6, deadline: now + DAY, createdAt: T0 }],
      self: [{ version: 1, base: '我是慢熱的人', current: '最近常笑', unsure: '', at: T0, vetoed: false }, { version: 2, base: '固定的一句', current: '', unsure: '', at: T0 + DAY, vetoed: false, src: 'template' }, { version: 3, base: '想再勇敢一點', current: '', unsure: '還不確定', at: T0 + 2 * DAY, vetoed: true, src: 'ai' }],
      artifacts: [{ id: 'ar-1', title: '港口的夜', form: '短文', text: '那天很安靜', at: T0, goalId: 'g0', goalType: '創作', src: 'ai' }, { id: 'ar-2', title: '固定的', form: '短文', text: '固定句', at: T0 + DAY, goalId: 'g9', goalType: '創作', src: 'template' }, { id: 'ar-3', title: '還沒寫', form: '短文', text: '', at: T0 + 2 * DAY, goalId: 'g8', goalType: '創作' }],
      dreams: Array.from({ length: 16 }, (_, i) => ({ id: 'd' + i, at: T0 + i * DAY, depth: 'light', dream: '夢' + i, image: '海', residue: '', src: i === 15 ? 'template' : i === 14 ? 'ai' : undefined }))
    };
    seed(db, 'inner_state', { character_id: 'c1', data: J(doc), updated_at: T0 });
    const fps = [['fp_life_c1_a', 'life', T0 + 10, null, '沿著河堤走'], ['fp_life_c1_b', 'life', T0 + 10, 'template', '固定句'], ['fp_life_c1_c', 'life', T0 + 10, 'ai', '拍了晚霞'], ['fp_art_c1_g0', 'artifact', T0 + 20, 'ai', '那天很安靜'], ['fp_goal_c1_g0', 'growth', T0 + 30, 'record', '創作・5/5'], ['fp_m1', 'message', T0 + 40, null, ''], ['fp_other', 'life', T0 + 50, 'ai', '別的角色']];
    for (const [id, kind, at, s, detail] of fps) seed(db, 'footprints', { id, character_id: id === 'fp_other' ? 'c2' : 'c1', kind, title: kind + '標題', detail, created_at: at, src: s });
    const ch = { id: 'c1', name: '阿澈', kind: 'custom', data: { background: '本文\n人生時間軸：\n童年：在海邊', birthday: '03-14', age: '24', likes: ['攝影'], dislikes: ['香菜'], circle: [{ name: '小禾', role: '朋友', personaLine: '咖啡店同事' }], secrets: [{ text: '說出口的秘密', revealed: true }, { text: '還沒說的', revealed: false }] } };
    let streamed = 0;
    const E = (o = {}) => ({ db, now: () => new Date(now), data: { tuning: TU }, llm: { get: () => ({ name: o.model || 'openai', stream: () => { streamed++; throw new Error('不能叫模型'); }, complete: () => { streamed++; throw new Error('不能叫模型'); } }) }, init: o.init });
    const before = dump(db); db.writes.length = 0;
    const v = F.ywLifeView(E(), ch, { limit: '2' });
    ok(streamed === 0 && db.writes.length === 0 && dump(db) === before, '讀一次：沒有寫資料庫、沒有叫模型', { streamed, writes: db.writes });
    eq([v.story.background, v.story.timeline, v.story.timelineFrom], ['本文', [{ p: '童年', t: '在海邊' }], 'background'], '人生故事：背景故事與時間軸（舊角色從背景故事讀）');
    eq([v.story.secrets, v.story.secretsKept], [[{ text: '說出口的秘密' }], 1], '秘密只給已經說出口的（另外只說還有幾個）');
    eq([v.story.birthday, v.story.likes, v.story.dislikes, v.story.circle], ['03-14', ['攝影'], ['香菜'], [{ name: '小禾', role: '朋友', line: '咖啡店同事' }]], '生日、喜歡、討厭、身邊的人');
    eq(v.growth.self.map((x) => [x.version, x.src, x.vetoed, x.base, !!x.hidden]), [[3, 'ai', true, '想再勇敢一點', false], [2, 'template', false, '', true], [1, 'unknown', false, '我是慢熱的人', false]], '成長：TA 眼中的自己每一版（新到舊、否決的也在、固定句不給內文）');
    eq([v.growth.relationship, v.growth.interestHistory.length], [{ stub: true }, 1], '成長：關係與興趣每週紀錄');
    eq(v.experiences.items.map((x) => x.id), ['fp_m1', 'fp_goal_c1_g0'], '經歷：新到舊、一頁 2 筆、別的角色的不算');
    eq([v.experiences.total, v.experiences.counts], [6, { artifact: 1, growth: 1, life: 3, message: 1 }], '經歷：各種類幾筆');
    let page = v.experiences, seen = [];
    while (page) { seen.push(...page.items.map((x) => x.id)); page = page.next ? F.ywLifeView(E(), ch, { limit: '2', before: page.next }).experiences : null; }
    eq(seen, ['fp_m1', 'fp_goal_c1_g0', 'fp_art_c1_g0', 'fp_life_c1_c', 'fp_life_c1_b', 'fp_life_c1_a'], '翻頁：同一毫秒的三筆也不漏、不重複');
    const lifeOnly = F.ywLifeView(E(), ch, { kinds: 'life,growth,BAD;DROP', limit: '50' }).experiences;
    eq([lifeOnly.kinds, lifeOnly.items.map((x) => x.kind)], [['life', 'growth'], ['growth', 'life', 'life', 'life']], '只看某幾種（不認得的種類名稱丟掉）');
    const byId = Object.fromEntries(lifeOnly.items.map((x) => [x.id, x]));
    eq([byId.fp_life_c1_a.src, byId.fp_life_c1_b.src, byId.fp_life_c1_b.detail, byId.fp_life_c1_b.hidden, byId.fp_life_c1_c.src, byId.fp_goal_c1_g0.src], ['unknown', 'template', '', true, 'ai', 'record'], '每筆標誰寫的；固定句不給內文（只留標題、日期、種類）');
    eq(F.ywLifeView(E(), ch, { before: 'nonsense', limit: '9999' }).experiences.items.length, 6, '亂給的 before 不理、limit 最多 100');
    eq(v.interests, [{ name: '攝影', value: 70, loved: true }, { name: '咖啡', value: 20, loved: false }], '興趣（很喜歡的有標）');
    eq(v.goals, [{ id: 'g1', type: '技能', title: '把攝影練得更好', progress: 2, total: 6, deadline: now + DAY, createdAt: T0 }], '目標與進度');
    eq(v.artifacts.map((x) => [x.id, x.src, x.text, !!x.hidden, !!x.pending]), [['ar-3', 'unknown', '', false, true], ['ar-2', 'template', '', true, false], ['ar-1', 'ai', '那天很安靜', false, false]], '作品全部（新到舊）；固定句不給內文；還沒寫的標出來');
    eq([v.dreams.length, v.dreams[0].id, v.dreams[0].hidden, v.dreams[0].text, v.dreams[1].src, v.dreams[2].src], [14, 'd15', true, '', 'ai', 'unknown'], '夢：最近 14 個；固定句不給內文；舊的 unknown');
    eq([v.engine.chatted, v.engine.model, v.engine.dailyLife, v.engine.started, v.engine.why], [false, true, true, true, ['unchatted']], '資料可能是空的原因：還沒在私聊說過話');
    const conv = 'cv1';
    seed(db, 'conversations', { id: conv, type: 'direct', members: J(['c1']), created_at: T0 });
    seed(db, 'messages', { id: 'msg1', conversation_id: conv, sender: 'user', content: '嗨', created_at: T0 });
    eq(F.ywLifeView(E(), ch, {}).engine.why, [], '說過話、接了模型、主動找你開著：沒有空的理由');
    eq(F.ywLifeView(E({ model: 'mock', init: { ok: false, why: 'off' } }), { ...ch, data: { ...ch.data, emotion: { off: true } } }, {}).engine, { npc: false, emotion: false, chatted: true, model: false, dailyLife: false, lifeWhy: 'off', started: true, since: T0, why: ['emotionOff', 'noModel', 'lifeOff'] }, '情緒引擎關著、沒有真的模型、「主動找你」關著：照實列出');
    const none = F.ywLifeView(E(), { id: 'c3', name: '新來的', kind: 'custom', data: {} }, {});
    eq([none.engine.started, none.engine.why, none.artifacts, none.growth.self, none.experiences.items, none.story.timeline], [false, ['unchatted', 'notStarted'], [], [], [], []], '還沒開始的角色：全部是空的，原因寫著');
    eq(F.ywLifeView(E(), { id: 'npc:lin', name: '林叔', kind: 'npc', data: {} }, {}).engine.why, ['npc', 'unchatted', 'notStarted'], 'NPC：寫著是 NPC');
    ok(dump(db).length > 0 && streamed === 0, '讀了好幾次也沒有叫模型');
    const life = fn('ywLifeView') + fn('ywLifeRel');
    ok(!/\.run\(|\.tx\(|P\$\(|qwA\(|QAA\(|\bjn\(|\bLY\(|\bRS\(|\bGZ\(|_C\(|\.stream\(|\.complete\(/.test(life), '程式裡沒有寫資料庫、跑生活循環、補建關係或叫模型的呼叫');
    ok(src.includes('i.get("/api/characters/:id/life", roleHandler("get_role_life"))') &&
      /get_role_life: \(c\) => \{[\s\S]{0,300}ywLifeView\(A, E, \{ before: c\.req\.query\("before"\), kinds: c\.req\.query\("kinds"\), limit: c\.req\.query\("limit"\) \}\)/.test(src), '路由 GET /api/characters/:id/life 接到 ywLifeView（before、kinds、limit）');
  }

  section('生命檔案：查看來源、這段不對（L2）');
  {
    const db = mkDb(), now = T0 + 40 * DAY, at = T0 + 10 * DAY;
    let streamed = 0;
    const E = (o = {}) => ({ db, now: () => new Date(now), data: { tuning: TU }, llm: { get: () => ({ name: 'openai', stream: () => { streamed++; throw new Error('不能叫模型'); } }) }, longTerm: o.longTerm });
    const ch = { id: 'c1', name: '阿澈', kind: 'custom', data: {} };
    const mem = (id, content, t, extra = {}) => seed(db, 'memories', { id, character_id: extra.cid || 'c1', kind: extra.kind || 'event', content, state: extra.state || '', source: 'chat', created_at: t, superseded_by: extra.sup || null, retracted_at: extra.ret || null, fixed_at: extra.fixed || null });
    // 一次整理：記下 m1（後來更正成 m1b，再更正成 m1c）、m2（後來刪掉）；同一刻另一則「待你同意」的不算；夢不算；別的角色、太早的不算
    mem('m1', '週三練琴', at - 4, { sup: 'm1b', ret: at + DAY, fixed: at + DAY });
    mem('m1b', '週四練琴', at + DAY, { sup: 'm1c', ret: at + 2 * DAY, fixed: at + 2 * DAY });
    mem('m1c', '週五練琴', at + 2 * DAY);
    const grant={id:'c2',roleStamp:{v:1,profile:'profile-c2',born:T0,revision:'second-life'}};
    db.run("UPDATE memories SET scope='some',scope_to=? WHERE id='m1c'",J({v:1,ids:['c2'],roles:[grant]}));
    mem('m2', '喜歡烏龍茶', at - 2, { ret: at + 3 * DAY });
    mem('m3', '還沒同意的', at - 1, { state: '待你同意', ret: at - 1 });
    mem('m4', '夢到海', at - 1, { kind: 'dream' });
    mem('m5', '別人的', at - 1, { cid: 'c2' });
    mem('m6', '很早以前', at - 60e3);
    // 另一次整理（隔天）：更正了 m1（fixed_at 在這一刻）＝「更正了 1 件事」那筆足跡對到的是現在的版本 m1c
    const fps = [['fp_mem', 'memory', '記下了 2 件事', '週三練琴；喜歡烏龍茶', at, null], ['fp_fix', 'memory', '更正了 1 件事', '舊的版本留在記憶館裡，標成已更正', at + DAY + 2, null],
      ['fp_sea', 'life', '和你一起去了海邊', '🗺️', at + 5 * DAY, null], ['fp_call', 'call', '和你通了電話', '', at + 6 * DAY, null], ['fp_tpl', 'life', '散步', '固定句', at + 7 * DAY, 'template'], ['fp_x', 'life', '別人的足跡', '', at, null]];
    for (const [id, kind, title, detail, t, s] of fps) seed(db, 'footprints', { id, character_id: id === 'fp_x' ? 'c2' : 'c1', kind, title, detail, created_at: t, src: s });
    seed(db, 'footprints', { id: 'fp_life_c1_1', character_id: 'c1', kind: 'life', title: '拍了晚霞', detail: '天空很紅', created_at: at + 8 * DAY, src: 'template' });

    const L = F.ywLifeMemLinks(E(), 'c1', at);
    eq(L.map((x) => [x.from.id, x.now.id]), [['m1', 'm1c'], ['m2', 'm2']], '記憶足跡對到同一次整理寫的記憶（沿著更正找到現在的版本）；待你同意、夢、別的角色、時間對不上的不算');
    eq(F.ywLifeMemLinks(E(), 'c1', at + DAY + 2).map((x) => x.now.id), ['m1c'], '「更正了 N 件事」對到那時被更正的記憶，顯示現在的版本');

    const before = dump(db); db.writes.length = 0;
    const v = F.ywLifeView(E(), ch, {});
    const mItem = v.experiences.items.find((x) => x.id === 'fp_mem');
    eq([mItem.mem, v.experiences.items.find((x) => x.id === 'fp_sea').mem, v.experiences.hidden], [{ n: 2, changed: true }, undefined, 0], '經歷：記憶足跡帶「幾則、後來有沒有改過」，其他足跡不帶；還沒有拿掉的');
    const so = F.ywLifeSource(E(), ch, 'fp_mem');
    ok(so.memories.every(m=>!('scopeTo' in m || 'scopeRoles' in m)) && !J(so).includes('profile-c2'),
      '查看來源不附上記憶收件人或身分標記');
    eq(so.memories.map((m) => [m.id, m.content, m.was, m.retracted, m.locked]), [['m1c', '週五練琴', '週三練琴', false, false], ['m2', '喜歡烏龍茶', null, true, false]], '查看來源：記憶的現在版本、原本記成什麼、刪掉了沒');
    eq([so.footprint.id, so.footprint.kind, so.footprint.src, so.hidden, so.longTerm], ['fp_mem', 'memory', 'record', null, true], '查看來源：這筆足跡本身、誰寫的、還沒拿掉、長期記憶開著');
    eq([F.ywLifeSource(E(), ch, 'fp_x'), F.ywLifeSource(E(), ch, ''), F.ywLifeSource(E(), ch, null)], [null, null, null], '別的角色的足跡、空的編號：找不到（路由回 404）');
    eq(F.ywLifeSource(E(), ch, 'fp_life_c1_1').footprint, { id: 'fp_life_c1_1', kind: 'life', title: '拍了晚霞', detail: '', at: at + 8 * DAY, src: 'template', hidden: true }, '固定句的足跡：來源裡也不給內文');
    eq(F.ywLifeSource(E(), ch, 'fp_sea').memories, [], '不是記憶的足跡：沒有記憶');
    F.setLocks({ m2: true });
    ok(F.ywLifeSource(E(), ch, 'fp_mem').memories.find((m) => m.id === 'm2').locked === true, '記憶館鎖住的那則標出來（畫面上不能改）');
    F.setLocks({});
    ok(streamed === 0 && db.writes.length === 0 && dump(db) === before, '看經歷、查看來源：沒有寫資料庫、沒有叫模型', db.writes);

    // 這段不對：拿掉（可以寫哪裡不對）
    eq(F.ywLifeHide(E(), 'c1', 'fp_x', ''), { status: 404, error: '找不到這筆經歷，可能已經不在了' }, '別的角色的足跡不能拿掉');
    eq(F.ywLifeHide(E(), 'c1', 'fp_sea', 'x'.repeat(301)).status, 400, '哪裡不對最多 300 字');
    eq(F.ywLifeHide(E(), 'c1', 'fp_sea', { a: 1 }).status, 400, '哪裡不對只收文字');
    let threw = false;
    try { F.ywLifeHide(E(), 'c1', 'fp_sea', '這是我的密碼 1234'); } catch (e) { threw = e.constructor.name === 'ZE' && /密碼/.test(e.message); }
    ok(threw && db.getSetting('life:hidden:c1', null) === null, '寫不進記憶的內容（密碼）：整個不拿掉（同一個交易）');
    const h1 = F.ywLifeHide(E(), 'c1', 'fp_sea', '  那天是去山上  ');
    const noteRow = db.get("SELECT * FROM memories WHERE source = 'user' AND character_id = 'c1'");
    eq([h1.ok, h1.hidden, h1.memory && h1.memory.content, noteRow.kind, noteRow.importance], [true, 1, '關於「和你一起去了海邊」：那天是去山上', 'fact', 4], '拿掉＋寫哪裡不對：存成一則你寫的記憶（事實、重要度 4）');
    const set1 = db.getSetting('life:hidden:c1', null);
    eq([set1.length, set1[0].id, set1[0].mem, set1[0].at], [1, 'fp_sea', noteRow.id, now], '拿掉的清單存在設定 life:hidden:c1（足跡編號、時間、記憶編號）');
    ok(!!db.get("SELECT 1 FROM footprints WHERE id = 'fp_sea'"), '足跡本身沒有刪');
    eq(F.ywLifeHide(E(), 'c1', 'fp_sea', '再一次').already, true, '同一筆再拿掉一次：不重複、不多寫記憶');
    eq(db.get("SELECT COUNT(*) n FROM memories WHERE source = 'user'").n, 1, '（只有一則你寫的記憶）');
    const h2 = F.ywLifeHide(E({ longTerm: false }), 'c1', 'fp_call', '');
    eq([h2.hidden, h2.memory, h2.longTerm], [2, null, false], '沒寫哪裡不對：只拿掉，不寫記憶；長期記憶關著照實回');
    const v2 = F.ywLifeView(E(), ch, {});
    eq([v2.experiences.items.map((x) => x.id), v2.experiences.total, v2.experiences.counts, v2.experiences.hidden],
      [['fp_life_c1_1', 'fp_tpl', 'fp_fix', 'fp_mem'], 4, { life: 2, memory: 2 }, 2], '生命檔案的經歷：拿掉的不在列表、各種類筆數、總數裡，另外回拿掉了幾筆');
    eq(F.ywLifeView(E(), ch, { kinds: 'call' }).experiences.items, [], '只看某一種也不含拿掉的');
    let pg = F.ywLifeView(E(), ch, { limit: '1' }).experiences, seen = [];
    while (pg) { seen.push(...pg.items.map((x) => x.id)); pg = pg.next ? F.ywLifeView(E(), ch, { limit: '1', before: pg.next }).experiences : null; }
    eq(seen, ['fp_life_c1_1', 'fp_tpl', 'fp_fix', 'fp_mem'], '翻頁也跳過拿掉的、不漏不重複');
    eq(F.ywLifeSource(E(), ch, 'fp_sea').hidden, { at: now, mem: noteRow.id }, '查看來源：拿掉的那筆標「已經拿掉」');
    const hv = F.ywLifeHiddenView(E(), 'c1');
    eq([hv.max, hv.items.map((x) => [x.id, x.memory && x.memory.content])], [500, [['fp_call', null], ['fp_sea', '關於「和你一起去了海邊」：那天是去山上']]], '拿掉的經歷清單：最近拿掉的在前面（同一刻照拿掉的順序），每筆和你寫的那則記憶');

    // 復原
    const u1 = F.ywLifeUnhide(E(), 'c1', 'fp_sea');
    eq([u1.ok, u1.memory && u1.memory.id], [true, noteRow.id], '復原：回報你寫的記憶還在');
    ok(!!db.get('SELECT 1 FROM memories WHERE id = ? AND retracted_at IS NULL', noteRow.id), '復原不會刪掉你寫的記憶');
    eq(F.ywLifeView(E(), ch, {}).experiences.hidden, 1, '復原之後少一筆拿掉的');
    eq(F.ywLifeUnhide(E(), 'c1', 'fp_sea').already, true, '再復原一次：沒事');
    F.ywLifeUnhide(E(), 'c1', 'fp_call');
    eq(db.get("SELECT COUNT(*) n FROM settings WHERE key = 'life:hidden:c1'").n, 0, '全部復原：設定拿掉');
    eq(F.ywLifeView(E(), ch, {}).experiences.total, 6, '全部回到經歷');

    // 讀不懂的設定不會讓頁面壞掉；上限滿了照實說，不擠掉舊的
    db.setSetting('life:hidden:c1', [{ id: 'fp_sea', at: 1 }, { id: 'fp_sea', at: 2 }, null, { id: 3 }, 'x']);
    eq(F.ywLifeHidden(E(), 'c1'), [{ id: 'fp_sea', at: 1, mem: null }], '設定裡的怪資料、重複的會被略過');
    db.run("UPDATE settings SET value = '{壞掉' WHERE key = 'life:hidden:c1'");
    eq([F.ywLifeHidden(E(), 'c1'), F.ywLifeView(E(), ch, {}).experiences.total], [[], 6], '設定讀不懂：當成沒有拿掉的（頁面照樣能看）');
    db.setSetting('life:hidden:c1', Array.from({ length: F.ywLifeHideMax }, (_, i) => ({ id: 'old' + i, at: i })));
    const full = F.ywLifeHide(E(), 'c1', 'fp_sea', '');
    eq([full.status, db.getSetting('life:hidden:c1').length], [409, F.ywLifeHideMax], '拿掉的滿 500 筆：照實回錯，不擠掉舊的');
    db.run("DELETE FROM settings WHERE key = 'life:hidden:c1'");
    ok(streamed === 0, '整段沒有叫模型');

    // 程式：路由、只讀的部分、回來時的話題、刪角色
    const life = fn('ywLifeSource') + fn('ywLifeHidden') + fn('ywLifeMemLinks') + fn('ywLifeHiddenView');
    ok(!/\.run\(|\.tx\(|setSetting\(|\.stream\(|\.complete\(|\bLY\(|\bjn\(/.test(life), '查看來源、拿掉的清單：程式裡沒有寫資料庫或叫模型');
    ok(['i.get("/api/characters/:id/life/source"', 'i.get("/api/characters/:id/life/hidden"', 'i.post("/api/characters/:id/life/hide"', 'i.post("/api/characters/:id/life/unhide"'].every((x) => src.includes(x)), '四條路由都在');
    ok(/ywHid = new Set\(ywLifeHidden\(e, A\)\.map\(\(g\) => g\.id\)\)[\s\S]{0,260}!ywHid\.has\(g\.id\)/.test(src.slice(src.indexOf('\nasync function vxA('), src.indexOf('\n}', src.indexOf('\nasync function vxA(') + 1))), '回來時的話題（vxA 從最近的足跡挑）跳過拿掉的');
    // Run the production deletion transaction. Exact ownership matters
    // when imported ids contain ':' or a complete sibling id.
    // 使用正式的附件清理及 SQLite 查詢。只替換計時器和虛擬上傳目錄，
    // 讓交易失敗、回來重試與排程真的執行分別可驗證。
    const files = new Set(['fd_only.txt','va_only.webm','fd_shared.txt','va_retry.webm','cover.png']);
    let sweep = null;
    const uploadEnv = {
      Lo:crypto, ywMemoryChanged(){}, ywTpChanged(){}, ywGuestChanged(){},
      clearTimeout(){ sweep = null; }, setTimeout(fn){ sweep = fn; return 1; },
      gF:false, ywRestoreTransaction:false, ywLoadOk:true, ywBurstCurrent:e=>e.db===local,
      ywUpFresh:new Set(['/uploads/va_retry.webm']),
      Xs:{join:(root,name)=>root+'/'+name},
      Dn:{
        existsSync:path=>path==='test/uploads', readdirSync:()=>[...files],
        unlinkSync:path=>files.delete(path.slice('test/uploads/'.length))
      }
    };
    const remove=vm.runInNewContext([
      line('let ywUpTimer = '),fn('ywUpSweep'),
      line('function ywWeekKey('),line('function ywOncePrefix('),line('const ywTpLinkPrefix='),
      ...['st','Ze','ywDayRevision','ywDreamRoleKey','ywTpForget','IMA','ywForgetRoleSettings',
          'ywScopeList','ywPackScope','ywRetireRecipient','CMA'].map(name=>fn(name)),
      'CMA'
    ].join('\n'),uploadEnv);
    const own='life:hidden:c1', keep=['life:hidden:c1:other','life:hidden:other:c1','custom:life:hidden:c1'];
    const local=mkDb();
    for(const id of ['c1','c1:other','other:c1'])seed(local,'characters',{id});
    const notifications=[];
    const env={db:local,cfg:{dataDir:'test'},bus:{publish:event=>notifications.push(event)}};
    // 同一次刪除要處理舊式名單、指定過新身分的名單和更正前的版本。
    const other={id:'c1:other',roleStamp:{v:1,profile:'c1:other',born:T0,revision:'keep'}};
    const retired={id:'c1',roleStamp:{v:1,profile:'profile-c1',born:T0,revision:'retired'}};
    const grants=J({v:1,ids:['c1','c1:other'],roles:[retired,other]});
    const seedGrant=(id,scope_to,extra={})=>seed(local,'memories',{
      id,character_id:'other:c1',content:'讀書會',created_at:T0,scope:'some',scope_to,...extra
    });
    seedGrant('named',grants);
    seedGrant('prior',J(['c1','c1:other']),{retracted_at:T0+1});
    seedGrant('only',J(['c1']));
    const scopes=()=>local.all("SELECT id,scope,scope_to FROM memories WHERE character_id='other:c1' ORDER BY id");
    const originalGrants=scopes();
    for (const [id,role,docs] of [['drop','c1',['only','shared']],['branch','other:c1',['shared']]]) {
      seed(local,'conversations',{id,type:'direct',members:J([role]),created_at:T0});
      const meta={files:docs.map(name=>({url:'/uploads/fd_'+name+'.txt'}))};
      if(id==='drop')meta.audio={url:'/uploads/va_only.webm'};
      seed(local,'messages',{id:'m_'+id,conversation_id:id,sender:'user',content:'文件',created_at:T0,meta:J(meta)});
    }
    for(const key of [own,...keep])local.setSetting(key,[{id:'fp_sea',at:1}]);
    local.raw.exec("CREATE TRIGGER cut_life BEFORE DELETE ON characters BEGIN SELECT RAISE(ABORT,'test rollback'); END");
    let aborted=false;
    try { remove(env,'c1'); } catch(err) { aborted=/test rollback/.test(err.message); }
    ok(aborted && local.getSetting(own)?.[0]?.id==='fp_sea','刪除中斷時保留原先的隱藏清單');
    ok(sweep===null && files.size===5 && local.get("SELECT id FROM messages WHERE id='m_drop'"),'刪除回滾不清附件、不排清理任務');
    eq(scopes(),originalGrants,'刪除回滾還原目前與舊版的記憶授權');
    eq(notifications,[],'回滾不通知其他角色');
    local.raw.exec('DROP TRIGGER cut_life');
    remove(env,'c1');
    ok(!local.get('SELECT id FROM characters WHERE id=?','c1') && !local.get('SELECT key FROM settings WHERE key=?',own),
      '刪掉角色時連拿掉的清單一起刪');
    ok(keep.every(k=>local.getSetting(k)?.[0]?.id==='fp_sea'),'保留同前綴與同後綴角色的隱藏清單及自訂設定');
    eq(scopes(),[
      {id:'named',scope:'some',scope_to:J({v:1,ids:['c1:other'],roles:[other]})},
      {id:'only',scope:null,scope_to:null},
      {id:'prior',scope:'some',scope_to:J(['c1:other'])}
    ],'移除指向已刪角色的授權，保留其餘收件人的身分標記');
    eq(local.get("SELECT content,retracted_at FROM memories WHERE id='prior'"),
      {content:'讀書會',retracted_at:T0+1},'清理授權不更動原文或復原已收回的記憶');
    eq(notifications,[{type:'memory_change',characterId:'other:c1'}],'同一位記憶擁有者只收到一次通知');
    ok(typeof sweep==='function' && files.size===5,'交易成功後排程核對附件');
    sweep();
    eq([...files].sort(),['cover.png','fd_shared.txt','va_retry.webm'],'只清失去引用的文件和原聲，分支共用、待重送及其他檔案都留下');
    local.raw.close();
  }
} catch (e) {
  fail++; failed.push('測試中斷：' + (e && e.message));
  console.log('  ✗ 測試中斷：' + (e && e.stack || e));
}

console.log('\n結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
