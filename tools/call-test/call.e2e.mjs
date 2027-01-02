#!/usr/bin/env node
/* 電話 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/call-test/call.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置）
   做的事：本機伺服器 → 示範帳號進 App → 建角色 → 在聊天按電話撥出去：
   通話畫面的「縮小」→ 回到聊天、上面浮著通話浮窗（名字、TA 剛說的話、通話時間）；拖著挪、點一下回通話、從浮窗掛斷；
   已經在講不會撥第二通；聊天裡的通話卡片 → 查看記錄（兩邊說了什麼、複製、再打一次）；通話記錄清單（看內容、拿掉）；
   沒接到／拒接的卡片；GET／DELETE /api/calls。
   測試架子（伺服器、假模型、開 App、建角色）跟 tools/chat-ops-test 是同一套。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'call-'));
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
const syncTest=process.env.CALL_SYNC==='1'?await import('./sync.mjs'):null;
function serve() {
  const srv = createServer((req, res) => {
    if(syncTest && req.url.startsWith('/sync-fixture/')) return syncTest.respond(req,res);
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
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const wantsJson = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    const all = JSON.stringify(msgs);
    LLM.calls.push({ sys, all, json: wantsJson, stream: !!body.stream });
    if (body.stream && !wantsJson && all.includes('確認遲到的通話回覆')) {
      await new Promise(resolve=>{
        const timer=setTimeout(resolve,12000);
        LLM.releaseCall=()=>{clearTimeout(timer);resolve();};
      });
    }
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
  if (process.env.SCREEN_TEST) await ctx.route('**/*',route=>new URL(route.request().url()).origin===BASE?route.continue():route.abort());
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  // 不自動跳出「先建立角色」、不看開場（這裡自己打開角色創建）
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  if (process.env.CHAT_STYLE) ls['warmth.chat.look.style'] = process.env.CHAT_STYLE;   // 換一種聊天排版跑同一套（mono、pixel、night…，見 os/chat-styles.js）
  if(syncTest)await p.addInitScript(()=>{
    // Enable only the local save controller. All other services retain
    // the same offline configuration as the standard call test.
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){
      return document.currentScript?.src?.includes('/yw-cloud-save.js')
        ? {supabaseUrl:location.origin+'/sync-fixture'} : {};
    },set(){}});
  });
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
const shot = async (p, name) => { shotN++; await p.evaluate(() => document.querySelectorAll('.ywt-hint').forEach((h) => { h.style.display = 'none'; })); await sleep(350); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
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


/* ================= 聊天基本操作 ================= */
const MAIN = (p) => frameOf(p, 'Main.dc.html');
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


/* ================= 電話：通話浮窗、通話卡片、通話記錄 ================= */
const hashOf = (p) => p.evaluate(() => location.hash);
const onCall = (p) => p.evaluate(() => ({ legacy: document.documentElement.classList.contains('wos-legacy'), shell: document.documentElement.classList.contains('wos-on'), hash: location.hash, ui: !!document.querySelector('#root .call'), key: (document.querySelector('.wos-pill span') || {}).textContent || '', keyHidden: !document.querySelector('.wos-pill') || document.querySelector('.wos-pill').hidden }));
const pillSt = (p) => p.evaluate(() => { const e = document.getElementById('wos-callpill'); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e), end = e.querySelector('.end').getBoundingClientRect(); return { shown: !e.hidden && cs.display !== 'none', name: e.querySelector('.tx b').textContent, last: e.querySelector('.tx small').textContent, tm: e.querySelector('.tm span').textContent, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, end: Math.round(Math.min(end.width, end.height)), aria: e.querySelector('.go').getAttribute('aria-label') }; });
const waitFor = async (fn, ms) => { for (let i = 0; i < (ms || 60); i++) { const v = await fn(); if (v) return v; await sleep(250); } return null; };
const calls = async (p, q) => (await api(p, '/api/calls' + (q || ''))).body;
const cards = (mf) => mf.evaluate(() => [...document.querySelectorAll('.kc-card')].map((b) => { const r = b.getBoundingClientRect(); return { id: b.getAttribute('data-kcall'), cls: b.className, t: b.innerText.replace(/\s+/g, ' ').trim(), aria: b.getAttribute('aria-label'), h: Math.round(r.height), l: Math.round(r.left), r: Math.round(innerWidth - r.right), fit: r.left >= 0 && r.right <= innerWidth + 1 }; }));
const sheet = (mf) => mf.evaluate(() => { const c = document.querySelector('.xm-sheet.in .xm-card'); return c ? { t: c.innerText, over: c.scrollWidth > c.clientWidth + 1, lines: [...c.querySelectorAll('.kc-l')].map((l) => l.className.replace('kc-l ', '') + '|' + l.innerText.replace(/\s+/g, ' ').trim()), rows: [...c.querySelectorAll('.kc-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()), btns: [...c.querySelectorAll('.xm-btn, .kc-more')].map((b) => b.innerText.trim()), small: [...c.querySelectorAll('button')].filter((b) => b.offsetParent && (b.offsetHeight < 44 || b.offsetWidth < 44)).map((b) => (b.innerText || b.getAttribute('aria-label')).trim().slice(0, 10) + ' ' + b.offsetWidth + 'x' + b.offsetHeight) } : null; });
const closeSheet = async (mf) => { if (await mf.$('.xm-sheet.in .xm-card [data-xm="close"]')) { await mf.click('.xm-sheet.in .xm-card [data-xm="close"]'); await sleep(450); } };
async function dial(p, mf) { await mf.evaluate(() => WOS.instance().callOut(false)); return waitFor(async () => { const s = await onCall(p); return /^#\/call\//.test(s.hash) && s.ui ? s : null; }, 100); }
async function sayInCall(p, text) {
  if(!await p.isVisible('#root .call input[placeholder^="打字"]')) await p.evaluate(() => { const b = [...document.querySelectorAll('#root .call button')].find((x) => /打字/.test(x.textContent || '')); b && b.click(); }); await sleep(400);
  await p.fill('#root .call input[placeholder^="打字"]', text);
  await p.press('#root .call input[placeholder^="打字"]', 'Enter');
}

async function run() {
  console.log('\n電話：通話浮窗、通話卡片、通話記錄');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'call-dummy', model: 'call-model', ...((process.env.CALL_SCREEN==='1'||!!process.env.SCREEN_TEST)?{vision:true}:{}), makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  await api(p, '/api/user', { method: 'PUT', body: { onboarded: true } });   // 通話畫面是 App 本體的：要先走完它的開場
  await boot(p);
  LLM.replies.push(['', '喂？我剛好在想你。']);
  LLM.replies.push(['芒果', '芒果今天又把紙箱咬爛了？牠真的很會。']);
  let fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天在路上看到一家新開的甜品店，下次可以去看看。');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2000);
  const cid = await convId(p), ch = await byName(p, '小雪');
  await mf.evaluate(() => { const I = WOS.instance(), f = I.flash; window.__flashLog = []; I.flash = function (t) { window.__flashLog.push(String(t)); return f.apply(this, arguments); }; });
  eq(await calls(p), [], '一開始通話記錄是空的（GET /api/calls）');
  ok(await p.evaluate(() => !!window.WarmthCallPill && window.WarmthCallPill.current() === null), '外殼有通話浮窗，現在沒有在通話');

  // ---- 撥出去、在通話畫面 ----
  let s = await dial(p, mf);
  ok(s && s.legacy && !s.shell, '在聊天按電話：接通後進通話畫面', s);
  ok(s && s.key === '縮小' && !s.keyHidden, '通話畫面右上角的鍵寫「縮小」（不是「回桌面」）', s);
  let pl = await waitFor(async () => { const c = await p.evaluate(() => window.WarmthCallPill.current()); return c && c.name ? c : null; }, 40);
  ok(pl && pl.name === '小雪' && pl.status === 'active', '浮窗知道現在跟誰通話', pl);
  ok(!(await pillSt(p) || {}).shown, '人在通話畫面時，浮窗不出現');
  await sleep(1200); await shot(p, 'call-screen');
  if(process.env.CALL_REVISION==="1") {
    await (await import("./revision-panel.mjs")).exercise(p,shot,LLM);
    ok(!errs.length,"通話更正沒有前端錯誤",errs);
    await ctx.close();
    return;
  }
  if(process.env.CALL_NOTES==="1") {
    await (await import("./notes-panel.mjs")).exercise(p,shot,sayInCall,api,ch.id);
    ok(!errs.length,"通話筆記沒有前端錯誤",errs);
    await ctx.close();
    return;
  }
  if(process.env.CALL_SCREEN==="1") {
    await (await import("./screen-panel.mjs")).exercise(p,shot,sayInCall,LLM,calls);
    ok(!errs.length,"螢幕預覽與分享期間無前端錯誤",errs);
    await ctx.close();
    return;
  }
  if(process.env.CALL_STUDY==="1") {
    LLM.replies.push(["確認學院","私は学生です。"]);
    await (await import("./study-panel.mjs")).exercise(p,shot,sayInCall);
    ok(!errs.length,"通話和語伴學院複習卡沒有前端錯誤",errs);
    await ctx.close();
    return;
  }
  if(process.env.CALL_TAKE==="1") {
    const count=LLM.calls.length;
    await (await import("./take-panel.mjs")).exercise(p,shot);
    ok(!errs.length,"獨唱錄音沒有前端錯誤",errs);
    ok(count===LLM.calls.length,"獨唱不把聲音交給對話模型");
    await ctx.close();
    return;
  }
  if(process.env.CALL_SONG==="1") {
    const count=LLM.calls.length;
    await (await import("./music-panel.mjs")).exercise(p,shot);
    ok(!errs.length,"通話演唱沒有前端錯誤",errs);
    console.log("本機演唱期間模型請求",LLM.calls.length-count);
    await ctx.close();
    return;
  }
  if(process.env.CALL_PANEL==="1") await (await import("./panel.mjs")).exercise(p,shot);
  if (process.env.SCREEN_TEST) {
    for (const width of [320,390]) {
      await p.setViewportSize({width,height:844});
      const fit=await p.locator('.yx-screen').evaluate(el=>{
        const box=el.getBoundingClientRect(), label=el.querySelector('em').getBoundingClientRect();
        const row=document.querySelector('.wp-captions').getBoundingClientRect();
        const panel=el.closest('.ctrls').getBoundingClientRect();
        return {w:box.width,h:box.height,bottom:panel.bottom,top:Math.abs(box.top-row.top),
          fits:label.height<23 && label.width<box.width+1 && panel.bottom<=innerHeight+1};
      });
      ok(fit.fits && fit.w>=40 && fit.h>=40 && fit.top<3,'分享畫面與字幕並排、按鈕不換行（'+width+'px）',fit);
    }
    await p.click('.yx-screen',{timeout:5000});
    await p.click('.yw-scr-sheet [data-c=yes]',{timeout:5000});
    const picking=p.waitForEvent('filechooser');
    await p.click('[data-s=pick]');
    const chooser=await picking;
    await chooser.setFiles({name:'test.png',mimeType:'image/png',buffer:await p.screenshot()});
    await p.waitForSelector('[data-t=okRisk]',{timeout:7000});
    ok(await p.isDisabled('[data-s=send]'),'離線辨識失敗時必須確認');
    await p.check('[data-t=okRisk]');
    await shot(p,'call-preview');
    await p.click('[data-s=send]');
    await p.waitForSelector('.yx-screen[aria-pressed=true]',{timeout:4000});
    ok(!LLM.calls.some(c=>c.all.includes('image_url')),'確認後尚未說話，沒有圖片請求');
    ok(await p.evaluate(()=>!YWCall.screenTarget() && !YWCall.visionPermit(YWCall.state.id,-1)),
      '附圖授權期間，另一分享入口和無關的通話輪次不能取圖');
  }
  if(syncTest)await syncTest.begin(p,pl.id);
  await sayInCall(p, '芒果今天又把紙箱咬爛了');
  const callId = pl.id;
  const tr1 = await waitFor(async () => { const c = (await api(p, '/api/calls/' + callId)).body; return c.transcript.some((l) => l.who === 'char' && /很會/.test(l.text)) ? c.transcript : null; }, 80);
  ok(tr1 && tr1.some((l) => l.who === 'user' && /芒果/.test(l.text)), '通話中打字說一句：TA 接著回，兩句都進逐字稿', tr1);

  if (process.env.SCREEN_TEST) {
    ok(LLM.calls.some(c=>c.all.includes('image_url')&&c.all.includes('授權分享的螢幕截圖')&&c.all.includes('芒果')),'下一句包含選定的畫面');
    ok(!JSON.stringify(tr1).match(/image_url|base64|授權分享的螢幕截圖/),'通話紀錄不含圖片');
    ok(await p.evaluate(()=>!YWScreen.callShare(YWCall.state.id)),'一次性附圖已清除');
  }
  if(syncTest)await syncTest.during(p,callId,tr1);
  // ---- 縮小：回到聊天，上面浮著通話浮窗 ----
  await p.click('.wos-pill'); await sleep(900);
  s = await onCall(p);
  ok(s.shell && !s.legacy && /^#\/call\//.test(s.hash), '按「縮小」：回到剛才的聊天，電話沒掛（通話畫面還在後面）', s);
  ok(await p.evaluate(id=>YWCall.viewHidden && !window.__ywCallMonitor.rafActive && YWCall.state.id===id,callId),
    '縮小後停止波形和畫面更新，仍保留原本的通話');
  if(syncTest)await syncTest.minimized(p,callId);
  let ps = await waitFor(async () => { const x = await pillSt(p); return x && x.shown && /很會/.test(x.last) ? x : null; }, 40);
  ok(ps && ps.name === '小雪' && /芒果今天又把紙箱咬爛了？牠真的很會/.test(ps.last), '浮窗：名字、TA 剛說的那一句', ps);
  ok(ps && /^\d\d:\d\d$/.test(ps.tm) && ps.x >= 0 && ps.x + ps.w <= ps.vw && ps.h >= 56 && ps.end >= 44, '浮窗：通話時間（mm:ss）、沒超出畫面、掛斷鍵夠大', ps);
  ok(ps && /和 小雪 通話中/.test(ps.aria) && /回到通話/.test(ps.aria), '浮窗讀得出用途（和誰通話中、點一下回到通話）', ps && ps.aria);
  await shot(p, 'call-pill');
  const t1 = ps.tm; await sleep(2300);
  ps = await pillSt(p);
  ok(ps.tm > t1, '通話時間一秒一秒在走', [t1, ps.tm]);
  eq((await api(p, '/api/calls/' + callId)).body.status, 'active', '縮小之後電話還是通著的');

  // ---- 已經在講又按電話：不撥第二通 ----
  await mf.evaluate(() => WOS.instance().callOut(false)); await sleep(1200);
  s = await onCall(p);
  ok(s.legacy && s.hash.indexOf(callId) >= 0 && (await calls(p)).length === 1, '還在通話中又按電話：回到那一通，不會撥第二通', [s, (await calls(p)).length]);
  await p.click('.wos-pill'); await sleep(900);

  // ---- 拖著挪位置 ----
  const y0 = (await pillSt(p)).y;
  await p.mouse.move(120, y0 + 30); await p.mouse.down(); await p.mouse.move(122, y0 + 120, { steps: 5 }); await p.mouse.move(124, y0 + 260, { steps: 6 }); await p.mouse.up(); await sleep(400);
  ps = await pillSt(p); s = await onCall(p);
  ok(ps.y > y0 + 180 && s.shell && !s.legacy, '上下拖：浮窗跟著走，放開不會誤開通話', [y0, ps.y, s]);
  ok(Math.abs(Number(await p.evaluate(() => localStorage.getItem('warmth.callpill.y'))) - ps.y) <= 2, '位置記下來了（下次還在這裡）');
  await shot(p, 'call-pill-moved');

  // ---- 點一下回通話，再縮小 ----
  await p.click('#wos-callpill .go'); await sleep(900);
  s = await onCall(p);
  ok(s.legacy && !s.shell && s.ui, '點浮窗：回到通話畫面', s);
  ok(await p.evaluate(id=>!YWCall.viewHidden && YWCall.state.id===id,callId),'展開原本的通話並恢復畫面');
  await p.click('.wos-pill'); await sleep(900);

  // ---- 從浮窗掛斷 ----
  await p.click('#wos-callpill .end'); await sleep(1500);
  const ended = await waitFor(async () => { const c = (await api(p, '/api/calls/' + callId)).body; return c.status === 'ended' ? c : null; }, 40);
  ps = await pillSt(p); s = await onCall(p);
  ok(ended && !ps.shown && !/^#\/call\//.test(s.hash) && s.shell, '按浮窗的掛斷：電話結束、浮窗收起來、人還在聊天', [ended && ended.status, ps.shown, s]);
  ok(await p.evaluate(() => window.WarmthCallPill.current() === null), '掛斷後沒有在通話');

  if(syncTest)await syncTest.finish(p,callId);
  // ---- 聊天裡的通話卡片 ----
  let cs = await waitFor(async () => { const c = await cards(mf); return c.length ? c : null; }, 60);
  ok(cs && cs.length === 1 && /語音通話/.test(cs[0].t) && /\d\d:\d\d/.test(cs[0].t) && /查看記錄/.test(cs[0].t), '聊天裡多一張通話卡片：語音通話 mm:ss · 查看記錄', cs);
  ok(cs && /kc-me/.test(cs[0].cls) && cs[0].r < cs[0].l && cs[0].h >= 44 && cs[0].fit, '我打的靠右、夠大、沒超出畫面', cs);
  ok(cs && /點一下看這通電話說了什麼/.test(cs[0].aria), '卡片讀得出用途', cs && cs[0].aria);
  ok(!(await mf.evaluate(() => [...document.querySelectorAll('.cr-sys')].some((e) => /^通話 \d/.test(e.innerText.trim())))), '不再是一行灰字「通話 mm:ss」');
  await mf.evaluate(() => { const e = document.querySelector('.kc-card'); e && e.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await shot(p, 'call-card');

  // ---- 查看記錄 ----
  await mf.click('.kc-card'); await mf.waitForSelector('.xm-sheet.in .kc-log', { timeout: 8000 }); await sleep(400);
  let sh = await sheet(mf);
  ok(/你打給 TA 的語音通話/.test(sh.t) && /小雪 · 今天 \d\d:\d\d · \d\d:\d\d/.test(sh.t), '記錄抬頭：誰打的、跟誰、什麼時候、講多久', sh.t.slice(0, 80));
  ok(sh.lines.length === 3 && /^kc-lta\|小雪 喂？我剛好在想你/.test(sh.lines[0]) && /^kc-lme\|你 芒果今天又把紙箱咬爛了/.test(sh.lines[1]) && /^kc-lta\|小雪 芒果今天又把紙箱咬爛了？牠真的很會/.test(sh.lines[2]), '這通電話的三句照順序列出來（誰說的、說了什麼）', sh.lines);
  eq(sh.btns, ['關閉', '複製文字', '再打一次', '全部通話記錄'], '按鈕：關閉、複製文字、再打一次、全部通話記錄');
  ok(!sh.over && !sh.small.length, '記錄抽屜沒有左右溢出，按鈕都夠大', sh.small);
  await shot(p, 'call-record');
  await mf.evaluate(() => { window.__copied = ''; const x = WOS.instance().__xmApi, c = x.copyText; x.copyText = function (t, m) { window.__copied = t; return c.apply(this, arguments); }; });
  await mf.click('.xm-sheet.in [data-xm="copy"]'); await sleep(300);
  eq(await mf.evaluate(() => window.__copied), '小雪：喂？我剛好在想你。\n你：芒果今天又把紙箱咬爛了\n小雪：芒果今天又把紙箱咬爛了？牠真的很會。', '複製文字：整通電話的對話');

  // ---- 本機回顧，不重新開麥克風，不收到角色待辦 ----
  const originalCount=LLM.calls.length;
  const review=".kc-review-dialog[open] ";
  const press=sel=>mf.click(review+'[data-review="'+sel+'"]',{timeout:4000});
  await mf.click('.xm-sheet.in [data-xm="review"]');
  await mf.waitForSelector(review+'.kc-recap-meta',{timeout:8000});
  ok(await mf.evaluate(()=>!!document.querySelector(".kc-review-dialog article")?.textContent.includes("芒果今天")), "整理本次通話的原句");
  await shot(p,"review");
  await press("study");
  await mf.waitForSelector("dialog[open]:not(.kc-review-dialog) .cs-source",{timeout:4000});
  ok(await mf.evaluate(()=>document.querySelector(".cs-source").textContent.includes("芒果今天")), "不用再次撥號即可從逐字稿複習角色台詞");
  await mf.click("dialog[open]:not(.kc-review-dialog) [data-act=close]");
  await press("tasks");
  const tasks=async()=>(await api(p,"/api/todos")).body.todos;
  const list=await tasks();
  const title="明天記得整理日語筆記";
  await mf.fill(review+"[data-draft=blank]",title);
  await press("highlights");
  await press("tasks");
  ok((await tasks()).length===list.length&&(await mf.inputValue(review+"textarea"))===title,"切頁保留草稿，未確認前不寫入");
  await press("add-blank");
  await mf.waitForSelector(review+"strong",{timeout:5000});
  const afterTasks=await tasks();
  ok(afterTasks.length===list.length+1&&afterTasks.some(t=>t.title===title),"只加入使用者確認的待辦");
  ok(originalCount===LLM.calls.length,"回顧及詞句練習沒有要求雲端模型讀取通話");
  await press("highlights");
  await mf.click(review+".kc-source");
  ok(await mf.evaluate(()=>document.activeElement?.hasAttribute("data-utterance")), "摘錄可跳回原始對話");
  // ---- 再打一次 ----
  await mf.click('.xm-sheet.in [data-xm="again"]');
  s = await waitFor(async () => { const x = await onCall(p); return /^#\/call\//.test(x.hash) && x.ui && x.hash.indexOf(callId) < 0 ? x : null; }, 100);
  ok(!!s && (await calls(p)).length === 2, '再打一次：撥出新的一通', [s, (await calls(p)).length]);
  await sleep(1500);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#root .call button')].find((x) => /掛斷/.test(x.textContent || '')); b && b.click(); });
  await waitFor(async () => (await calls(p)).every((c) => c.status === 'ended'), 60);
  await waitFor(async () => (await onCall(p)).shell, 40); await sleep(800);
  cs = await waitFor(async () => { const c = await cards(mf); return c.length === 2 ? c : null; }, 60);
  ok(cs && cs.length === 2, '在通話畫面掛斷：聊天裡是兩張通話卡片', cs);
  ok(await waitFor(async () => !(await pillSt(p)).shown, 12), '通話畫面掛斷後浮窗也不在');

  // ---- 通話記錄 ----
  const L = await calls(p, '?characterId=' + encodeURIComponent(ch.id));
  ok(L.length === 2 && L[0].createdAt >= L[1].createdAt && L[1].id === callId && L[1].durationSec >= 1 && L[1].lines === 3 && /很會/.test(L[1].last.text) && L[1].transcript === undefined, 'GET /api/calls：新的在前，有長度、幾句、最後一句，不帶整份逐字稿', L);
  eq((await calls(p, '?characterId=nobody')).length, 0, '只看一位：別人的不會混進來');
  ok(await tool(mf, '通話記錄'), '「＋」面板有「通話記錄」');
  await mf.waitForSelector('.xm-sheet.in .kc-list', { timeout: 8000 }); await sleep(400);
  sh = await sheet(mf);
  ok(/通話記錄/.test(sh.t) && /小雪 · 2 通，一共講了 \d\d:\d\d/.test(sh.t) && sh.rows.length === 2 && sh.rows.every((r) => /你打給 TA/.test(r) && /今天 \d\d:\d\d · \d\d:\d\d/.test(r)), '通話記錄：兩通，各有誰打的、時間、長度', sh.rows);
  ok(!sh.over && !sh.small.length, '通話記錄沒有左右溢出，按鈕都夠大', sh.small);
  await shot(p, 'call-log');
  await mf.click('.xm-sheet.in .kc-row:nth-child(2) [data-xm="open"]');
  await mf.waitForSelector('.xm-sheet.in .kc-log', { timeout: 8000 }); await sleep(400);
  sh = await sheet(mf);
  ok(sh.lines.length === 3 && sh.btns.indexOf('全部通話記錄') < 0, '點一通：拿到那通的內容（從後端）', sh);
  await closeSheet(mf);
  await mf.evaluate(() => { const I = WOS.instance(); I.__callLog(I.state.who); });
  await mf.waitForSelector('.xm-sheet.in .kc-list', { timeout: 8000 }); await sleep(300);
  // Slow writes: two identical taps while waiting must not enqueue another
  // removal, and a rejected write must restore the two-step confirmation.
  const removeSelector='.xm-sheet.in .kc-row:nth-child(1) [data-xm="del"]';
  const readyToRemove=()=>mf.waitForFunction(s=>{
    const b=document.querySelector(s);
    return b && !b.disabled && !b.hasAttribute('aria-busy') &&
      !b.closest('.xm-sheet').getAnimations({subtree:true}).some(a=>a.playState==='running'&&a.effect.getTiming().iterations!==Infinity);
  },removeSelector);
  await readyToRemove();
  await mf.evaluate(()=>{
    const api=WOS.api;
    window.removeRequests=[];
    window.restoreCallApi=()=>{WOS.api=api;};
    WOS.api=function(path,options){
      if(!path.startsWith('/api/calls/') || options?.method!=='DELETE')return api.apply(this,arguments);
      return new Promise((resolve,reject)=>removeRequests.push(ok=>ok?api.call(this,path,options).then(resolve,reject):reject(new Error('offline'))));
    };
  });
  const repeated=()=>mf.evaluate(s=>{
    const b=document.querySelector(s);
    for(let i=0;i<8;i++)b.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    return [removeRequests.length,b.disabled,b.getAttribute('aria-busy')];
  },removeSelector);
  await mf.click(removeSelector);
  await mf.waitForSelector(removeSelector+'[data-sure="1"]');
  ok((await calls(p)).length===2 && (await flashes(mf)).some(x=>/再按一次就從記錄拿掉/.test(x)), '拿掉要按兩次（第一次只提醒）');
  await mf.click(removeSelector);
  eq(await repeated(),[1,true,'true'],'移除未完成時連按也只送一次');
  await mf.evaluate(()=>removeRequests[0](false));
  await readyToRemove();
  ok((await calls(p)).length===2 && !(await mf.getAttribute(removeSelector,'data-sure')), '斷線不刪除，恢復後必須重新確認');
  await mf.click(removeSelector);
  eq(await mf.evaluate(()=>removeRequests.length),1,'失敗後第一次按下不重送');
  await mf.click(removeSelector);
  eq(await repeated(),[2,true,'true'],'手動確認重試只多一次請求');
  await mf.evaluate(()=>{
    const I=WOS.instance();I.__callLog(I.state.who);
  });
  await mf.waitForSelector('.xm-sheet.in .kc-wait');
  await mf.evaluate(()=>{window.restoreCallApi();removeRequests[1](true);});
  await mf.waitForFunction(()=>document.querySelectorAll('.xm-sheet.in .kc-row').length===1);
  sh = await sheet(mf);
  ok((await calls(p)).length === 1 && sh.rows.length === 1 && (await cards(mf)).length === 2, '再按一次：記錄少一通，聊天裡的卡片還在', [sh.rows.length, (await cards(mf)).length]);
  await closeSheet(mf);

  // ---- 沒接到、拒接的卡片 ----
  await mf.evaluate(() => { const I = WOS.instance(), who = I.state.who, th = Object.assign({}, I.state.threads); th[who] = (th[who] || []).concat([
    { id: 'tm1', sid: 'tm1', from: 'sys', xk: 'call', text: '未接來電', ts: Date.now(), call: { id: '', dur: 0, lines: null, missed: true, declined: false, out: false } },
    { id: 'tm2', sid: 'tm2', from: 'sys', xk: 'call', text: '對方已拒接', ts: Date.now(), call: { id: '', dur: 0, lines: null, missed: false, declined: true, out: false } }]); I.setState({ threads: th }); });
  await sleep(500);
  cs = (await cards(mf)).slice(-2);
  ok(cs.length === 2 && /未接來電.*回撥/.test(cs[0].t) && /已拒接.*回撥/.test(cs[1].t) && cs.every((c) => /kc-ta/.test(c.cls) && /kc-miss/.test(c.cls) && c.l < c.r), '沒接到、拒接的：靠 TA 那一邊，寫「回撥」', cs);
  await mf.evaluate(() => { const e = [...document.querySelectorAll('.kc-card')].pop(); e && e.scrollIntoView({ block: 'end' }); }); await sleep(300);
  await shot(p, 'call-cards-missed');
  await mf.click('.kc-card[data-kcall="tm1"]'); await mf.waitForSelector('.xm-sheet.in .xm-card', { timeout: 8000 }); await sleep(400);
  sh = await sheet(mf);
  ok(/TA 打給你的未接來電/.test(sh.t) && /沒有接到/.test(sh.t) && sh.btns.indexOf('回撥') >= 0 && sh.btns.indexOf('複製文字') < 0, '點未接來電：說明沒有內容，可以回撥', sh);
  await closeSheet(mf);

  // ---- 後端：講到一半的不能從記錄刪 ----
  const live = (await api(p, '/api/calls', { body: { characterId: ch.id } })).body.call;
  eq((await api(p, '/api/calls/' + live.id, { method: 'DELETE' })).status, 409, '講到一半的那通不能從記錄刪掉');
  // Keep the provider unresolved while the user hangs up and deletes the
  // call. Even if the provider ignores cancellation, the old row stays gone.
  const delayed=api(p,'/api/calls/'+live.id+'/say',{body:{text:'確認遲到的通話回覆'}});
  ok(await waitFor(()=>!!LLM.releaseCall,30),'語音模型未回覆時仍可操作');
  await api(p, '/api/calls/' + live.id + '/end', { body: {} });
  const final=(await api(p,'/api/calls/'+live.id)).body;
  ok(final.status==='ended' && final.transcript.at(-1)?.text==='確認遲到的通話回覆','掛斷前已送出的話仍保留在紀錄中');
  eq((await api(p, '/api/calls/' + live.id, { method: 'DELETE' })).status, 200, '結束之後可以刪');
  LLM.releaseCall?.();
  const result=await delayed;
  ok(result.body?.line==='','掛斷後不再播出舊回覆');
  eq((await api(p,'/api/calls/'+live.id)).status,404,'延遲的模型回覆沒有重建已刪除的通話紀錄');

  ok(!errs.length, '沒有程式錯誤', errs.slice(0, 4));
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
try { await run(); } catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.error(e); }
syncTest?.cleanup();
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗');
if (fail) console.log('沒過的：\n  ' + failed.join('\n  '));
process.exit(fail ? 1 : 0);
