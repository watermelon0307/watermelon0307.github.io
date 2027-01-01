#!/usr/bin/env node
/* 話題頻道 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/chat-channels-test/chat-channels.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置；CHAT_LOOKS=1 只檢查版面並拍圖：六種排版的日夜、320 寬、iPad；LOOK_IDS=排版代號,… 換成指定的排版）
   做的事：本機伺服器 → 示範帳號進 App → 接上假模型（記下送給模型的內容）→ 建角色 → 聊天室裡：
   只有一條對話時不顯示分頁、從 ＋ 面板新增、隔離（別條的話不進提示詞）、草稿與未讀、改名、記憶三段、
   主線查找（通話、主動訊息進主線）、多選移到頻道（記憶來源、回覆版本、部分一輪、封檔線）、移回來、刪除、
   舊的對話分支、群組成員「被 @ 才說」。
   測試架子（伺服器、假模型、開 App、建角色）跟 tools/chat-tidy-test 是同一套。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'chat-channels-'));
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) { /* 試下一個 */ }
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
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
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, a);

/* ---------- 假的 AI 模型：只在這個測試的瀏覽器裡，把送給模型的內容記下來、回一句固定的話（不連外、不用真的金鑰） ---------- */
const MOCK_HOST = 'llm.chatops.invalid';
const LLM = { calls: [], replies: [] };
// 照最後一句使用者的話回固定的句子（不是照順序，背景的其他請求不會搶走）
function replyFor(msgs) {
  // 最後幾則使用者訊息（最後一則常是系統補的導演提示），新登記的優先
  const t = msgs.filter((m) => m.role === 'user').slice(-3).map((u) => typeof u.content === 'string' ? u.content : JSON.stringify(u.content)).join('\n');
  const hit = [...LLM.replies].reverse().find((r) => t.indexOf(r[0]) >= 0);
  return hit ? hit[1] : '嗯，我在。';
}
async function mockModel(ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'char-test', object: 'model' }] }) });
    if (LLM.down) return route.fulfill({ status: 402, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ error: { message: 'insufficient balance', code: 'insufficient_quota' } }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const wantsJson = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    const all = JSON.stringify(msgs);
    LLM.calls.push({ sys, all, json: wantsJson, stream: !!body.stream });
    const text = /整理長期記憶/.test(sys) ? (LLM.memo || '{}') : wantsJson ? '{}' : (body.stream && /「小雪」/.test(sys) ? replyFor(msgs) : '嗯，我在。');   // 生成記憶的草稿：LLM.memo（沒設就回空的，走「先放原話」）
    if (body.stream) {
      const sse = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
        'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}
/** 角色聊天用的那一份人設（系統提示）：開頭是「你是「名字」」 */
const chatPrompts = (name) => LLM.calls.filter((c) => !c.json && c.sys.indexOf('「' + name + '」') >= 0 && /人設|個性|你是/.test(c.sys));

/* ---------- 開瀏覽器、進 App ---------- */
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  // 不自動跳出「先建立角色」、不看開場（這裡自己打開角色創建）
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  if (process.env.CHAT_STYLE) ls['warmth.chat.look.style'] = process.env.CHAT_STYLE;   // 換一種聊天排版跑同一套（mono、pixel、night…，見 os/chat-styles.js）
  if (process.env.CHAT_NIGHT) ls['warmth.ui.tone'] = 'night';   // 夜色跑同一套
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await boot(p);
  return { ctx, p, errs };
}
async function boot(p) {
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function page(p, name) {
  await p.evaluate((n) => WarmthOS.nav(n, {}), name);
  let fr = null;
  for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); }
  if (!fr) throw new Error('找不到頁面 ' + name);
  await sleep(1200);
  return fr;
}
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
/** 按返回，直到最上面是某一頁（聲音頁自己有兩層，要按兩次） */
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(350); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const chars = async (p) => (await api(p, '/api/characters')).body;
const byName = async (p, n) => (await chars(p)).find((c) => c.name === n) || null;
const text = (fr, sel) => fr.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const hubReady = (fr) => fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
/** 版面：不能左右溢出；看得到的按鈕都至少 44px 高（量的是頁面自己的座標，不受外殼縮放影響） */
const layout = (fr, sel) => fr.evaluate((sel) => {
  const root = document.querySelector('[data-wos-root]') || document.body, rw = root.clientWidth, bad = [], small = [];
  root.querySelectorAll('#main *, #foot *, #bar *, #sheet *').forEach((el) => { if (!el.offsetParent) return; const r = el.getBoundingClientRect(), rr = root.getBoundingClientRect(); const k = rr.width / rw || 1; if ((r.right - rr.left) / k > rw + 1 || (r.left - rr.left) / k < -1) { if (!el.closest('.cr-nav')) bad.push(el.className || el.tagName); } });
  document.querySelectorAll(sel).forEach((el) => { if (!el.offsetParent) return; if (el.offsetHeight < 44 || el.offsetWidth < 44) small.push((el.innerText || el.getAttribute('aria-label') || el.className).slice(0, 12) + ' ' + el.offsetWidth + 'x' + el.offsetHeight); });
  return { over: bad.slice(0, 5), small: small.slice(0, 8), w: rw };
}, sel);

/* ---------- 共用的幾步 ---------- */
async function quickCreate(p, name, intro, opening) {
  const fr = await page(p, 'Create.html');
  if (!(await fr.$('[data-act="quick"]'))) { await fr.evaluate(() => { const C = window.YWCreate; C.S.edit = null; C.S.d = null; C.S.view = 'entry'; C.render(); }); await sleep(200); }
  await fr.click('[data-act="quick"]'); await sleep(300);
  await fr.fill('[data-f="name"]', name); await fr.fill('[data-f="age"]', '24');
  await fr.click('[data-act="next"]'); await sleep(250);
  await fr.fill('[data-f="intro"]', intro);
  await fr.click('[data-act="next"]'); await sleep(250);
  await fr.click('[data-act="next"]'); await sleep(250);
  await fr.fill('[data-f="opening"]', opening);
  await fr.click('[data-act="create"]');
  await fr.waitForSelector('.cr-done', { timeout: 15000 });
  await sleep(600);
  return fr;
}


/* ================= 聊天基本操作 ================= */
const st = (mf) => mf.evaluate(() => { const i = WOS.instance(); const s = i.state; return { who: s.who, view: s.view, replyTo: s.replyTo, n: (s.threads[s.who] || []).length }; });
const thread = (mf) => mf.evaluate(() => { const i = WOS.instance(); return (i.state.threads[i.state.who] || []).map((m) => ({ id: m.id, sid: m.sid, from: m.from, text: m.text || (m.voice && m.voice.tx) || '', q: m.q || null, memId: m.memId || '', noMem: !!m.noMem, gen: m.gen || null })); });
async function waitThread(mf, fn, label, ms) { for (let i = 0; i < (ms || 80); i++) { const t = await thread(mf); if (fn(t)) return t; await sleep(250); } ok(false, label + '（等太久）'); const t9 = await thread(mf); console.log('  最後幾則：', JSON.stringify(t9.slice(-5).map((m) => [m.from || m.sender, String(m.text || '').slice(0, 30)])), '模型被叫了', LLM.calls.length, '次'); return t9; }
const lid = (mf, m) => mf.evaluate((sid) => { const i = WOS.instance(), x = (i.state.threads[i.state.who] || []).find((y) => y.sid === sid); return x ? String(x.id) : ''; }, m.sid);
const bubble = (mf, id) => mf.locator(':is(.xp-bub,.xp-voice,.xp-pic)[data-xmid="' + id + '"]').first();
const bub = async (mf, m) => bubble(mf, await lid(mf, m));
async function menu(mf, m) {
  for (let i = 0; i < 20; i++) {
    const done = await mf.evaluate((sid) => { const I = WOS.instance(), x = (I.state.threads[I.state.who] || []).find((y) => y.sid === sid); const e = x && document.querySelector(':is(.xp-bub,.xp-voice,.xp-pic)[data-xmid="' + x.id + '"]'); if (!e) return false; const r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 })); return true; }, m.sid);
    if (done) break; await sleep(250);
  }
  await mf.waitForSelector('.xm-sheet.in .xm-acts', { timeout: 5000 }); await sleep(250);
}
const tap = async (mf, m) => { for (let i = 0; i < 20; i++) { const ok2 = await mf.evaluate((sid) => { const I = WOS.instance(), x = (I.state.threads[I.state.who] || []).find((y) => y.sid === sid); const e = x && document.querySelector(':is(.xp-bub,.xp-voice,.xp-pic)[data-xmid="' + x.id + '"]'); if (!e) return false; e.click(); return true; }, m.sid); if (ok2) return; await sleep(250); } };
async function act(mf, label) { await mf.locator('.xm-sheet .xm-act', { hasText: label }).first().click(); await sleep(350); }
async function sendText(mf, t) { await mf.fill('#draft', t); await mf.press('#draft', 'Enter'); }
const convId = (p) => p.evaluate(async () => { const r = await fetch('/api/conversations'); const l = await r.json(); return (l.find((c) => c.type === 'direct') || {}).id; });
const msgs = async (p, cid) => (await api(p, '/api/conversations/' + cid + '/messages?limit=100')).body;
const lastChat = () => { const c = LLM.calls.filter((x) => !x.json && /「小雪」/.test(x.sys)); return c[c.length - 1] || null; };

const flashes = (mf) => mf.evaluate(() => (window.__flashLog || []).slice());
const sheetText = (mf) => mf.evaluate(() => { const e = document.querySelector('.xm-sheet.in .xm-card'); return e ? e.innerText : ''; });
const tool = (mf, n) => mf.evaluate((n) => { const I = WOS.instance(), t = (I.renderVals().tools || []).find((x) => x && x.n === n); if (!t) return false; t.run(); return true; }, n);
const settings = async (p, cid) => ((await api(p, '/api/conversations')).body.find((c) => c.id === cid) || {}).settings || {};

const q = (p, sql, ...a) => p.evaluate(([s, a]) => YWVecMemApp.db.all(s, ...a), [sql, a]);
const cur = (mf) => mf.evaluate(() => { const I = WOS.instance(), c = I.__live.convOf[I.state.who]; return c && c.id; });
const tabs = (mf) => mf.evaluate(() => [...document.querySelectorAll('.xch-tab')].map((b) => ({ t: b.querySelector('b').textContent, on: b.getAttribute('aria-selected') === 'true', n: (b.querySelector('.xch-n') || {}).textContent || '', mark: !!b.querySelector('svg:not(.xch-more)'), h: b.offsetHeight, w: b.offsetWidth })));
const press = async (mf, k) => { await mf.click('.xm-sheet.in [data-xm="' + k + '"]'); await sleep(900); };
const tapTab = async (mf, name) => { await mf.locator('.xch-tab', { hasText: name }).first().click(); await sleep(900); };
const put = (p, id, body) => api(p, '/api/conversations/' + id, { method: 'PUT', body });
const say = async (mf, t, reply) => { LLM.replies.push([t, reply]); await sendText(mf, t); return waitThread(mf, (l) => l.some((m) => m.text.indexOf(reply) >= 0 && m.sid), 'TA 回覆「' + reply + '」'); };
/** 分頁列放得下：不蓋住頂欄和訊息、沒有左右溢出、每一顆都點得到 */
const fit = (mf) => mf.evaluate(() => {
  const r = document.querySelector('[data-wos-root]') || document.body, k = r.getBoundingClientRect().width / r.clientWidth || 1, R = r.getBoundingClientRect();
  const box = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: (b.left - R.left) / k, r: (b.right - R.left) / k, y: (b.top - R.top) / k, b: (b.bottom - R.top) / k, h: b.height / k }; };
  const bar = box('.xch-bar'), top = box('.cr-top'), add = box('.xch-add'), tab = document.querySelector('.xch-tab.on').getBoundingClientRect();
  const hit = document.elementFromPoint(tab.left + tab.width / 2, tab.top + tab.height / 2);
  return { over: Math.round(top.b - bar.y), in: bar.x >= -1 && bar.r <= r.clientWidth + 1 && add.r <= r.clientWidth + 1, h: Math.round(bar.h), small: [...document.querySelectorAll('.xch-bar button')].filter((b) => b.offsetHeight < 40 || b.offsetWidth < 40).length, hit: !!(hit && hit.closest('.xch-tab.on')) };
});
const okFit = (f, label) => ok(f.over <= 1 && f.in && !f.small && f.hit, label, f);

async function setup(w, h) {
  const { ctx, p, errs } = await open(w, h);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'chat-channels-dummy', model: 'chat-channels-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  const fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天在路上看到一家新開的甜品店，下次可以去看看。');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2000);
  await mf.evaluate(() => { const I = WOS.instance(), f = I.flash; window.__flashLog = []; I.flash = function (t) { window.__flashLog.push(String(t)); return f.apply(this, arguments); }; });
  await waitThread(mf, (t) => t.some((m) => m.from === 'npc' && m.sid), '開場白出現');
  return { ctx, p, errs, mf, main: await convId(p), who: (await byName(p, '小雪')).id };
}

async function run() {
  console.log('\n話題頻道');
  const { ctx, p, errs, mf, main, who } = await setup(390, 844);

  // ---- 01 只有一條對話 ----
  eq(await tabs(mf), [], '只有一條對話時沒有分頁列');
  await say(mf, '我養了一隻貓叫豆豆', '豆豆，好名字。');
  ok(await tool(mf, '話題頻道'), '＋ 面板有「話題頻道」');
  await mf.waitForSelector('.xm-sheet.in .xch-opt'); await sleep(300);
  ok(/另開一段空白的對話/.test(await sheetText(mf)) && /會記住[\s\S]*只看不記[\s\S]*完全隔離/.test(await sheetText(mf)), '新增頻道：寫清楚是什麼，記憶有三段可以選');
  await shot(p, 'new');
  await press(mf, 'ok');
  ok(/取個名字/.test((await flashes(mf)).pop()) && (await api(p, '/api/conversations')).body.length === 1, '沒填名字不會建立');
  await mf.fill('.xm-sheet.in [data-in="name"]', '旅行計畫'); await press(mf, 'ok');
  const trip = await cur(mf);
  ok(trip && trip !== main, '建立後直接進到新頻道', trip);
  let tb = await tabs(mf);
  ok(tb.length === 2 && tb[0].t === '主線' && !tb[0].on && tb[1].t === '旅行計畫' && tb[1].on, '分頁列出現：主線在最前面，目前是新頻道', tb);
  eq(await thread(mf), [], '新頻道是空白的');
  okFit(await fit(mf), '分頁列放得下、點得到');

  // ---- 02 隔離、草稿、未讀 ----
  LLM.calls.length = 0;
  await say(mf, '我們去花蓮好不好', '花蓮可以，帶外套。');
  let lc = lastChat();
  ok(lc && /花蓮/.test(lc.all) && !/好名字/.test(lc.all) && !/甜品店/.test(lc.all), '頻道裡回話：主線的對話沒有送給 AI');
  await mf.fill('#draft', '頻道的草稿'); await tapTab(mf, '主線');
  ok(await cur(mf) === main && await mf.inputValue('#draft') === '', '切回主線：頻道的草稿沒有跟過來');
  await mf.fill('#draft', '主線的草稿'); await tapTab(mf, '旅行計畫');
  ok(await mf.inputValue('#draft') === '頻道的草稿', '切回頻道：草稿還在');
  await mf.fill('#draft', '');
  const call = (await api(p, '/api/calls', { body: { characterId: who } })).body;
  if (call && call.call) { await api(p, '/api/calls/' + call.call.id + '/answer', { body: {} }); await api(p, '/api/calls/' + call.call.id + '/end', { body: {} }); }
  await sleep(600);
  const calls = await q(p, "SELECT conversation_id c FROM messages WHERE kind='call'");
  ok(calls.length > 0 && calls.every((x) => x.c === main), '最近聊的是頻道，打電話的紀錄照樣進主線', calls);
  tb = await tabs(mf);
  await p.evaluate(([c, w]) => { const e = YWVecMemApp; e.db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('m_unread1',?,?,'text','在忙嗎','{}',?)", c, w, Date.now() + 5); e.bus.publish({ type: 'refresh', scope: 'conversations' }); }, [main, who]);
  await sleep(1200); tb = await tabs(mf);
  const tip = await tipGap(mf);
  ok(tip >= -1, '短暫提示在分頁列下面，不蓋住分頁', tip);
  ok(tb[0].n !== '' && +tb[0].n >= 1 && tb[1].n === '', '主線有未讀：分頁上有數字', tb);
  await shot(p, 'two-tabs-unread');
  await tapTab(mf, '主線'); await sleep(500); tb = await tabs(mf);
  ok(tb[0].n === '', '點進去就算讀過', tb);
  const inbox = await mf.evaluate(() => { const I = WOS.instance(); return Object.keys(I.__live.convOf).map((k) => I.CH[k].name); });
  ok(inbox.includes('小雪') && inbox.includes('小雪 · 旅行計畫'), '消息列表分得出是哪一條', inbox);

  // ---- 03 改名、記憶三段 ----
  await tapTab(mf, '旅行計畫'); await tapTab(mf, '旅行計畫');
  await mf.waitForSelector('.xm-sheet.in [data-xm="del"]'); await sleep(300);
  await shot(p, 'manage');
  await mf.fill('.xm-sheet.in [data-in="name"]', '花東旅行'); await mf.click('.xm-sheet.in [data-v="read"]'); await press(mf, 'save');
  tb = await tabs(mf);
  ok(tb[1].t === '花東旅行' && tb[1].mark, '改名與「只看不記」存好了，分頁上有小圖示', tb);
  ok((await settings(p, trip)).quiet === true && (await settings(p, trip)).noRecall !== true, '「只看不記」＝不寫、照樣讀得到', await settings(p, trip));
  await api(p, '/api/characters/' + who + '/memories', { body: { kind: 'fact', content: '測試最喜歡的飲料是冬瓜茶拿鐵', importance: 5, pinned: true } });
  ok((await q(p, "SELECT COUNT(*) n FROM memories WHERE content LIKE '%冬瓜茶%'"))[0].n === 1, '（準備）記憶館有一條記憶');
  LLM.calls.length = 0;
  await say(mf, '你記得我愛喝冬瓜茶嗎', '記得，冬瓜茶。');
  ok(/冬瓜茶拿鐵/.test(lastChat().all), '只看不記：TA 想得起以前的事');
  let last = await msgs(p, trip); last = last.slice(last.findIndex((m) => /愛喝冬瓜茶/.test(m.content))).filter((m) => m.kind !== 'thinking');
  ok(last.length >= 2 && last.every((m) => m.meta.noMem), '只看不記：這裡聊的都標成不納入記憶', last.map((m) => m.meta));
  await tapTab(mf, '花東旅行'); await mf.waitForSelector('.xm-sheet.in [data-v="off"]'); await sleep(250);
  await mf.click('.xm-sheet.in [data-v="off"]'); await press(mf, 'save');
  LLM.calls.length = 0;
  await say(mf, '我平常愛喝冬瓜茶對吧', '我不知道耶。');
  ok(!/冬瓜茶拿鐵/.test(lastChat().all) && !/好名字/.test(lastChat().all), '完全隔離：記憶館的內容沒有送給 AI');
  ok((await msgs(p, trip)).filter((m) => /我不知道耶/.test(m.content)).every((m) => m.meta.noMem), '完全隔離：聊的也不寫進記憶');
  await mf.evaluate(() => { const I = WOS.instance(); I.__chatSettings(I.state.who); });
  await mf.waitForSelector('.xm-sheet.in [data-k="quiet"]', { timeout: 8000 });
  ok(await mf.evaluate(() => document.querySelector('.xm-sheet.in [data-k="quiet"][aria-pressed="true"]').textContent) === '完全隔離', '聊天設定裡也是同一個選擇');
  await mf.evaluate(() => WOS.instance().__xmApi.closeSheet()); await sleep(400);
  await put(p, trip, { settings: { quiet: false } });
  const s1 = await settings(p, trip);
  ok(s1.quiet === false && !s1.noRecall && s1.branchOf === main, '改回「會記住」時兩個開關一起還原', s1);
  await put(p, trip, { settings: { branchOf: 'c_none' } });
  ok((await settings(p, trip)).branchOf === main, '從外面改不掉頻道屬於哪條主線');
  await mf.evaluate(() => WOS.instance().__live.reload()); await sleep(600);

  // ---- 04 移到頻道 ----
  console.log('\n移到頻道');
  await tapTab(mf, '主線');
  await mf.fill('#draft', '');
  const cat = (await msgs(p, main)).find((m) => m.content === '我養了一隻貓叫豆豆'), re = (await msgs(p, main)).find((m) => /豆豆，好名字/.test(m.content));
  const mem = await p.evaluate(([w, a, at, c]) => { const db = YWVecMemApp.db; db.run("INSERT INTO memories(id,character_id,kind,content,importance,created_at,source_message_id,source) VALUES('mem_cat',?,'fact','測試養了一隻叫豆豆的貓',4,?,?,'chat')", w, Date.now(), a); db.run('INSERT INTO memory_inputs(memory_id,message_id,conversation_id,sent_at,edited_at) VALUES(?,?,?,?,0)', 'mem_cat', a, c, at); return { id: 'mem_cat' }; }, [who, cat.id, cat.createdAt, main]);
  const visible = async () => (await api(p, '/api/characters/' + who + '/memories')).body.memories.some((m) => m.id === mem.id);
  ok(await visible(), '（準備）有一條從主線這幾句整理出來的記憶');
  // 讓這一輪有兩個版本
  await api(p, '/api/turns/' + re.turnId + '/regenerate', { body: {} });
  for (let i = 0; i < 40 && (await q(p, 'SELECT variant_count n FROM turns WHERE id=?', re.turnId))[0].n < 2; i++) await sleep(250);
  await sleep(2500);
  const turn0 = (await q(p, 'SELECT active_variant a, variant_count n FROM turns WHERE id=?', re.turnId))[0];
  const all0 = (await q(p, 'SELECT id, variant FROM messages WHERE turn_id=? ORDER BY id', re.turnId));
  ok(turn0.n === 2 && new Set(all0.map((m) => m.variant)).size === 2, '（準備）這一輪有兩個回覆版本', [turn0, all0]);
  await put(p, main, { settings: { pins: [{ id: cat.id, text: cat.content, from: 'me', at: cat.createdAt }] } });
  await mf.evaluate((w) => WOS.instance().__loadThread(w), (await st(mf)).who); await sleep(700);
  const live = (await msgs(p, main)).filter((m) => m.turnId === re.turnId && m.sender !== 'user' && ['text', 'voice'].includes(m.kind));
  await menu(mf, { sid: cat.id }); await act(mf, '多選'); await tap(mf, { sid: live[0].id }); for (const m of live.slice(1)) await tap(mf, { sid: m.id });
  await sleep(300); await shot(p, 'multi-bar');
  await mf.click('.xo-bar [data-xo="room"]'); await mf.waitForSelector('.xm-sheet.in [data-xm="to"]'); await sleep(300);
  ok(/花東旅行/.test(await sheetText(mf)) && !/主線/.test(await sheetText(mf)), '選要搬去哪：不列目前這條', await sheetText(mf));
  await shot(p, 'move-pick');
  await press(mf, 'to'); await sleep(600);
  ok(/已移到「花東旅行」/.test((await flashes(mf)).pop()), '搬好了會說', (await flashes(mf)).pop());
  ok((await q(p, 'SELECT conversation_id c FROM messages WHERE turn_id=?', re.turnId)).every((x) => x.c === trip) && (await q(p, 'SELECT conversation_id c FROM turns WHERE id=?', re.turnId))[0].c === trip, '整輪一起搬：沒顯示的版本也過去了');
  ok((await q(p, 'SELECT conversation_id c FROM memory_inputs WHERE memory_id=?', mem.id)).every((x) => x.c === trip), '記憶的來源一起搬');
  ok(await visible(), '搬完之後那條記憶還在');
  eq([((await settings(p, main)).pins || []).length, ((await settings(p, trip)).pins || []).length], [0, 1], '置頂跟著過去');
  const vr = await api(p, '/api/turns/' + re.turnId + '/variant', { body: { variant: 1 - turn0.a } });
  ok(vr.status === 200, '搬過去之後還能換回另一個版本', vr);
  await sleep(500);
  const line = await mf.evaluate(() => { const b = document.querySelector('.xch-moved button'); return b && { t: b.innerText, h: b.offsetHeight }; });
  ok(line && /2 則移到「花東旅行」/.test(line.t) && line.h >= 40, '原地留一行去向，點得到', line);
  await mf.evaluate(() => document.querySelector('.xch-moved').scrollIntoView({ block: 'center' })); await shot(p, 'moved-line');
  LLM.calls.length = 0; await say(mf, '今天天氣不錯', '嗯，適合散步。');
  ok(!/豆豆/.test(lastChat().all.replace(/叫豆豆的貓/g, '')) && !/則移到/.test(lastChat().all), '主線之後不再把搬走的話送給 AI', lastChat().all.slice(-500));
  // 移回來
  await mf.evaluate(() => { const b = document.querySelector('.xch-moved button'); b.scrollIntoView({ block: 'center' }); b.click(); });
  await mf.waitForSelector('.xm-sheet.in [data-xm="back"]'); await sleep(300); await shot(p, 'moved-sheet');
  await press(mf, 'back'); await sleep(500);
  const all1 = await q(p, 'SELECT id, variant FROM messages WHERE turn_id=? ORDER BY id', re.turnId);
  ok(JSON.stringify(all1) === JSON.stringify(all0) && (await q(p, 'SELECT conversation_id c FROM messages WHERE id=?', cat.id))[0].c === main, '移回來：每一則、每個版本都回到原位', all1);
  ok(await visible() && (await q(p, 'SELECT conversation_id c FROM memory_inputs WHERE memory_id=?', mem.id)).every((x) => x.c === main), '記憶的來源也回來了');
  ok(!(await q(p, "SELECT id FROM messages WHERE json_extract(meta,'$.moved') IS NOT NULL")).length && !await mf.evaluate(() => !!document.querySelector('.xch-moved')), '那一行跟著收掉');

  // 一輪只搬一則、封檔線、靜默的頻道、搬進新頻道再復原
  const part = await p.evaluate(([c, w]) => { const db = YWVecMemApp.db, at = Date.now() - 6e5; db.run('INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)', 't_part', c, at); ['一', '二', '三'].forEach((x, i) => db.run("INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,'t_part',0,?,'text',?,'{}',?)", 'm_part' + i, c, w, '泡泡' + x, at + i)); return at; }, [main, who]);
  let r = await api(p, '/api/conversations/' + main + '/move', { body: { ids: ['m_part1'], title: '單則', memory: 'off' } });
  const solo = r.body.to;
  let pm = (await q(p, "SELECT id,conversation_id c,turn_id t,meta FROM messages WHERE id LIKE 'm_part%' ORDER BY id"));
  ok(r.status === 200 && pm[0].c === main && pm[1].c === solo && pm[1].t !== 't_part' && pm[2].t === 't_part', '一輪只搬其中一則：其他兩則留在原地，搬走的自成一輪', pm);
  ok(JSON.parse(pm[1].meta).noMem && (await settings(p, solo)).noRecall === true, '搬進隔離的頻道：標成不納入記憶');
  r = await api(p, '/api/messages/' + r.body.note + '/unmove', { body: {} });
  pm = (await q(p, "SELECT id,conversation_id c,turn_id t,meta FROM messages WHERE id='m_part1'"))[0];
  ok(r.status === 200 && r.body.removed && pm.c === main && pm.t === 't_part' && !JSON.parse(pm.meta).noMem && !(await q(p, 'SELECT id FROM conversations WHERE id=?', solo)).length, '復原：回到原本那一輪、記憶標記拿掉，這次新開的空頻道收掉', [r, pm]);
  await put(p, trip, { settings: { sealAt: Date.now() } });
  r = await api(p, '/api/conversations/' + main + '/move', { body: { ids: ['m_part0'], to: trip } });
  ok(r.status === 409 && r.body.sealed === 1 && (await q(p, "SELECT conversation_id c FROM messages WHERE id='m_part0'"))[0].c === main, '會落在封檔線以上：先問，還沒搬', r);
  r = await api(p, '/api/conversations/' + main + '/move', { body: { ids: ['m_part0'], to: trip, sealed: true } });
  ok(r.status === 200, '確認過才搬'); await api(p, '/api/messages/' + r.body.note + '/unmove', { body: {} });
  await put(p, trip, { settings: { sealAt: 0 } });
  const count = async () => (await q(p, 'SELECT COUNT(*) n FROM messages WHERE conversation_id=?', main))[0].n, n0 = await count();
  for (const [body, why] of [[{ ids: ['m_part0', 'm_none'], to: trip }, '有一則不存在'], [{ ids: ['m_part0'], to: main }, '搬到自己'], [{ ids: [], to: trip }, '沒選'], [{ ids: ['m_part0'], title: ' ' }, '沒名字']])
    ok([400, 409].includes((await api(p, '/api/conversations/' + main + '/move', { body })).status) && await count() === n0, '擋下來、什麼都沒動：' + why);

  // ---- 05 舊的對話分支、刪除 ----
  console.log('\n分支與刪除');
  const br = await api(p, '/api/conversations/' + main + '/branches', { body: { title: '以前的分支', messageId: cat.id } });
  await mf.evaluate(() => WOS.instance().__live.reload()); await sleep(800);
  tb = await tabs(mf);
  ok(br.status === 200 && tb.map((x) => x.t).join('|') === '主線|花東旅行|以前的分支', '以前的「建立分支」也在分頁裡', tb);
  ok((await api(p, '/api/conversations/' + main + '/channel/delete', { body: {} })).status === 400, '主線不能刪');
  const child = (await api(p, '/api/conversations/' + trip + '/channels', { body: { title: '再分一條', memory: 'on' } })).body;
  ok(child.settings.branchOf === main, '在頻道裡新增，一樣掛在主線底下', child.settings);
  await api(p, '/api/conversations/' + main + '/move', { body: { ids: [cat.id], to: trip } });
  await p.evaluate(([a, c]) => { const db = YWVecMemApp.db; db.setSetting('extract:' + c, { count: 1, since: 0 }); db.run("INSERT INTO memories(id,character_id,kind,content,importance,created_at,source_message_id,source,retracted_at) VALUES('mem_gone',(SELECT character_id FROM memories LIMIT 1),'fact','撤回過的事',3,1,?,'chat',5)", a); }, [cat.id, trip]);
  await mf.evaluate(() => WOS.instance().__live.reload()); await sleep(600);
  await tapTab(mf, '花東旅行'); await tapTab(mf, '花東旅行'); await mf.waitForSelector('.xm-sheet.in [data-xm="del"]'); await sleep(250);
  await press(mf, 'del'); await mf.waitForSelector('.xm-sheet.in [data-in="forget"]'); await sleep(250);
  ok(/真的刪掉，找不回來/.test(await sheetText(mf)) && /從這裡記住的 1 件事/.test(await sheetText(mf)), '刪除前寫清楚後果，記憶要不要一起忘掉自己選', await sheetText(mf));
  await shot(p, 'delete'); await press(mf, 'ok'); await sleep(900);
  ok(await cur(mf) === main && (await tabs(mf)).every((x) => x.t !== '花東旅行'), '刪掉正在看的頻道：回到主線', await tabs(mf));
  const left = await q(p, `SELECT (SELECT COUNT(*) FROM messages WHERE conversation_id=?1)+(SELECT COUNT(*) FROM turns WHERE conversation_id=?1)+(SELECT COUNT(*) FROM memory_inputs WHERE conversation_id=?1)+(SELECT COUNT(*) FROM conversations WHERE id=?1)+(SELECT COUNT(*) FROM settings WHERE key LIKE '%'||?1||'%') n`, trip);
  ok(left[0].n === 0, '資料庫裡真的沒有了', left);
  ok(await visible() && !(await api(p, '/api/characters/' + who + '/memories')).body.memories.some((m) => /撤回過/.test(m.content)), '沒勾忘掉：記得的事留著，以前撤回的不會冒出來');
  await mf.evaluate(() => { const b = document.querySelector('.xch-moved button'); b.scrollIntoView({ block: 'center' }); b.click(); }); await sleep(600);
  ok(/那條頻道已經刪除/.test(await sheetText(mf)), '去向那一行：說明那條頻道已經刪了', await sheetText(mf));
  await press(mf, 'close');
  await api(p, '/api/conversations/' + child.id + '/channel/delete', { body: { forget: true } });
  await api(p, '/api/conversations/' + br.body.id + '/channel/delete', { body: {} });
  await sleep(900);
  eq(await tabs(mf), [], '只剩主線：分頁列收起來');

  // 存檔、重新打開：頻道和裡面的話都還在（備份與雲端同步都是整份資料庫一起走）
  const keepId = (await api(p, '/api/conversations/' + main + '/channels', { body: { title: '留著的頻道', memory: 'read' } })).body.id;
  await api(p, '/api/conversations/' + main + '/move', { body: { ids: ['m_part2'], to: keepId } });
  await p.evaluate(() => __yuwenLocal.flush()); await sleep(800); await boot(p);
  const back = await settings(p, keepId);
  ok(back.branchOf === main && back.topic === true && back.quiet === true && (await msgs(p, keepId)).some((m) => m.id === 'm_part2'), '重新打開之後頻道、記憶方式和搬過去的訊息都在', back);
  ok((await api(p, '/api/conversations')).body.find((c) => c.type === 'direct' && c.members[0] === who).id === main, '清單裡主線永遠排在頻道前面（其他 App 都取第一條）');

  // 從備份還原：備份之後刪掉的頻道會回來
  const bk = await p.evaluate(async () => { await __yuwenLocal.backupNow(); const l = await __yuwenLocal.backups(); return (Array.isArray(l) ? l : l.items || [])[0]; });
  await api(p, '/api/conversations/' + keepId + '/channel/delete', { body: {} }); ok(!(await settings(p, keepId)).branchOf, '（準備）備份之後把頻道刪掉');
  const yes = (d) => d.accept().catch(() => {}); p.on('dialog', yes);
  await p.evaluate((id) => { __yuwenLocal.restoreBackup(id).catch((e) => { window.__rbErr = e.message; }); }, bk && bk.id).catch(() => {});
  await sleep(4000); await boot(p); p.off('dialog', yes);
  const rb = await settings(p, keepId);
  ok(rb.branchOf === main && rb.quiet === true && (await msgs(p, keepId)).some((m) => m.id === 'm_part2'), '從備份還原：頻道、記憶方式和裡面的話都回來', rb);

  // 額度不足：話留在原本的頻道，不會跑到主線，也不會假裝 TA 回了
  LLM.down = true; const mainBefore = (await msgs(p, main)).length;
  await api(p, '/api/conversations/' + keepId + '/messages', { body: { text: '額度用完的時候說的話' } }); await sleep(4000); LLM.down = false;
  const km = await msgs(p, keepId), said = km.findIndex((m) => m.content === '額度用完的時候說的話');
  ok(said >= 0 && !km.slice(said + 1).some((m) => m.sender === who && m.content) && (await msgs(p, main)).length === mainBefore, '額度不足：話留在這條頻道，主線沒有多出東西', km.slice(-3).map((m) => [m.sender, m.content]));

  // 剛在頻道裡說過話，自己換了一首歌：小卡放主線
  const swap = (await api(p, '/api/listen/swap', { body: { song: { title: '新的歌', artist: '某人' }, from: '舊的歌' } })).body;
  ok(swap.to === main && !(await msgs(p, keepId)).some((m) => /新的歌/.test(JSON.stringify(m))), '換歌小卡放在主線，不插進頻道', swap);

  // ---- 主線的記憶方式也管通話；從隔離的頻道分出去仍然隔離；從消息列表刪頻道 ----
  console.log('\n隔離的邊角');
  const ringUp = async (said) => {
    const c = (await api(p, '/api/calls', { body: { characterId: who } })).body.call; await api(p, '/api/calls/' + c.id + '/answer', { body: {} });
    LLM.calls.length = 0; await api(p, '/api/calls/' + c.id + '/say', { body: { text: said } }); await sleep(1500);
    const saw = LLM.calls.some((x) => /冬瓜茶拿鐵/.test(x.all)), n = LLM.calls.length; await api(p, '/api/calls/' + c.id + '/end', { body: {} }); await sleep(500);
    return { n, saw, kept: (await q(p, "SELECT COUNT(*) n FROM memories WHERE source='call' AND content LIKE ?", '%' + said + '%'))[0].n };
  };
  await p.evaluate(()=>localStorage.removeItem('warmth.local.call.memory'));
  let cr = await ringUp('你記得冬瓜茶嗎預設');
  ok(cr.n > 0 && cr.saw && cr.kept === 0, '未開啟通話自動記憶時，能讀取主線但不新增記憶', cr);
  await p.evaluate(()=>localStorage.setItem('warmth.local.call.memory','on'));
  cr = await ringUp('你記得冬瓜茶嗎甲');
  ok(cr.n > 0 && cr.saw && cr.kept === 1, '主線「會記住」：通話讀得到記憶，也會留下一條', cr);
  await put(p, main, { settings: { quiet: true, noRecall: false } }); cr = await ringUp('你記得冬瓜茶嗎乙');
  ok(cr.saw && cr.kept === 0, '主線「只看不記」：通話不留下記憶', cr);
  await put(p, main, { settings: { noRecall: true } }); cr = await ringUp('你記得冬瓜茶嗎丙');
  ok(cr.n > 0 && !cr.saw && cr.kept === 0, '主線「完全隔離」：通話不讀也不寫', cr);
  await put(p, main, { settings: { quiet: false, noRecall: false } });
  await p.evaluate(()=>localStorage.removeItem('warmth.local.call.memory'));
  const iso = (await api(p, '/api/conversations/' + main + '/channels', { body: { title: '悄悄話', memory: 'off' } })).body.id;
  await p.evaluate(([c]) => { const db = YWVecMemApp.db; db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('m_iso',?,'user','text','這裡的事不要說出去','{\"noMem\":1}',?)", c, Date.now()); }, [iso]);
  const ib = (await api(p, '/api/conversations/' + iso + '/branches', { body: { title: '悄悄話二', messageId: 'm_iso' } })).body.id, ibs = await settings(p, ib);
  ok(ibs.quiet === true && ibs.noRecall === true, '從完全隔離的頻道建立分支：仍然完全隔離', ibs);
  const mf2 = await page(p, 'Main.dc.html');
  await mf2.waitForFunction(id => window.WOS?.instance()?.__live?.keyOfConv?.[id], main);
  for (const [v, quiet, noRecall] of [['iso', true, true], ['on', true, false], ['off', false, false]]) {   // 聊天設定裡的「這條對話的記憶」
    await mf2.evaluate(id => WOS.instance().__openConv(id), main);
    // The menu module starts on first thread open. Wait for the actual
    // room and its controls, even if restoring a large history is slow.
    await mf2.waitForFunction(id => {
      const I = WOS.instance();
      return I.__viewingConv?.() === id && typeof I.__chatSettings === 'function';
    }, main);
    await mf2.evaluate(() => { const I = WOS.instance(); I.__chatSettings(I.state.who); });
    await mf2.waitForSelector('.xm-sheet.in [data-k="quiet"][data-v="' + v + '"]', { timeout: 8000 });
    await mf2.evaluate((v) => { const S = document.querySelector('.xm-sheet.in'); S.querySelector('[data-k="quiet"][data-v="' + v + '"]').click(); }, v); await sleep(200);
    if (v === 'iso') { await mf2.evaluate(() => document.querySelector('.xm-sheet.in [data-k="quiet"]').scrollIntoView({ block: 'center' })); await shot(p, 'chat-settings'); }
    await mf2.evaluate(() => document.querySelector('.xm-sheet.in [data-xm="save"]').click()); await sleep(900);
    const got = await settings(p, main);
    ok(got.quiet === quiet && got.noRecall === noRecall, '聊天設定改記憶方式存得進去：' + v, got);
  }
  await mf2.evaluate(() => { const I = WOS.instance(); I.setState({ view: 'inbox' }); }); await sleep(900);
  await mf2.evaluate((id) => { const I = WOS.instance(), k = I.__live.keyOfConv[id], row = [...document.querySelectorAll('[data-wx="open"][data-k]')].find((x) => x.dataset.k === k); row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 300 })); }, ib); await sleep(700);
  const face = await mf2.evaluate((id) => { const k = WOS.instance().__live.keyOfConv[id]; const a = document.querySelector('[data-wx="open"][data-k="' + k + '"] .av'); return a && [a.textContent, a.getAttribute('data-fwn')]; }, ib);
  eq(face, ['雪', '小雪'], '消息列表：頻道的頭像還是 TA 本人（字和頭像框都對得上）');
  await mf2.locator('.warmth-context [role="menuitem"]', { hasText: '刪除聊天' }).click(); await sleep(600);
  ok(/悄悄話二/.test(await mf2.innerText('.wxm-card')) && /頻道會一起收掉/.test(await mf2.innerText('.wxm-card')), '消息列表刪頻道：說清楚是整條收掉', await mf2.innerText('.wxm-card'));
  await shot(p, 'inbox-delete'); await mf2.click('.wxm-card [data-d="ok"]'); await sleep(1200);
  ok(!(await q(p, 'SELECT id FROM conversations WHERE id=?', ib)).length && (await q(p, 'SELECT id FROM conversations WHERE id=?', iso)).length === 1, '那條頻道真的不在了，不會留一個空分頁；別條還在');
  const people = await mf2.evaluate(async () => { document.querySelector('[data-wx-tab="contacts"]').click(); await new Promise((r) => setTimeout(r, 700)); return [...document.querySelectorAll('.wx-cgrp [data-wx="open"], .cs-cgrp [data-wx="open"]')].map((b) => b.querySelector('b').textContent); });
  ok(people.filter((n) => /小雪/.test(n)).length === 1, '通訊錄：同一位只有一格', people);
  await api(p, '/api/conversations/' + iso + '/channel/delete', { body: {} });

  // ---- 06 群組成員「被 @ 才說」 ----
  console.log('\n群組成員');
  const others = []; for (const n of ['阿青', '小墨']) others.push((await api(p, '/api/characters', { body: { name: n, data: { persona: '話不多', age: 24 } } })).body.character);
  const gid = (await api(p, '/api/conversations', { body: { title: '測試群', members: [who, ...others.map((x) => x.id)] } })).body.id;
  ok(!!gid, '（準備）有一個群組', others);
  ok((await put(p, gid, { settings: { quietMembers: [who, who, 'c_nobody'] } })).status === 200 && JSON.stringify((await settings(p, gid)).quietMembers) === JSON.stringify([who]), '只收真的在群裡的成員', (await settings(p, gid)).quietMembers);
  await put(p, gid, { settings: { quietMembers: [], speakMode: 'natural' } });
  await p.evaluate((g) => WarmthOS.nav('Group.html', {}), gid);
  let gf = null; for (let i = 0; i < 60 && !gf; i++) { gf = p.frames().find((f) => /\/os\/Group/.test(f.url())); await sleep(150); }
  ok(!!gf, '群聊打得開');
  if (gf) {
    await sleep(1500);
    await gf.evaluate((id) => GR.openGroup(id), gid); await sleep(1500);
    await gf.evaluate((id) => GR.memberSheet(id), who); await sleep(700);
    ok(await gf.evaluate(() => [...document.querySelectorAll('[data-sx="voice"]')].map((b) => b.textContent + (b.offsetHeight >= 40 ? '' : '太矮')).join('|')) === '正常|被 @ 才說|禁言', '成員設定：發言有三段');
    await gf.click('[data-sx="voice"][data-v="call"]'); await sleep(250); await shot(p, 'group-voice');
    await gf.click('[data-sx="save"]'); await sleep(800);
    ok(JSON.stringify((await settings(p, gid)).quietMembers) === JSON.stringify([who]), '存好了', await settings(p, gid));
    await put(p, gid, { settings: { quietMembers: [who, ...others.map((x) => x.id)] } });
    await gf.evaluate((ids) => { GR.S.conv.settings.quietMembers = ids; }, [who, ...others.map((x) => x.id)]);
    await gf.fill('#gdraft', '有人在嗎'); await gf.evaluate(() => { const b = document.querySelector('[data-g="send"]'); b.click(); }); await sleep(700);
    ok(/@ 一位試試/.test(await gf.evaluate(() => document.querySelector('#gtoast').textContent)), '全部都安靜又沒 @ 人：說一聲');
    await shot(p, 'group-quiet'); await sleep(2500);
    ok(!(await msgs(p, gid)).some((m) => m.sender !== 'user' && m.sender !== 'system'), '真的沒有人接話');
  }
  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

/** 短暫提示和分頁列的距離（負的就是蓋住了） */
const tipGap = (mf) => mf.evaluate(() => { WOS.instance().flash('試一下'); return new Promise((r) => setTimeout(() => { const t = [...document.querySelectorAll('.gls')].find((x) => x.textContent.trim() === '試一下'), a = t.getBoundingClientRect(), b = document.querySelector('.xch-bar').getBoundingClientRect(); r(Math.round(a.top - b.bottom)); }, 900)); });

/** 只拍圖：六種差異最大的排版日夜各一，加上 320 寬與 iPad */
async function looks() {
  const only = (process.env.LOOK_IDS || '').split(',').filter(Boolean);
  for (const [w, h, ids] of only.length ? [[390, 844, only]] : [[390, 844, ['warmth', 'mono', 'curtain', 'chapel', 'pocket', 'soda']], [320, 640, ['warmth', 'curtain', 'pocket']], [1024, 1366, ['warmth', 'chapel']]]) {
    const { ctx, p, errs, mf, main } = await setup(w, h);
    await say(mf, '週末想去看海', '好啊，記得帶外套。');
    const mk = async (title, memory) => (await api(p, '/api/conversations/' + main + '/channels', { body: { title, memory } })).body.id;
    const trip = await mk('旅行計畫', 'on'); await mk('工作吐槽', 'read'); await mk('秘密', 'off');
    const first = (await msgs(p, main)).find((m) => m.content === '週末想去看海');
    await api(p, '/api/conversations/' + main + '/move', { body: { ids: [first.id], to: trip } });
    await mf.evaluate(() => WOS.instance().__live.reload()); await sleep(900);
    for (const id of ids) for (const night of [false, true]) {
      await p.evaluate(([id, n]) => { localStorage.setItem('warmth.chat.look.style', id); const f = [...document.querySelectorAll('iframe')].map((x) => x.contentWindow); f.forEach((w) => { try { w.document.documentElement.classList.toggle('wk-night', n); w.dispatchEvent(new StorageEvent('storage', { key: 'warmth.chat.look.style', newValue: id })); } catch (e) { /* 別的來源 */ } }); }, [id, night]);
      await mf.evaluate(([id, n]) => { window.WCS.set(id); document.documentElement.classList.toggle('wk-night', n); }, [id, night]);
      await sleep(1300);
      eq(await mf.evaluate(() => document.documentElement.getAttribute('data-chat-style')), id, '（準備）換成 ' + id);
      okFit(await fit(mf), id + (night ? ' 夜' : ' 日') + ' ' + w + '：分頁列放得下');
      if (!night) { const g = await tipGap(mf); ok(g >= -7, id + ' ' + w + '：提示不蓋住分頁', g); await sleep(3200); }
      await shot(p, id + '-' + w + (night ? '-night' : '-day'));
    }
    // 大正通信帖是角色專屬的版面（看角色 id），這裡只借它的外觀來量分頁列
    if (w === 390) for (const night of [false, true]) {
      await mf.evaluate((n) => { window.WCS.set('warmth'); const I = WOS.instance(), k = I.state.who, L = I.__live; L.charOf[k] = { ...L.charOf[k], id: 'official_tanjiro' }; document.documentElement.classList.toggle('wk-night', n); I.setState({}); }, night);
      await sleep(1500);
      ok(await mf.evaluate(() => !!document.querySelector('.cr-room.ts-on')), '（準備）換成大正通信帖');
      okFit(await fit(mf), '大正通信帖' + (night ? ' 夜' : ' 日') + '：分頁列放得下');
      if (!night) { const g = await tipGap(mf); ok(g >= -7, '大正通信帖：提示不蓋住分頁', g); await sleep(3200); }
      await shot(p, 'taisho' + (night ? '-night' : '-day'));
    }
    eq(errs, [], '沒有程式錯誤'); await ctx.close();
  }
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch();
try { await (process.env.CHAT_LOOKS ? looks() : run()); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
