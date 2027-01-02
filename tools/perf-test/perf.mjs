#!/usr/bin/env node
/* 效能量測 · 在真的瀏覽器裡量「卡不卡」（Playwright／Chromium，處理器降速 4 倍模擬低階手機）
   用法：node tools/perf-test/perf.mjs          （PERF_OUT=檔案.json 把數字存下來，改完再跑一次對照；PERF_CPU=4 降速倍數）
   量的東西（每個場景停幾秒）：
     · 主線程每秒花多少毫秒（總共／跑腳本／排版／樣式重算）、排版和樣式重算各幾次
     · 每一頁（含被蓋住的頁）每秒被叫醒幾次：requestAnimationFrame、setInterval、setTimeout，是哪個檔案開的
     · 每一頁每秒被改寫幾次（哪個元素的哪個屬性：沒變也照寫的會在這裡現形）
     · 正在跑的動畫有幾個、其中幾個看不見（螢幕外、透明、隱藏）、幾個交不給顯卡（動到排版／重畫的屬性，或在 SVG 裡）；掛著毛玻璃的元素有幾個；畫布多大
   場景：桌面停著、聊天（200 則）停著、聊天往上滑、蓋在別頁下面的桌面、切到背景。
   PERF_ONLY=open（搭配 PERF_MSGS=1000）：長對話——從列表點開到釘在最新一則要多久、往上滑補舊訊息順不順（每一格多久、畫面有沒有跳）、
     回到最新有沒有收回、每打一個字主線程忙多久、每補一頁多久。PERF_PROFILE=1 多印「腳本花在哪個檔案／函式」；PERF_DOM=1 印元素分布。
   PERF_INPUT=1：額外量測輸入事件到下一個 rAF 回呼，不等於畫面已完成顯示或完整 INP。
   PERF_RELOAD=1：強制寫入 IndexedDB，重載再核對訊息數和最新訊息。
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

// Select the actual Playwright engine. Never label Chromium metrics as WebKit.
const engine = process.env.PERF_BROWSER || (process.env.CHECK_WEBKIT==='1' ? 'webkit' : 'chromium');
const wk = engine==='webkit';
if (!['webkit','chromium'].includes(engine)) throw Error('Unknown PERF_BROWSER');
// Startup, ANGEL.NET, mail and schedule use only the live page. Chromium
// remains required for CDP traces, CPU emulation and sweep profiles.
if (wk && (process.env.PERF_SWEEP || process.env.PERF_ONLY==='startup' && process.env.START_DIAGNOSTICS ||
    !['stream','stream-load','group','memory','park','inbox','startup','mail','schedule','angel','stickers'].includes(process.env.PERF_ONLY)))
  throw Error('This performance scenario needs Chromium');
if (wk && ['mail','schedule','angel','stickers'].includes(process.env.PERF_ONLY) && Number(process.env.PERF_CPU||1)!==1)
  throw Error('Use PERF_CPU=1 for WebKit mail, schedule and ANGEL.NET checks.');
if (wk && process.env.PERF_ONLY==='stream-load' && (process.env.FLOW_TOUCH==='1' || Number(process.env.PERF_CPU||1)!==1))
  throw Error('WebKit cannot emulate CDP touch or CPU throttling. Use the wheel without a CPU limit.');
async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m[engine] || m.default?.[engine]; } catch (e) { /* 試下一個 */ }
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install '+engine);
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
const weak=process.env.PERF_ONLY==='network' ? await import('./network.mjs') : null;
function serve() {
  const srv = createServer((req, res) => {
    if(weak && req.method==='POST' && req.url==='/test-stream')return weak.stream(req,res);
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
  const handle = async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'char-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const wantsJson = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    const all = JSON.stringify(msgs);
    LLM.calls.push({ sys, all, json: wantsJson, stream: !!body.stream });
    const text = LLM.day && sys.includes('你負責替小說角色安排真實') ? LLM.day :
      /整理長期記憶/.test(sys) ? (LLM.memo || '{}') : wantsJson ? '{}' : (body.stream && /「小雪」/.test(sys) ? replyFor(msgs) : '嗯，我在。');   // 生成記憶的草稿：LLM.memo（沒設就回空的，走「先放原話」）
    if (body.stream) {
      const sse = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
        'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  };
  if(weak){
    // Avoid enabling network interception on the measured loopback stream.
    await ctx.exposeFunction('__auxiliaryModel',(url,method,body)=>handle({
      request:()=>({url:()=>url,method:()=>method,postData:()=>body}),
      fulfill:r=>r
    }));
  }else await ctx.route('**/' + MOCK_HOST + '/**',handle);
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
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', ...(wk && process.env.PERF_ONLY!=='stream-load' ? {hasTouch:true,isMobile:true,deviceScaleFactor:2} : {}), serviceWorkers: 'block' });
  if (['stream','stream-load'].includes(process.env.PERF_ONLY)) {
    // The mock registered below takes priority. Refuse every other remote resource.
    await ctx.route('**/*',route=>new URL(route.request().url()).origin===BASE?route.continue():route.abort());
  }
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  // 不自動跳出「先建立角色」、不看開場（這裡自己打開角色創建）
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1':'1', 'warmth.guide.offer.v1':'1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  if (process.env.CHAT_STYLE) ls['warmth.chat.look.style'] = process.env.CHAT_STYLE;   // 換一種聊天排版跑同一套（mono、pixel、night…，見 os/chat-styles.js）
  // The timer-stack profiler is not consumed by the stream-load test.
  // Capturing Error.stack on every input callback contaminates frame timings.
  if (process.env.PERF_ONLY !== 'stream-load') await ctx.addInitScript(PROBE);
  if(weak)await ctx.addInitScript(weak.route,MOCK_HOST);
  if(process.env.PERF_ONLY==='park' || (process.env.PERF_ONLY==='stickers' && process.env.PERF_RAM)) await ctx.addInitScript((memory)=>{
    Object.defineProperty(navigator,'deviceMemory',{value:memory||undefined});
  },Number(process.env.PERF_RAM??8));
  if(['stream','group','stream-load'].includes(process.env.PERF_ONLY)) await ctx.addInitScript((await import('./stream.mjs')).installStreamFixture, MOCK_HOST);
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

/** 這段時間裡腳本花在哪：照「函式自己」的時間排（PERF_PROFILE=1 才量，會拖慢一點） */
async function profile(c, label, during) {
  if (!process.env.PERF_PROFILE) return during();
  await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 200 }); await c.send('Profiler.start');
  const out = await during();
  const { profile: pr } = await c.send('Profiler.stop');
  const dt = pr.timeDeltas || [], self = {}, byFile = {}; let total = 0;
  const node = {}; pr.nodes.forEach((n) => { node[n.id] = n; });
  (pr.samples || []).forEach((id, i) => { const n = node[id], cf = n.callFrame, d = (dt[i] || 0) / 1000; if (/^\((idle|program|garbage collector)\)$/.test(cf.functionName) && cf.functionName !== '(garbage collector)') return; const file = (cf.url || '').split('/').pop().split('?')[0] || '(內建)'; const k = (cf.functionName || '(匿名)') + ' ' + file + ':' + (cf.lineNumber + 1); self[k] = (self[k] || 0) + d; byFile[file] = (byFile[file] || 0) + d; total += d; });
  const top = (bag, n) => Object.entries(bag).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => '    ' + v.toFixed(0).padStart(5) + ' 毫秒  ' + k).join('\n');
  console.log('  ▸ 腳本花在哪（' + label + '，共 ' + total.toFixed(0) + ' 毫秒）· 照檔案：\n' + top(byFile, 10) + '\n  ▸ 照函式：\n' + top(self, 22));
  if (process.env.PERF_STACKS) {
    const parents = {}, stacks = {};
    for (const n of pr.nodes) for (const child of n.children || []) parents[child] = n.id;
    for (const [i,id] of (pr.samples || []).entries()) {
      if (!/^(getClientRects|querySelectorAll|getAnimations|tick|gapOf|removeChild)$/.test(node[id].callFrame.functionName)) continue;
      const parts = [];
      for (let ptr=id; ptr && parts.length < 4; ptr=parents[ptr]) {
        const f=node[ptr].callFrame;
        parts.push((f.functionName||'-')+' '+(f.url||'').split('/').pop().split('?')[0]+':'+(f.lineNumber+1));
      }
      const trace = parts.join(' ← ');
      stacks[trace] = (stacks[trace] || 0) + (dt[i]||0)/1000;
    }
    console.log('  ▸ 呼叫位置\n'+top(stacks,14));
  }
  await c.send('Profiler.disable');
  return out;
}

/* ---- 長對話：點開到釘在最新一則要多久、卡住主線程多久、頁面上有多少元素；再往上滑，看更早的補得順不順、回到最新有沒有收回 ----
   PERF_ONLY=open PERF_MSGS=1000 */
async function openLong(p, c, mf, N) {
  const els = () => mf.evaluate(() => ({ all: document.querySelectorAll('*').length, list: document.querySelectorAll('#msglist *').length, rows: document.querySelectorAll('#msglist [data-xmid]').length, bub: document.querySelectorAll('.xp-bub').length }));
  await mf.evaluate(() => { WOS.instance().setState({ view: 'inbox' }); }); await sleep(1500);
  await mf.evaluate(() => { window.__lt = 0; try { window.__lto = new PerformanceObserver((l) => { l.getEntries().forEach((e) => { window.__lt += Math.max(0, e.duration - 50); }); }); window.__lto.observe({ entryTypes: ['longtask'] }); } catch (e) { /* 沒有就算了 */ } });
  const m0 = await metrics(c);
  const openOnce = () => mf.evaluate(() => new Promise((done) => {
    const I = WOS.instance(), t0 = performance.now(); let okAt = 0;
    I.openChat(I.state.who);
    const tick = () => { const el = document.getElementById('msglist'), now = performance.now(); const pinned = el && el.querySelector('.xp-bub') && el.scrollHeight - el.scrollTop - el.clientHeight < 3 && getComputedStyle(el.closest('.cr-room') || el).visibility !== 'hidden';
      if (pinned) { if (!okAt) okAt = now; if (now - okAt > 400) return done(Math.round(okAt - t0)); } else okAt = 0;
      if (now - t0 > 20000) return done(-1); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }));
  const ms = await profile(c,'開啟聊天',openOnce);
  if (ms < 0) throw Error('聊天沒有停在最新一則');
  const m1 = await metrics(c), blocked = await mf.evaluate(() => Math.round(window.__lt || 0)), e1 = await els(), n1 = (await st(mf)).n;
  const r = OUT.open = { msgs: N, openMs: ms, taskMs: Math.round((m1.TaskDuration - m0.TaskDuration) * 1000), blockedMs: blocked, loaded: n1, els: e1 };
  console.log('\n■ 長對話（後端有 ' + N + ' 則）：從列表點開（處理器降速 ' + CPU + ' 倍）');
  console.log('  點開到釘在最新一則：' + ms + ' 毫秒｜這段時間主線程一共忙了 ' + r.taskMs + ' 毫秒、其中卡住（長任務超過 50 毫秒的部分）' + blocked + ' 毫秒');
  console.log('  已載入 ' + n1 + ' 則｜這一頁元素 ' + e1.all + ' 個（訊息列表裡 ' + e1.list + '、泡泡 ' + e1.bub + '）');
  const repeats = Number(process.env.PERF_OPEN_REPEATS || 0);
  if (repeats) {
    if (!Number.isInteger(repeats) || repeats<1 || repeats>200) throw Error('PERF_OPEN_REPEATS 應為 1 到 200');
    const samples=[];
    const latest=await mf.evaluate(()=>{const s=WOS.instance().state;return s.threads[s.who]?.at(-1)?.sid;});
    for (let i=0;i<repeats;i++) {
      await mf.evaluate(()=>WOS.instance().setState({view:'inbox'}));
      await mf.waitForFunction(()=>{
        const room=document.querySelector('.cr-room');
        return WOS.instance().state.view==='inbox' &&
          (!room || getComputedStyle(room).visibility==='hidden' || !room.getClientRects().length);
      },null,{timeout:5000});
      await mf.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>{window.__lt=0;ok();}))));
      const openMs=await openOnce();
      const item=await mf.evaluate(()=>{
        const el=document.getElementById('msglist');
        const s=WOS.instance().state, thread=s.threads[s.who];
        const last=Array.from(el?.querySelectorAll('.xp-bub')||[]).at(-1);
        return {blockedMs:Math.round(window.__lt||0),bubbles:el?.querySelectorAll('.xp-bub').length,
          last:thread?.at(-1)?.sid,rows:thread?.length,
          visible:!!last && last.getBoundingClientRect().top<el.getBoundingClientRect().bottom &&
            last.getBoundingClientRect().bottom>el.getBoundingClientRect().top && !!document.getElementById('draft')};
      });
      if(openMs<0 || !item.visible || item.last!==latest || !latest || item.rows!==n1)
        throw Error('再次開啟未能保留最後一則、筆數或可用輸入框 '+JSON.stringify({...item,latest,n1,i,openMs}));
      samples.push({openMs,...item});
    }
    const quantiles=key=>{
      const a=samples.map(o=>o[key]).sort((a,b)=>a-b);
      const at=f=>a[Math.ceil(a.length*f)-1];
      return {n:a.length,p50:at(.5),p95:at(.95),p99:at(.99),max:a.at(-1)};
    };
    r.repeated={open:quantiles('openMs'),blocked:quantiles('blockedMs'),bubbles:quantiles('bubbles')};
    console.log('  反覆離開再進入',r.repeated);
    r.repeated.samples=samples;
    if (process.env.PERF_OPEN_ONLY) return;
  }
  // 往上滑：更早的要一批一批補上來，而且畫面不能跳（每一格「離最底下多遠」不該突然變）
  const box = await p.viewportSize(); await p.mouse.move(box.width / 2, box.height / 2);
  await mf.evaluate(() => { window.__lt = 0; const el = document.getElementById('msglist'); const T = window.__trk = { on: true, jump: 0, ft: [], last: null, lt: 0 }; const tick = (t) => { if (!T.on) return; const g = el.scrollHeight - el.clientHeight - el.scrollTop; if (T.last != null) { T.jump = Math.max(T.jump, Math.abs(g - T.last)); T.ft.push(t - T.lt); } T.last = g; T.lt = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const m2 = await metrics(c), t2 = Date.now(), want = Math.min(N, n1 + 160); let n2 = n1;
  await profile(c,'連續向上滑動',async()=>{
    for (let i = 0; i < 700 && n2 < want; i++) { await p.mouse.wheel(0, -160); await sleep(28); if (i % 5 === 4) n2 = (await st(mf)).n; }
  });
  await sleep(400);
  const m3 = await metrics(c), sec = (Date.now() - t2) / 1000;
  const tr = await mf.evaluate(() => { const T = window.__trk; T.on = false; const a = T.ft.slice().sort((x, y) => x - y); const q = (f) => a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * f))].toFixed(1) : 0; return { jump: Math.round(T.jump), n: a.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), over25: a.filter(x=>x>25).length, slow: a.filter((x) => x > 50).length, blocked: Math.round(window.__lt || 0) }; });
  const e2 = await els();
  r.older = { loaded: n2, sec: +sec.toFixed(1), taskMs: +(((m3.TaskDuration - m2.TaskDuration) * 1000) / sec).toFixed(1), frame: tr, els: e2 };
  console.log('  往上滑 ' + r.older.sec + ' 秒：補到 ' + n2 + ' 則（元素 ' + e2.all + '）｜主線程每秒 ' + r.older.taskMs + ' 毫秒、卡住合計 ' + tr.blocked + ' 毫秒');
  console.log('  每一格畫面：中位數 ' + tr.p50 + ' 毫秒、最慢的 5% ' + tr.p95 + ' 毫秒、最久 ' + tr.max + ' 毫秒；超過 50 毫秒的有 ' + tr.slow + ' 格（共 ' + tr.n + ' 格）｜畫面最大跳動 ' + tr.jump + 'px（滾輪一步 160px）');
  // 回到最新：收回只留 60 則
  await mf.evaluate(() => { const b = document.querySelector('.yw-newmsg'); if (b && !b.hidden) b.click(); });
  let n3 = n2; for (let i = 0; i < 40; i++) { await sleep(200); n3 = (await st(mf)).n; if (n3 <= 62) break; }
  r.trimmed = { loaded: n3, els: (await els()).all };
  console.log('  回到最新之後：留 ' + n3 + ' 則（元素 ' + r.trimmed.els + '）');
  if (process.env.PERF_DOM) {
    const dom = await mf.evaluate(() => { const I = WOS.instance(), v = I.renderVals(); const root = document.querySelector('[data-wos-root]') || document.body; const out = [];
      const walk = (el, depth) => { for (const c of el.children) { const n = c.querySelectorAll('*').length + 1; if (n >= 40) { out.push('  '.repeat(depth) + n + ' ' + c.tagName.toLowerCase() + (c.id ? '#' + c.id : '') + (typeof c.className === 'string' && c.className ? '.' + c.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + (getComputedStyle(c).visibility === 'hidden' ? ' 〔藏著〕' : '')); if (depth < 3 && c.id !== 'msglist') walk(c, depth + 1); } } };
      walk(root, 0);
      const lens = {}; const walkV = (o, p, d) => { if (!o || typeof o !== 'object' || d > 2) return; for (const k of Object.keys(o)) { const x = o[k]; if (Array.isArray(x)) { if (x.length >= 6) lens[p + k] = x.length; } else if (x && typeof x === 'object' && !x.$$typeof) walkV(x, p + k + '.', d + 1); } }; walkV(v, '', 0);
      return { tree: out, lens }; });
    console.log('  DOM 分布：\n' + dom.tree.join('\n') + '\n  清單長度：' + JSON.stringify(dom.lens));
  }
  if (process.env.PERF_VMDIFF) {
    const diff = await mf.evaluate(() => { const I = WOS.instance();
      const eqv = (a, b, d, path, out) => { if (a === b) return true; const ta = typeof a; if (ta !== typeof b) { out.push(path + ' 型別'); return false; } if (ta === 'function') { if (d > 0) out.push(path + ' fn(深)'); return d === 0; } if (!a || !b || ta !== 'object') { out.push(path); return false; } if (d > 4) { out.push(path + ' 太深'); return false; }
        if (a.$$typeof || b.$$typeof) { out.push(path + ' ReactEl'); return false; }
        const ka = Object.keys(a), kb = Object.keys(b); if (ka.length !== kb.length) { out.push(path + ' keys'); return false; } let okk = true; for (const k of ka) { if (!eqv(a[k], b[k], d + 1, path + '.' + k, out)) okk = false; } return okk; };
      const v1 = I.renderVals(); I.setState({ draft: 'x' }); const v2 = I.renderVals(); I.setState({ draft: '' });
      const bad = {}; let same = 0; v1.msgs.forEach((m, i) => { const o = []; if (eqv(m, v2.msgs[i], 0, 'm', o)) same++; else o.forEach((k) => { bad[k] = (bad[k] || 0) + 1; }); });
      const roots = {}; ['t', 'dz', 'npc'].forEach((k) => { const o = []; roots[k] = eqv(v1[k], v2[k], 0, k, o) ? 'same' : o.slice(0, 8); });
      const fnKeys = {}; v1.msgs.forEach((m) => Object.keys(m).forEach((k) => { if (typeof m[k] === 'function') fnKeys[k] = 1; }));
      return { rows: v1.msgs.length, same, bad, roots, keys: Object.keys(v1.msgs[v1.msgs.length - 1]).length, fnKeys: Object.keys(fnKeys), dzType: typeof v1.dz, npcType: typeof v1.npc, tFns: Object.keys(v1.t || {}).filter((k) => typeof v1.t[k] === 'function'), dzKeys: v1.dz && typeof v1.dz === 'object' ? Object.keys(v1.dz).slice(0, 30) : null }; });
    console.log('  VM 比對：', JSON.stringify(diff, null, 1));
  }
  // 打字：每打一個字主線程要忙多久（聊天室每次改狀態都會重畫，則數多了會不會拖慢打字）
  async function inputFrames(){
    await mf.click('#draft');
    await sleep(300);
    await mf.evaluate(()=>{
      const values=window.__inputFrames=[];
      const f=window.__inputProbe=ev=>{
        if(ev.target.id!=='draft') return;
        const at=performance.now();
        requestAnimationFrame(()=>values.push(performance.now()-at));
      };
      document.addEventListener('input',f,true);
    });
    const text='落日把雲染成橙紅色。今晚的海面有幾盞漁火，還有一座燈塔，波浪在沙灘上輕輕地唱歌。';
    for (const ch of text) { await p.keyboard.insertText(ch); await sleep(70); }
    await mf.waitForFunction(n=>window.__inputFrames.length>=n, text.length,{timeout:10000});
    const times=await mf.evaluate(()=>{
      document.removeEventListener('input',window.__inputProbe,true);
      return window.__inputFrames;
    });
    ok(await mf.inputValue('#draft')===text,'所有輸入完整保留');
    await mf.fill('#draft','');
    await sleep(300);
    times.sort((a,b)=>a-b);
    const q=p=>+times[Math.ceil(times.length*p)-1].toFixed(1);
    return {n:times.length,p50:q(.5),p95:q(.95),p99:q(.99)};
  }
  const typeCost = async (label) => { await mf.click('#draft'); await sleep(300); const a = await metrics(c); await profile(c, '打 12 個字', async () => { for (const ch of '今天晚上想吃什麼好呢我想想') { await p.keyboard.insertText(ch); await sleep(120); } }); const b = await metrics(c); await mf.fill('#draft', ''); await sleep(200);
    const per = (k) => +(((b[k] - a[k]) * 1000) / 12).toFixed(1); const o = { n: (await st(mf)).n, taskMs: per('TaskDuration'), scriptMs: per('ScriptDuration'), layoutMs: per('LayoutDuration'), styleMs: per('RecalcStyleDuration') };
    console.log('  打字（' + label + '，' + o.n + ' 則）：每個字主線程 ' + o.taskMs + ' 毫秒（腳本 ' + o.scriptMs + '、排版 ' + o.layoutMs + '、樣式 ' + o.styleMs + '）'); return o; };
  r.type60 = await typeCost('只裝最新的');
  if(process.env.PERF_INPUT) r.input60 = await inputFrames();
  // 每補一頁要多久（從要資料到畫面畫好），看是不是越補越慢
  await mf.evaluate(() => { const el = document.getElementById('msglist'); WOS.chatScroll.release(); el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight - 900); });
  await sleep(300);
  const pages = await mf.evaluate(async () => { const I = WOS.instance(), out = []; const fr = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (let k = 0; k < 6; k++) { const t0 = performance.now(); const n = await I.__loadOlder(I.state.who); await fr(); out.push({ add: n, total: (I.state.threads[I.state.who] || []).length, ms: Math.round(performance.now() - t0) }); if (!n) break; }
    return out; });
  const pm0 = await metrics(c);
  const one = await mf.evaluate(async () => { const I = WOS.instance(); const fr = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const t0 = performance.now(); const n = await I.__loadOlder(I.state.who); await fr(); return { add: n, total: (I.state.threads[I.state.who] || []).length, ms: Math.round(performance.now() - t0) }; });
  const pm1 = await metrics(c); const d = (k) => Math.round((pm1[k] - pm0[k]) * 1000);
  console.log('  其中一頁拆開看（到 ' + one.total + ' 則，' + one.ms + ' 毫秒）：主線程 ' + d('TaskDuration') + '（腳本 ' + d('ScriptDuration') + '、排版 ' + d('LayoutDuration') + '、樣式 ' + d('RecalcStyleDuration') + '）');
  r.type300 = await typeCost('翻了很多舊的');
  if(process.env.PERF_INPUT) r.input300 = await inputFrames();
  r.pages = pages;
  console.log('  每補一頁（要資料＋重畫）：' + pages.map((x) => '到 ' + x.total + ' 則 ' + x.ms + ' 毫秒').join('、'));
  await mf.evaluate(() => { const el = document.getElementById('msglist'); el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); }); await sleep(600);
  await shot(p, 'open-older');
}

async function run() {
  const { ctx, p, errs } = await open(390, 844);
  const c = wk ? null : await ctx.newCDPSession(p);
  if (c) await c.send('Performance.enable');
  if(process.env.PERF_ONLY==='startup'){
    const report=await (await import('./startup.mjs')).verifyStartup({p,errs});
    if(process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT),JSON.stringify(report,null,2)+'\n');
    await ctx.close();
    return;
  }
  if(process.env.PERF_ONLY==='mail'){
    const report=await (await import('./mail.mjs')).verifyMail({p,api,page,errs});
    if(process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT),JSON.stringify(report,null,2)+'\n');
    await ctx.close();
    return;
  }
  if(process.env.PERF_ONLY==='schedule'){
    const report=await (await import('./schedule.mjs')).verifySchedule({p,api,page,errs});
    if(process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT),JSON.stringify(report,null,2)+'\n');
    await ctx.close();
    return;
  }
  if(process.env.PERF_ONLY==='angel'){
    await (await import('./angel.mjs')).verifyAngel({p,api,page,errs,shot});
    await ctx.close();
    return;
  }
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'perf-dummy', model: 'perf-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  LLM.replies.push(['', '嗯，我在。']);
  const fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天在路上看到一家新開的甜品店，下次可以去看看。');
  if (process.env.PERF_SWEEP) { await home(p); await sweep(p, c); if (process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT), JSON.stringify(OUT, null, 1)); await ctx.close(); return; }
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  const gifTest=process.env.PERF_ONLY==='stickers'?await import('./stickers.mjs'):null;
  const seed=gifTest && await gifTest.seedStickers(p);
  await fr.click('[data-act="cs-chat"]');
  let mf = await waitFrame(p, 'Main.dc.html');
  const cid = await convId(p), ch = await byName(p, '小雪');
  // The inbox keeps an offscreen textarea mounted. Only start once the
  // character navigation has actually reached the intended conversation.
  await mf.waitForFunction(cid=>window.WOS?.instance()?.__viewingConv?.()===cid &&
    document.querySelector('#msglist .xp-bub'),cid,{timeout:30000});
  if(process.env.PERF_ONLY==='park') {
    const result=await (await import('./chat-park.mjs')).verifyPark({p,mf,cid,errs,ram:Number(process.env.PERF_RAM??8)});
    if(process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT),JSON.stringify(result,null,2)+'\n');
    await ctx.close();
    return;
  }
  if(process.env.PERF_ONLY==='memory') {
    const result=await (await import('./memory.mjs')).verifyMemories({p,mf,cid,ch,api,page,errs,shot});
    if(process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT), JSON.stringify(result,null,2)+'\n');
    await ctx.close();
    return;
  }
  if(weak){
    const result=await weak.verifyNetwork({p,mf,c,cid,api,errs});
    if(process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT),JSON.stringify(result,null,2)+'\n');
    await ctx.close();
    return;
  }
  if(gifTest){
    const result=await gifTest.verifyStickers({p,mf,c,errs,seed});
    if(process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT),JSON.stringify(result,null,2)+'\n');
    await ctx.close();
    return;
  }
  if(process.env.PERF_ONLY==='stream-load'){
    if (!Number.isFinite(CPU) || CPU < 1) throw new Error('PERF_CPU must be at least 1');
    // This scenario returns before the normal suite's setCPUThrottlingRate.
    // Apply and record the requested rate here, on the actual page session.
    if (c) {
      await c.send('Emulation.setCPUThrottlingRate', { rate: CPU });
      console.log('stream-load Chromium CPU throttle',CPU);
    }
    const metrics=await (await import('./stream-load.mjs')).verifyLoad({p,mf,cid,ch,api,errs,LLM});
    metrics.cpuThrottle=wk?null:CPU;
    metrics.engine=engine;
    metrics.browser=BR.version();
    metrics.gesturesMode=process.env.FLOW_TOUCH==='1'?'touch':'wheel';
    if(process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT),JSON.stringify(metrics,null,2)+'\n');
    await ctx.close();
    return;
  }
  if(process.env.PERF_ONLY==='group') {
    await (await import('./group.mjs')).verifyGroup({p,mf,cid,ch,api,page,errs});
    await ctx.close();
    return;
  }
  if(process.env.PERF_ONLY==='inbox') {
    await (await import('./inbox.mjs')).verifyInbox({p,mf,cid,ch,errs});
    await ctx.close();
    return;
  }
  if(process.env.PERF_ONLY==='stream') {
    await (await import('./stream.mjs')).verifyStream({p,mf,cid,api,errs});
    await ctx.close();
    return;
  }
  // 補 200 則（長短不一），不觸發回覆
  const N = Number(process.env.PERF_MSGS || 200);
  // 隔離的測試資料庫。測讀取時排除 10,000 次手動補記事件，原有的逐筆壓力測試仍是預設。
  const seedStart=Date.now();
  const seeded = process.env.PERF_FIXTURE === 'sqlite' ? await p.evaluate(([cid, who, n]) => {
    const db = window.YWVecMemApp.db;
    const start = Math.max(Date.now(), db.get("SELECT MAX(created_at) AS t FROM messages WHERE conversation_id=?", cid).t);
    db.tx(() => {
      for (let i=1; i<=n; i++) {
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,variant,meta) VALUES(?,?,?,?,?,?,0,'{}')",
          'perf_'+i, cid, i%2 ? 'user' : who, 'text', '第'+i+'則 '+'午後散步去看海。'.repeat(1+i%7), start+i);
      }
      db.run('UPDATE conversations SET last_message_at=?,last_read_at=? WHERE id=?',start+n,start+n,cid);
    });
    return db.get("SELECT COUNT(*) AS n FROM messages WHERE conversation_id=? AND id GLOB 'perf_*'",cid).n;
  }, [cid,ch.id,N]) : await p.evaluate(async ([cid, chId, N]) => { let n = 0; const L = ['好', '嗯嗯，我也這麼覺得', '今天下班路上看到一隻橘貓趴在機車坐墊上曬太陽，整個攤成一片，路過的人都在拍牠。', '晚餐想吃什麼？', '那家店的布丁真的很好吃，下次一起去，我請你。順便去旁邊的書店逛一下，你上次說想找的那本應該有。', '哈哈哈']; for (let i = 0; i < N; i++) { const r = await fetch('/api/conversations/' + cid + '/insert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ as: i % 2 ? chId : 'user', text: L[i % L.length] + '（' + (i + 1) + '）' }) }); if (r.ok) n++; } return n; }, [cid, ch.id, N]);
  OUT.seed={kind:process.env.PERF_FIXTURE==='sqlite'?'sqlite':'api',count:seeded,ms:Date.now()-seedStart};
  console.log('建立資料',OUT.seed);
  ok(seeded === N, '（準備）補了 ' + N + ' 則訊息', seeded);
  await mf.evaluate(() => { const I = WOS.instance(); return I.__live && I.__live.reload && I.__live.reload(); }); await sleep(2500);
  const n0 = (await st(mf)).n; console.log('  聊天裡現在有 ' + n0 + ' 則；畫面上的泡泡 ' + await mf.evaluate(() => document.querySelectorAll('.xp-bub').length) + ' 個');
  await c.send('Emulation.setCPUThrottlingRate', { rate: CPU });

  if (process.env.PERF_ONLY === 'search') {
    OUT.search=await (await import('./search.mjs')).verifySearch({p,mf,cid,N,errs});
    if(process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT),JSON.stringify(OUT,null,2)+'\n');
    await ctx.close();
    return;
  }
  if (process.env.PERF_ONLY === 'open') {
    await openLong(p, c, mf, N);
    if(process.env.PERF_RELOAD){
      await c.send('Emulation.setCPUThrottlingRate',{rate:1});
      const check=async()=>p.evaluate(cid=>{
        const db=window.YWVecMemApp.db;
        return {count:db.get('SELECT COUNT(*) n FROM messages WHERE conversation_id=?',cid).n,
          last:db.get('SELECT id FROM messages WHERE conversation_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1',cid).id};
      },cid);
      const before=await check();
      await p.evaluate(()=>window.__yuwenLocal.flush());
      await boot(p);
      await p.waitForFunction(()=>!!window.YWVecMemApp?.db);
      const after=await check();
      OUT.reloaded={count:after.count,latestUnchanged:before.last===after.last};
      ok(before.count>=N && after.count===before.count && after.last===before.last,'重新載入後的資料庫筆數和最後一筆完全相符',OUT.reloaded);
    }
    ok(!errs.length, '沒有程式錯誤', errs.slice(0, 4)); if (process.env.PERF_OUT) writeFileSync(resolve(process.env.PERF_OUT), JSON.stringify(OUT, null, 1)); await ctx.close(); return; }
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

const driver = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await driver.launch(wk ? {} : { executablePath: process.env.CHROMIUM_PATH, args: ['--autoplay-policy=no-user-gesture-required'] });
if (BR.browserType().name()!==engine) throw Error("Unexpected browser");
console.log("Browser",engine,BR.version());
try { await run(); } catch (e) { fail++; failed.push('量測中斷：' + (e && e.message)); console.error(e); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
if (fail) console.log('沒過的：\n  ' + failed.join('\n  '));
process.exit(fail ? 1 : 0);
