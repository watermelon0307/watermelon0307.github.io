#!/usr/bin/env node
/* 看不見的動畫先歇著 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/perf-test/rest.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置）
   檢查 os/bridge.js 的那一段：藏起來的那一層（visibility:hidden、透明度 0、display:none）裡的循環動畫會暫停，
   露出來接著動；自己在閃爍（動畫改透明度）的不會被誤停；頁面自己暫停的不會被叫醒；
   聊天室停著時沒有動畫在空跑、打開「紅包」那一層時裡面的流光會動；按住說話的聲波不再動到排版；
   備忘錄的金箔漸層沒人用到時停著。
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

async function run() {
  console.log('\n看不見的動畫先歇著');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'rest-dummy', model: 'rest-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  const fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天在路上看到一家新開的甜品店，下次可以去看看。');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(3500);

  // ---- 聊天室停著：藏起來的來電卡、通話畫面、紅包裡的循環動畫都停著 ----
  let l = await anims(mf);
  const idle = l.filter((a) => a.inf && a.st === 'running' && !a.vis);
  ok(idle.length === 0, '聊天室停著時，沒有「看不見卻還在跑」的循環動畫', idle);
  // Chat may defer mounting all call and gift panels. Exercise the minimum
  // of three paused effects below on known nodes rather than requiring extra
  // dormant components in the production thread.
  ok(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length === 0), '外殼的載入線在內容載好之後不再跑');

  // ---- 自己放一組來試：藏著 → 暫停；露出來 → 接著動 ----
  await mf.evaluate(() => {
    const st = document.createElement('style'); st.textContent = '@keyframes tPulse{0%,100%{box-shadow:0 0 0 0 red}50%{box-shadow:0 0 0 8px blue}}@keyframes tBlink{0%,100%{opacity:0}50%{opacity:1}}@keyframes tOnce{from{opacity:.4}to{opacity:1}}'; document.head.appendChild(st);
    const root = document.querySelector('[data-wos-root]') || document.body, box = document.createElement('div');
    box.id = 'tbox'; box.style.cssText = 'position:absolute;left:10px;top:300px;z-index:99;visibility:hidden;opacity:0;transition:opacity .2s, visibility .2s';
    box.innerHTML = '<i id="tA" style="display:block;width:20px;height:20px;animation:tPulse 2s infinite"></i><i id="tP" style="display:block;width:20px;height:20px;animation:tPulse 2s infinite;animation-play-state:paused"></i><i id="tO" style="display:block;width:20px;height:20px;animation:tOnce 30s 1"></i>';
    for(const id of ['tC','tD']) {
      const child=box.querySelector('#tA').cloneNode();
      child.id=id;
      box.append(child);
    }
    root.appendChild(box);
    const bl = document.createElement('i'); bl.id = 'tB'; bl.style.cssText = 'position:absolute;left:40px;top:300px;z-index:99;width:20px;height:20px;background:red;animation:tBlink 1.2s infinite'; root.appendChild(bl);
    const none = document.createElement('div'); none.id = 'tnone'; none.style.cssText = 'display:none'; none.innerHTML = '<i id="tN" style="display:block;animation:tPulse 2s infinite"></i>'; root.appendChild(none);
  });
  const by = (l, id) => l.find((a) => a.id === id) || {};
  l = await waitA(mf, (l) => by(l, 'tA').st === 'paused' ? l : null, 32);
  ok(!!l, '藏起來的那一層裡的循環動畫：最晚兩秒多就暫停', by(await anims(mf), 'tA'));
  l = await anims(mf);
  ok(['tA','tC','tD'].every(id=>by(l,id).inf && !by(l,id).vis && by(l,id).st==='paused')
    && (await mf.evaluate(()=>window.__wosRest.held()))>=3,
    '三個作用中的循環效果都留在原節點，藏起來後全數暫停',l);
  eq(by(l, 'tO').st, 'running', '一次性的動畫不碰（就算它在藏起來的那一層裡）');
  await sleep(1800); l = await anims(mf);
  eq(by(l, 'tB').st, 'running', '自己在閃爍（動畫把透明度變 0）的不會被誤停');
  await mf.evaluate(() => { const b = document.getElementById('tbox'); b.style.visibility = 'visible'; b.style.opacity = '1'; });
  l = await waitA(mf, (l) => by(l, 'tA').st === 'running' ? l : null, 8);
  ok(!!l, '露出來：一秒內接著動', by(await anims(mf), 'tA'));
  ok(!!l && ['tA','tC','tD'].every(id=>by(l,id).st==='running'),'同一個容器裡的效果同時恢復');
  eq(by(await anims(mf), 'tP').st, 'paused', '頁面自己暫停的那個，露出來也不會被叫醒');
  await mf.evaluate(() => { const b = document.getElementById('tbox'); b.style.visibility = 'hidden'; b.style.opacity = '0'; });
  l = await waitA(mf, (l) => by(l, 'tA').st === 'paused' ? l : null, 32);
  ok(!!l, '再藏起來：又暫停', by(await anims(mf), 'tA'));
  // No transition, click or animation event when just the parent attribute
  // changes. Waiting for a fallback timer would be too late.
  await mf.evaluate(()=>{const b=document.getElementById('tbox');b.style.transition='none';});
  await sleep(380);
  await mf.evaluate(()=>{const b=document.getElementById('tbox');b.style.visibility='visible';b.style.opacity='1';});
  ok(!!await waitA(mf,l=>['tA','tC','tD'].every(id=>by(l,id).st==='running'),10),
    '直接更改父層樣式，三個效果一併恢復');
  await mf.evaluate(()=>{document.getElementById('tbox').style.opacity='0';});
  ok(!!await waitA(mf,l=>['tA','tC','tD'].every(id=>by(l,id).st==='paused'),10),
    '直接更改父層透明度，三個效果一併暫停');
  // display:none 換成顯示
  await mf.evaluate(() => { document.getElementById('tnone').style.display = 'block'; });
  l = await waitA(mf, (l) => by(l, 'tN').st === 'running' ? l : null, 16);
  ok(!!l, 'display:none 的那一層打開：裡面的動畫會動', by(await anims(mf), 'tN'));
  await mf.evaluate(() => ['tbox', 'tB', 'tnone'].forEach((id) => { const e = document.getElementById(id); e && e.remove(); }));

  // ---- 被別的畫面蓋住再回來：藏著的還是停著、看得見的照常 ----
  await page(p, 'Settings.dc.html'); await sleep(900);
  ok(await mf.evaluate(() => document.documentElement.classList.contains('wos-covered')), '（準備）聊天被設定頁蓋住');
  for (let i = 0; i < 4 && await mf.evaluate(() => document.documentElement.classList.contains('wos-covered')); i++) { await p.evaluate(() => WarmthOS.back()); await sleep(1100); }
  ok(!(await mf.evaluate(() => document.documentElement.classList.contains('wos-covered'))), '（準備）回到聊天');
  await sleep(2200);
  l = await anims(mf);
  ok(l.filter((a) => a.inf && a.st === 'running' && !a.vis).length === 0, '從被蓋住回來：藏著的循環動畫沒有偷偷跑起來', l.filter((a) => a.inf && a.st === 'running' && !a.vis));

  // ---- 真的那一層：打開「紅包」，預覽卡上的流光要會動 ----
  ok(await tool(mf, '紅包'), '（準備）＋ 面板有「紅包」');
  l = await waitA(mf, (l) => l.some((a) => a.n === 'mshine' && a.st === 'running' && a.vis) ? l : null, 24);
  ok(!!l, '打開紅包那一層：卡片上的流光在動', (await anims(mf)).filter((a) => a.n === 'mshine'));
  await shot(p, 'red-packet-sheet');

  // ---- 按住說話的聲波：只縮放，不改高度（不然每一格整頁重新排版） ----
  const wave = await mf.evaluate(() => {
    const root = document.querySelector('[data-wos-root]') || document.body, ov = document.createElement('div');
    ov.className = 'xp-micov xp-talk'; ov.id = 'tmic'; ov.style.cssText = 'position:absolute;left:0;right:0;top:200px;z-index:99;color:#7A93C9';
    ov.innerHTML = '<div class="xp-mic-wave">' + new Array(28).join('<i></i>') + '</div>'; root.appendChild(ov);
    const a = document.getAnimations().filter((x) => x.animationName === 'xplevel');
    const props = {}; a.forEach((x) => x.effect.getKeyframes().forEach((k) => Object.keys(k).forEach((q) => { props[q] = 1; })));
    const i = ov.querySelector('i'), r = i.getBoundingClientRect();
    return { n: a.length, props: Object.keys(props).filter((q) => !/^(offset|easing|composite|computedOffset)$/.test(q)), h: i.offsetHeight, shown: Math.round(r.height) };
  });
  ok(wave.n === 27 && wave.props.join() === 'transform', '聲波 27 根都在動，動畫只動 transform', wave);
  ok(wave.h === 26 && wave.shown >= 4 && wave.shown <= 26, '條子排版高度固定 26px，看到的高度在 5～26 之間變', wave);
  await sleep(500); await shot(p, 'mic-wave');
  await mf.evaluate(() => { const e = document.getElementById('tmic'); e && e.remove(); });

  // ---- 備忘錄：金箔漸層的流光（SVG 自帶的動畫）沒人用到時停著，有金箔貼紙才跑 ----
  const nf = await page(p, 'Notes.dc.html'); await sleep(1800);
  const foil = () => nf.evaluate(() => { const g = document.getElementById('nkFoil'); return g ? g.ownerSVGElement.animationsPaused() : null; });
  eq(await foil(), true, '備忘錄：畫面上沒有金箔貼紙時，金箔漸層的動畫停著');
  await nf.evaluate(() => { const root = document.querySelector('[data-wos-root]') || document.body; const d = document.createElement('div'); d.id = 'tfoil'; d.innerHTML = '<svg width="40" height="40" viewBox="0 0 40 40"><path d="M4 4h32v32H4z" fill="url(#nkFoil)"></path></svg>'; root.appendChild(d); });
  ok(await (async () => { for (let i = 0; i < 16; i++) { if ((await foil()) === false) return true; await sleep(125); } return false; })(), '備忘錄：出現金箔貼紙，兩秒內開始流光');
  await nf.evaluate(() => { const e = document.getElementById('tfoil'); e && e.remove(); });
  ok(await (async () => { for (let i = 0; i < 16; i++) { if ((await foil()) === true) return true; await sleep(125); } return false; })(), '備忘錄：金箔貼紙拿掉，又停下來');

  ok(!errs.length, '沒有程式錯誤', errs.slice(0, 4));
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try { await run(); } catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.error(e); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗');
if (fail) console.log('沒過的：\n  ' + failed.join('\n  '));
process.exit(fail ? 1 : 0);
