#!/usr/bin/env node
/* 新手教學（yw-tutorial.js）· 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/tutorial-test/tutorial.e2e.mjs（TUT_SHOTS=資料夾 可以指定截圖位置）
   做的事：教學內容載入（16 章進階練習、聊天入門 8 項、每一步的欄位）→ 開始「聊天入門」：建立沙盒練習角色、打開練習聊天室、
   聚光燈亮在對的地方、真的做完才往下（傳訊息、引用、重新生成、收藏、朗讀、聊天設定；編輯、表情包用跳過）、點錯只提醒不重來、
   沙盒回覆照劇本且完全沒叫模型、章節完成與徽章、中斷後接著做、跳過全部後照常使用、使用指南與幫助頁（清單、搜尋、小幫手、開關）。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.TUT_SHOTS ? resolve(process.env.TUT_SHOTS) : mkdtempSync(join(tmpdir(), 'tutorial-'));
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
const MOCK_HOST = 'llm.tutorial.invalid';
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
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const wantsJson = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    const all = JSON.stringify(msgs);
    LLM.calls.push({ sys, all, json: wantsJson, stream: !!body.stream });
    const text = wantsJson ? '{}' : '嗯，我在。';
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
  await ctx.route('**/*', route => new URL(route.request().url()).origin === BASE ? route.continue() : route.abort());
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  // 不自動跳出「先建立角色」、不看開場（這裡自己打開角色創建）
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.guide.offer.v1': '1', 'warmth.beta.welcome.v1': '1',   // 歡迎卡：已經看過（這裡直接測教學）
     yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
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
const home = async (p) => { await p.evaluate(() => WarmthOS.home && WarmthOS.home()); await sleep(900); };
/** 按返回，直到最上面是某一頁（聲音頁自己有兩層，要按兩次） */
async function backTo(p, pg) {
  for (let i = 0; i < 4; i++) {
    const top = await p.evaluate(() => { const w = document.querySelector('.wos-win.top'); return w ? w.getAttribute('data-page') : ''; });
    if (top === pg) return;
    await p.evaluate(() => WarmthOS.back()); await sleep(1100);
  }
  throw new Error('回不到 ' + pg);
}
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(350); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const chars = async (p) => (await api(p, '/api/characters')).body;
const byName = async (p, n) => (await chars(p)).find((c) => c.name === n) || null;
const text = (fr, sel) => fr.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const toastOf = (fr) => text(fr, '#toast');
const hubReady = (fr) => fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
/** 版面：不能左右溢出；看得到的按鈕都至少 44px 高（量的是頁面自己的座標，不受外殼縮放影響） */
const layout = (fr, sel) => fr.evaluate((sel) => {
  const root = document.querySelector('[data-wos-root]') || document.body, rw = root.clientWidth, bad = [], small = [];
  root.querySelectorAll('#main *, #foot *, #bar *, #sheet *').forEach((el) => { if (!el.offsetParent) return; const r = el.getBoundingClientRect(), rr = root.getBoundingClientRect(); const k = rr.width / rw || 1; if ((r.right - rr.left) / k > rw + 1 || (r.left - rr.left) / k < -1) { if (!el.closest('.cr-nav')) bad.push(el.className || el.tagName); } });
  document.querySelectorAll(sel).forEach((el) => { if (!el.offsetParent) return; if (el.offsetHeight < 44 || el.offsetWidth < 44) small.push((el.innerText || el.getAttribute('aria-label') || el.className).slice(0, 12) + ' ' + el.offsetWidth + 'x' + el.offsetHeight); });
  return { over: bad.slice(0, 5), small: small.slice(0, 8), w: rw };
}, sel);
const MINE = '.ce-row[data-act], .cr-btn.ce-b, .ce-pill';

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
async function openSection(fr, k) { await fr.click('.ce-row[data-act="csec"][data-v="' + k + '"]'); await fr.waitForSelector('.cr-nav', { timeout: 8000 }); await sleep(250); }
async function saveForm(fr) { await fr.click('#foot [data-act="esave"]'); await fr.waitForSelector('.ce-ok', { timeout: 15000 }); await sleep(300); }
async function chatHeaderName(p) { const mf = frameOf(p, 'Main.dc.html'); return mf ? mf.evaluate(() => { const b = [...document.querySelectorAll('button[aria-label^="查看 "]')].find((x) => x.offsetParent); return b ? b.getAttribute('aria-label') : ''; }) : ''; }


/* ================= 新手教學 ================= */
const MAIN = (p) => frameOf(p, 'Main.dc.html');
const thread = (mf) => mf.evaluate(() => { const i = window.WOS && WOS.instance(); if (!i || !i.state) return []; return (i.state.threads[i.state.who] || []).map((m) => ({ id: m.id, sid: m.sid, from: m.from, text: m.text || (m.voice && m.voice.tx) || '' })); });
async function waitThread(mf, fn, label, ms) { for (let i = 0; i < (ms || 80); i++) { const t = await thread(mf); if (fn(t)) return t; await sleep(250); } ok(false, label + '（等太久）'); const t9 = await thread(mf); console.log('  最後幾則：', JSON.stringify(t9.slice(-5).map((m) => [m.from, String(m.text || '').slice(0, 40)]))); return t9; }
const T = (p, fn, arg) => p.evaluate(([fn, arg]) => { const T = window.YWTutorial; return (new Function('T', 'arg', 'return (' + fn + ')(T, arg)'))(T, arg); }, [fn.toString(), arg === undefined ? null : arg]);
const running = (p) => p.evaluate(() => window.YWTutorial.running);
async function waitStep(p, id, label) { for (let i = 0; i < 60; i++) { const r = await running(p); if (r && r.step === id) return true; await sleep(250); } ok(false, label + '（等太久）', await running(p)); return false; }
const tipText = (p) => p.evaluate(() => { const t = document.querySelector('.ywt-layer.on .ywt-tip'); return t ? t.innerText : ''; });
/** 聚光燈的洞（外殼座標）和目標元素（外殼座標）差多少 */
const holeVs = (p, sel) => p.evaluate((sel) => {
  const h = document.querySelector('.ywt-hole'), f = document.querySelector('.wos-win.top iframe'); if (!h || !f) return null;
  const d = f.contentDocument, all = [...d.querySelectorAll(sel.replace(/@last$/, ''))].filter((e) => e.getBoundingClientRect().width > 1), e = /@last$/.test(sel) ? all[all.length - 1] : all[0];
  if (!e) return { miss: true };
  const r = e.getBoundingClientRect(), fr = f.getBoundingClientRect(), hr = h.getBoundingClientRect();
  return { dx: Math.abs(hr.left + 8 - (fr.left + r.left)), dy: Math.abs(hr.top + 8 - (fr.top + r.top)), dw: Math.abs(hr.width - 16 - r.width) };
}, sel);
async function holeOn(p, sel, label) { let v = null; for (let i = 0; i < 20; i++) { v = await holeVs(p, sel); if (v && !v.miss && v.dx < 6 && v.dy < 6 && v.dw < 6) break; await sleep(200); } ok(v && !v.miss && v.dx < 6 && v.dy < 6 && v.dw < 6, label, v); }
async function longPress(mf, sel) {
  for (let i = 0; i < 20; i++) {
    const done = await mf.evaluate((sel) => { const all = [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width > 1); const e = all[all.length - 1]; if (!e) return false; const r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 })); return true; }, sel);
    if (done) break; await sleep(250);
  }
  await mf.waitForSelector('.xm-sheet.in .xm-acts', { timeout: 5000 }); await sleep(300);
}
const sandboxCalls = () => LLM.calls.filter((c) => /小溫/.test(c.sys + c.all)).length;

async function run() {
  console.log('\n新手教學：內容、沙盒練習聊天室、聚光燈、聊天入門八項、跳過、中斷接續、使用指南與幫助');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'tut-dummy', model: 'tut-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型（用來證明沙盒沒有叫它）', prov.status);

  // ---- 01 內容 ----
  await p.waitForFunction(() => window.YWTutorial && window.YWTutorial.content && window.YWTutorial.content.chapters && window.YWTutorial.content.chapters.length, null, { timeout: 20000 });
  const info = await T(p, (T) => { const c = T.content; const ch4 = c.chapters.find((x) => x.id === 'ch04'); const keys = ['tutorial_id', 'step_id', 'trigger', 'completion_event', 'skippable']; return { n: c.chapters.length, titles: c.chapters.map((x) => x.title), ch4: ch4.steps.map((s) => s.title), schema: c.chapters.every((ch) => ch.steps.every((s) => keys.every((k) => k in s))) }; });
  eq(info.n, 16, '保留 16 章進階練習');
  eq(await T(p, T=>T.content.chapters.map(c=>c.id)), ['ch01','ch02','ch03','ch04','ch05','ch06','ch07','ch08','ch09','ch10','ch11','ch12','ch13','ch15','ch16','ch17'], '既有章節代碼保持不變');
  eq(info.ch4, ['發送第一則訊息', '引用對方訊息', '重新生成回覆', '編輯自己的訊息', '發送表情包', '收藏重要訊息', '使用語音朗讀', '調整聊天設定'], '聊天入門照規格的 8 項');
  ok(info.schema, '每一步都有 tutorial_id、step_id、trigger、completion_event、skippable');

  // ---- 02 開始聊天入門：沙盒角色、練習聊天室、聚光燈 ----
  await T(p, (T) => T.start('ch04', { restart: true }));
  const mf = await waitFrame(p, 'Main.dc.html');
  await waitStep(p, 'ch04.send', '跑到第 1 步');
  const sb = await T(p, (T) => T.state().sandbox);
  ok(sb && sb.char && sb.conv, '建立了沙盒練習角色', sb);
  const ch = (await api(p, '/api/characters/' + sb.char)).body;
  ok(ch && ch.name === '小溫' && ch.data && ch.data.sandbox === true, '練習角色是「小溫」，標記為沙盒', ch && { name: ch.name, sandbox: ch.data && ch.data.sandbox });
  let t = await waitThread(mf, (t) => t.some((m) => /練習用的聊天室/.test(m.text)), '練習聊天室打開、看到小溫的開場白');
  await sleep(600);
  ok(/STEP 01\/08/.test(await tipText(p)), '提示卡顯示 STEP 01/08', await tipText(p));
  await holeOn(p, '#draft', '聚光燈亮在輸入框上');
  ok(await p.evaluate(() => {
    const filter = getComputedStyle(document.querySelector('.ywt-tip')).backdropFilter;
    return document.documentElement.hasAttribute('data-fluid-clear') ?
      WarmthFluid.policy.glass === false && filter === 'none' : /blur/.test(filter);
  }), '提示卡遵守流暢度設定：一般模式毛玻璃、低資源模式停用模糊');
  await shot(p, 'step1-send');

  // ---- 03 點錯地方：提醒、不重來 ----
  await mf.evaluate(() => { const e = document.querySelector('.cr-top') || document.body; const r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + 30, clientY: r.top + 10 })); });
  await sleep(150);
  ok(await p.evaluate(() => document.querySelector('.ywt-tip').classList.contains('nudge') && !document.querySelector('.ywt-wrong').hidden), '點錯地方：提示卡晃一下並說明，不擋操作');
  eq((await running(p)).step, 'ch04.send', '點錯之後還在同一步（沒有重來）');

  // ---- 04 真的傳訊息 → 下一步；沙盒照劇本回覆、沒有叫模型 ----
  const before = LLM.calls.length;
  await mf.fill('#draft', '你好，小溫'); await mf.press('#draft', 'Enter');
  await waitStep(p, 'ch04.quote', '傳完訊息進到第 2 步');
  t = await waitThread(mf, (t) => t.some((m) => /試試引用/.test(m.text)), '小溫照劇本回覆（教下一個操作）');
  ok(t.some((m) => m.from === 'npc' && /試試引用/.test(m.text)), '沙盒回覆是教學劇本的台詞');
  eq(sandboxCalls(), 0, '沙盒聊天完全沒有送到模型（不叫 AI、不扣虹幣）');
  ok(/STEP 02\/08/.test(await tipText(p)), '提示卡換成 STEP 02/08');
  await holeOn(p, '.cr-their .xp-bub@last', '聚光燈移到小溫最新的那則');
  await shot(p, 'step2-quote');

  // ---- 05 引用：長按 → 聚光燈移到「引用」→ 送出 ----
  await longPress(mf, '.cr-their .xp-bub');
  await holeOn(p, '.xm-sheet .xm-act[data-xm="quote"]', '長按後：聚光燈移到選單裡的「引用」');
  await shot(p, 'step2-menu');
  await mf.click('.xm-sheet .xm-act[data-xm="quote"]'); await sleep(400);
  await holeOn(p, '#draft', '按了引用：聚光燈回到輸入框');
  await mf.fill('#draft', '我引用了你這句'); await mf.press('#draft', 'Enter');
  await waitStep(p, 'ch04.regen', '引用送出後進到第 3 步');

  // ---- 06 重新生成 ----
  await waitThread(mf, (t) => t.some((m) => /重新生成/.test(m.text)), '小溫回覆了引用');
  await sleep(500);
  await longPress(mf, '.cr-their .xp-bub');
  await mf.click('.xm-sheet .xm-act[data-xm="redo"]');
  await waitStep(p, 'ch04.edit', '重新生成後進到第 4 步');

  // ---- 07 編輯、表情包：跳過 ----
  await sleep(400);
  await p.click('.ywt-tip [data-t="skip"]');
  await waitStep(p, 'ch04.sticker', '跳過編輯 → 第 5 步');
  await sleep(300);
  await holeOn(p, '.stkbtn:not(.emobtn)', '聚光燈亮在表情包按鈕');
  await p.click('.ywt-tip [data-t="skip"]');
  await waitStep(p, 'ch04.fav', '跳過表情包 → 第 6 步');

  // ---- 08 收藏、朗讀 ----
  await sleep(400);
  await longPress(mf, '.cr-their .xp-bub');
  await mf.click('.xm-sheet .xm-act[data-xm="fav"]');
  await waitStep(p, 'ch04.speak', '收藏後進到第 7 步');
  await sleep(400);
  await longPress(mf, '.cr-their .xp-bub');
  await mf.click('.xm-sheet .xm-act[data-xm="speak"]');
  await waitStep(p, 'ch04.settings', '朗讀後進到第 8 步');

  // ---- 09 聊天設定：先點頭像，再按聊天設定 ----
  await sleep(400);
  await holeOn(p, 'button[aria-label$="的資料卡"]', '聚光燈亮在頭像（打開資料卡）');
  await mf.click('button[aria-label$="的資料卡"]'); await sleep(700);
  await holeOn(p, 'button[aria-label^="聊天設定："]', '資料卡打開後：聚光燈移到「聊天設定」');
  await shot(p, 'step8-settings');
  await mf.click('button[aria-label^="聊天設定："]'); await sleep(1500);
  const done = await T(p, (T) => ({ run: T.running, ch: T.state().chapters.ch04, pr: T.progress('ch04'), rw: T.state().rewards['badge:tut-chat-basics'] }));
  ok(!done.run && done.ch && done.ch.s === 'done', '第 4 章完成', done);
  eq([done.pr.real, done.pr.done, done.pr.total], [6, 8, 8], '做了 6 項、跳過 2 項，進度 100%');
  ok(done.rw && done.rw.ok, '拿到徽章「聊天入門」（只發一次）', done.rw);
  ok(/這一章完成了/.test(await tipText(p)), '顯示完成卡');
  await shot(p, 'chapter-done');
  await p.click('.ywt-tip [data-t2="close"]'); await sleep(300);
  eq(sandboxCalls(), 0, '整章做完：沙盒從頭到尾沒有叫模型');
  await mf.click('.xm-sheet .xm-btn[data-xm="close"]').catch(() => {}); await sleep(300);

  // ---- 10 虹幣那一步：沒連官方後端時不會壞、不會記成領到 ----
  await T(p, (T) => T.start('ch01', { at: 3 }));
  await sleep(800);
  ok(/4,400/.test(await tipText(p)) && /3,500/.test(await tipText(p)) && /900/.test(await tipText(p)), '認識虹幣：顯示 4,400＝3,500＋900', await tipText(p));
  await shot(p, 'coins');
  ok(/QQ|微信/.test(await tipText(p)) && /0\/5/.test(await tipText(p)), '新人見面禮：顯示「轉發到 QQ／微信 0/5」', await tipText(p));
  await p.click('.ywt-tip [data-t="claim"]'); await sleep(600);
  const cmsg = () => p.evaluate(() => document.querySelector('.ywt-cmsg').textContent);
  ok(/還要轉發 5 次/.test(await cmsg()), '還沒轉發：見面禮不能領，告訴玩家還要轉發幾次', await cmsg());
  let cr = await T(p, (T) => T.state().rewards);
  ok(!cr.welcome && !cr['checkin:first'], '沒有官方後端：不會記成領到', cr);

  // ---- 10b 轉發偵測：系統分享成功才算、取消不算、5 秒內重複只算一次；QQ／微信要切走 ≥3 秒再回來 ----
  await p.evaluate(() => { window.__shareMode = 'ok'; navigator.share = () => window.__shareMode === 'ok' ? Promise.resolve() : Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })); window.open = () => null; });
  await T(p, (T) => T.start('ch01', { at: 3 })); await sleep(500);
  eq(await p.$$eval('.ywt-tip [data-t="share"]', (a) => a.length), 1, '只有一顆「轉發」按鈕');
  ok(await p.evaluate(() => { const w = document.querySelector('.ywt-coins .wb-svg'); return !!w && w.getAttribute('aria-label') === '新人紀念徽章'; }), '見面禮那一列畫出新人紀念徽章');
  await p.click('.ywt-tip [data-t="share"]'); await sleep(300);
  eq(await p.evaluate(() => YWShare.count()), 1, '系統分享成功：算一次');
  await p.click('.ywt-tip [data-t="share"]'); await sleep(300);
  eq(await p.evaluate(() => YWShare.count()), 1, '5 秒內又按一次：不重複算');
  ok(/1<\/b>\/5|1\/5/.test(await p.evaluate(() => document.querySelector('.ywt-share p').textContent.replace(/\s/g, ''))), '卡片上的進度變成 1/5', await p.evaluate(() => document.querySelector('.ywt-share p').textContent));
  await p.evaluate(() => { window.__shareMode = 'cancel'; YWShare.list().forEach(() => 0); const a = YWShare.list(); a[0].at -= 10000; localStorage.setItem('warmth.welcome.shares', JSON.stringify(a)); });
  await p.click('.ywt-tip [data-t="share"]'); await sleep(300);
  eq(await p.evaluate(() => YWShare.count()), 1, '分享面板按取消：不算');
  // 沒有系統分享面板（電腦、微信內建瀏覽器）：同一顆鈕改成複製連結，切走（頁面藏起來）3.2 秒再回來才算；切走一下下不算
  await p.evaluate(() => { delete navigator.share; navigator.share = undefined; });
  const vis = (v) => p.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await p.click('.ywt-tip [data-t="share"]'); await sleep(200);
  ok(/已複製/.test(await p.evaluate(() => document.querySelector('[data-sh="msg"]').textContent)), '沒有分享面板：告訴玩家連結已複製，去 QQ／微信貼');
  await vis('hidden'); await sleep(500); await vis('visible'); await sleep(200);
  eq(await p.evaluate(() => YWShare.count()), 1, '複製連結後 0.5 秒就回來：不算');
  await vis('hidden'); await sleep(3200); await vis('visible'); await sleep(300);
  eq(await p.evaluate(() => YWShare.count()), 2, '複製連結、切到別的 App 3 秒以上再回來：算一次');
  const okMsg = await p.evaluate(() => document.querySelector('[data-sh="msg"]').textContent);
  ok(/還差 3 次/.test(okMsg), '告訴玩家還差幾次', okMsg);
  // 補滿 5 次：「領取」改成去問後端（這裡沒後端，所以說要登入）
  await p.evaluate(() => { const t = Date.now() - 60000; localStorage.setItem('warmth.welcome.shares', JSON.stringify([0, 1, 2, 3, 4].map((i) => ({ at: t + i * 6000, via: i % 2 ? 'qq' : 'wechat' })))); window.dispatchEvent(new CustomEvent('ywshare')); });
  await sleep(200);
  ok(/5\/5/.test(await p.evaluate(() => document.querySelector('.ywt-share p').textContent.replace(/\s/g, ''))), '轉發 5 次：進度 5/5');
  eq(await p.$$eval('.ywt-beads i.on', (a) => a.length), 5, '進度珠全亮');
  ok(await p.evaluate(() => document.querySelector('.ywt-share').classList.contains('ready')), '轉發夠了：轉發鈕退成玻璃，領取鈕亮起來');
  await shot(p, 'coins-shared');
  await p.click('.ywt-tip [data-t="claim"]'); await sleep(600);
  ok(/登入|後端/.test(await cmsg()) && !/轉發/.test(await cmsg()), '轉發夠了：不再擋，改成要登入／連上後端才能領', await cmsg());
  cr = await T(p, (T) => T.state().rewards);
  ok(!cr.welcome, '沒有後端：還是不會記成領到', cr);
  await vis('visible');

  // ---- 11 中斷後接著做：重新整理之後出現「繼續教學」 ----
  await T(p, (T) => T.pause());
  const cur = await T(p, (T) => T.state().cur);
  ok(cur && cur.ch === 'ch01' && cur.i === 3, '暫停：記下跑到哪一步', cur);
  await boot(p);
  await p.waitForSelector('.ywt-pill.on', { timeout: 15000 }).catch(() => {});
  ok(await p.$('.ywt-pill.on'), '重新整理後：上方出現「繼續教學」膠囊');
  await shot(p, 'resume-pill');
  await p.click('.ywt-pill [data-p="go"]');
  await waitStep(p, 'ch01.coins', '點了繼續：回到同一步');

  // ---- 12 跳過全部：不擋任何功能 ----
  await T(p, (T) => T.skipAll());
  ok(await p.evaluate(() => !document.querySelector('.ywt-layer.on')), '跳過全部：教學畫面收起來');
  const realR = await api(p, '/api/characters', { body: { name: '阿樹', data: { persona: '普通的朋友', opening: '嗨', age: 24 } } }), real = realR.body;
  ok(realR.status === 200 && real.conversationId, '（準備）建一位一般角色', realR);
  const n0 = LLM.calls.length;
  await api(p, '/api/conversations/' + real.conversationId + '/messages', { body: { text: '在嗎' } });
  for (let i = 0; i < 120 && !LLM.calls.slice(n0).some((c) => /阿樹/.test(c.sys + c.all)); i++) await sleep(250);
  ok(LLM.calls.slice(n0).some((c) => /阿樹/.test(c.sys + c.all)), '跳過教學後：一般角色照常聊天（有叫模型）', { real: !!real, calls: LLM.calls.length - n0, msgs: ((await api(p, '/api/conversations/' + real.conversationId + '/messages?limit=10')).body || []).map((m) => m.sender + ':' + m.content).slice(-4) });

  // ---- 13 使用指南與幫助 ----
  const hf = await page(p, 'Help.html');
  await hf.waitForSelector('.hp-check', { timeout: 10000 });
  const items = await hf.$$eval('.hp-check button', (a) => a.map((b) => b.className));
  eq(items.length, 8, '幫助頁：聊天入門清單 8 項');
  eq(items.filter((c) => c === 'ok').length, 6, '清單：做過的 6 項打勾');
  ok(/100%/.test(await hf.evaluate(() => document.querySelector('.hp-pct').textContent)), '清單進度 100%');
  eq(await hf.$$eval('.hp-chs > li', (a) => a.length), info.n, '幫助頁：列出所有進階練習');
  await shot(p, 'help-top');
  const beforeReview = await T(p, T => T.progress());
  await hf.click('#hp-review-toggle');
  await hf.check('#hp-groups input[value="messages"]');
  eq(await hf.locator('#hp-progress').evaluate(el => [el.value,el.max]), [1,37], '手動驗收有獨立進度');
  await shot(p, 'help-review');
  await hf.click('[data-h="back"]');
  ok(await hf.locator('#hpview').isVisible(), '返回教學並保留說明頁');
  eq(await T(p, T => T.progress()), beforeReview, '驗收勾選不計入新手教學');
  await hf.fill('#hpq', '教學會花虹幣嗎'); await hf.click('.hp-search button'); await sleep(300);
  ok(/不會/.test(await hf.evaluate(() => (document.querySelector('.hp-ans') || {}).textContent || '')), '小幫手：回答「教學會花虹幣嗎」');
  await hf.fill('#hpq', '引用'); await sleep(300);
  ok(await hf.$$eval('.hp-hits li', (a) => a.length) >= 2, '功能搜尋：找得到「引用」');
  await hf.evaluate(() => document.querySelector('.hp-rw, .hp-chs').scrollIntoView({ block: 'center' }));
  await shot(p, 'help-search');
  await hf.click('.hp-sw[data-h="hints"]'); await sleep(200);
  ok(await T(p, (T) => T.state().hints === false), '小提示可以關');
  ok(await hf.evaluate(() => /伺服器發放並防止重複/.test(document.body.innerText)), '獎勵紀錄說明伺服器防重複');
  ok(await hf.evaluate(() => /聊天入門/.test(document.querySelector('.hp-rw').innerText)), '獎勵紀錄列出拿過的徽章');
  const lay = await hf.evaluate(() => { const root = document.getElementById('hproot'), rw = root.clientWidth, bad = []; root.querySelectorAll('*').forEach((el) => { const r = el.getBoundingClientRect(), rr = root.getBoundingClientRect(), k = rr.width / rw || 1; if (el.offsetParent && ((r.right - rr.left) / k > rw + 1)) bad.push(el.className || el.tagName); }); const small = [...root.querySelectorAll('button:not([role="switch"])')].filter((b) => b.offsetParent && (b.offsetHeight < 36)).map((b) => (b.innerText || b.getAttribute('aria-label') || '').slice(0, 10) + ' ' + b.offsetHeight); return { bad: bad.slice(0, 5), small: small.slice(0, 5) }; });
  eq(lay.bad, [], '幫助頁沒有左右溢出');
  eq(lay.small, [], '幫助頁的按鈕夠大');
  // 從幫助頁重看一章
  await hf.click('.hp-chs [data-ch="ch06"]');
  await waitStep(p, 'ch06.mark', '幫助頁點第 6 章：開始重看');
  await T(p, (T) => T.stop());

  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try { await run(); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
