#!/usr/bin/env node
/* 效能量測 · 在真的瀏覽器裡量「卡不卡」（Playwright／Chromium，處理器降速 4 倍模擬低階手機）
   用法：node tools/perf-test/perf.mjs          （PERF_OUT=檔案.json 把數字存下來，改完再跑一次對照；PERF_CPU=4 降速倍數）
   量的東西（每個場景停幾秒）：
     · 主線程每秒花多少毫秒（總共／跑腳本／排版／樣式重算）、排版和樣式重算各幾次
     · 每一頁（含被蓋住的頁）每秒被叫醒幾次：requestAnimationFrame、setInterval、setTimeout，是哪個檔案開的
     · 每一頁每秒被改寫幾次（哪個元素的哪個屬性：沒變也照寫的會在這裡現形）
     · 正在跑的動畫有幾個、其中幾個看不見（螢幕外、透明、隱藏）、幾個交不給顯卡（動到排版／重畫的屬性，或在 SVG 裡）；掛著毛玻璃的元素有幾個；畫布多大
   場景：桌面停著、聊天（200 則）停著、聊天往上滑、蓋在別頁下面的桌面、切到背景。
   PERF_SWEEP=1：改成逐頁掃一遍（os/ 底下每一頁打開停 3 秒），列出最花力氣的頁、每格都在排版的、一直被改寫的；PERF_PAGES=Music,Moments 只掃這幾頁。
   這支只量不改；數字會隨機器浮動，看的是前後對照和「誰在空轉」。測試架子跟 tools/chat-ops-test 是同一套。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'perf-'));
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


/* ---------- 量測用的探針：每一頁、每個 iframe 都裝（在頁面自己的程式之前） ---------- */
const PROBE = () => {
  if (window.__pf) return;
  const pf = window.__pf = { raf: {}, iv: {}, to: {}, on: true };
  const from = () => { const s = String(new Error().stack || '').split('\n').slice(3); let fb = '?'; for (const l of s) { const m = /([\w.-]+\.(?:js|html))(?:\?[^:]*)?:(\d+)/.exec(l); if (!m) continue; if (m[1] === 'bridge.js' && fb === '?') { fb = m[1] + ':' + m[2]; continue; } return m[1] + ':' + m[2]; } return fb; };
  const bump = (bag, k) => { if (pf.on) bag[k] = (bag[k] || 0) + 1; };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { const k = from(); return raf((t) => { bump(pf.raf, k); return cb(t); }); };
  const si = window.setInterval.bind(window);
  window.setInterval = (cb, ms, ...a) => { const k = from() + ' @' + (ms | 0) + 'ms'; return si(typeof cb === 'function' ? (...x) => { bump(pf.iv, k); return cb(...x); } : cb, ms, ...a); };
  const st = window.setTimeout.bind(window);
  window.setTimeout = (cb, ms, ...a) => { const k = from(); return st(typeof cb === 'function' ? (...x) => { bump(pf.to, k); return cb(...x); } : cb, ms, ...a); };
};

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
  await ctx.addInitScript(PROBE);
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




/* ================= 量測 ================= */
const CPU = Number(process.env.PERF_CPU || 4);
const OUT = {};
const names = (u) => { const m = /\/os\/([^?#]+)/.exec(u); return m ? m[1] : (/index\.html/.test(u) ? '外殼' : u.slice(-30)); };
async function eachFrame(p, fn, arg) { const out = []; for (const f of p.frames()) { try { const v = await f.evaluate(fn, arg); if (v) out.push(Object.assign({ page: names(f.url()) }, v)); } catch (e) { /* 這一頁正在換 */ } } return out; }
const metrics = async (c) => { const o = {}; (await c.send('Performance.getMetrics')).metrics.forEach((x) => { o[x.name] = x.value; }); return o; };
const resetProbes = (p) => eachFrame(p, () => { const pf = window.__pf; if (pf) { pf.raf = {}; pf.iv = {}; pf.to = {}; }
  // 誰在改畫面：這段時間裡每個元素被寫了幾次（屬性、文字、子節點）
  try { if (window.__mo) window.__mo.disconnect(); const bag = window.__mw = {}; const tag = (n) => { if (!n || n.nodeType !== 1) n = n && n.parentElement; if (!n) return '?'; return n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : ''); };
    window.__mo = new MutationObserver((l) => { for (const m of l) { const k = tag(m.target) + (m.type === 'attributes' ? ' @' + m.attributeName : m.type === 'characterData' ? ' 文字' : ' 子節點'); bag[k] = (bag[k] || 0) + 1; } });
    window.__mo.observe(document.documentElement, { subtree: true, attributes: true, childList: true, characterData: true }); } catch (e) { /* 略過 */ }
  return null; });
const readProbes = (p) => eachFrame(p, () => { const pf = window.__pf; try { if (window.__mo) { window.__mo.takeRecords(); window.__mo.disconnect(); window.__mo = null; } } catch (e) { /* 略過 */ } return pf ? { raf: pf.raf, iv: pf.iv, to: pf.to, mw: window.__mw || {} } : null; });
/** 每一頁現在的樣子：動畫、毛玻璃、畫布、圖片 */
const snapshot = (p) => eachFrame(p, () => {
  const fe = window.frameElement, win = fe && fe.closest && fe.closest('.wos-win');
  let covered = false;
  if (fe) { const top = window.top.document; const tw = top.querySelector('.wos-win.top'); covered = win ? (!!tw && tw !== win) : !!tw; const cs = window.top.getComputedStyle(fe); if (cs.display === 'none' || cs.visibility === 'hidden') covered = true; let n = fe; while (n && n.nodeType === 1) { const c = window.top.getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden') { covered = true; break; } n = n.parentElement; } }
  const vw = innerWidth, vh = innerHeight;
  const off = (el) => { if (!el || !el.getBoundingClientRect) return true; const r = el.getBoundingClientRect(); return r.width === 0 && r.height === 0 ? true : (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw); };
  const an = document.getAnimations ? document.getAnimations().filter((a) => a.playState === 'running') : [];
  let animOff = 0, animSvg = 0, animInf = 0, animMain = 0; const names = {};
  const seen = (el) => { try { return el.checkVisibility ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : true; } catch (e) { return true; } };
  const GPU = { transform: 1, opacity: 1, offset: 1, easing: 1, composite: 1, computedOffset: 1, translate: 1, scale: 1, rotate: 1, filter: 1 };
  an.forEach((a) => { const t = a.effect && a.effect.target; if (!t) return; const hid = off(t) || !seen(t); if (hid) animOff++; if (t.ownerSVGElement) animSvg++; const tm = a.effect.getComputedTiming ? a.effect.getComputedTiming() : {}; if (tm.iterations === Infinity) animInf++;
    let props = []; try { const ks = {}; a.effect.getKeyframes().forEach((kf) => Object.keys(kf).forEach((p) => { if (!GPU[p]) ks[p] = 1; })); props = Object.keys(ks); } catch (e) { props = []; }
    if (props.length || t.ownerSVGElement) animMain++;
    const k = (a.animationName || a.transitionProperty || '?') + (t.ownerSVGElement ? '（SVG 裡）' : '') + (props.length ? '［動到 ' + props.join('/') + '］' : '') + (hid ? '〔看不見〕' : ''); names[k] = (names[k] || 0) + 1; });
  let blur = 0, blurOff = 0; const all = document.querySelectorAll('*');
  all.forEach((el) => { const cs = getComputedStyle(el); const b = cs.backdropFilter || cs.webkitBackdropFilter; if (b && b !== 'none') { blur++; if (off(el)) blurOff++; } });
  const cv = [...document.querySelectorAll('canvas')].map((c) => c.width + 'x' + c.height + (off(c) ? '（看不到）' : ''));
  const im = [...document.querySelectorAll('img')];
  return { covered, els: all.length, anims: an.length, animOff, animSvg, animInf, animMain, animNames: names, blur, blurOff, canvas: cv, imgs: im.length, imgsEager: im.filter((i) => i.loading !== 'lazy').length, imgsSync: im.filter((i) => i.decoding !== 'async').length };
});
const top5 = (bag, sec) => Object.entries(bag).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => k + ' ×' + (n / sec).toFixed(1) + '/秒');
const sum = (bag) => Object.values(bag).reduce((a, b) => a + b, 0);
async function measure(p, c, key, label, ms, during, quiet) {
  const say = quiet ? () => {} : console.log;
  await resetProbes(p);
  const m0 = await metrics(c), t0 = Date.now();
  if (during) await during(); else await sleep(ms);
  const m1 = await metrics(c), sec = (Date.now() - t0) / 1000;
  const pr = await readProbes(p), sn = await snapshot(p);
  const per = (k) => +(((m1[k] - m0[k]) * 1000) / sec).toFixed(1);
  const r = { sec: +sec.toFixed(1), taskMs: per('TaskDuration'), scriptMs: per('ScriptDuration'), layoutMs: per('LayoutDuration'), styleMs: per('RecalcStyleDuration'), layouts: +((m1.LayoutCount - m0.LayoutCount) / sec).toFixed(1), recalcs: +((m1.RecalcStyleCount - m0.RecalcStyleCount) / sec).toFixed(1), heapMB: +(m1.JSHeapUsedSize / 1048576).toFixed(1), nodes: m1.Nodes, frames: {} };
  say('\n■ ' + label + '（' + r.sec + ' 秒，處理器降速 ' + CPU + ' 倍）');
  say('  主線程每秒：' + r.taskMs + ' 毫秒（腳本 ' + r.scriptMs + '、排版 ' + r.layoutMs + '、樣式 ' + r.styleMs + '）｜每秒排版 ' + r.layouts + ' 次、樣式重算 ' + r.recalcs + ' 次｜記憶體 ' + r.heapMB + ' MB、節點 ' + r.nodes);
  for (const s of sn) {
    const q = pr.find((x) => x.page === s.page) || { raf: {}, iv: {}, to: {}, mw: {} };
    const f = r.frames[s.page] = { covered: s.covered, els: s.els, anims: s.anims, animOff: s.animOff, animSvg: s.animSvg, animInf: s.animInf, animMain: s.animMain, blur: s.blur, blurOff: s.blurOff, canvas: s.canvas, imgs: s.imgs, imgsEager: s.imgsEager, raf: +(sum(q.raf) / sec).toFixed(1), iv: +(sum(q.iv) / sec).toFixed(1), to: +(sum(q.to) / sec).toFixed(1), animNames: s.animNames, rafBy: top5(q.raf, sec), ivBy: top5(q.iv, sec), toBy: top5(q.to, sec) };
    say('  · ' + s.page + (s.covered ? '【被蓋住】' : '') + '：元素 ' + s.els + '｜動畫 ' + s.anims + '（看不見的 ' + s.animOff + '、交不給顯卡的 ' + s.animMain + '、無限循環 ' + s.animInf + '）｜毛玻璃 ' + s.blur + '（螢幕外 ' + s.blurOff + '）｜圖片 ' + s.imgs + '（沒有懶載入 ' + s.imgsEager + '）' + (s.canvas.length ? '｜畫布 ' + s.canvas.join('、') : ''));
    say('      每秒叫醒：rAF ' + f.raf + '、setInterval ' + f.iv + '、setTimeout ' + f.to);
    if (f.rafBy.length) say('      rAF：' + f.rafBy.join('；'));
    if (f.ivBy.length) say('      setInterval：' + f.ivBy.join('；'));
    f.writes = +(sum(q.mw || {}) / sec).toFixed(1); f.writesBy = top5(q.mw || {}, sec);
    if (f.writes >= 0.5) say('      改畫面：每秒 ' + f.writes + ' 次｜' + f.writesBy.join('；'));
    if (f.toBy.length && f.to >= 1) say('      setTimeout：' + f.toBy.join('；'));
    const nm = Object.entries(s.animNames).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => k + '×' + n); if (nm.length) say('      動畫：' + nm.join('、'));
  }
  OUT[key] = r; return r;
}

/** 逐頁掃一遍：每一頁打開停幾秒，列出最花力氣的、每格都在排版的、一直被改寫的、有動畫空跑的 */
async function sweep(p, c) {
  const only = (process.env.PERF_PAGES || '').split(',').map((x) => x.trim()).filter(Boolean);
  const pages = readdirSync(join(ROOT, 'os')).filter((n) => /\.html$/.test(n) && !/demo|^_/.test(n)).filter((n) => !only.length || only.some((o) => n.indexOf(o) === 0)).sort();
  const rows = [];
  await c.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  for (const name of pages) {
    try {
      await p.evaluate((n) => WarmthOS.nav(n, {}), name);
      let fr = null; for (let i = 0; i < 60 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); }
      if (!fr) { rows.push({ page: name, skip: '沒有打開' }); continue; }
      await sleep(3500);
      const r = await measure(p, c, 'sweep:' + name, name, 3000, null, !process.env.PERF_VERBOSE), f = r.frames[name] || {};
      rows.push({ page: name, taskMs: r.taskMs, scriptMs: r.scriptMs, styleMs: r.styleMs, layoutMs: r.layoutMs, layouts: r.layouts, recalcs: r.recalcs, anims: f.anims || 0, animOff: f.animOff || 0, animMain: f.animMain || 0, raf: f.raf || 0, iv: f.iv || 0, writes: f.writes || 0, writesBy: f.writesBy || [], rafBy: f.rafBy || [], ivBy: f.ivBy || [], names: f.animNames || {} });
      process.stdout.write('.');
    } catch (e) { rows.push({ page: name, skip: String(e && e.message).slice(0, 80) }); }
    try { await p.evaluate(() => WarmthOS.home && WarmthOS.home()); } catch (e) { /* 略過 */ }
    await sleep(700);
  }
  await c.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const okRows = rows.filter((r) => !r.skip).sort((a, b) => b.taskMs - a.taskMs);
  console.log('\n\n■ 逐頁掃（每頁打開停 3 秒，處理器降速 ' + CPU + ' 倍）：最花力氣的 25 頁');
  okRows.slice(0, 25).forEach((r) => console.log('  ' + r.page.padEnd(26) + ' 主線程 ' + String(r.taskMs).padStart(6) + ' ms/秒｜腳本 ' + String(r.scriptMs).padStart(5) + '｜樣式 ' + String(r.styleMs).padStart(5) + '｜排版 ' + String(r.layouts).padStart(5) + ' 次/秒｜rAF ' + String(r.raf).padStart(4) + '｜計時器 ' + String(r.iv).padStart(4) + '｜改寫 ' + String(r.writes).padStart(5) + '｜動畫 ' + r.anims + '（看不見 ' + r.animOff + '、交不給顯卡 ' + r.animMain + '）'));
  const lay = okRows.filter((r) => r.layouts >= 5); console.log('\n  每秒排版 5 次以上的：' + (lay.length ? '' : '沒有')); lay.forEach((r) => console.log('    ' + r.page + '：' + r.layouts + ' 次/秒｜改寫 ' + r.writesBy.slice(0, 3).join('；') + '｜動畫 ' + Object.keys(r.names).slice(0, 6).join('、')));
  const wr = okRows.filter((r) => r.writes >= 5); console.log('  每秒被改寫 5 次以上的：' + (wr.length ? '' : '沒有')); wr.forEach((r) => console.log('    ' + r.page + '：' + r.writes + ' 次/秒｜' + r.writesBy.slice(0, 4).join('；')));
  const am = okRows.filter((r) => r.animMain > 0); console.log('  有交不給顯卡的循環動畫的：' + (am.length ? '' : '沒有')); am.forEach((r) => console.log('    ' + r.page + '：' + Object.keys(r.names).filter((k) => /動到|SVG/.test(k)).slice(0, 6).join('、')));
  const sk = rows.filter((r) => r.skip); if (sk.length) console.log('  沒量到的：' + sk.map((r) => r.page + '（' + r.skip + '）').join('、'));
  OUT.sweep = rows;
}

async function run() {
  const { ctx, p, errs } = await open(390, 844);
  const c = await ctx.newCDPSession(p); await c.send('Performance.enable');
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'perf-dummy', model: 'perf-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  LLM.replies.push(['', '嗯，我在。']);
  const fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天在路上看到一家新開的甜品店，下次可以去看看。');
  if (process.env.PERF_SWEEP) { await home(p); await sweep(p, c); if (process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT), JSON.stringify(OUT, null, 1)); await ctx.close(); return; }
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chat"]');
  let mf = await waitFrame(p, 'Main.dc.html'); await sleep(2000);
  const cid = await convId(p), ch = await byName(p, '小雪');
  // 補 200 則（長短不一），不觸發回覆
  const N = Number(process.env.PERF_MSGS || 200);
  const seeded = await p.evaluate(async ([cid, chId, N]) => { let n = 0; const L = ['好', '嗯嗯，我也這麼覺得', '今天下班路上看到一隻橘貓趴在機車坐墊上曬太陽，整個攤成一片，路過的人都在拍牠。', '晚餐想吃什麼？', '那家店的布丁真的很好吃，下次一起去，我請你。順便去旁邊的書店逛一下，你上次說想找的那本應該有。', '哈哈哈']; for (let i = 0; i < N; i++) { const r = await fetch('/api/conversations/' + cid + '/insert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ as: i % 2 ? chId : 'user', text: L[i % L.length] + '（' + (i + 1) + '）' }) }); if (r.ok) n++; } return n; }, [cid, ch.id, N]);
  ok(seeded === N, '（準備）補了 ' + N + ' 則訊息', seeded);
  await mf.evaluate(() => { const I = WOS.instance(); return I.__live && I.__live.reload && I.__live.reload(); }); await sleep(2500);
  const n0 = (await st(mf)).n; console.log('  聊天裡現在有 ' + n0 + ' 則；畫面上的泡泡 ' + await mf.evaluate(() => document.querySelectorAll('.xp-bub').length) + ' 個');
  await c.send('Emulation.setCPUThrottlingRate', { rate: CPU });

  if (process.env.PERF_ONLY !== 'home') {
  // ---- 聊天停著 ----
  await sleep(2500);
  await measure(p, c, 'chatIdle', '聊天（' + n0 + ' 則）停著不動', 6000);
  await shot(p, 'chat');

  // ---- 聊天往上滑：量每一格畫面隔多久 ----
  const box = await p.viewportSize();
  await p.mouse.move(box.width / 2, box.height / 2);
  await mf.evaluate(() => { window.__ft = []; let last = 0; const tick = (t) => { if (last) window.__ft.push(t - last); last = t; if (window.__ft) window.__ftId = requestAnimationFrame(tick); }; window.__ftId = requestAnimationFrame(tick); });
  const rs = await measure(p, c, 'chatScroll', '聊天往上滑 4 秒', 0, async () => { for (let i = 0; i < 40; i++) { await p.mouse.wheel(0, i < 28 ? -420 : 420); await sleep(100); } });
  const ft = await mf.evaluate(() => { const a = (window.__ft || []).slice().sort((x, y) => x - y); cancelAnimationFrame(window.__ftId); window.__ft = null; const q = (f) => a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * f))].toFixed(1) : 0; return { n: a.length, p50: q(0.5), p95: q(0.95), max: q(1), slow: a.filter((x) => x > 50).length }; });
  rs.frame = ft; console.log('  每一格畫面：中位數 ' + ft.p50 + ' 毫秒、最慢的 5% ' + ft.p95 + ' 毫秒、最久 ' + ft.max + ' 毫秒；超過 50 毫秒的有 ' + ft.slow + ' 格（共 ' + ft.n + ' 格）');
  await mf.evaluate(() => { const I = WOS.instance(); I.__scrollEnd && I.__scrollEnd(); });

  // ---- 切到背景（頁面說自己看不見了）：誰還在醒 ----
  await eachFrame(p, () => { try { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); } catch (e) { /* 略過 */ } return null; });
  await sleep(1500);
  await measure(p, c, 'hidden', '切到背景之後（真的背景裡 rAF 會被瀏覽器停掉，這裡看的是計時器）', 6000);
  await eachFrame(p, () => { try { delete document.visibilityState; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); } catch (e) { /* 略過 */ } return null; });
  await sleep(800);

  }
  // ---- 桌面停著 ----
  await c.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await home(p); await sleep(2500);
  await c.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  await sleep(2000);
  await measure(p, c, 'homeIdle', '桌面停著不動', 6000);
  await shot(p, 'home');

  ok(!errs.length, '沒有程式錯誤', errs.slice(0, 4));
  if (process.env.PERF_OUT) { writeFileSync(resolve(process.env.PERF_OUT), JSON.stringify(OUT, null, 1)); console.log('\n數字存到：' + resolve(process.env.PERF_OUT)); }
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try { await run(); } catch (e) { fail++; failed.push('量測中斷：' + (e && e.message)); console.error(e); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
if (fail) console.log('沒過的：\n  ' + failed.join('\n  '));
process.exit(fail ? 1 : 0);
