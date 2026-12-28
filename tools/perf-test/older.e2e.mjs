#!/usr/bin/env node
/* 長對話：只裝最新 60 則，往上翻再補 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/perf-test/older.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置）
   檢查 os/adapt/chat.js 的 __loadOlder／__trimThread 和 os/chat-scroll.js 的「往上翻再補」：
   打開 340 則的對話只裝最新 60 則、釘在最新一則；往上滑快到頂時一頁一頁補更早的，畫面不跳、
   順序對、不重複不漏，補到第一則就不再問；回到最新或離開聊天室會收回只留 60 則；
   停在最新聊天時不會亂補；多選時不收。
   順便檢查 os/chat-ops.js 的「引用框的毛玻璃只給看得見的」和多選小圓圈不用毛玻璃。
   測試架子跟 tools/chat-ops-test 是同一套。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'rest-'));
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





/* ================= 看不見的動畫先歇著 ================= */
const anims = (fr) => fr.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation).map((a) => { const t = a.effect.target; let inf = false; try { inf = a.effect.getComputedTiming().iterations === Infinity; } catch (e) { inf = false; } let vis = true; try { vis = t.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); } catch (e) { vis = true; } return { n: a.animationName, st: a.playState, inf, vis, id: t.id || '', cls: typeof t.className === 'string' ? t.className : '' }; }));
const waitA = async (fr, fn, ms) => { for (let i = 0; i < (ms || 24); i++) { const l = await anims(fr); const v = fn(l); if (v) return v; await sleep(125); } return null; };

const listInfo = (mf) => mf.evaluate(() => { const el = document.getElementById('msglist'), I = WOS.instance(), th = I.state.threads[I.state.who] || []; return { n: th.length, top: Math.round(el.scrollTop), gap: Math.round(el.scrollHeight - el.clientHeight - el.scrollTop), h: el.clientHeight, bub: el.querySelectorAll('.xp-bub').length, stick: WOS.chatScroll.state().stick }; });
const texts = (mf) => mf.evaluate(() => { const I = WOS.instance(); return (I.state.threads[I.state.who] || []).map((m) => m.text || (m.voice && m.voice.tx) || ''); });   // TA 的回覆常變成語音訊息：字在 voice.tx
/** 開始記每一格畫面：離最底下多遠（補舊訊息時這個數字不該突然跳） */
const track = (mf) => mf.evaluate(() => { const el = document.getElementById('msglist'); const T = window.__trk = { on: true, jump: 0, slow: 0, n: 0, last: null, lt: 0 }; const tick = (t) => { if (!T.on) return; const g = el.scrollHeight - el.clientHeight - el.scrollTop; if (T.last != null) { T.jump = Math.max(T.jump, Math.abs(g - T.last)); if (t - T.lt > 50) T.slow++; } T.last = g; T.lt = t; T.n++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
const untrack = (mf) => mf.evaluate(() => { const T = window.__trk || {}; T.on = false; return { jump: Math.round(T.jump || 0), slow: T.slow || 0, frames: T.n || 0 }; });
/** 用滑鼠滾輪往上滑（小步，像手指慢慢滑），直到載入的則數到 want 或滑不動 */
async function wheelUp(p, mf, want, max) {
  for (let i = 0; i < (max || 400); i++) { await p.mouse.wheel(0, -160); await sleep(28); if (i % 3 === 2) { const s = await listInfo(mf); if (s.n >= want) return s; } }
  return listInfo(mf);
}

async function run() {
  console.log('\n長對話：只裝最新 60 則，往上翻再補');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'older-dummy', model: 'older-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  const fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天在路上看到一家新開的甜品店，下次可以去看看。');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2500);
  const checkAge=async label=>ok(await mf.evaluate(()=>{
    const rows=Array.from(document.getElementById('msglist').children);
    return rows.length>5 && rows.every((el,i)=>{
      const left=rows.length-i;
      return el.getAttribute('data-chat-age')===(left>5?'older':left===5?'fifth':null);
    });
  }),label);
  const cid = await convId(p), ch = await byName(p, '小雪');
  const N = 340;
  const seeded = await p.evaluate(async ([cid, chId, N]) => { let n = 0; const L = ['好', '嗯嗯，我也這麼覺得', '今天下班路上看到一隻橘貓趴在機車坐墊上曬太陽，整個攤成一片，路過的人都在拍牠。', '晚餐想吃什麼？', '那家店的布丁真的很好吃，下次帶你去，不過要早點到，不然會賣完。'];
    for (let i = 1; i <= N; i++) { const r = await fetch('/api/conversations/' + cid + '/insert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ as: i % 2 ? 'user' : chId, text: '第' + i + '則 ' + L[i % L.length] }) }); if (r.ok) n++; } return n; }, [cid, ch.id, N]);
  ok(seeded === N, '（準備）補了 ' + N + ' 則訊息', seeded);
  await mf.evaluate(() => WOS.instance().__live.reload()); await sleep(3000);

  // ---- 打開：只裝最新 60 則，釘在最新 ----
  let s = await listInfo(mf);
  eq(s.n, 60, '打開 340 則的對話，只裝最新 60 則');
  await checkAge('首次開啟只標示前段歷史，保留最新五列動畫');
  ok(s.gap <= 2 && s.stick, '釘在最新一則', s);
  let t = await texts(mf);
  ok(/^第340則/.test(t[t.length - 1]) && /^第281則/.test(t[0]), '裝的是最新的那 60 則（第 281～340 則）', [t[0], t[t.length - 1]]);
  await sleep(2500); s = await listInfo(mf);
  eq(s.n, 60, '停在最新不動：不會自己去補舊的');
  await shot(p, 'open');

  // ---- 往上滑：快到頂就補一頁，畫面不跳 ----
  const box = await p.viewportSize(); await p.mouse.move(box.width / 2, box.height / 2);
  await track(mf);
  s = await wheelUp(p, mf, 100);
  ok(s.n === 100, '往上滑快到頂：補了一頁更早的（60 → 100 則）', s);
  s = await wheelUp(p, mf, 180);
  ok(s.n >= 180, '繼續往上滑：一頁一頁再補', s);
  await sleep(400);
  let tr = await untrack(mf);
  ok(tr.jump < 420, '補的時候畫面不跳（每一格離最底下的距離最多變 ' + tr.jump + 'px，滾輪一步是 160px）', tr);
  t = await texts(mf);
  const nums = t.map((x) => { const m = /^第(\d+)則/.exec(x); return m ? +m[1] : 0; }).filter(Boolean);
  ok(nums.length === s.n && nums.every((v, i) => !i || v === nums[i - 1] + 1) && nums[nums.length - 1] === N, '順序對、沒有重複也沒有漏（第 ' + nums[0] + '～' + nums[nums.length - 1] + ' 則）', nums.slice(0, 6));
  ok(!s.stick, '這時候是在看舊訊息（沒有被拉回最新）', s);
  await shot(p, 'older');

  // ---- 一路滑到第一則：補完就不再問 ----
  let reqs = 0; const onReq = (r) => { if (/\/messages\?limit=\d+&before=/.test(r.url())) reqs++; }; p.on('request', onReq);
  s = await wheelUp(p, mf, 9999, 900);
  for (let i = 0; i < 12 && s.top > 0; i++) { await p.mouse.wheel(0, -900); await sleep(120); s = await listInfo(mf); }
  await sleep(600); s = await listInfo(mf); t = await texts(mf);
  ok(s.n >= N + 1 && /甜品店/.test(t[0]) && t.filter((x) => /^第1則/.test(x)).length === 1, '滑到頂：整段都補回來了，最上面是開場那一句（共 ' + s.n + ' 則）', [s, t[0]]);
  const skip = await mf.evaluate(async () => {
    const box = document.getElementById('msglist');
    const wait = () => new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const count = () => [...box.querySelectorAll('.cr-row .xp-bub')].filter(b=>b.checkVisibility({contentVisibilityAuto:true})).length;
    const height=box.scrollHeight, top=box.scrollTop, active=count();
    const mounted=box.querySelectorAll('.cr-row .xp-bub').length;
    const virtual=box.querySelectorAll('[data-window-mid]').length;
    box.removeAttribute('data-long-chat');
    await wait();
    const all=count(), fullHeight=box.scrollHeight;
    box.toggleAttribute('data-long-chat',true);
    await wait();
    return {active,all,height,fullHeight,mounted,virtual,after:box.scrollHeight,shift:Math.abs(box.scrollTop-top)};
  });
  console.log('長列表排版',skip);
  ok(skip.virtual>150 && skip.mounted<110 && skip.virtual+skip.mounted===skip.all,'離屏氣泡和媒體已卸載，所有列仍可定位',skip);
  ok(skip.all>250 && skip.active>0 && skip.active<skip.all/2, '離屏訊息由瀏覽器跳過渲染',skip);
  ok(skip.height===skip.fullHeight && skip.after===skip.height && skip.shift<2,'切換離屏渲染時列表等高且不跳位',skip);
  await checkAge('翻到最早一則後動畫範圍仍正確');
  ok(await mf.evaluate(() => { const I = WOS.instance(); return I.__olderEnd(I.state.who); }), '已經到第一則：記下來不再問');
  const fetched = await mf.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/messages\?limit=\d+&before=/.test(e.name)).length);
  await p.mouse.wheel(0, 300); await sleep(200); await p.mouse.wheel(0, -900); await sleep(900);
  const fetched2 = await mf.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/messages\?limit=\d+&before=/.test(e.name)).length);
  eq(fetched2, fetched, '在頂端再滑：沒有再去要資料');
  p.off('request', onReq);
  await shot(p, 'top');

  // 深層閱讀位置由使用者決定是否再翻頁。確認按下後才去讀取及定位。
  const exitRoom=async()=>{
    await mf.evaluate(()=>WOS.instance().setState({view:'inbox'}));
    await mf.waitForFunction(()=>{
      const i=WOS.instance();
      return i.state.view==='inbox' && i.state.threads[i.state.who]?.length<=62;
    },null,{timeout:7000});
  };
  const reopen=async()=>{
    await mf.evaluate(()=>{ const i=WOS.instance(); i.openChat(i.state.who); });
    await mf.waitForFunction(()=>WOS.instance().state.view==='chat' && !!document.getElementById('msglist'));
  };
  const deep = await mf.evaluate(()=>JSON.parse(sessionStorage.getItem('warmth.local.chat.positions.v1')||'[]').at(-1));
  ok(deep?.depth>300,'深層位置可跨頁保留',deep);
  await exitRoom();
  await reopen();
  const readAgain=mf.locator('.yw-read-again');
  await readAgain.waitFor({state:'visible',timeout:5000});
  await sleep(400);
  s=await listInfo(mf);
  ok(s.n===60 && s.stick && s.gap<=2,'離最新超過 300 則，重開時只載入最新一頁',s);
  await readAgain.click();
  await p.mouse.move(box.width / 2, box.height / 2);
  await mf.waitForFunction(sid=>{
    const i=WOS.instance(),m=i.state.threads[i.state.who].find(x=>x.sid===sid);
    const el=document.getElementById('msglist');
    const row=m && el.querySelector('[data-xmid="'+CSS.escape(String(m.id))+'"]');
    return row && row.getBoundingClientRect().top<el.getBoundingClientRect().bottom &&
      row.getBoundingClientRect().bottom>el.getBoundingClientRect().top;
  },deep.sid,{timeout:8000});
  s=await listInfo(mf);
  ok(!s.stick && s.n>=deep.depth && !await readAgain.count(),'點回上次閱讀後，才翻頁到原訊息',s);

  // ---- 回到最新：收回只留 60 則 ----
  ok(await mf.evaluate(() => { const b = document.querySelector('.yw-newmsg'); if (!b || b.hidden) return false; b.click(); return true; }), '看舊訊息時有「回到最新」按鈕');
  for (let i = 0; i < 40; i++) { await sleep(200); s = await listInfo(mf); if (s.n === 60) break; }
  eq(s.n, 60, '回到最新之後：收回只留最新 60 則');
  await sleep(500); s = await listInfo(mf); t = await texts(mf);
  ok(s.gap <= 2 && s.stick && /^第340則/.test(t[t.length - 1]) && /^第281則/.test(t[0]), '收回後還是釘在最新一則、內容是最新的 60 則', [s, t[0], t[t.length - 1]]);
  ok(await mf.evaluate(() => { const el = document.getElementById('msglist'), b = [...el.querySelectorAll('.xp-bub')].pop(), r = b.getBoundingClientRect(), R = el.getBoundingClientRect(); return r.bottom <= R.bottom + 2 && r.top >= R.top; }), '最新那一則看得到');
  // 收回之後還能再往上補
  s = await wheelUp(p, mf, 100);
  ok(s.n === 100, '收回之後再往上滑：一樣補得回來', s);

  // ---- 多選時不收（選到的舊訊息不能憑空消失） ----
  await mf.evaluate(() => { WOS.root().classList.add('xo-multi'); const el = document.getElementById('msglist'); el.scrollTop = el.scrollHeight; });
  await p.mouse.wheel(0, 2000); await sleep(400);
  s = await wheelUp(p, mf, 140);   // 再補到超過門檻
  await mf.evaluate(() => { const el = document.getElementById('msglist'); el.scrollTop = el.scrollHeight; }); await p.mouse.wheel(0, 4000);
  await sleep(2200); s = await listInfo(mf);
  ok(s.n >= 140 && s.stick, '多選模式下回到最新：不收', s);
  ok(await mf.evaluate(() => { const b = document.querySelector('#msglist .cr-row [data-xmid]:not(.xp-meta):not(.xp-vtt)'), cs = b && getComputedStyle(b, '::after'); return !!cs && cs.content !== 'none' && (cs.backdropFilter || cs.webkitBackdropFilter || 'none') === 'none'; }), '多選的小圓圈（每則一個）不用毛玻璃');
  await mf.evaluate(() => { WOS.root().classList.remove('xo-multi'); }); await p.mouse.wheel(0, -40); await sleep(100); await p.mouse.wheel(0, 400);
  for (let i = 0; i < 30; i++) { await sleep(200); s = await listInfo(mf); if (s.n === 60) break; }
  eq(s.n, 60, '離開多選後回到最新：收回 60 則');

  // ---- 看舊訊息時送出一句：跳到最新、收回 ----
  s = await wheelUp(p, mf, 140);
  ok(s.n >= 140 && !s.stick, '（準備）再往上補到 140 則以上', s);
  LLM.replies.push(['我回來了', '歡迎回來。']);
  await sendText(mf, '我回來了');
  for (let i = 0; i < 60; i++) { await sleep(250); t = await texts(mf); if (t.some((x) => /歡迎回來/.test(x))) break; }
  ok(t.some((x) => /歡迎回來/.test(x)), '看舊訊息時送出一句：TA 有回');
  for (let i = 0; i < 30; i++) { await sleep(200); s = await listInfo(mf); if (s.n <= 62) break; }
  t = await texts(mf);
  ok(s.n <= 62 && s.gap <= 2 && /歡迎回來/.test(t[t.length - 1]), '送出後跳到最新、收回（' + s.n + ' 則），最後一則是 TA 的回覆', [s, t.slice(-2)]);

  // ---- 離開聊天室：收回 ----
  s = await wheelUp(p, mf, 140);
  ok(s.n >= 140, '（準備）再往上補到 140 則以上', s);
  const reading = () => mf.evaluate(() => {
    const I=WOS.instance(), rows=I.state.threads[I.state.who], el=document.getElementById('msglist');
    const box=el.getBoundingClientRect();
    for(const node of el.querySelectorAll('[data-xmid]')){
      const r=(node.closest('.cr-row')||node).getBoundingClientRect();
      if (r.height && r.bottom>box.top+2 && r.top<box.bottom) {
        const m=rows.find(m=>String(m.id)===node.dataset.xmid);
        if (m?.sid) return {sid:m.sid,offset:r.top-box.top};
      }
    }
    return null;
  });
  await sleep(550);
  const beforeExit=await reading();
  const stored=await mf.evaluate(()=>JSON.parse(sessionStorage.getItem('warmth.local.chat.positions.v1')||'[]').at(-1));
  ok(beforeExit && beforeExit.sid===stored?.sid && !Object.hasOwn(stored,'text'),
    '只存對話、訊息識別碼與位置，不儲存對話原文',[beforeExit,stored]);
  await mf.evaluate(() => WOS.instance().setState({ view: 'inbox' }));
  for (let i = 0; i < 30; i++) { await sleep(200); s = await listInfo(mf); if (s.n <= 62) break; }
  ok(s.n <= 62, '離開聊天室（回到列表）：收回只留最新的', s);
  await mf.evaluate(() => { const I = WOS.instance(); I.openChat(I.state.who); }); await sleep(1500);
  const afterReturn=await reading();
  s=await listInfo(mf);
  ok(beforeExit && afterReturn && beforeExit.sid===afterReturn.sid && Math.abs(beforeExit.offset-afterReturn.offset)<5 && !s.stick,
    '從列表回到相同訊息、欄位偏移小於 5px',[beforeExit,afterReturn,s]);
  await mf.evaluate(()=>document.querySelector('.yw-newmsg:not(.yw-read-again)')?.click());
  for(let i=0;i<40;i++){await sleep(200);s=await listInfo(mf);if(s.n<=62 && s.stick && s.gap<=2)break;}
  ok(s.n<=62 && s.stick && s.gap<=2,'回到最新後收起歷史並清除閱讀位置',s);
  await checkAge('收起歷史後動畫範圍仍正確');
  await mf.evaluate(()=>WOS.instance().setState({view:'inbox'}));
  await mf.waitForFunction(()=>WOS.instance().state.view==='inbox');
  await mf.evaluate(()=>{const i=WOS.instance();i.openChat(i.state.who);});
  await sleep(1500);
  s = await listInfo(mf);
  ok(s.gap <= 2 && s.stick && s.n <= 62, '閱讀到最後再點進來，維持最新一則', s);
  await shot(p, 'back');

  // 在老訊息分頁尚未回來前改變閱讀意圖。收到過期的回覆時不能追加頁面或開啟預覽。
  const late = await mf.evaluate(async sid=>{
    const i=WOS.instance(), api=WOS.api;
    let release, requests=0, preview=0;
    const delayed=new Promise(done=>{release=done;});
    WOS.api=async function(path,...args){
      if (path.includes('messages?limit=100&before=')) { requests++; await delayed; }
      if (path.includes('/api/messages/')) preview++;
      return api.call(this,path,...args);
    };
    try {
      i.__xops.jump(sid);
      const el=document.getElementById('msglist');
      el.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:-60}));
      release();
      await new Promise(r=>setTimeout(r,450));
      return {requests,preview,n:i.state.threads[i.state.who].length,
        open:!!document.querySelector('.xm-peek,.xo-flash')};
    } finally { WOS.api=api; }
  },deep.sid);
  ok(late.requests===1 && late.preview===0 && late.n<=62 && !late.open,
    '手動捲動會取消未完成的引用定位，過時分頁不再寫入或開啟預覽',late);
  await mf.evaluate(()=>WOS.chatScroll.force());

  // ---- 在舊訊息那邊刪一則：重新載入要載到一樣深，畫面不能跳回最新 ----
  s = await wheelUp(p, mf, 140);
  ok(s.n >= 140 && !s.stick, '（準備）往上補到 140 則以上，停在舊訊息', s);
  await sleep(700);
  const seen = () => mf.evaluate(() => { const el = document.getElementById('msglist'), R = el.getBoundingClientRect(); const b = [...el.querySelectorAll('.xp-bub')].find((x) => { const r = x.getBoundingClientRect(); return r.top > R.top + 200; }); return b ? { tx: b.innerText.slice(0, 12), y: Math.round(b.getBoundingClientRect().top) } : null; });
  const before = await listInfo(mf), sawA = await seen();
  // 刪的是眼前那一則下面第三則（長按刪除都是刪看得到的；它上面的內容不變，所以眼前那一則不該動）
  const victim = await mf.evaluate((tx) => { const I = WOS.instance(), th = I.state.threads[I.state.who]; const k = th.findIndex((m) => (m.text || '').indexOf(tx) === 0); const m = th[k + 3]; return { sid: m.sid, text: m.text }; }, sawA.tx);
  await api(p, '/api/messages/' + victim.sid, { method: 'DELETE' });
  for (let i = 0; i < 30; i++) { await sleep(200); t = await texts(mf); if (t.indexOf(victim.text) < 0) break; }
  await sleep(600); s = await listInfo(mf); t = await texts(mf); const sawB = await seen();
  ok(t.indexOf(victim.text) < 0, '刪掉的那一則不見了');
  ok(s.n === before.n - 1 && !s.stick, '重新載入後還是一樣深（' + before.n + ' → ' + s.n + ' 則），沒有縮回最新 60 則', [before, s]);
  ok(sawA && sawB && sawA.tx === sawB.tx && Math.abs(sawA.y - sawB.y) <= 4, '眼前看的還是同一則，沒有移動', [sawA, sawB]);

  // ---- 點引用跳回很久以前的原文（原本就有的 __loadUntil）還是找得到 ----
  const far = await mf.evaluate(async () => { const I = WOS.instance(), l = await WOS.api('/api/conversations/' + I.__live.convOf[I.state.who].id + '/messages?limit=100&before=' + (I.state.threads[I.state.who][0].ts - 1)); return l[5] ? l[5].id : ''; });
  const found = await mf.evaluate((sid) => { const I = WOS.instance(); return I.__loadUntil(I.state.who, sid, 10).then((ok) => ok && I.state.threads[I.state.who].some((m) => m.sid === sid)); }, far);
  ok(far && found === true, '跳回很久以前的那一則：照樣一頁一頁載到找到為止', [far, found]);

  // ---- 引用框的毛玻璃只給看得見的 ----
  await mf.evaluate(() => { const el0 = document.getElementById('msglist'); el0.scrollTop = el0.scrollHeight; }); await sleep(400);
  await mf.evaluate(() => { const el = document.getElementById('msglist'), rows = el.querySelectorAll('.xp-bub'); const mk = (id) => { const b = document.createElement('button'); b.className = 'xq xq-out'; b.id = id; b.textContent = '小雪：測試用的引用框'; return b; };
    // 中間那一則：離最新夠遠（畫面外），捲過去又不會碰到頂端去補舊的
    rows[Math.floor(rows.length / 2)].parentElement.appendChild(mk('xq-far')); rows[rows.length - 1].parentElement.appendChild(mk('xq-near')); });
  await sleep(500);
  const glass = () => mf.evaluate(() => { const g = (id) => { const e = document.getElementById(id), cs = getComputedStyle(e); return { see: e.hasAttribute('data-see'), blur: (cs.backdropFilter || cs.webkitBackdropFilter || 'none') !== 'none' }; }; return { far: g('xq-far'), near: g('xq-near') }; });
  let gl = await glass();
  ok(gl.near.see && gl.near.blur, '畫面上看得到的引用框：有毛玻璃', gl);
  ok(!gl.far.see && !gl.far.blur, '畫面外（上面三十則）的引用框：先不開毛玻璃', gl);
  await mf.evaluate(() => { WOS.chatScroll.release(); document.getElementById('xq-far').scrollIntoView({ block: 'center' }); }); await sleep(900);
  gl = await glass();
  ok(gl.far.see && gl.far.blur && !gl.near.see && !gl.near.blur, '捲上去之後：換上面那個有毛玻璃、下面那個收掉', gl);
  await mf.evaluate(() => { document.getElementById('xq-far').remove(); document.getElementById('xq-near').remove(); });

  ok(!errs.length, '沒有程式錯誤', errs.slice(0, 4));
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--autoplay-policy=no-user-gesture-required'] });
try { await run(); } catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.error(e); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗');
if (fail) console.log('沒過的：\n  ' + failed.join('\n  '));
process.exit(fail ? 1 : 0);
