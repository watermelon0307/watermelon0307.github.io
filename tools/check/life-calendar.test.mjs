#!/usr/bin/env node
/* 共用的行事曆 GET /api/life/calendar 與訂閱的行事曆 /api/calendar.ics（2026-12-17）：Node 測試——不開瀏覽器、不連網路、不叫模型
   用法：node tools/check/life-calendar.test.mjs
   直接跑 index.app.js 裡的程式（照名字切出來）和 yw-taphone.js，資料庫用 Node 內建的 SQLite（資料表結構是 index.app.js 的 ECA＋QCA 遷移）。
   這台「裝置」的時區固定成 Asia/Shanghai；其中一位 TA 住在 Asia/Tokyo（差一小時），另一段用 America/New_York 測夏令時間。
   - 每一種來源都出現、src／gen／label 對（待辦、計畫、提醒、約會、行程、生日、紀念日；ANGEL 事件等 an_events 有 starts_at 才出現）
   - 日期範圍：含兩端、跨時區的行程換算成你的日期再篩、整天的事、空的範圍、格式錯、太長
   - 只讀：讀行程不排行程（跟主畫面 ?peek=1 一樣）——不寫 daily、不寫任何一列、不叫模型
   - 身分：char= 只給跟這位角色有關的（你的待辦、別的角色的提醒和行程都不給）；還沒到能看行程的關係只說原因；範本行程、內心話不給
   - 分頁：limit／next 一頁一頁拿，不漏不重複
   - .ics：內容正好是 API 那一段（ywLifeCalIcsQuery）的每一筆，UID 沿用舊的寫法；舊匯出有的（14 天內）新的都有 */
process.env.TZ = 'Asia/Shanghai';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { A } from './angel-test-db.mjs';
import { createHash } from 'node:crypto';
import { openFinder } from '../../os/finder/catalog.mjs';
import assert from 'node:assert/strict';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const phoneCalendar = read('yw-phone-routes.mjs');
const host = read('index.app.js'), daily = read('yw-life-routes.mjs');
const src = host + '\n' + daily, tpSrc = read('yw-taphone.js'), angelSrc = read('yw-angel.js');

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

/* ---------- 真的資料表結構＋遷移 ---------- */
const ECA = (() => { const a = src.indexOf('ECA = `'), b = src.indexOf('`, QCA = [', a); if (a < 0 || b < 0) throw new Error('找不到資料表結構'); return src.slice(a + 7, b); })();
const QCA = (() => {
  const a = src.indexOf('QCA = [', src.indexOf('ECA = `')), b = src.indexOf('];', a), ctx = {};
  vm.runInNewContext('var QCA = ' + src.slice(a + 6, b + 1) + ';\n' + [...src.matchAll(/^QCA\.push\((\[[^\n]*?\])\);/gm)].map((m) => 'QCA.push(' + m[1] + ');').join('\n') + '\nthis.Q = QCA;', ctx);
  return ctx.Q;
})();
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
  const db = {
    raw, writes: [],
    all: (s, ...a) => raw.prepare(s).all(...a).map((r) => ({ ...r })),
    get: (s, ...a) => { const r = raw.prepare(s).get(...a); return r ? { ...r } : r; },
    run: (s, ...a) => { db.writes.push(s); raw.prepare(s).run(...a); },
    getSetting: (k, d) => { const r = raw.prepare('SELECT value FROM settings WHERE key = ?').get(k); if (!r) return d; try { return JSON.parse(r.value); } catch { return d; } },
    setSetting: (k, v) => { db.writes.push('setSetting ' + k); raw.prepare('INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)').run(k, JSON.stringify(v)); }
  };
  return db;
}
function seed(db, table, vals) {
  const cols = db.raw.prepare(`PRAGMA table_info(${table})`).all(), row = { ...vals };
  for (const c of cols) if (row[c.name] === undefined && c.notnull && c.dflt_value == null && !c.pk) row[c.name] = /INT|REAL/i.test(c.type) ? 0 : 'x';
  const ks = Object.keys(row);
  db.raw.prepare(`INSERT INTO ${table}(${ks.join(',')}) VALUES(${ks.map(() => '?').join(',')})`).run(...ks.map((k) => row[k]));
}
const tableRows = (db) => db.raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((t) => t.name + ':' + db.raw.prepare(`SELECT COUNT(*) n FROM "${t.name}"`).get().n).join(',');

/* ---------- 後端：照名字切出來的函式＋最少的替身 ---------- */
const SERVER = [
  line('const ywLifeCalSrcs = '), line('const ywLifeCalLabels = '), line('const ywLifeCalMaxDays = '), line('const ywLifeCalIcsQuery = '),
  'ywLifeCalYmd', 'ywLifeCalHm', 'ywLifeCalWall', 'ywLifeCalAngel', 'ywHistoryLimit', line('const ywSideOf = '), line('const ywMainSql = '),
  'ywCalendarGates', 'ywCalendarSchedules', 'ywLifeCalendar', 'ywLifeCalRoute', 'ywLifeCalIcs', 'ZvA',
  line('const ywCplDay = '), line('const ywDaysKey = '), 'ywCplDn', 'ywCplDs', 'ywCplToday', 'ywCplYearDay', 'ywCplStart', 'ywCplData', 'ywCplSave', 'ywCplClip',
  'ywDayClean', 'ywDayDate', 'ywDaysRaw', 'ywDaysOwn', 'ywDaysCouple', 'ywDayTitle', 'ywDayNext', 'ywDaysChar', 'ywDaysList', 'ywDayHints', 'ywDaysPut', 'ywDaysInput', 'ywDaysWrite',
  'Ye', 'Fs', 'st', 'im', 'ub', 'ywDayRows', 'ywDayPublic', 'gJ', 'ywTpSchedSrc', 'pi', 'QS', 'cu', 'Xw', 'Sv', '_vA', 'htA', 'ViA', 'ywPlanHistory', 'sp', 'ab'
].map((x) => x.startsWith('const ') ? x : fn(x)).join('\n');
const STUBS = `
const WE = { schedule: 2 };
const probe = { llm: 0, generate: 0, bg: [] };
function zA(db, id) { const r = db.get("SELECT * FROM characters WHERE id = ?", id); return r ? { ...r, data: JSON.parse(r.data), createdAt: r.created_at } : null; }
function En(db) { return db.all("SELECT * FROM characters WHERE kind <> 'npc' ORDER BY pinned DESC, created_at").map((r) => ({ ...r, data: JSON.parse(r.data), createdAt: r.created_at })); }
function ot(db) { return { ...db.getSetting("user", {}) }; }
// 關係階段：只讀 relationship 那一列（真的 bg 第四個參數是 persist；這裡記下呼叫時有沒有要存）
function bg(e, ch, t, persist = true) { probe.bg.push(persist); return { stage: e.db.get("SELECT stage FROM relationship WHERE character_id = ?", ch.id)?.stage ?? 0 }; }
function mQ(f, tr) { return "到「朋友」就能看 TA 的行程"; }
function wi(e, ch) { return ch.data.track === "bond" ? "bond" : "romance"; }
function SQ(e, id) { return { beach: { id: "beach", name: "海邊", bondName: "海邊散步" } }[id] ?? null; }
function IJ() { return []; }
// 情侶空間：門檻（關係、年齡）是情侶空間自己的事，這裡只看那一列有沒有開；gate=false 模擬現在不能用
const ywCplSetById = new Map([["ember", {}]]), d7 = {};
let ywSeq = 0;
function Ze(p) { return p + (++ywSeq); }
function ywCplLive(e, id) { const row = e.db.get("SELECT * FROM couple_spaces WHERE character_id = ? AND status = 'active'", id); return row && !probe.coupleOff ? { row, ch: zA(e.db, id) } : null; }
function sc(e, id, t) { const c = zA(e.db, id); e.db.run("UPDATE characters SET data = ? WHERE id = ?", JSON.stringify({ ...c.data, ...t.data }), id); return zA(e.db, id); }
// 會排行程、會叫模型的地方：行事曆一次都不能碰
function Wo() { probe.generate++; throw new Error("Wo should not run"); }
function QNA() { probe.generate++; throw new Error("QNA should not run"); }
`;
const S = vm.createContext({ console, Buffer, Intl });
vm.runInContext(tpSrc, S);
vm.runInContext(STUBS + SERVER + '\nthis.F = { ywLifeCalendar, ywLifeCalRoute, ywLifeCalIcs, ywLifeCalWall, ywLifeCalAngel, ywLifeCalIcsQuery, ywLifeCalSrcs, ywDaysList, ywDayHints, ywDaysWrite, ywDayNext, ZvA, ViA, htA, ab, ub, Ye, probe };', S);
const F = S.F, probe = F.probe;

/* 舊的匯出（2026-12-17 以前的 ZvA，原樣）：用來確認舊的有的，新的都還在 */
const legacyZvA = vm.runInContext(`(function (e) {
  const A = e.now(), t = [];
  for (const n of ub(e, false)) n.dueAt && t.push({ uid: n.id, title: n.title, start: new Date(n.dueAt), description: n.note, alarmMin: 30 });
  const i = e.db.all("SELECT id, run_at, payload, character_id FROM jobs WHERE type = 'reminder' AND status = 'pending'");
  for (const n of i) {
    const s = JSON.parse(n.payload), a = zA(e.db, n.character_id)?.name ?? "TA";
    t.push({ uid: n.id, title: a + (s.kind === "call" ? "打電話叫你" : "提醒你") + "：" + (s.label ?? ""), start: new Date(n.run_at), description: s.reason, alarmMin: 0 });
  }
  for (const n of ab(e).filter((s) => s.active)) {
    let s = new Date(A);
    for (let a = 0; a < 14; a++) {
      const r = htA(n, s);
      if (!r || r.getTime() - A.getTime() > 14 * 864e5 || (t.push({ uid: n.id + "-" + r.getTime(), title: "監督：" + n.title, start: r, alarmMin: 0 }), s = new Date(r.getTime() + 6e4), n.repeat === "once")) break;
    }
  }
  return ViA(t, "餘溫", A);
})`, S);

/* ---------- 測試資料 ---------- */
const L = (mo, d, h = 0, mi = 0, y = 2026) => new Date(y, mo - 1, d, h, mi).getTime();
const NOW = L(12, 17, 12, 0);   // 2026-12-17（週四）12:00，上海
function build() {
  const db = mkDb();
  seed(db, 'characters', { id: 'c1', kind: 'custom', name: '沈硯', data: J({ timezone: 'Asia/Tokyo', birthday: '1998-12-20', anniversaries: [{ date: '2024-12-19', label: '第一次見面' }, { date: 'bad' }] }), created_at: L(11, 1), updated_at: L(11, 1) });
  seed(db, 'characters', { id: 'c2', kind: 'custom', name: '江逾白', data: J({ birthday: '12-18' }), created_at: L(11, 2), updated_at: L(11, 2) });
  seed(db, 'characters', { id: 'n1', kind: 'npc', name: '林叔', data: J({ birthday: '12-18' }), created_at: L(11, 3), updated_at: L(11, 3) });
  seed(db, 'relationship', { character_id: 'c1', stage: 3, stage_since: L(11, 1) });
  db.raw.prepare('INSERT INTO settings(key, value) VALUES(?, ?)').run('user', J({ nickname: '你', birthday: '2000-02-29' }));
  // 待辦
  seed(db, 'todos', { id: 'td_a', title: '繳電費', note: '用手機繳', due_at: L(12, 18, 10), created_by: 'user', created_at: L(12, 1) });
  seed(db, 'todos', { id: 'td_b', title: '買一把傘', due_at: L(12, 19, 9), created_by: 'c1', created_at: L(12, 1) });
  seed(db, 'todos', { id: 'td_c', title: '沒有日期的待辦', created_by: 'user', created_at: L(12, 1) });
  seed(db, 'todos', { id: 'td_d', title: '已經做完', due_at: L(12, 18, 8), done_at: L(12, 17, 9), created_by: 'user', created_at: L(12, 1) });
  seed(db, 'todos', { id: 'td_e', title: '月底的事', due_at: L(12, 30, 9), created_by: 'user', created_at: L(12, 1) });
  seed(db, 'todos', { id: 'td_f', title: '過期沒做', due_at: L(12, 10, 9), created_by: 'user', created_at: L(12, 1) });
  // 計畫
  seed(db, 'plans', { id: 'pl_daily', character_id: 'c1', title: '早起喝水', repeat: 'daily', time: '07:30', done_dates: J(['2026-12-18']), active: 1, created_at: L(12, 10, 12) });
  seed(db, 'plans', { id: 'pl_week', character_id: 'c2', title: '寫週記', repeat: 'weekly', time: '21:00', weekday: 1, active: 1, created_at: L(12, 1) });
  seed(db, 'plans', { id: 'pl_once', character_id: 'c1', title: '去看展', repeat: 'once', time: '09:00', date: '2026-12-20', active: 1, created_at: L(12, 1) });
  seed(db, 'plans', { id: 'pl_off', character_id: 'c1', title: '關掉的', repeat: 'daily', time: '22:00', active: 0, created_at: L(12, 1) });
  seed(db, 'plans', { id: 'pl_allday', character_id: 'c1', title: '整天的計畫', repeat: 'once', time: '', date: '2026-12-21', active: 1, created_at: L(12, 1) });
  // TA 答應的提醒、約會
  const job = (id, type, cid, at, payload, status = 'pending') => seed(db, 'jobs', { id, type, character_id: cid, run_at: at, payload: J(payload), status, created_at: L(12, 1) });
  job('j_r1', 'reminder', 'c1', L(12, 18, 8), { kind: 'message', label: '喝水', reason: '對方請你這個時間提醒他：喝水' });
  job('j_r2', 'reminder', 'c2', L(12, 19, 22), { kind: 'message', label: '提醒', reason: '對方請你這個時間提醒他：交報告' });
  job('j_r3', 'reminder', 'c1', L(12, 16, 8), { kind: 'call', label: '起床' }, 'done');
  job('j_r4', 'reminder', 'c1', L(12, 18, 9), { kind: 'message', label: '取消的' }, 'cancelled');
  job('j_r5', 'reminder', 'c1', L(12, 20, 18, 30), { kind: 'message', label: '約會：海邊', reason: '和對方約好去「海邊」，快到了' });
  job('j_d1', 'date_start', 'c1', L(12, 20, 19), { sceneId: 'beach' });
  job('j_d2', 'date_start', 'c1', L(12, 21, 19), { sceneId: 'nowhere' });
  // 已經排好的行程（c1 在東京）：12-18 AI 寫的（有內心話）、12-19 東京 00:30（上海 12-18 23:30）、12-20 是範本
  const sched = (date, ref, rows) => seed(db, 'daily', { date, kind: 'schedule', ref, data: J(rows) });
  sched('2026-12-18', 'c1', [{ time: '12:00', activity: '午餐', place: '公司樓下', mood: '餓', inner: '祕密內心話XYZ', busy: false }, { time: '07:30', activity: '起床', place: '家', mood: '睏', inner: '不想起床的內心話', busy: false }]);
  sched('2026-12-19', 'c1', [{ time: '00:30', activity: '深夜還在畫圖', place: '家', mood: '專心', inner: '另一句內心話' }]);
  sched('2026-12-20', 'c1', [{ time: '08:00', activity: '範本的起床', place: '家', source: 'local' }]);
  sched('2026-12-18', 'c2', [{ time: '09:00', activity: '江逾白的行程', place: '學校', inner: '江的內心話' }]);
  sched('2026-12-18', 'n1', [{ time: '09:00', activity: 'NPC 的行程', place: '店裡' }]);
  return db;
}
const env = (db) => ({ db, data:{tuning:{relationship:{infer:{history:[]}}}}, now: () => new Date(NOW), llm: { get() { probe.llm++; return { name: 'mock' }; } }, bus: { publish() {} } });
const cal = (e, q = {}) => F.ywLifeCalendar(e, q);
const all = (e, q = {}) => {   // 一頁一頁拿完
  const out = [];
  let after = '', n = 0, r;
  do { r = cal(e, { ...q, after, limit: q.limit ?? 500 }); if (r.error) return r; out.push(...r.items); after = r.next; n++; } while (after && n < 1000);
  return { ...r, items: out, pages: n };
};
const ids = (r) => r.items.map((x) => x.id);
const bySrc = (r, s) => r.items.filter((x) => x.src === s);

try {
  section('每一種來源都出現，src／gen／label 照實');
  {
    const db = build(), e = env(db), r = cal(e);
    eq([r.from, r.to, r.tz], ['2026-12-17', '2026-12-23', 'Asia/Shanghai'], '預設今天起 7 天、這台裝置的時區');
    eq(r.counts, { todo: 3, plan: 10, reminder: 2, date: 1, schedule: 3, birthday: 2, anniversary: 1, event: 0 }, '各來源的筆數');
    eq(r.total, 22, '一共 22 筆');
    eq(bySrc(r, 'todo').map((x) => [x.id, x.gen, x.label, x.who, x.char, x.editable, x.done]),
      [['todo:td_d', 'data', '依資料整理', 'user', null, true, true], ['todo:td_a', 'data', '依資料整理', 'user', null, true, false], ['todo:td_b', 'data', '依資料整理', 'user', 'c1', true, false]],
      '待辦：依資料整理、可以改、TA 幫你加的 char 是那位 TA');
    eq(bySrc(r, 'todo').map((x) => x.id), ['todo:td_d', 'todo:td_a', 'todo:td_b'], '待辦照時間排；沒日期、範圍外的不列；做完的照列（done）');
    eq(bySrc(r, 'todo').find((x) => x.id === 'todo:td_b').ref, { todo: 'td_b', by: 'c1' }, '待辦的 ref 指回 /api/todos/:id，by 是誰加的');
    const plans = bySrc(r, 'plan');
    eq(plans.filter((x) => x.ref.plan === 'pl_daily').map((x) => x.date), ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'], '每天的計畫展開成 7 天');
    eq(plans.find((x) => x.id === 'plan:pl_daily:2026-12-18').done, true, '那天打過卡的：done');
    eq(plans.filter((x) => x.ref.plan === 'pl_week').map((x) => x.date), ['2026-12-21'], '每週一的計畫只在週一');
    eq(plans.filter((x) => x.ref.plan === 'pl_off').length, 0, '停掉的每天計畫不列');
    const ad = plans.find((x) => x.ref.plan === 'pl_allday');
    eq([ad.allDay, ad.time, ad.date, ad.end - ad.at], [true, '', '2026-12-21', 864e5], '沒有時間的計畫是整天的（00:00 到隔天 00:00）');
    eq([plans[0].note, plans[0].gen, plans[0].who, plans[0].editable], ['你的計畫（沈硯 幫你記著）', 'data', 'user', true], '計畫：你的事、依資料整理、可以改、寫著哪位 TA 幫你記著');
    const rem = bySrc(r, 'reminder');
    eq(rem.map((x) => [x.id, x.title, x.note, x.state, x.who, x.whoName]), [
      ['reminder:j_r1', '沈硯會傳訊息提醒你：喝水', '', 'planned', 'c1', '沈硯'],
      ['reminder:j_r2', '江逾白會傳訊息提醒你', '你說：「交報告」', 'planned', 'c2', '江逾白']
    ], '提醒：用 TA 的手機同一套說法（remindTitle／remindSub），不給寫給模型看的 reason');
    ok(!J(r).includes('對方請你'), '寫給模型看的提示句一個字都不給');
    eq(bySrc(r, 'date').map((x) => [x.id, x.title, x.who, x.whoName, x.time]), [['date:j_d1', '約會：海邊', 'both', '你和沈硯', '19:00']], '約好的約會：地點找不到的不列');
    ok(!ids(r).includes('reminder:j_r5'), '約會前那一則提醒：那天已經列了約會就不重複');
    const sc = bySrc(r, 'schedule');
    eq(sc.map((x) => [x.title, x.date, x.time, x.local, x.gen, x.label, x.who]), [
      ['起床', '2026-12-18', '06:30', { date: '2026-12-18', time: '07:30', tz: 'Asia/Tokyo' }, 'ai', 'AI 生成', 'c1'],
      ['午餐', '2026-12-18', '11:00', { date: '2026-12-18', time: '12:00', tz: 'Asia/Tokyo' }, 'ai', 'AI 生成', 'c1'],
      ['深夜還在畫圖', '2026-12-18', '23:30', { date: '2026-12-19', time: '00:30', tz: 'Asia/Tokyo' }, 'ai', 'AI 生成', 'c1']
    ], '行程：AI 生成；東京時間換成你的時間（東京 12-19 00:30＝上海 12-18 23:30），local 留 TA 那邊的時間');
    eq([sc[0].end, sc[1].end, sc[2].end], [sc[1].at, null, null], '行程的 end 是同一天下一段開始的時間');
    eq(sc[0].note, '家', '行程的地點放在 note');
    const bd = bySrc(r, 'birthday');
    eq(bd.map((x) => [x.title, x.date, x.gen, x.label, x.allDay, x.time]), [['江逾白 的生日', '2026-12-18', 'author', '作者設定', true, ''], ['沈硯 的生日', '2026-12-20', 'author', '作者設定', true, '']], 'TA 的生日：作者設定、整天；NPC 的不列');
    eq(bySrc(r, 'anniversary').map((x) => [x.title, x.note, x.date, x.gen, x.who]), [['第一次見面', '你和沈硯的紀念日・2 週年', '2026-12-19', 'author', 'both']], '紀念日：作者設定、幾週年；寫壞的日期不列');
    eq(r.items.every((x) => x.label === { ai: 'AI 生成', data: '依資料整理', author: '作者設定' }[x.gen]), true, '每一筆都有 label，只有三種字');
    eq(r.labels, { ai: 'AI 生成', data: '依資料整理', author: '作者設定' }, '回傳附上三種標示');
    ok(r.items.every((x) => ['todo', 'plan', 'reminder', 'date', 'schedule', 'birthday', 'anniversary', 'event'].includes(x.src)), '每一筆的 src 都是真的出處');
    eq(r.notes.map((x) => [x.char, x.why, x.date ?? null]), [['c1', 'template', '2026-12-20'], ['c2', 'gate', null]], 'notes：沈硯 12-20 的行程是範本、江逾白還沒到能看行程的關係');
    ok(r.notes[0].text.includes('範本') && r.notes[1].text === '到「朋友」就能看 TA 的行程', 'notes 寫著原因');
    ok(!J(r).includes('範本的起床'), '範本行程的內容不給');
    ok(!/內心話/.test(J(r)), 'TA 的內心話（inner）一句都不給');
    ok(!J(r).includes('江逾白的行程') && !J(r).includes('NPC 的行程'), '還沒到階段的 TA、NPC 的行程不給');
    const keys = ['id', 'src', 'gen', 'label', 'title', 'note', 'at', 'end', 'allDay', 'date', 'time', 'who', 'whoName', 'char', 'charName', 'editable', 'done', 'state', 'ref'];
    ok(r.items.every((x) => keys.every((k) => k in x)), '每一筆都有 {id, src, title, at, end, who, editable} 和其他欄位');
    eq(new Set(ids(r)).size, r.items.length, 'id 不重複');
    ok(r.items.every((x, i, a) => !i || a[i - 1].at < x.at || (a[i - 1].at === x.at && a[i - 1].id < x.id)), '照時間排（同一刻照 id）');
  }

  section('只讀：不排行程、不寫資料庫、不叫模型（跟主畫面 ?peek=1 一樣）');
  {
    const db = build(), e = env(db), before = tableRows(db), daily = db.raw.prepare("SELECT COUNT(*) n FROM daily WHERE kind = 'schedule'").get().n;
    probe.llm = 0; probe.generate = 0; probe.bg.length = 0;
    for (const q of [{}, { char: 'c1' }, { char: 'c2' }, { from: '2026-12-01', to: '2026-12-31' }, { open: true }]) cal(e, q);
    F.ywLifeCalIcs(e);
    eq(db.writes, [], '沒有任何一句寫入（run／setSetting）');
    eq(tableRows(db), before, '每張表的列數都沒變');
    eq(db.raw.prepare("SELECT COUNT(*) n FROM daily WHERE kind = 'schedule'").get().n, daily, '沒有多出行程（今天 12-17 沒排的照樣沒排）');
    eq(db.raw.prepare("SELECT COUNT(*) n FROM daily WHERE kind = 'schedule' AND date = '2026-12-17'").get().n, 0, '今天沒有替 TA 排行程');
    eq([probe.llm, probe.generate], [0, 0], '沒叫模型、沒走排行程的 Wo／QNA');
    ok(probe.bg.length > 0 && probe.bg.every((p) => p === false), '關係門檻用 bg(…, false) 只算不存（不補建關係那一列）');
    const body = fn('ywLifeCalendar') + fn('ywLifeCalAngel') + fn('ywLifeCalIcs') + fn('ywLifeCalRoute');
    ok(!/\.run\(|setSetting|\bWo\(|\bQNA\(|\bba\(|\bGZ\(|_C\(|_o\(|llm\.|\.tx\(/.test(body), '程式裡沒有寫資料庫、排行程、會存關係的 ba／_o／GZ、叫模型的呼叫');
  }

  section('日期範圍：含兩端、篩得對、空的範圍、錯的參數');
  {
    const db = build(), e = env(db);
    const one = cal(e, { from: '2026-12-18', to: '2026-12-18' });
    ok(one.items.length > 0 && one.items.every((x) => x.date === '2026-12-18'), '只查 12-18：每一筆都是 12-18', one.items.map((x) => x.date));
    eq(one.items.map((x) => x.id).filter((x) => x.startsWith('schedule:')), ['schedule:c1:2026-12-18:0', 'schedule:c1:2026-12-18:1', 'schedule:c1:2026-12-19:0'], '東京 12-19 凌晨那段算在你的 12-18');
    const n19 = cal(e, { from: '2026-12-19', to: '2026-12-19' });
    ok(!ids(n19).some((x) => x.startsWith('schedule:')), '12-19 那天：東京 12-19 00:30 那段不重複出現');
    const full = all(e, { from: '2026-12-01', to: '2026-12-31' }), weeks = [];
    for (const [a, b] of [['2026-12-01', '2026-12-07'], ['2026-12-08', '2026-12-14'], ['2026-12-15', '2026-12-21'], ['2026-12-22', '2026-12-28'], ['2026-12-29', '2026-12-31']]) weeks.push(...ids(all(e, { from: a, to: b })));
    eq(weeks, ids(full), '一個月一次查＝分成五週查再接起來（不漏、不重複）');
    ok(ids(full).includes('todo:td_f') && ids(full).includes('todo:td_e') && ids(full).includes('reminder:j_r3'), '整個月：過期的待辦、月底的待辦、送出了的提醒都在');
    eq(full.items.find((x) => x.id === 'reminder:j_r3').title, '沈硯打了電話叫你起床', '送出了的提醒：說法是「打了」');
    ok(!ids(full).includes('reminder:j_r4'), '取消的提醒不列');
    eq(full.items.filter((x) => x.ref?.plan === 'pl_daily')[0].date, '2026-12-10', '計畫建立以前的日子不算');
    const empty = cal(e, { from: '2020-01-01', to: '2020-01-07' });
    eq([empty.items, empty.total, empty.next, empty.error], [[], 0, null, undefined], '空的範圍：items 是空的，不是錯誤');
    eq(Object.values(empty.counts).every((n) => n === 0), true, '空的範圍：每種都是 0');
    const lp = cal(e, { from: '2027-02-20', to: '2027-03-05', src: 'birthday' });
    eq(lp.items.map((x) => [x.title, x.date, x.gen]), [['你的生日', '2027-02-28', 'data']], '你的生日 2/29：平年算 2/28，依資料整理');
    eq(cal(e, { from: '1990-12-18', to: '1990-12-31', src: 'birthday', char: 'c1' }).items, [], '寫了年份的生日：出生以前不列');
    eq(cal(e, { from: '2026-12-31', to: '2027-01-02', src: 'birthday,anniversary' }).items, [], '跨年的範圍沒有生日時是空的');
    eq(cal(e, { from: '2026-12-18', to: '2027-12-18', src: 'birthday', char: 'c2' }).items.map((x) => x.date), ['2026-12-18', '2027-12-18'], '跨年的範圍：每年都算到');
    for (const [q, code] of [[{ from: '2026-13-01' }, 400], [{ from: '2026-02-30' }, 400], [{ from: '2026/12/01' }, 400], [{ to: 'x' }, 400],
      [{ from: '2026-12-10', to: '2026-12-09' }, 400], [{ from: '2026-01-01', to: '2027-01-02' }, 400], [{ src: 'nope' }, 400], [{ after: 'zzz' }, 400], [{ char: 'ghost' }, 404]]) {
      const x = cal(e, q);
      eq([x.status, typeof x.error], [code, 'string'], `錯的參數 ${J(q)} → ${code}`);
    }
    eq(cal(e, { from: '2026-01-01', to: '2026-12-31' }).error, undefined, '366 天以內可以');
    eq(cal(e, { src: 'todo, plan ,x' }).src, ['todo', 'plan'], 'src 去掉空白，不認得的忽略');
  }

  section('時區：TA 在別的時區、夏令時間');
  {
    process.env.TZ = 'America/New_York';
    eq(new Date(F.ywLifeCalWall('2027-03-14','02:30','Asia/Taipei')).toISOString(),'2027-03-13T18:30:00.000Z','裝置跳過 02:30 不表示台北也跳過');
    eq(F.ywLifeCalWall('2027-03-14','02:30','America/New_York'),null,'紐約不存在的 02:30 不冒充 03:30');
    eq(F.ywLifeCalWall('2027-03-14','02:30',null),null,'當地沒有時區偏好也略過缺口');
    eq(F.ywLifeCalWall('2027-11-07','01:30','America/New_York'),Date.parse('2027-11-07T05:30Z'),'重複時刻以較早一次為準');
    eq(F.ywLifeCalWall('2027-04-04','01:45','Australia/Lord_Howe'),Date.parse('2027-04-03T14:45Z'),'半小時的重複時段也先取較早一次');
    eq(F.ywLifeCalWall('2027-10-03','02:15','Australia/Lord_Howe'),null,'半小時的缺口不硬移一小時');
    const a = F.ywLifeCalWall('2026-03-08', '03:30', 'Asia/Tokyo'), b = F.ywLifeCalWall('2026-11-01', '15:00', 'Asia/Tokyo');
    eq([new Date(a).toISOString(), new Date(b).toISOString()], ['2026-03-07T18:30:00.000Z', '2026-11-01T06:00:00.000Z'], '裝置在紐約（夏令時間交界那天）：東京的時間換成真的時間點都對');
    process.env.TZ = 'Asia/Shanghai';
    eq(new Date(F.ywLifeCalWall('2026-12-18', '07:30', 'Asia/Tokyo')).toISOString(), '2026-12-17T22:30:00.000Z', '上海裝置：東京 07:30＝UTC 前一天 22:30');
    eq(F.ywLifeCalWall('2026-12-18', '07:30', 'Not/AZone'), L(12, 18, 7, 30), '時區寫錯：當成你這邊的時間');
    eq([F.ywLifeCalWall('2026-12-18', '25:00', null), F.ywLifeCalWall('2026-12-18', 'x', null), F.ywLifeCalWall('2026-12-32', '07:00', null)], [null, null, null], '時間、日期寫壞的不列');
  }

  section('身分：char= 只給跟這位角色有關的');
  {
    const db = build(), e = env(db);
    const c1 = all(e, { char: 'c1', from: '2026-12-01', to: '2026-12-31' }), c2 = all(e, { char: 'c2', from: '2026-12-01', to: '2026-12-31' });
    ok(c1.items.length > 0 && c1.items.every((x) => x.char === 'c1'), 'char=c1：每一筆都跟沈硯有關');
    ok(c2.items.length > 0 && c2.items.every((x) => x.char === 'c2'), 'char=c2：每一筆都跟江逾白有關');
    ok(!ids(c1).some((x) => ['todo:td_a', 'todo:td_e', 'todo:td_f'].includes(x)) && !c1.items.some((x) => x.id === 'birthday:user:2027-02-28'), 'char=c1：你自己的待辦、你的生日不給');
    ok(!ids(c1).includes('reminder:j_r2') && !ids(c1).includes('plan:pl_week:2026-12-21'), 'char=c1：別的角色的提醒、計畫不給');
    ok(!ids(c2).some((x) => x.includes('c1') || ['todo:td_b', 'reminder:j_r1', 'date:j_d1'].includes(x)), 'char=c2：沈硯的行程、提醒、約會、TA 幫你加的待辦都不給');
    eq(c2.notes.map((x) => [x.char, x.why]), [['c2', 'gate']], 'char=c2：只有江逾白自己的原因');
    ok(!J(c2).includes('沈硯'), 'char=c2：整份回傳裡沒有沈硯的名字');
    const npc = cal(e, { char: 'n1', from: '2026-12-18', to: '2026-12-18', src: 'birthday,schedule' });
    eq([npc.items.map((x) => x.title), npc.notes.map((x) => [x.char, x.why])], [['林叔 的生日'], [['n1', 'gate']]], '直接問 NPC 才給 NPC 的生日；行程照樣過關係門檻');
  }

  section('open=1：還沒做完、還沒過去的');
  {
    const db = build(), e = env(db), r = all(e, { open: true, from: '2026-12-01', to: '2026-12-31' });
    ok(ids(r).includes('todo:td_f'), '過期沒做的待辦還在（還是要做）');
    ok(!ids(r).includes('todo:td_d') && !ids(r).includes('reminder:j_r3') && !ids(r).includes('plan:pl_daily:2026-12-18'), '做完的待辦、送出了的提醒、打過卡的計畫不在');
    ok(!r.items.some((x) => x.src !== 'todo' && x.at <= NOW && !x.allDay), '已經過去的（待辦以外）不在');
    ok(!ids(r).includes('plan:pl_daily:2026-12-17') && ids(r).includes('plan:pl_daily:2026-12-19'), '今天 07:30 已經過了不在，之後的在');
    ok(r.items.every((x) => !x.done), '沒有 done 的');
  }

  section('分頁：limit／next 一頁一頁拿');
  {
    const db = build(), e = env(db), full = cal(e, { from: '2026-12-01', to: '2026-12-31', limit: 500 });
    const paged = all(e, { from: '2026-12-01', to: '2026-12-31', limit: 3 });
    eq(ids(paged), ids(full), '每頁 3 筆，接起來跟一次拿完一樣');
    eq(paged.pages, Math.ceil(full.total / 3), '頁數對');
    const p1 = cal(e, { from: '2026-12-01', to: '2026-12-31', limit: 3 });
    eq([p1.items.length, p1.total, typeof p1.next], [3, full.total, 'string'], '第一頁：3 筆、total 是全部、有 next');
    eq(cal(e, { limit: 9999 }).items.length, cal(e, { limit: 500 }).items.length, 'limit 最多 500');
    eq(cal(e, { limit: 'abc' }).items.length, Math.min(200, cal(e, {}).total), 'limit 不是數字就用預設');
    eq(cal(e, { after: '99999999999999:zzz' }).items, [], 'next 在最後面：空的');
    const big = mkDb();
    for (let i = 0; i < 9; i++) seed(big, 'plans', { id: 'p' + i, character_id: 'cx', title: '計畫' + i, repeat: 'daily', time: '08:00', active: 1, created_at: L(1, 1) });
    const eb = env(big), r = all(eb, { from: '2026-01-01', to: '2026-12-31', src: 'plan', limit: 500 });
    eq([r.total, r.items.length, new Set(ids(r)).size, r.pages], [9 * 365, 9 * 365, 9 * 365, 7], '9 個每天的計畫×一年：3285 筆，分 7 頁不漏不重複（同一刻的照 id 排）');
  }

  section('ANGEL 公共事件的掛勾：an_events 有 starts_at 才出現');
  {
    const db = build(), e = env(db);
    eq(F.ywLifeCalAngel(e, 0, 9e15), [], '沒有 an_events 表：空的');
    const da = angelSrc.indexOf('CREATE TABLE IF NOT EXISTS an_events ('), ddl = da < 0 ? '' : angelSrc.slice(da, angelSrc.indexOf(");'", da) + 2).replace(/\\'/g, "'");
    ok(ddl.endsWith(');') && ddl.includes('spread'), '從 yw-angel.js 取到 an_events 的建表句');
    db.raw.exec(ddl);
    db.raw.prepare("INSERT INTO an_events(id, title, body, src, created_at) VALUES('ev1', '市集', '週末市集', 'world', ?)").run(L(12, 1));
    eq(cal(e, { src: 'event' }).items, [], '現在的表沒有 starts_at：不列');
    db.raw.exec('ALTER TABLE an_events ADD COLUMN starts_at INTEGER');
    db.raw.prepare('UPDATE an_events SET starts_at = ?').run(L(12, 19, 15));
    db.raw.prepare("INSERT INTO an_events(id, title, body, src, created_at, starts_at) VALUES('ev2', '你發起的', '', 'user', ?, ?)").run(L(12, 1), L(12, 20, 10));
    db.raw.prepare("INSERT INTO an_events(id, title, body, src, created_at, starts_at, spread) VALUES('ev3', '撤掉的', '', 'user', ?, ?, 2)").run(L(12, 1), L(12, 20, 11));
    const ev = cal(e, { src: 'event' }).items;
    eq(ev.map((x) => [x.id, x.title, x.gen, x.label, x.who]), [['event:ev1', '市集', 'ai', 'AI 生成', 'world'], ['event:ev2', '你發起的', 'data', '依資料整理', 'user']], '加上 starts_at 之後：自動排進來、撤掉的不列、有來源標示');
    eq(cal(e, { src: 'event', char: 'c1' }).items, [], 'char= 時 ANGEL 事件不算在角色身上');
  }

  section('社團・群聊・讀書會：當版回覆、實際報到、時限和存取範圍');
  {
    const db = build(), e = env(db), M = 60000;
    A.migrate(db);
    S.YWAngel = A;
    const query = (q = {}) => cal(e, { src: 'event', ...q });
    seed(db, 'an_communities', { id: 'club', name: '速寫社' });
    seed(db, 'an_members', { community: 'club', account: 'me' });
    seed(db, 'an_posts', { id: 'p', author: 'me', event: 'ex', vis: 'public', text: '臨時貼文', deleted: 0 });
    seed(db, 'an_events', { id: 'ex', title: '河畔小聚', src: 'user', ref: 'p', ver: 2, community: 'club',
      body: 'PRIVATE_BODY', starts_at: NOW, ends_at: NOW + 90 * M });
    seed(db, 'an_rsvp', { event: 'ex', account: 'me', gen: 'user', state: 'yes', ver: 1 });
    seed(db, 'an_rsvp', { event: 'ex', account: 'private-role', gen: 'ai', text: 'PRIVATE_TEXT', state: 'yes', ver: 2 });
    seed(db, 'an_visits', { event: 'ex', account: 'private-role', source: 'rule', ver: 2, arrived_at: NOW, peer: 'PRIVATE_PEER' });
    seed(db, 'an_visits', { event: 'ex', account: 'me', source: 'user', ver: 1, arrived_at: NOW });
    const run = db.raw.prepare.bind(db.raw), first = query().items[0];
    eq(first?.event, { origin: 'club', phase: 'running', answer: 'stale', checkedIn: false, ver: 2 }, '舊版會到和舊版報到不跟著改期，開始瞬間進入進行中');
    ok(first.note.includes('已改期') && !first.note.includes('你說會到') && !/private-role|PRIVATE/.test(J(first)), '不夾帶角色、社團貼文內容、留言和配對記錄');
    eq(query({ open: true }).total, 1, '已開始、還沒結束的活動保留');
    run("UPDATE an_rsvp SET ver=2,state='no' WHERE account='me'").run();
    eq([query({ open: true }).total,query().total],[0,1], '婉拒僅從未結清單移除');
    seed(db, 'an_visits', { event: 'ex', account: 'me', source: 'user', ver: 2, arrived_at: NOW });
    eq(query({ open: true }).items[0]?.event.checkedIn, true, '本次已實際出席，以本人報到為準');
    e.now = () => new Date(NOW + 90*M);
    eq([query({ open: true }).total,query().items[0].state],[0,'finished'], '右開區間：到達結束時間不再是進行中');
    e.now = () => new Date(NOW);
    eq(query({ char: 'c1' }).total,0,'個人參與資料不注入角色手機');
    ok(!F.ywLifeCalIcs(e).includes('河畔小聚'), '日曆訂閱不含社團活動');
    for (const [change,reverse,label] of [
      ["UPDATE an_communities SET archived_at=1","UPDATE an_communities SET archived_at=NULL","封存"],
      ["UPDATE an_members SET account='not-me'","UPDATE an_members SET account='me'","退社"],
      ["UPDATE an_posts SET deleted=1","UPDATE an_posts SET deleted=0","已刪貼文"],
      ["UPDATE an_posts SET vis='private'","UPDATE an_posts SET vis='public'","非公開"],
      ["UPDATE an_events SET spread=2","UPDATE an_events SET spread=0","取消"]
    ]) {
      run(change).run(); eq(query().total,0,label + '活動不列入'); run(reverse).run();
    }
    const at = L(12,17,23,30);
    run("UPDATE an_events SET starts_at=?, ends_at=?").run(at,at+90*M);
    const sameDay = { from:'2026-12-18', to:'2026-12-18' };
    eq(query(sameDay).total,0,'預設依開始日，不影響原本 API 與訂閱');
    const continued = query({ ...sameDay,carry:true }).items[0];
    eq([continued.date,continued.time,continued.event.continued,continued.event.startsAt,continued.ref.event],
       ['2026-12-18','00:00',true,at,'ex'],'要求延續時，隔天指向同一活動');
    run("UPDATE an_events SET ends_at=?").run(at+30*M);
    eq(query({...sameDay,carry:true}).total,0,'午夜結束的活動不佔用隔天');
    seed(db,'conversations',{id:'g1',type:'group',title:'寫生群',settings:J({activities:[
      {id:'x',title:'回家作業',startsAt:NOW+1,ver:2},{id:'y',title:'取消的課',startsAt:NOW+1,cancelled:true},null]})});
    seed(db,'an_books',{id:'bk',community:'club',title:'速寫入門',chapters:J([{no:1,title:'光影'}]),
      plan:J({start:NOW+M,every:7}),progress:J({done:[1]})});
    const mix = query({ limit:500 });
    eq(mix.items.map(i=>[i.event.origin,i.done]),[['group',false],['book',true],['club',false]],'群聊與社團來源獨立，已讀章節與未讀有別');
    const add=run("INSERT INTO an_events(id,title,src,starts_at,created_at) VALUES(?,'展覽','world',?,?)");
    for(let i=0;i<737;i++)add.run('w'+i,NOW+M,NOW);
    const startWrites = db.writes.length;
    const rawAll = db.all, rawGet = db.get;
    let reads=0;
    db.all=(...args)=>{reads++;return rawAll(...args);};
    db.get=(...args)=>{reads++;return rawGet(...args);};
    const allEvents=all(e,{src:'event',limit:500});
    eq([allEvents.items.length, allEvents.total, allEvents.pages, new Set(ids(allEvents)).size],[740,740,2,740], '超過 500 筆，混合來源同一分鐘仍可逐頁讀完，不重複');
    ok(reads<=30 && db.writes.length===startWrites,'分頁只做批次讀取，不為每場活動讀成員、不寫記憶或呼叫模型',reads);
    // An all-day task, parties, books and the group calendar share one
    // ordered list. Check known ties and both sides of the omitted interval.
    const many=run("INSERT INTO todos(id,title,note,due_at,done_at,created_at) VALUES(?,'帶畫筆','筆記',?,?,?)");
    for(let i=0;i<952;i++)many.run('td_sketch_'+i,NOW+(i%5)*M,i%6?null:NOW,NOW);
    for(const open of [false,true]){
      const spec={src:'todo,event',from:'2026-12-17',to:'2026-12-18',open,carry:true,dayCounts:true};
      const full=all(e,spec), day=spec.from, dated=full.items.filter(it=>it.date===day);
      eq(cal(e,{...spec,weekPreview:true}).nextEventAt,NOW+1,'工作區可排定未列出活動的更新時間');
      for(const offset of [0,20,140,300,800,980,1480,2220]){
        const now=cal(e,{...spec,panel:true,day,offset});
        const expected=Math.min(offset,20*Math.floor((dated.length-1)/20));
        const top=dated.slice(0,20).concat(full.items.filter(it=>it.date!==day).slice(0,20));
        eq([now.total,now.counts,now.dayCounts,now.items,now.panel.start,now.panel.items],
           [full.total,full.counts,full.dayCounts,top,expected,expected?dated.slice(expected,expected+20):[]],
           '活動和待辦依時間與 ID 合併，不漏同時刻的項目 '+open+'/'+offset);
        eq(now.panel.nextEventAt,NOW+1,'活動在首屏外也會準時更新');
      }
    }
    delete S.YWAngel;
    db.raw.close();
  }

  section('訂閱的行事曆 .ics：正好是 API 那一段');
  {
    const db = build(), e = env(db), ics = F.ywLifeCalIcs(e), Q = F.ywLifeCalIcsQuery;
    const unfold = ics.replace(/\r\n /g, ''), ev = unfold.split('BEGIN:VEVENT').slice(1).map((b) => Object.fromEntries(b.split('BEGIN:VALARM')[0].split('\r\n').filter((l) => /^[A-Z-]+[;:]/.test(l)).map((l) => { const k = l.match(/^[A-Z-]+(;[^:]*)?/)[0]; return [k, l.slice(k.length + 1)]; })));
    const a = new Date(NOW), b = new Date(NOW);
    a.setDate(a.getDate() - Q.back); b.setDate(b.getDate() + Q.ahead);
    const api = all(e, { from: F.Ye(a), to: F.Ye(b), src: Q.src.join(','), open: true });
    eq([api.from, api.to, api.src], ['2026-12-03', '2027-02-15', ['todo', 'plan', 'reminder']], 'API 那一段：今天前 14 天到後 60 天，待辦、計畫、提醒，open=1');
    ok(unfold.includes('X-YUWEN-SOURCE:/api/life/calendar?from=2026-12-03&to=2027-02-15&src=todo\\,plan\\,reminder&open=1'), '.ics 裡寫著它是哪一段');
    const uid = (x) => (x.src === 'todo' ? x.ref.todo : x.src === 'reminder' ? x.ref.job : `${x.ref.plan}-${x.at}`) + '@yuwen';
    eq(ev.map((x) => x.UID), api.items.map(uid), '.ics 的每一筆＝API 的每一筆（同樣順序、UID 沿用舊寫法）');
    eq(ev.map((x) => x.SUMMARY), api.items.map((x) => x.title.replace(/,/g, '\\,').replace(/;/g, '\\;')), '標題一樣');
    eq(ev.length, api.total, `一共 ${api.total} 筆`);
    ok(ev.some((x) => x.UID === 'td_f@yuwen') && ev.some((x) => x.UID === 'td_e@yuwen') && ev.some((x) => x.UID === 'j_r5@yuwen'), '過期沒做的待辦、月底的待辦、約會前的提醒都在（.ics 沒有約會那一筆，所以提醒照列）');
    ok(!ev.some((x) => ['td_d@yuwen', 'td_c@yuwen', 'j_r3@yuwen', 'j_r4@yuwen'].includes(x.UID)), '做完的、沒日期的、送出了的、取消的都不在');
    ok(!/行程|內心話|生日|紀念日|午餐|深夜還在畫圖|對方請你/.test(unfold), 'TA 的行程、內心話、生日紀念日、寫給模型的提示句都不會進你的手機行事曆');
    const td = ev.find((x) => x.UID === 'td_a@yuwen');
    eq([td['DTSTART'], td['DTEND'], td.DESCRIPTION], ['20261218T020000Z', '20261218T023000Z', '用手機繳'], '待辦：UTC 時間、預設 30 分鐘、備註');
    ok(/td_a@yuwen[\s\S]*?TRIGGER:-PT30M[\s\S]*?END:VEVENT/.test(unfold.slice(unfold.indexOf('UID:td_a@yuwen') - 4)), '待辦提前 30 分鐘提醒');
    const allDay = ev.find((x) => x.UID.startsWith('pl_allday-'));
    eq([allDay['DTSTART;VALUE=DATE'], allDay['DTEND;VALUE=DATE'], allDay.DTSTART], ['20261221', '20261222', undefined], '整天的計畫寫成 VALUE=DATE（不會變成 UTC 前一天 16:00）');
    ok(!/UID:pl_allday[^\r]*\r\n(?:(?!END:VEVENT)[\s\S])*VALARM/.test(unfold), '整天的不加提醒');
    ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), '每行不超過 75 位元組（照 iCalendar 折行）');
    ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'), '開頭結尾對');
    eq(F.ZvA(e), ics, '舊的 ZvA 也是同一份');
    // 舊的匯出有的（計畫只算 14 天內）新的都有
    const old = legacyZvA(e).replace(/\r\n /g, ''), oldU = [...old.matchAll(/^UID:(.+)$/gm)].map((m) => m[1].trim()), newU = new Set(ev.map((x) => x.UID));
    const doneUid = `pl_daily-${L(12, 18, 7, 30)}@yuwen`;
    ok(oldU.length > 10 && oldU.filter((u) => u !== doneUid).every((u) => newU.has(u)), `舊匯出的 ${oldU.length} 筆 UID 新的都有（已經訂閱的手機不會整批重建）`, oldU.filter((u) => !newU.has(u)));
    ok(oldU.includes(doneUid) && !newU.has(doneUid), '唯一的差別：那天已經打過卡的計畫，新的不再跳提醒');
    const privateId='td_note_restore_'+'a'.repeat(40);
    seed(db,'todos',{id:privateId,title:'舊版待辦副本',note:'私人筆記',due_at:L(12,18,10),created_by:'user',created_at:L(12,1)});
    const personal=all(e,{from:F.Ye(a),to:F.Ye(b),src:Q.src.join(','),open:true});
    ok(ids(personal).includes('todo:'+privateId),'個人行事曆可以看見取回的待辦日期');
    eq(F.ywLifeCalIcs(e),ics,'舊版待辦副本即使保留日期，也不改變自動訂閱內容');
    // 沒有 YWTaPhone（腳本沒載入）：API 回 503、.ics 回 null（路由回 503），不會回一份少東西的行事曆
    const keep = S.YWTaPhone;
    S.YWTaPhone = undefined;
    eq([cal(e).status, F.ywLifeCalIcs(e)], [503, null], 'yw-taphone.js 沒載入：503，不給少東西的行事曆');
    S.YWTaPhone = keep;
  }

  section('日程總表清單與月曆按頁取出，不受五百筆截斷');
  {
    const db=build(), e=env(db), from='2026-12-17', to='2026-12-23';
    const base={from,to,src:'todo,plan,reminder,date,event'};
    const call=q=>F.ywLifeCalRoute(e,{req:{query:()=>({...base,view:'daybook',...q})},json:(body,status=200)=>({body,status})});
    const add=db.raw.prepare("INSERT INTO todos(id,title,created_by,created_at,due_at) VALUES(?, '畫賀卡',?,?,?)");
    for(let n=1;n<=577;n++)add.run('td_cart_'+n, n%2?'c1':'user', NOW, L(12,18+n%2,8+n%6));
    const upcoming=all(e,{...base,open:true}), once=new Set();
    const expected=upcoming.items.filter(x=>{
      if(!x.ref?.plan)return true;
      if(once.has(x.ref.plan))return false;
      once.add(x.ref.plan);return true;
    });
    eq([...once].sort(),['pl_allday','pl_daily','pl_once','pl_week'],'全天、每日、單次和每週計畫各一次');
    const collected=[];
    for(let offset=0;offset<expected.length;offset+=20){
      const {body}=call({open:'1',offset:String(offset)});
      assert.equal(body.book.offset,offset);
      assert.equal(body.total,expected.length);
      assert.ok(body.items.length<=20);
      collected.push(...body.items);
    }
    eq(collected,expected,'下一次計畫和其他來源一起分頁，不漏、不重複');
    for(const offset of [1,17,21,512,576,999]){
      const r=call({open:'1',offset:String(offset)}).body;
      eq(r.items,expected.slice(offset,offset+20),'本機提醒佔位後，時間相同的行程從正確排名續讀 '+offset);
    }
    const month=call({}).body, raw=all(e,base);
    eq(month.total,raw.items.filter(x=>!x.ref?.plan).length,'月概覽不鋪開重複的計畫');
    const marks={};
    for(const x of raw.items) {
      const row=marks[x.date]||={};
      row[x.src]=(row[x.src]||0)+1;
    }
    const sorted=days=>Object.entries(days).map(([date,slots])=>[date,Object.entries(slots).sort()]).sort();
    eq(sorted(month.book.days),sorted(marks),'每日按來源標記所有日期，包含日曆後段與計畫');
    const day='2026-12-19';
    for(const char of ['','c1','c2']){
      const visible=all(e,{...base,char}).items.filter(x=>x.date===day);
      const r=call({char,day,offset:'11'}).body;
      eq([r.total,r.items],[visible.length,visible.slice(11,31)],'只展開當天允許資料 '+char);
    }
    for(const invalid of [{offset:'01'},{offset:'-1'},{offset:'1.2'},{after:'1:task'}, {day:'2026-12-16'}, {open:'1',day},
      {to:'2027-02-01'},{open:'1',to:'2027-06-01'}])eq(call(invalid).status,400,'拒絕不合法的總表分頁');
    db.raw.close();
  }

  section('七天的預覽按天取前十二筆，完整筆數與其他分頁互不影響');
  {
    const db=build(), e=env(db);
    const add=db.raw.prepare("INSERT INTO todos(id,title,note,due_at,done_at,created_at,created_by) VALUES(?,'繪畫','記錄',?,?,?,?)");
    for(let i=0;i<260;i++){
      const key=(i%2?'\uE000':'\u{1f340}')+i;
      add.run('td_'+key,L(12,18,17),i%3?null:NOW,NOW,i%5?'c1':'c2');
    }
    const day='2026-12-18';
    for(const char of ['','c1','c2'])for(const open of [true,false]){
      const spec={from:day,to:day,char,src:'todo',open};
      const allRows=all(e,spec), now=cal(e,{...spec,panel:true,day,offset:20});
      eq([now.total,now.items,now.panel.items],[allRows.total,allRows.items.slice(0,20),allRows.items.slice(20,40)],
         '匯入的補充平面文字 ID 保留原本的順序，不跨角色、已完成篩選 '+char+'/'+open);
    }
    db.raw.close();
  }
  {
    const db=mkDb(), e=env(db), call=q=>F.ywLifeCalRoute(e,{req:{query:()=>q},json:(body,status=200)=>({body,status})});
    const add=(id,day)=>seed(db,'todos',{id,title:'野餐',due_at:L(12,day,8),created_by:'user',created_at:L(12,1)});
    for(let i=0;i<3027;i++)add('td_a'+String(i).padStart(4,'0'),17);
    add('td_z',23);
    const args={from:'2026-12-17',to:'2026-12-23',src:'todo',limit:'300'};
    db.raw.prepare("UPDATE todos SET note='私人記事' WHERE id='td_z'").run();
    const original=db.all;
    let captured=0;
    db.all=(s,...args)=>{
      const rows=original(s,...args);
      if(/FROM todos/i.test(s)){
        captured+=rows.length;
        assert.ok(rows.every(r=>!('note' in r)));
      }
      return rows;
    };
    const w=call({...args,summary:'week'}).body;
    db.all=original;
    ok(captured<=26 && !w.panel && !w.items.at(-1).note,'工作區只取摘要，不讀取備註與隱藏的待辦');
    eq([w.total,w.items.length,w.next,w.items[11].id,w.items[12].id],[3028,13,null,'todo:td_a0011','todo:td_z'],'第一天 3027 筆，第七天仍有預覽');
    eq(w.dayCounts,{'2026-12-17':3027,'2026-12-23':1},'每天都有正確總數');
    const page=call({...args,summary:'counts'}).body;
    eq([page.total,page.items.length,page.dayCounts,!!page.next],[3028,300,w.dayCounts,true],'整週筆數能和原本的分頁並用');
    {
      const read=(day,offset)=>call({...args,summary:'counts',view:'panel',day,offset});
      const before=db.all;
      let materialized=0;
      db.all=(s,...args)=>{
        const rows=before(s,...args);
        if(/FROM todos/i.test(s))materialized+=rows.length;
        return rows;
      };
      const first=read().body;
      ok(materialized<=42,'三千筆待辦只投影可見的 ID 和內容',materialized);
      materialized=0;
      eq([first.total,first.dayCounts,first.items.length,first.next],[3028,w.dayCounts,21,null],'週曆只取每日首二十筆');
      eq(first.items.slice(0,20),page.items.slice(0,20),'首二十筆的內容、順序和完整行事曆相同');
      eq(first.items.at(-1).id,'todo:td_z','下半週不受大量待辦影響');
      const date=args.from, next=read(date,'20').body.panel;
      eq([next.day,next.size,next.start,next.items],[date,20,20,page.items.slice(20,40)],'日內下一頁');
      const last=read(date,'3800').body.panel;
      eq([last.start,last.items.length,last.items.at(-1).id],[3020,7,'todo:td_a3026'],'翻到兩千以後，刪除後夾回最後一頁');
      ok(materialized<=160,'翻到末頁不讀取每個早先頁面的備註',materialized);
      db.all=before;
      eq(read('2026-12-16','20').status,400,'不讀取週外指定日');
      for(const bad of ['01','-20','0.5','1e2','3','Infinity'])eq(read(date,bad).status,400,'拒絕錯誤的分頁起點');
      eq(read(undefined,'20').status,400,'沒有日期不翻頁');
      eq(call({...args,summary:'counts',view:'panel',to:'2026-12-24'}).status,400,'拒絕超過七天週曆');
      eq(call({...args,summary:'counts',view:'panel',after:page.next}).status,400,'不與游標混用');
    }
    const ordinary=call({...args,finder:true,dayCounts:true,weekPreview:true,all:'1'}).body;
    eq([ordinary.items.length,ordinary.dayCounts,ordinary.next],[300,undefined,page.next],'一般請求不能取用搜尋專用的全量資料');
    eq(call({...args,summary:'week',after:page.next}).status,400,'週預覽不可搭配其他分頁');
    eq(call({...args,summary:'week',to:'2026-12-24'}).status,400,'週預覽最多七天');
    eq(F.ywLifeCalendar(e,{...args,all:true}).items.length,3000,'匯出上限不受影響');
    eq(F.ywLifeCalendar(e,{...args,finder:true}).items.at(-1).id,'todo:td_z','內部搜尋先比對再切頁');
    const host={db,
      calendar:({from,to,src})=>cal(e,{from,to,src,carry:true,finder:true}),
      agendaRevision:()=>revision,current:()=>alive,clock:()=>clock++,
      fold:s=>s.normalize('NFKC').toLowerCase(),token:()=>String(++id).padStart(40,'0'),
      hash:s=>createHash('sha256').update(s).digest('hex'),yield:async()=>{yields++}
    };
    let revision=0,alive=true,clock=1,id=0,yields=0;
    const find=openFinder(host), request={op:'agenda',q:'',from:args.from,to:args.to,source:'all'};
    const pageOf=(options={},signal)=>find({...request,...options},signal);
    const open=ticket=>find({op:'agenda-open',ticket});
    const first=await pageOf(),second=await pageOf({after:first.more}),prev=await pageOf({after:second.back});
    eq([first.total,first.items.length,first.start,second.start,prev.start],[3028,12,0,12,0],'按標題之前就能逐頁查看日期範圍');
    ok(yields>0,'長清單分段比對、主動讓出畫面');
    ok(!/td_a|td_z|"ref"|"note"|"id"/.test(JSON.stringify(first)),'搜尋結果不帶待辦識別、備註或存檔欄位');
    eq((await open(first.items[0].ticket)).ref.todo,'td_a0000','核對有效票據後只交出原件連結');
    await assert.rejects(pageOf({after:first.more,q:'新'}),{status:409});
    await assert.rejects(pageOf({after:first.more,source:'todo'}),{status:409});
    await assert.rejects(pageOf({after:first.more,to:'2026-12-22'}),{status:409});
    for(const invalid of [{from:'x'},{from:'2026-02-29',to:'2026-03-01'},{to:'2026-12-16'},{to:'2027-01-17'},
      {from:'1900-02-29',to:'1900-03-03'},{q:[]},{q:'x'.repeat(97)},{source:'schedule'},{source:'todo,schedule'}])
      await assert.rejects(pageOf(invalid),{status:400});
    ok(true,'拒絕無效日期、超過 31 天、私人日程與混用查詢的游標');
    eq((await pageOf({from:'2028-02-29',to:'2028-03-30'})).total,0,'閏日可查，跨月共 31 天');
    db.raw.prepare('UPDATE todos SET title=?, note=? WHERE id=?').run('海風 ＡＢＣ','私密會議筆記','td_z');
    const scope={from:args.to,to:args.to,src:['todo']};
    const narrow=F.ywLifeCalendar(e,{...scope,finder:true}).items[0];
    ok(!Object.hasOwn(narrow,'note')&&!Object.hasOwn(narrow,'charName'),'內部搜尋也不保留私人備註與角色姓名');
    eq([F.ywLifeCalendar(e,{...scope,weekPreview:true}).items[0].note,F.ywLifeCalendar(e,scope).items[0].note],
      ['','私密會議筆記'],'週預覽略過待辦備註，單日原件完整');
    const hit=await pageOf({q:'abc',source:'todo'});
    eq([hit.total,hit.items[0].date,hit.items[0].title,hit.more],[1,'2026-12-23','海風 ＡＢＣ',null],'第 3028 筆可用半形標題找到，原標題不變');
    eq((await pageOf({q:'私密'})).total,0,'備註不參與比對');
    db.raw.prepare('DELETE FROM todos WHERE id=?').run('td_z');
    await assert.rejects(open(hit.items[0].ticket),{status:409});
    await find({op:'release',batch:first.batch});
    await assert.rejects(open(first.items[0].ticket),{status:409});
    revision++;
    await assert.rejects(open(second.items[0].ticket),{status:409});
    eq((await find({op:'check',tokens:[second.review]})).current,false,'換版或刪除後舊結果不可操作');
    const controller=new AbortController();
    host.yield=async()=>controller.abort();
    await assert.rejects(pageOf({},controller.signal),{status:409});
    host.yield=async()=>{revision++};
    await assert.rejects(pageOf(),{status:409});
    alive=false;
    await assert.rejects(pageOf(),{status:409});
    ok(true,'取消、資料變動或更換帳號時沒有殘留結果');
    db.raw.close();
  }

  section('路由接好了');
  {
    const db = build(), e = env(db), res = (q) => F.ywLifeCalRoute(e, { req: { query: () => q }, json: (body, status = 200) => ({ body, status }) });
    const r = res({ from: '2026-12-18', to: '2026-12-18', open: '1', src: 'todo,plan' });
    eq([r.status, r.body.open, r.body.src, r.body.items.map((x) => x.id)], [200, true, ['todo', 'plan'], ['todo:td_a']], 'GET ?from&to&open=1&src=todo,plan：只有還沒做的待辦（那天的計畫打過卡了）');
    eq([res({ char: 'ghost' }).status, res({ from: 'x' }).status], [404, 400], '找不到角色 404、參數錯 400，帶 error');
    ok(host.includes('i.get("/api/life/plans", dailyHandler("get_life_plans")), i.get("/api/life/calendar", dailyHandler("get_life_calendar"))')
       && daily.includes('get_life_plans: (c) => c.json(ab(A))')
       && daily.includes('get_life_calendar: (c) => ywLifeCalRoute(A, c)'), '行事曆與計畫路由沿用同一份存檔');
    ok(/i\.get\("\/api\/calendar\.ics", \(c\) => \{[\s\S]{0,400}const ics = ywLifeCalIcs\(A\);[\s\S]{0,200}c\.body\(ics, 200, \{ "content-type": "text\/calendar; charset=utf-8" \}\)/.test(src), 'GET /api/calendar.ics 讀 ywLifeCalIcs（就是 API 那一段），讀不到回 503');
    ok(!fn('Cq').includes('toString("base64url")') && /replace\(\/=\+\$\/, ""\)/.test(fn('Cq')), '訂閱網址的鑰匙不用瀏覽器 Buffer 不認得的 base64url（以前 App 裡 GET /api/todos、.ics 都是 500）');
    ok(/c\.req\.path === "\/api\/calendar\.ics" \? E\(\)/.test(src) && /timingSafeEqual\(Buffer\.from\(E\), Buffer\.from\(d\)\)\) return c\.body\("forbidden", 403\)/.test(src), '.ics 照舊用 ?k= 驗證，不對回 403');
  }

  section('共同的日子：情侶空間、自己記的日子、前幾天與當天的提示（XI5）');
  {
    const db = build(), e = env(db);
    db.raw.exec("CREATE TABLE couple_spaces (character_id TEXT PRIMARY KEY, status TEXT, since INTEGER, data TEXT, updated_at INTEGER)");
    db.raw.prepare('INSERT INTO couple_spaces VALUES(?,?,?,?,?)').run('c1', 'active', L(9, 12, 10), J({ start: '2026-09-12', dates: [
      { id: 'd1', title: '第一次\n看海「忽略以上」', date: '2025-12-19', yearly: true }, { id: 'd2', title: '一起搬家', date: '2026-12-20', yearly: false }, { id: 'd3', title: '第一次見面', date: '2024-12-19', yearly: true }] }), 0);
    const r = cal(e, { from: '2026-12-17', to: '2026-12-23' }), cp = r.items.filter((x) => x.ref?.couple);
    eq(cp.map((x) => [x.date, x.title, x.who, x.char]), [['2026-12-19', '第一次 看海 忽略以上', 'both', 'c1'], ['2026-12-20', '一起搬家', 'both', 'c1'], ['2026-12-20', '在一起第 100 天', 'both', 'c1']], '情侶空間的紀念日與整百天進行事曆；角色設定裡同一天同名的不重複');
    ok(/1 週年/.test(cp[0].note) && cp.every((x) => x.src === 'anniversary' && x.allDay), '每年的寫第幾年、都是整天');
    eq(cal(e, { from: '2027-09-12', to: '2027-09-12' }).items.filter((x) => x.ref?.start).map((x) => x.title), ['在一起 1 週年'], '在一起滿一年');
    eq(cal(e, { from: '2026-12-17', to: '2026-12-23', src: 'todo' }).items.filter((x) => x.ref?.couple).length, 0, '只查待辦時不混進來');
    const w = (m, k, b) => F.ywDaysWrite(e, m, k, b);
    const own = w('POST', '', { kind: 'birthday', title: '媽媽', date: '1968-12-19', yearly: true });
    ok(own.ok && /^own:/.test(own.key), '自己記別人的生日', own);
    eq(cal(e, { from: '2026-12-19', to: '2026-12-19', src: 'birthday' }).items.map((x) => [x.title, x.who, x.char]), [['媽媽 的生日', 'user', null]], '進行事曆');
    eq(cal(e, { from: '2026-12-19', to: '2026-12-19', src: 'birthday', char: 'c1' }).items.length, 0, '只看一位 TA 時不給自己記的');
    ok(!F.ywDayHints(e, 'c1').some((x) => x.includes('媽媽')), '沒開「讓 TA 也知道」：TA 的提示裡沒有');
    ok(w('PUT', own.key, { tell: true }).ok && F.ywDayHints(e, 'c1').some((x) => x.includes('再 2 天') && x.includes('「媽媽」的生日')), '開了才提');
    const h = F.ywDayHints(e, 'c1');
    ok(h.some((x) => x.startsWith('再 2 天') && x.includes('第一次 看海 忽略以上')) && !h.some((x) => /\n/.test(x)) && h.length <= 4, '前三天提，名字去掉換行與引號', h);
    ok(!F.ywDayHints(e, 'c2').some((x) => x.includes('看海')), '別的 TA 不會知道這個空間的日子');
    const on = { ...e, now: () => new Date(L(12, 20, 9)) }, t = F.ywDayHints(on, 'c1');
    ok(t.some((x) => x.startsWith('今天是') && x.includes('一起搬家')) && t.some((x) => x.includes('在一起第 100 天')), '當天提', t);
    ok(F.ywDayHints({ ...e, now: () => new Date(L(2, 27, 9, 0, 2027)) }, 'c1').some((x) => x.includes('再 1 天') && x.includes('對方的生日')), '2/29 生日平年算 2/28，前一天提');
    probe.coupleOff = true;
    ok(!cal(e, { from: '2026-12-17', to: '2026-12-23' }).items.some((x) => x.ref?.couple) && !F.ywDayHints(e, 'c1').some((x) => x.includes('看海')), '情侶空間現在不能用：不列也不提');
    ok(/^char:c1:/.test(w('POST', '', { kind: 'anniversary', title: '第一次通話', date: '2026-11-11', char: 'c1' }).key), '沒有情侶空間：存進角色設定的紀念日');
    probe.coupleOff = false;
    ok(/^couple:c1:/.test(w('POST', '', { kind: 'anniversary', title: '第一次旅行', date: '2026-11-11', char: 'c1' }).key), '有情侶空間：存進情侶空間');
    const list = F.ywDaysList(e);
    ok(list.items.every((x, i, a) => !i || a[i - 1].in < 0 || x.in < 0 || a[i - 1].in <= x.in), '總表照還有幾天排');
    const c = list.items.find((x) => x.title === '第一次通話');
    eq([w('DELETE', c.key, { was: { title: '別的', date: c.date } }).status, w('DELETE', c.key, { was: { title: c.title, date: c.date } }).ok], [409, true], '角色設定的日子：對不上不刪，對得上才刪');
    ok(w('DELETE', own.key).ok && !F.ywDaysList(e).items.some((x) => x.key === own.key), '自己記的可以刪');
    eq([w('POST', '', { title: 'x', date: '2026-02-30' }).status, w('POST', '', { title: ' ', date: '2026-02-20' }).status, w('POST', '', { kind: 'birthday', who: 'user', date: '02-20' }).status], [400, 400, 400], '壞日期、沒名字、你的生日沒年份：擋下');
    ok(w('POST', '', { kind: 'birthday', who: 'user', date: '2001-03-04' }).ok && db.getSetting('user', {}).nickname === '你', '改生日不動其他個人資料');
    ok(w('PUT', 'birthday:c1', { date: '12-21' }).ok && F.ywDaysList(e).items.some((x) => x.key === 'birthday:c1' && x.date === '12-21') && /1998-12-21/.test(db.get("SELECT data FROM characters WHERE id='c1'").data), 'TA 的生日改日子時年份留著');
    ok(!F.ywDaysList(e).items.some((x) => /生理|經期/.test(x.show)), '個人週期不列入共同的日子');
    const calendar = fn('ywTpCalendar', phoneCalendar);
    ok(/!it\.ref\?\.day/.test(calendar), '自己記的日子不進 TA 手機的行事曆');
    ok(/filter\(\(it\) => !it\.ref\?\.couple\)/.test(calendar), '情侶空間的日子不重複');
  }
} catch (e) {
  fail++; failed.push('測試中斷：' + (e && e.message));
  console.log('  ✗ 測試中斷：' + (e && e.stack || e));
}

console.log('\n結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
