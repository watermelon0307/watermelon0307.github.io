#!/usr/bin/env node
/* 長篇回覆 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/char-test/long-mode.e2e.mjs
   2026-12-19：使用者「聊天長度」選了長篇模式、回覆風格還是閒聊，TA 看起來不回。
     1. 聊天設定點「長篇」（700–1000 字）→ 存檔 → 連傳兩句，長篇回覆都出現、都存進紀錄
     2. 走餘溫官方那條路、聊天長度＝長篇模式、回覆風格＝閒聊：聊天設定標出兩者矛盾，有「回覆風格改成長篇」
     3. 同樣的設定，模型慢慢寫一大段沒換行的字：寫到句尾就先出第一個氣泡（不用等整段寫完），寫完全部的字都在
   假的模型只在測試瀏覽器裡（不連外、不用真的金鑰）。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAR_SHOTS ? resolve(process.env.CHAR_SHOTS) : mkdtempSync(join(tmpdir(), 'char-settings-'));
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
const MOCK_HOST = 'llm.chartest.invalid';
const LLM = { calls: [] };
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
    LLM.calls.push({ sys, json: wantsJson, stream: !!body.stream });
    const text = wantsJson ? '{}' : (LLM.reply ? LLM.reply(body, sys) : '嗯，我在。');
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
async function open(w, h, extra) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  // 不自動跳出「先建立角色」、不看開場（這裡自己打開角色創建）
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }), ...(extra || {}) };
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

const LONG = '（她把杯子放下，窗外的雨聲一陣一陣。）'.repeat(3) + '「' + '今天其實有點累，可是看到你就好多了。'.repeat(20) + '」' + '（她笑了一下，把外套披到你肩上。）'.repeat(4);
const SLOW = Array.from({ length: 40 }, (_, i) => '第' + (i + 1) + '次她把杯子放下，窗外的雨聲一陣一陣' + '像在數著什麼'.slice(0, 2 + i % 5) + '。').join('');
/** 聊天設定面板（可能在 shadow DOM 裡）：找元素 */
const inSheet = (mf, sel, act) => mf.evaluate(([sel, act]) => {
  const q = (r) => { const e = r.querySelector('.xm-sheet.in ' + sel); if (e) return e; for (const x of r.querySelectorAll('*')) if (x.shadowRoot) { const v = q(x.shadowRoot); if (v) return v; } return null; };
  const b = q(document); if (!b) return null;
  if (act === 'click') { b.click(); return true; }
  return b.innerText;
}, [sel, act || '']);
async function sheetWait(mf, sel) { for (let i = 0; i < 50; i++) { const t = await inSheet(mf, sel); if (t !== null) return t; await sleep(200); } return null; }
const replyOf = (mf, q) => mf.evaluate((q) => {
  const { threads, who } = WOS.instance().state, list = threads[who] || [];
  const i = list.findIndex((m) => m.from === 'me' && m.text === q);
  if (i < 0) return [];
  return list.slice(i + 1).filter((m) => m.from === 'npc' && (m.text || (m.voice && m.voice.tx))).map((m) => m.text || m.voice.tx);
}, q);
async function chatWith(p, name) {
  const fr = await quickCreate(p, name, '在花店打工的大學生，說話溫柔。', '你來啦。');
  const me = await byName(p, name);
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chatset"]'); const mf = await waitFrame(p, 'Main.dc.html');
  ok((await sheetWait(mf, '[data-xm="save"]')) !== null, name + '：打開聊天設定');
  return { me, mf };
}
const convOf = async (p, id) => { const r = (await api(p, '/api/conversations')).body; return (Array.isArray(r) ? r : r.conversations || []).find((x) => x.type === 'direct' && x.members && x.members[0] === id); };

async function longStyle() {
  console.log('\n回覆風格＝長篇（自己的模型）');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'char-test-dummy', model: 'char-test', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  LLM.reply = (body, sys) => /長篇沉浸式描寫/.test(sys) ? LONG : '嗯，我在。';
  const { me, mf } = await chatWith(p, '小晴');
  ok(await inSheet(mf, '[data-xm="set"][data-k="mode"][data-v="long"]', 'click'), '點「長篇」');
  await sleep(300);
  ok(await inSheet(mf, '[data-xm="save"]', 'click'), '按儲存'); await sleep(1500);
  eq(((await convOf(p, me.id)) || {}).settings?.mode, 'long', '對話設定存成長篇');
  for (const q of ['今天過得怎麼樣？', '那你晚上想吃什麼？']) {
    LLM.calls.length = 0;
    await mf.fill('#draft', q); await mf.press('#draft', 'Enter');
    let r = [];
    for (let i = 0; i < 120 && !r.some((x) => x.length > 400); i++) { await sleep(250); r = await replyOf(mf, q); }
    ok(LLM.calls.some((c) => c.stream && /長篇沉浸式描寫/.test(c.sys)), '「' + q + '」：用長篇的提示詞問 AI');
    ok(r.some((x) => x.length > 400), '「' + q + '」：長篇回覆出現在聊天室', r.map((x) => x.length));
  }
  const saved = await p.evaluate((cid) => YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages WHERE sender=? AND length(content)>400", cid).n, me.id);
  ok(saved >= 2, '兩則長篇都存進紀錄', saved);
  await shot(p, 'long-style');
  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

async function officialNovelLen() {
  console.log('\n餘溫官方＋聊天長度＝長篇模式＋回覆風格＝閒聊');
  const { ctx, p, errs } = await open(390, 844, { 'warmth.len': 'novel' });
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'char-test-dummy', model: 'char-test', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  // 把假模型當成餘溫官方：送出去的請求帶聊天長度（len），回覆照閒聊的路徑分則
  await p.evaluate((host) => {
    const o = YWOfficial.is; YWOfficial.is = (u) => String(u).includes(host) || o(u);
    const real = window.fetch, enc = new TextEncoder();
    window.__slow = [];
    window.fetch = function (url, opt) {
      const full = String(url && url.url || url);
      let b = null; try { b = opt && opt.body && JSON.parse(opt.body); } catch (e) { b = null; }
      if (!full.includes(host) || !b || !b.stream || !b.warmth || b.warmth.p !== 'chat') return real.call(this, url, opt);
      const rec = { sent: 0, done: false, len: b.warmth.len }; window.__slow.push(rec);
      const text = window.__slowText;
      return Promise.resolve(new Response(new ReadableStream({ async start(c) {
        for (let i = 0; i < text.length; i += 20) {
          if (opt.signal && opt.signal.aborted) { c.error(new DOMException('aborted', 'AbortError')); return; }
          c.enqueue(enc.encode('data: ' + JSON.stringify({ id: 'x', model: b.model, choices: [{ index: 0, delta: { content: text.slice(i, i + 20) }, finish_reason: null }] }) + '\n\n'));
          rec.sent = Math.min(text.length, i + 20);
          await new Promise((r) => setTimeout(r, 300));
        }
        c.enqueue(enc.encode('data: ' + JSON.stringify({ id: 'x', model: b.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n'));
        rec.done = true; c.close();
      } }), { headers: { 'Content-Type': 'text/event-stream' } }));
    };
  }, MOCK_HOST);
  await p.evaluate((t) => { window.__slowText = t; }, SLOW);
  const { me, mf } = await chatWith(p, '小雨');
  const hint = await sheetWait(mf, '[data-lenclash]');
  ok(/長篇模式/.test(hint || '') && /閒聊/.test(hint || ''), '聊天設定標出：聊天長度是長篇模式、回覆風格是閒聊', hint);
  ok((await inSheet(mf, '.xm-chip[data-v="long"]:not([aria-pressed="true"])')) !== null, '有「改成長篇」的按鈕');
  await shot(p, 'len-clash-hint');
  ok(await inSheet(mf, '[data-lenclash] + .xm-chips [data-v="long"]', 'click'), '按「回覆風格改成長篇」');
  await sleep(400);
  eq(await inSheet(mf, '[data-lenclash]'), null, '改成長篇之後提示就不見了');
  ok((await inSheet(mf, '.xm-chip[data-k="mode"][data-v="long"][aria-pressed="true"]')) !== null, '回覆風格選到「長篇」（還沒按儲存）');
  // 這次不存（照閒聊）：模型慢慢寫一大段
  ok(await inSheet(mf, '[data-xm="close"]', 'click'), '按取消，不存');
  await sleep(800);
  eq(((await convOf(p, me.id)) || {}).settings?.mode || 'chat', 'chat', '沒按儲存：回覆風格還是閒聊');
  await sleep(800);
  const q = '今天過得怎麼樣？';
  await mf.fill('#draft', q); await mf.press('#draft', 'Enter');
  let first = null, sentAtFirst = 0;
  for (let i = 0; i < 160 && !first; i++) {
    await sleep(250);
    const r = await replyOf(mf, q);
    if (r.length) { first = r; sentAtFirst = await p.evaluate(() => (window.__slow[0] || {}).sent || 0); }
  }
  eq(await p.evaluate(() => YWLen.get()), 'novel', '聊天長度是長篇模式');
  ok(!!first && sentAtFirst < SLOW.length, '還沒寫完就先出現第一個氣泡', [sentAtFirst, SLOW.length]);
  await shot(p, 'slow-first-bubble');
  let all = [];
  for (let i = 0; i < 240; i++) { await sleep(250); all = await replyOf(mf, q); if (await p.evaluate(() => window.__slow[0] && window.__slow[0].done) && all.join('').replace(/\s/g, '').length >= SLOW.length) break; }
  await sleep(1500); all = await replyOf(mf, q);
  eq(all.join('').replace(/\s/g, ''), SLOW, '寫完之後：整段字都在，沒有少字也沒有重複');
  ok(all.length >= 2 && all.length <= 6, '分成幾個氣泡（最多 6 個）', all.length);
  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
async function part(name, run) { try { await run(); } catch (e) { fail++; failed.push(name + '測試中斷：' + (e && e.message)); console.log('  ✗ ' + name + '測試中斷：' + (e && e.stack || e)); } }
await part('長篇：', longStyle);
await part('官方長篇模式：', officialNovelLen);
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
