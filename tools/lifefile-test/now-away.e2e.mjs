#!/usr/bin/env node
/* 「TA 現在在做什麼」只有一個來源＋聊天的「你不在的時候」卡片（L3，2026-12-17）：真的瀏覽器（Playwright／Chromium）、真的本機後端（SQLite）
   用法
     PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/lifefile-test/now-away.e2e.mjs
     NOW_AWAY_SHOTS=資料夾 …   截圖存到指定資料夾（沒給就放系統暫存）
   沒有接模型（後端用內建的離線示範模型），只連這個測試自己開的本機伺服器。手機 390×844、iPad 820×1180 各走一遍：
   1. 你不在的時候：先製造足跡（你最後一次傳訊息是 5 小時前，之後 TA 的生活模擬記了生活／作品／成長，另外有一筆更早的、一筆訊息類的）
      → 打開私聊看得到卡片：標「模擬生活紀錄」、只列這段期間的生活紀錄、固定句不給內文、每筆標出處；點一筆打開生命檔案的「經歷」
      → 關掉後，重新打開聊天頁，同一段期間不再出現；你又聊了一次、又離開 3 小時以上（新的一段）才會再出現
   2. 只讀：GET /api/characters/:id/away?records=1 不寫資料庫、不叫模型、不排主動訊息
   3. 不顯示：「誰可以主動找你」不讓這位主動、一鍵暫停（總開關全部都不要）、拉黑、關了「分享生活」、離開不到 3 小時；畫面上也沒有卡片
   4. 統一「現在在做什麼」：/inner 的 schedule＝/schedule 現在那一段；/schedule?peek=1 的 sim＝生活模擬（只讀）；
      記憶館「此刻的 TA（模擬）」和主畫面「TA 的近況」都寫「行程：…・此刻：…（模擬）」
   5. 卡片：沒有左右捲動、按鈕至少 44px、沒有「他／她」 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.NOW_AWAY_SHOTS ? resolve(process.env.NOW_AWAY_SHOTS) : mkdtempSync(join(tmpdir(), 'now-away-'));
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) { /* 試下一個 */ }
  }
  console.error('找不到 Playwright。請設定 PLAYWRIGHT_MODULE');
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
function serve() {
  const srv = createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) { /* 下面會回 404 */ }
    let st; try { st = statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    if (!st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

/* ---------- 結果 ---------- */
let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, JSON.stringify(a) + '\n      應該：' + JSON.stringify(b));
async function until(fn, label, ms = 15000) {
  const t = Date.now();
  let last;
  while (Date.now() - t < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = e && e.message; } await sleep(150); }
  throw new Error('等不到：' + label + (last ? '（' + String(last).slice(0, 160) + '）' : ''));
}

/* ---------- 開瀏覽器、進 App ---------- */
const PRE_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'api.open-meteo.com'];
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  const outside = [];
  await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(BASE + '/') || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); outside.push(u.slice(0, 80)); return r.abort(); });
  const p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.tutorial': JSON.stringify({ steps: {}, hints: false }), yowen_session: JSON.stringify({ id: 'u_now_away', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await boot(p);
  return { ctx, p, errs, outside };
}
async function boot(p) {
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.YWVecMemApp && window.WarmthOS && WarmthOS.homeReady && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1500);
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function waitFrame(p, name) {
  let fr = null;
  for (let i = 0; i < 150 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); }
  if (!fr) throw new Error('找不到頁面 ' + name);
  return fr;
}
async function page(p, name) {
  await p.evaluate((n) => WarmthOS.nav(n, {}), name);
  const fr = await waitFrame(p, name);
  await sleep(1200);
  return fr;
}
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(500); const f = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: f }); return f; };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const createChar = async (p, name, data) => { const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data } }); if (r.status !== 200) throw new Error('建立角色失敗 ' + r.status + ' ' + JSON.stringify(r.body)); return r.body.character || r.body; };
// 打開聊天頁、進某一位的私聊（已經打開過就重新整理聊天頁，記憶體裡的「看過了」也跟著不見，只剩 localStorage）
async function chatOf(p, name, reload) {
  let mf = frameOf(p, 'Main.dc.html');
  if (mf && reload) { await mf.evaluate(() => setTimeout(() => location.reload(), 20)); await sleep(1500); }
  if (!mf || reload) mf = await page(p, 'Main.dc.html');
  else { await p.evaluate(() => WarmthOS.nav('Main.dc.html', {})); await sleep(600); }
  mf = await waitFrame(p, 'Main.dc.html');
  const k = await until(() => mf.evaluate((n) => { const I = window.WOS && WOS.instance(), L = I && I.__live; if (!L || !L.charOf) return null; const k = Object.keys(L.charOf).find((x) => L.charOf[x] && L.charOf[x].name === n); if (k) I.openChat(k); return k || null; }, name), '聊天列表裡的 ' + name, 25000);
  await sleep(1500);
  return { mf, k };
}
const toInbox = (mf) => mf.evaluate(() => { const I = WOS.instance(); if (typeof I.toInbox === 'function') I.toInbox(); else I.setState({ view: 'inbox' }); });
const cardOf = (mf) => mf.evaluate(() => {
  const c = document.getElementById('yw-away');
  if (!c) return null;
  const r = c.getBoundingClientRect(), vw = innerWidth;
  return {
    text: c.innerText, chip: (c.querySelector('.ywa-chip') || {}).textContent || '', aria: c.getAttribute('aria-label'),
    rows: [...c.querySelectorAll('.ywa-li')].map((b) => ({ t: b.querySelector('b').textContent, at: b.querySelector('span').textContent })), exp: c.querySelector('.ywa-f').getAttribute('aria-expanded'),
    go: (c.querySelector('.ywa-go') || {}).textContent || '',
    beforeList: c.nextElementSibling && (c.nextElementSibling.id === 'msglist' || !!c.parentNode.querySelector('#msglist')),
    over: r.right > vw + 1 || r.left < -1 || document.documentElement.scrollWidth > vw + 1,
    small: [...c.querySelectorAll('button')].filter((b) => { const q = b.getBoundingClientRect(); return q.width && (q.height < 43.5 || q.width < 43.5); }).map((b) => (b.textContent || b.getAttribute('aria-label')).trim().slice(0, 12)),
    heShe: /[他她]/.test(c.innerText.replace(/其他/g, ''))
  };
});

const H = 36e5, MIN = 6e4;
async function seedWalk(p, id, at) {
  await p.evaluate(({ id, at }) => {
    const db = YWVecMemApp.db, now = Date.now(), d = new Date(now);
    const ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const needs = {}; for (const n of ['好奇', '生產', '放鬆', '社交', '創作', '學習', '反思', '娛樂']) needs[n] = 0.4;
    const doc = { version: 1, bornAt: now - 3 * 864e5, cursor: at, life: { energy: 60, fatigue: 0.2, needs, doing: 'walk', steppedAt: at, day: ymd, footprintsToday: 0, copyToday: 0, hold: null } };
    db.run('INSERT INTO inner_state(character_id, data, updated_at) VALUES(?,?,?) ON CONFLICT(character_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at', id, JSON.stringify(doc), now);
  }, { id, at });
}
async function seed(p, ids, now) {
  await p.evaluate(({ ids, now, H, MIN }) => {
    const db = YWVecMemApp.db, d = new Date(now), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const conv = (id) => {
      let c = db.get("SELECT id FROM conversations WHERE type = 'direct' AND members = ?", JSON.stringify([id]));
      if (!c) { db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)", 'conv_' + id, JSON.stringify([id]), now - 10 * H, now - 10 * H, now - 10 * H); c = { id: 'conv_' + id }; }
      return c.id;
    };
    const say = (id, mid, at, text) => db.run('INSERT INTO messages(id, conversation_id, sender, kind, content, meta, created_at) VALUES(?,?,?,?,?,?,?)', mid, conv(id), 'user', 'text', text, '{}', at);
    const fp = (id, fid, kind, title, detail, at, src) => db.run('INSERT OR IGNORE INTO footprints(id, character_id, kind, title, detail, created_at, src) VALUES(?,?,?,?,?,?,?)', fid, id, kind, title, detail, at, src);
    for (const k of Object.keys(ids)) {
      const id = ids[k];
      say(id, 'm_aw_' + k, now - (k === 'd' ? 1 * H : 5 * H), '我先去忙了，晚點聊');
      fp(id, 'fp_life_aw_old_' + k, 'life', '更早的散步', '這是你上次傳訊息之前的事', now - 6 * H, 'ai');
      fp(id, 'fp_life_aw1_' + k, 'life', '散步', '沿著河堤走到大橋下，風有點大，回來的路上買了烤地瓜。', now - 4 * H, 'ai');
      fp(id, 'fp_life_aw2_' + k, 'life', '煮咖啡', '固定句的內文不該出現', now - 3 * H, 'template');
      fp(id, 'fp_goal_' + id + '_aw', 'growth', '完成了目標：拍完一卷底片', '創作・5/5', now - 2 * H, 'record');
      fp(id, 'fp_art_' + id + '_aw', 'artifact', '寫了一篇短文：清晨的港口', '六點的港口還沒醒，只有漁會的燈亮著。', now - 30 * MIN, 'ai');
      fp(id, 'fp_msg_aw_' + k, 'message', '主動找你聊天', '', now - 90 * MIN, 'record');
    }
    // 林知夏今天的行程（只有一段，現在一定是這一段）
    db.run("INSERT OR REPLACE INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)", ymd, ids.a, JSON.stringify([{ time: '00:00', activity: '整理書架', place: '書房', busy: false }]));
    db.run("INSERT OR REPLACE INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)", ymd, ids.d, JSON.stringify([{ time: '00:00', activity: '練吉他', place: '家', busy: false }]));
    // 周未眠：拉黑（只能從專用的路由改，這裡直接寫資料）
    db.run("UPDATE characters SET data = json_set(data, '$.blocked', json(?)) WHERE id = ?", JSON.stringify({ at: now - H }), ids.c);
  }, { ids, now, H, MIN });
  await p.evaluate(() => window.__yuwenLocal.flush && __yuwenLocal.flush());
}
const awayOf = async (p, id) => (await api(p, '/api/characters/' + id + '/away?records=1')).body;

/* ================= 每個尺寸走一遍 ================= */
async function run(w, h, full) {
  const tag = w + 'x' + h;
  console.log('\n' + (w < 600 ? '手機' : 'iPad') + ' ' + w + '×' + h);
  const { ctx, p, errs, outside } = await open(w, h);
  const now = Date.now();
  // 林知夏不跑關係階段（growth 關著）：行程不會被「到朋友才看得到」擋住；許星河照預設（陌生人，看不到行程）
  const A = await createChar(p, '林知夏', { persona: '話不多，記得每個人的口味。', occupation: '咖啡店店員', growth: { enabled: false } });
  const B = await createChar(p, '沈不語', { persona: '安靜。', proactiveOff: true });
  const C = await createChar(p, '周未眠', { persona: '夜貓子。' });
  const D = await createChar(p, '許星河', { persona: '愛笑。' });
  const ids = { a: A.id, b: B.id, c: C.id, d: D.id };
  await seed(p, ids, now);

  await seedWalk(p, A.id, now - 10 * MIN);
  const initial = await awayOf(p, A.id);
  ok(initial.show === false && initial.why === 'off' && initial.offWhy === 'none' && initial.items.length === 0,
    '沒有主動聯絡授權時，即使有生活紀錄也不顯示卡片', initial);
  const setMode = async (mode) => {
    const r = await api(p, '/api/proactive', { method: 'PUT', body: { mode } });
    ok(r.status === 200 && r.body?.mode === mode, '主動聯絡切換為 ' + mode, r.status);
  };
  await setMode('all');
  const resumed = (await api(p, '/api/characters/' + A.id + '/schedule?peek=1')).body;
  ok(!resumed.locked && resumed.sim === null, '剛開啟時，不把先前的散步當成此刻的活動', resumed.sim);

  // ---- 2. 只讀：不寫資料庫、不叫模型、不排主動訊息 ----
  await p.evaluate(() => {
    const app = YWVecMemApp;
    window.__spy = { model: [], writes: [] };
    if (window.__spyOn) return;
    window.__spyOn = 1;
    const get = app.llm.get.bind(app.llm);
    app.llm.get = (o) => { const pv = get(o); return new Proxy(pv, { get(t, k) { const v = t[k]; if (typeof v !== 'function') return v; return (...a) => { window.__spy.model.push(String(k)); return v.apply(t, a); }; } }); };
    for (const m of ['run', 'exec', 'setSetting']) { if (typeof app.db[m] !== 'function') continue; const f = app.db[m].bind(app.db); app.db[m] = (...a) => { window.__spy.writes.push(String(a[0]).slice(0, 60)); return f(...a); }; }
  });
  const jobs0 = await p.evaluate(() => YWVecMemApp.db.get('SELECT COUNT(*) n FROM jobs').n);
  const ra = await awayOf(p, A.id);
  const spy = await p.evaluate(() => { const s = window.__spy; window.__spy = { model: [], writes: [] }; return s; });
  ok(ra && ra.show === true, 'away?records=1：林知夏離開 5 小時、這段時間有生活紀錄 → show', ra);
  const inWin = await p.evaluate(({ id, since, now }) => YWVecMemApp.db.all("SELECT id FROM footprints WHERE character_id = ? AND kind IN ('life','artifact','growth') AND created_at > ? AND created_at <= ? ORDER BY created_at DESC, id DESC", id, since, now + 60000).map((r) => r.id), { id: A.id, since: ra.since, now });
  eq(ra.total, inWin.length, 'total＝這段期間（你最後一次傳訊息之後）的生活／作品／成長紀錄筆數');
  ok(ra.items.length <= 5 && ra.items.every((x) => inWin.includes(x.id)), '只回這段期間的紀錄（最多 5 筆）', ra.items.map((x) => x.id));
  ok(!ra.items.some((x) => /aw_old|fp_msg/.test(x.id)), '更早的（上次傳訊息之前）和訊息類的足跡不算');
  const tpl = ra.items.find((x) => x.id.startsWith('fp_life_aw2_'));
  ok(tpl && tpl.hidden === true && tpl.detail === '' && tpl.src === 'template', '固定句：內文拿掉、hidden', tpl);
  eq(spy.model, [], 'away?records=1 不叫模型（模型的任何方法都沒被呼叫）');
  eq(spy.writes, [], 'away?records=1 不寫資料庫');
  eq(await p.evaluate(() => YWVecMemApp.db.get('SELECT COUNT(*) n FROM jobs').n), jobs0, 'away?records=1 不排任何工作（不會排「分享今天」的主動訊息）');

  // ---- 3. 不顯示的情況 ----
  const rb = await awayOf(p, B.id), rc = await awayOf(p, C.id), rd = await awayOf(p, D.id);
  ok(rb.show === false && rb.why === 'off' && rb.offWhy === 'off', '「誰可以主動找你」不讓沈不語主動 → 不顯示', rb);
  ok(rc.show === false && rc.why === 'rel', '拉黑周未眠 → 不顯示', rc);
  ok(rd.show === false && rd.why === 'short', '許星河 1 小時前才傳過訊息（不到 3 小時）→ 不顯示', rd);
  await setMode('none');
  const rp = await awayOf(p, A.id);
  ok(rp.show === false && rp.why === 'off' && rp.offWhy === 'none', '總開關「全部都不要」（一鍵暫停也是這個）→ 不顯示', rp);
  await setMode('all');
  // 恢復後才產生的新活動，主畫面與記憶館應可查到當下的模擬狀態。
  await seedWalk(p, A.id, Date.now());
  await p.evaluate((id) => YWVecMemApp.db.run("UPDATE characters SET data = json_set(data, '$.autoOff', json('{\"share\":true}')) WHERE id = ?", id), A.id);
  const rs = await awayOf(p, A.id);
  ok(rs.show === false && rs.why === 'share', '角色設定關了「分享生活」→ 不顯示', rs);
  await p.evaluate((id) => YWVecMemApp.db.run("UPDATE characters SET data = json_remove(data, '$.autoOff') WHERE id = ?", id), A.id);
  ok((await awayOf(p, A.id)).show === true, '打開回來又顯示');

  // ---- 1. 聊天：看得到卡片 ----
  let { mf } = await chatOf(p, '林知夏');
  await until(() => cardOf(mf), '林知夏的聊天室出現「TA 的日常」', 20000);
  let card = await cardOf(mf);
  ok(card.exp === 'false' && /TA 的日常/.test(card.text) && card.text.indexOf('離開 5 小時 · ' + ra.total + ' 則新紀錄') >= 0 && !/清晨的港口/.test(card.text), '預設收合：只有一條，寫離開多久、幾則新紀錄', card.text);
  await mf.click('#yw-away .ywa-f'); await sleep(300); card = await cardOf(mf);
  eq(card.chip, '生活紀錄', '展開後標「生活紀錄」');
  ok(card.rows.length === Math.min(3, ra.total) && card.rows.every((r) => /\d\d:\d\d$/.test(r.at)), '最多列 3 則，每則只有標題和時間', card.rows);
  ok(card.rows.some((r) => /^寫了短文《清晨的港口》$/.test(r.t)) && card.rows.some((r) => /^完成目標：/.test(r.t)), '標題用精簡的寫法', card.rows);
  ok(!/AI 生成|依資料整理|AI 沒有寫成|固定句的內文|港口還沒醒/.test(card.text), '來源和內文不在卡片上');
  ok(card.text.indexOf('更早的散步') < 0 && card.text.indexOf('主動找你聊天') < 0, '更早的、訊息類的不在卡片上');
  // 紀錄詳情：來源、完整內容、不是 TA 傳的訊息
  const detail = async (re) => { const i = card.rows.findIndex((r) => re.test(r.t)); if (i < 0) return null; await mf.locator('#yw-away .ywa-li').nth(i).click(); await sleep(450); const t = await mf.evaluate(() => (document.querySelector('.ywa-dt .yq-body') || {}).innerText || ''); await mf.evaluate(() => YWQuick.sheets().forEach((x) => x.close())); await sleep(350); return t; };
  const dA = await detail(/清晨的港口/); ok(/AI 生成/.test(dA) && /港口還沒醒/.test(dA) && /不是 TA 傳給你的訊息/.test(dA), '詳情：AI 寫的標「AI 生成」、有完整內容、說清楚不是訊息', dA);
  const dG = await detail(/完成目標/); ok(/依資料整理/.test(dG), '詳情：成長紀錄標「依資料整理」', dG);
  const dT = await detail(/煮/); if (dT !== null) ok(/AI 沒有寫成，只有紀錄/.test(dT) && dT.indexOf('固定句的內文') < 0, '詳情：固定句不顯示內文，標「AI 沒有寫成，只有紀錄」', dT);
  eq(card.go, '查看全部 ' + ra.total + ' 則', '底下一顆看全部');
  ok(card.beforeList, '卡片在訊息列表上方');
  ok(!card.over, '卡片沒有左右捲動、沒有跑出畫面');
  eq(card.small, [], '卡片上的按鈕至少 44×44');
  ok(!card.heShe, '卡片上沒有「他／她」');
  const seen = await mf.evaluate(() => JSON.parse(localStorage.getItem('warmth.away.seen') || 'null'));
  ok(seen && seen.v === 1 && seen.m[A.id] === ra.since, '記下這段期間看過了（localStorage warmth.away.seen：角色＋你最後一次傳訊息的時間）', seen);
  await shot(p, tag + '-away-card');

  // 收起來：只剩一條，記得住；聊天室右上角沒有虹幣小籤，收起和關掉都按得到
  const foldOf = () => mf.evaluate(() => {
    const c = document.getElementById('yw-away'), f = c.querySelector('.ywa-f'), x = c.querySelector('.ywa-x'), chip = document.querySelector('.xp-coinchip');
    const hit = (b) => { const r = b.getBoundingClientRect(); return [[.5, .5], [.1, .5], [.9, .5], [.5, .1], [.5, .9]].every(([u, v]) => b.contains(document.elementFromPoint(r.left + r.width * u, r.top + r.height * v))); };
    return { h: c.offsetHeight, text: c.innerText.replace(/\s+/g, ' ').trim(), exp: f.getAttribute('aria-expanded'), 
      rows: [...c.querySelectorAll('.ywa-li')].filter((b) => b.getClientRects().length).length, coin: !!chip, hitFold: hit(f), hitClose: hit(x), over: c.scrollWidth > c.clientWidth + 1 };
  });
  await p.evaluate(() => { window.YWOfficial = { ...window.YWOfficial, signedIn: true, wallet: async () => ({ coins: 5380, tx: [] }) }; });
  await toInbox(mf);
  ({ mf } = await chatOf(p, '林知夏', true));
  await mf.evaluate(() => localStorage.removeItem('warmth.away.seen'));
  ({ mf } = await chatOf(p, '林知夏', true));
  await until(() => cardOf(mf), '重新打開後卡片在（清掉看過了的紀錄）', 20000);
  await sleep(600);
  let fo = await foldOf();
  ok(fo.exp === 'false' && fo.rows === 0 && fo.h <= 46 && !fo.over, '每次打開都是收合的一條', fo);
  ok(!fo.coin && fo.hitFold && fo.hitClose, '沒有虹幣小籤，收起和關掉都按得到', fo);
  await shot(p, tag + '-away-coin');
  await mf.click('#yw-away .ywa-f'); await sleep(300);
  fo = await foldOf();
  ok(fo.exp === 'true' && fo.rows === 3 && !fo.over && fo.hitFold && fo.hitClose, '點一下展開，收合和關掉都按得到', fo);

  // 查看全部 → 生命檔案的「經歷」
  await mf.click('#yw-away .ywa-go');
  const lf = await waitFrame(p, 'LifeFile.html');
  await until(() => lf.evaluate((n) => { const h = document.querySelector('.lf-cv-n h2'), t = document.getElementById('lf-t-exp'); return !!(h && h.textContent === n && t && t.getAttribute('aria-selected') === 'true'); }, '林知夏'), '生命檔案打開林知夏的「經歷」', 20000);
  ok(true, '按查看全部：打開生命檔案的「經歷」（同一位角色）');
  if (full) await shot(p, tag + '-lifefile-exp');

  // 關掉 → 重新打開聊天頁，同一段期間不再出現
  ({ mf } = await chatOf(p, '林知夏'));
  await until(() => cardOf(mf), '回到聊天室，卡片還在（這一次打開還沒關）', 10000);
  await mf.click('#yw-away .ywa-x');
  await sleep(300);
  ok(!(await cardOf(mf)), '按關掉：卡片拿掉');
  ({ mf } = await chatOf(p, '林知夏', true));
  await sleep(2000);
  ok(!(await cardOf(mf)), '重新打開聊天頁：同一段期間不再出現');
  ok((await awayOf(p, A.id)).show === true, '（後端照樣回 show：只出現一次是記在這台裝置）');

  // 其他角色：不顯示的畫面上也沒有卡片
  for (const [nm, why] of [['沈不語', '不讓主動'], ['許星河', '離開不到 3 小時']]) {
    ({ mf } = await chatOf(p, nm));
    await sleep(1200);
    ok(!(await cardOf(mf)), nm + '（' + why + '）：聊天室沒有卡片');
  }

  // 新的一段期間：你又聊了一次（4 小時前），之後 TA 又記了一筆 → 再出現，只列新的那筆
  await p.evaluate(({ a, now }) => {
    const db = YWVecMemApp.db, c = db.get("SELECT id FROM conversations WHERE type = 'direct' AND members = ?", JSON.stringify([a]));
    db.run('INSERT INTO messages(id, conversation_id, sender, kind, content, meta, created_at) VALUES(?,?,?,?,?,?,?)', 'm_aw_again', c.id, 'user', 'text', '回來了，又要出門', '{}', now - 3.5 * 36e5);
  }, { a: A.id, now });
  const rn = await awayOf(p, A.id);
  ok(rn.show && rn.since > ra.since && rn.items.every((x) => x.at > rn.since) && !rn.items.some((x) => x.id.startsWith('fp_life_aw1_')), '新的一段：只回你這次離開之後的紀錄（4 小時前的散步不算了）', rn.items.map((x) => x.id));
  ({ mf } = await chatOf(p, '林知夏', true));
  await until(() => cardOf(mf), '新的一段期間：卡片再出現一次', 20000);
  card = await cardOf(mf);
  ok(card.rows.length === rn.items.slice(0, 3).length && card.text.indexOf('散步') < 0, '新的卡片只列新的紀錄', card.rows);
  await mf.click('#yw-away .ywa-x');
  await toInbox(mf);

  // ---- 4. 統一「現在在做什麼」 ----
  const peek1 = (await api(p, '/api/characters/' + A.id + '/schedule?peek=1')).body;
  ok(peek1.sim && peek1.sim.label === '散步' && peek1.sim.action === 'walk', '/schedule?peek=1 的 sim：生活模擬存著的「此刻」（散步）', peek1.sim);
  const sch = (await api(p, '/api/characters/' + A.id + '/schedule')).body;
  const row = (sch.today || []).find((r) => r.time === sch.now);
  ok(!!row && row.activity === '整理書架', '/schedule 現在那一段是「整理書架」', sch.now);
  const inner = (await api(p, '/api/characters/' + A.id + '/inner')).body;
  eq(inner.schedule, { time: row.time, activity: row.activity, place: row.place, busy: row.busy }, '/inner 的 schedule＝/schedule 現在那一段（同一份行程）');
  ok(inner.now && typeof inner.now.label === 'string' && inner.now.label, '/inner 的 now 照舊（生活模擬的細節）', inner.now);
  const peek2 = (await api(p, '/api/characters/' + A.id + '/schedule?peek=1')).body;
  ok(peek2.sim && peek2.sim.label === inner.now.label, '/inner 算過之後，peek 的 sim＝/inner 的 now', [peek2.sim, inner.now && inner.now.label]);
  const ib = (await api(p, '/api/characters/' + B.id + '/inner')).body;
  eq(ib.schedule, null, '沒有行程的角色：schedule 是 null（不替 TA 排）');
  const sd = (await api(p, '/api/characters/' + D.id + '/schedule?peek=1')).body, id2 = (await api(p, '/api/characters/' + D.id + '/inner')).body;
  ok(!!sd.locked && sd.now === null && sd.sim === null && id2.schedule === null, '關係還沒到、看不到行程（/schedule locked）：/inner 的 schedule 也是 null、peek 不給 sim', [sd.locked, sd.now, sd.sim, id2.schedule]);
  const daily = await p.evaluate((id) => YWVecMemApp.db.get("SELECT COUNT(*) n FROM daily WHERE kind = 'schedule' AND ref = ?", id).n, D.id);
  await api(p, '/api/characters/' + D.id + '/schedule?peek=1');
  eq(await p.evaluate((id) => YWVecMemApp.db.get("SELECT COUNT(*) n FROM daily WHERE kind = 'schedule' AND ref = ?", id).n, D.id), daily, 'peek 照舊不替 TA 排行程（加了 sim 也一樣）');

  // 記憶館「此刻的 TA（模擬）」
  await p.evaluate((id) => sessionStorage.setItem('warmth.memory.char', id), A.id);
  const mm = await page(p, 'Memory.html');
  await mm.waitForSelector('[data-m="go"][data-v="notes"]', { timeout: 20000 });
  await mm.click('[data-m="go"][data-v="notes"]');
  const doing = await until(() => mm.evaluate(() => { const s = [...document.querySelectorAll('.mm-paper')].find((x) => /此刻的 TA（模擬）/.test(x.textContent)); const d = s && s.querySelector('.mm-doing'); return d ? d.textContent : null; }), '記憶館「此刻的 TA（模擬）」', 25000);
  ok(/^行程：整理書架・此刻：.+（模擬）$/.test(doing), '記憶館寫「行程：整理書架・此刻：…（模擬）」', doing);
  const fmt = await mm.evaluate(() => [WarmthState.doingText({ label: '休息一下', sched: { activity: '上班' } }), WarmthState.doingText({ label: '', sched: { activity: '上班' } }), WarmthState.doingText({ label: '休息一下', sched: null }), WarmthState.doingText(null)]);
  eq(fmt, ['行程：上班・此刻：休息一下（模擬）', '行程：上班', '此刻：休息一下（模擬）', ''], 'WarmthState.doingText：記憶館、美術館共用的寫法');
  if (full) { await mm.evaluate(() => { const s = [...document.querySelectorAll('.mm-paper')].find((x) => /此刻的 TA（模擬）/.test(x.textContent)); s.scrollIntoView({ block: 'center' }); }); await shot(p, tag + '-memory-now'); }

  // 主畫面「TA 的近況」：同一個欄位
  await p.evaluate(()=>WarmthOS.home());
  const hf = await waitFrame(p, 'Home.dc.html');
  await hf.waitForFunction(()=>!!window.WOS?.instance()?.wosPhone);
  await hf.evaluate(()=>WOS.instance().setState({phone:true}));
  const hk = await until(() => hf.evaluate((id) => { const I = WOS.instance(), R = I && I.wosPhone && I.wosPhone.rows; if (!R) return null; for (const [k, c] of R) if (c && c.id === id) return k; return null; }, A.id), '主畫面認得林知夏', 20000);
  await p.evaluate((k) => localStorage.setItem('warmth.home.widgets', JSON.stringify({ v: 1, seq: 30, list: [{ id: 'w2', k: 'status', sz: 'm', p: 0, c: { who: k } }] })), hk);
  await boot(p);
  const hf2 = await waitFrame(p, 'Home.dc.html');
  const st = await until(() => hf2.evaluate(() => { const w = document.querySelector('[data-wg="w2"]'); const t = w && w.innerText.replace(/\s+/g, ' '); return t && /此刻/.test(t) ? t : null; }), '主畫面近況寫出此刻', 25000);
  ok(/行程：整理書架 · 書房・此刻：.+（模擬）/.test(st), '主畫面「TA 的近況」寫「行程：整理書架 · 書房・此刻：…（模擬）」', st);
  await shot(p, tag + '-home-now');

  ok(!errs.length, '沒有頁面錯誤', errs);
  const bad = outside.filter((u) => !PRE_HOSTS.some((h) => u.indexOf('//' + h + '/') >= 0));
  ok(!bad.length, '沒有連到其他外站', bad);
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  await run(390, 844, true);
  await run(820, 1180, false);
} catch (e) {
  fail++; failed.push('執行中斷：' + (e && e.message));
  console.log('  ✗ 執行中斷：' + (e && e.stack || e));
} finally {
  await BR.close(); srv.close();
}
console.log('\n截圖：' + SHOTS);
console.log(`\n${pass} 項通過，${fail} 項失敗`);
if (fail) { console.log('失敗：\n  - ' + failed.join('\n  - ')); process.exit(1); }
