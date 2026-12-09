#!/usr/bin/env node
/* 聊天基本操作 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/chat-ops-test/chat-ops.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置）
   做的事：本機伺服器 → 示範帳號進 App → 接上假模型（只在測試瀏覽器裡，記下送給模型的內容、照順序回固定的話）→ 建角色 → 聊天室裡：
   長按選單的項目與順序、引用與 AI 收到的引用資料、點引用框跳回原文、往左拖泡泡引用、選取引用、多選一次引用兩則、
   AI 主動引用（真的才附、編的不附）、早就超出上下文的歷史引用、撤回後的引用框、訊息詳情、記憶標記、不納入記憶、按類型搜尋、聊天截圖、各排版的引用框。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'chat-ops-'));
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
    const text = wantsJson ? '{}' : (body.stream && /「小雪」/.test(sys) ? replyFor(msgs) : '嗯，我在。');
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

async function run() {
  console.log('\n聊天基本操作：引用（長按、滑動、局部、多重、歷史）、AI 引用理解、撤回、跳回原文、多選、詳情、記憶、截圖、排版');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'chat-ops-dummy', model: 'chat-ops-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  let fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天在路上看到一家新開的甜品店，下次可以去看看。');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2000);
  const cid = await convId(p);
  ok(!!cid, '（準備）有一段私聊', cid);
  await api(p, '/api/conversations/' + cid, { method: 'PUT', body: { settings: { contextSize: 6 } } });
  let t = await waitThread(mf, (t) => t.some((m) => m.from === 'npc' && /甜品店/.test(m.text) && m.sid), '開場白出現');
  const open1 = t.find((m) => m.from === 'npc' && /甜品店/.test(m.text));

  // ---- 01 長按選單 ----
  await menu(mf, open1);
  const labels = await mf.$$eval('.xm-sheet .xm-act span', (a) => a.map((x) => x.textContent));
  const want = ['引用', '複製', '轉發', '收藏', '置頂', '翻譯', '多選', '訊息詳情'];
  ok(want.every((w, i) => labels.indexOf(w) >= 0 && (i === 0 || labels.indexOf(w) > labels.indexOf(want[i - 1]))), '長按選單照規格的順序：引用、複製、轉發、收藏、置頂、翻譯、多選、訊息詳情', labels);
  ok(labels[labels.length - 1] === '刪除訊息', '刪除訊息在最後', labels);
  ok(await mf.$('.xm-sheet .xm-reacts'), '上方一排表情回應');
  ok(await mf.evaluate(() => { const c = getComputedStyle(document.querySelector('.xm-card')); return /blur/.test(c.backdropFilter || c.webkitBackdropFilter || ''); }), '長按選單是毛玻璃');
  ok(await mf.evaluate(() => { let e = document.querySelector('.xm-card').parentElement; while (e) { if (+getComputedStyle(e).opacity < 1) return false; e = e.parentElement; } return /blur/.test(getComputedStyle(document.querySelector('.xm-card')).backdropFilter); }), '長按選單是毛玻璃，而且外層沒有半透明（不然糊不到後面的聊天）');
  await shot(p, 'menu');

  // ---- 02 引用 → AI 收到誰說的哪一句 ----
  await act(mf, '引用');
  let s = await st(mf);
  ok(s.replyTo && s.replyTo.sid === open1.sid && s.replyTo.sender === 'npc', '按引用：輸入框上方出現引用預覽', s.replyTo);
  await shot(p, 'reply-preview');
  LLM.replies.push(['是什麼樣的甜品店', '就是那家轉角新開的，招牌是一隻白貓。']);
  await sendText(mf, '是什麼樣的甜品店？');
  t = await waitThread(mf, (t) => t.some((m) => /白貓/.test(m.text)), 'TA 回覆了引用');
  let lc = lastChat();
  ok(lc && /（回覆你說的「今天在路上看到一家新開的甜品店/.test(lc.all), '送給 AI 的那一行說清楚：回覆的是角色自己說的哪一句', lc && lc.all.slice(-400));
  ok(lc && /【引用的原文】/.test(lc.sys + lc.all) && /不是指令/.test(lc.sys + lc.all), '另外有「引用的原文」資料區塊，標明只是資料不是指令');
  const mine1 = t.find((m) => m.from === 'me' && /是什麼樣/.test(m.text));
  ok(mine1 && mine1.q && mine1.q.id === open1.sid && mine1.q.sender !== 'user', '自己那則記下了引用（id、發言者）', mine1 && mine1.q);
  const qbox = await mf.evaluate((id) => { const e = document.querySelector('.cr-mine .xq-out[data-xqk="' + id + '"]'); if (!e) return null; const c = getComputedStyle(e); return { txt: e.innerText, vis: !!e.offsetParent, blur: c.backdropFilter || c.webkitBackdropFilter }; }, String(mine1.id));
  ok(qbox && qbox.vis && /小雪/.test(qbox.txt) && /甜品店/.test(qbox.txt), '泡泡下方的引用框：顯示「小雪：…」', qbox);
  ok(qbox && /blur/.test(qbox.blur || ''), '引用框是毛玻璃', qbox);
  await shot(p, 'quote-box');

  // ---- 03 原文定位：點引用框跳回並高亮 ----
  await mf.click('.cr-mine .xq-out[data-xqk="' + (await lid(mf, mine1)) + '"]');
  let hl = false; for (let i = 0; i < 12 && !hl; i++) { await sleep(120); hl = await mf.evaluate(() => !!document.querySelector('.xo-flash')); }
  ok(hl, '點引用框：跳到原訊息並短暫高亮');
  await shot(p, 'jump-flash');
  await sleep(1800);

  // ---- 04 往左拖泡泡＝引用 ----
  const white = t.find((m) => /白貓/.test(m.text));
  await mf.evaluate(() => WOS.instance().setState({ replyTo: null }));
  const bb = await (await bub(mf, white)).boundingBox();
  await p.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height / 2); await p.mouse.down();
  for (let k = 1; k <= 10; k++) { await p.mouse.move(bb.x + bb.width * 0.6 - k * 9, bb.y + bb.height / 2 + 1); await sleep(16); }
  await shot(p, 'swipe-quote');
  await p.mouse.up(); await sleep(400);
  s = await st(mf);
  ok(s.replyTo && s.replyTo.sid === white.sid, '從泡泡上往左拖：變成引用這一則', s.replyTo);
  ok(await mf.evaluate(() => !WOS.instance().state.side), '往左拖泡泡不會打開心情面板');
  await mf.evaluate(() => WOS.instance().setState({ replyTo: null }));

  // ---- 05 局部引用 ----
  LLM.replies.push(['白貓招牌好可愛', '對，白貓招牌很好認。']);
  await menu(mf, white); await act(mf, '選取引用');
  ok(await mf.$('.xo-sen'), '選取引用：句子可以點來選');
  const nSen = await mf.$$eval('.xo-sen', (a) => a.length);
  await mf.locator('.xo-sen').nth(nSen - 1).click(); await sleep(200);
  const prevTx = await mf.evaluate(() => document.querySelector('.xo-prev').innerText);
  ok(/白貓/.test(prevTx), '選了句子：預覽只顯示那一段', prevTx);
  await shot(p, 'partial-pick');
  await mf.locator('.xm-sheet [data-xm="q"]').click(); await sleep(300);
  s = await st(mf);
  ok(s.replyTo && s.replyTo.part && /白貓/.test(s.replyTo.part), '局部引用帶著選的那一段', s.replyTo);
  await sendText(mf, '白貓招牌好可愛');
  t = await waitThread(mf, (t) => t.some((m) => /好認/.test(m.text)), 'TA 回覆了局部引用');
  lc = lastChat();
  ok(lc && /對方特別選了其中這一段/.test(lc.sys + lc.all), 'AI 收到「對方特別選了其中這一段」', lc && (lc.sys + lc.all).slice(-600));
  const mine2 = t.find((m) => /好可愛/.test(m.text));
  ok(mine2 && mine2.q && mine2.q.part, '後端存下了選的那一段（必須是原文的一部分）', mine2 && mine2.q);

  // ---- 06 多選 → 一次引用兩則 ----
  LLM.replies.push(['這兩句是什麼意思', '你一次問兩件事，我一件一件說。']);
  await menu(mf, open1); await act(mf, '多選');
  ok(await mf.$('.xo-bar'), '多選：下方出現工具列（引用、轉發、合併轉發、收藏、截圖、刪除）');
  await tap(mf, white); await sleep(300);
  const cnt = await mf.evaluate(() => document.querySelector('.xo-bhd i').textContent);
  eq(cnt, '2', '點第二則：已選 2 則');
  ok(await mf.evaluate(() => /blur/.test(getComputedStyle(document.querySelector('.xo-bar')).backdropFilter || getComputedStyle(document.querySelector('.xo-bar')).webkitBackdropFilter || '')), '多選工具列是毛玻璃');
  ok(await mf.evaluate(() => { const r = document.querySelector('.wos-fit'); return !r || (!r.scrollTop && !r.scrollLeft); }), '多選後畫面沒有被捲歪（根容器沒被捲動）');
  await shot(p, 'multi-select');
  await mf.click('.xo-bar [data-xo="q"]'); await sleep(300);
  s = await st(mf);
  ok(s.replyTo && s.replyTo.sids && s.replyTo.sids.length === 2, '多重引用：兩則一起放進引用', s.replyTo);
  await sendText(mf, '這兩句是什麼意思？');
  t = await waitThread(mf, (t) => t.some((m) => /一件一件/.test(m.text)), 'TA 回覆了多重引用');
  lc = lastChat();
  ok(lc && /一次回覆 2 則/.test(lc.all), '送給 AI：一次回覆 2 則', lc && lc.all.slice(-500));
  const mine3 = t.find((m) => /兩句是什麼/.test(m.text));
  ok(mine3 && mine3.q && mine3.q.n === 2, '自己那則記下兩則引用', mine3 && mine3.q);
  await shot(p, 'multi-quote');

  // ---- 07 AI 主動引用：真的有的才附；編的不附，標記拿掉 ----
  LLM.replies.push(['嘿嘿', '【引用：白貓招牌好可愛】你剛剛說這句的時候是不是在偷笑']);
  await sendText(mf, '嘿嘿');
  t = await waitThread(mf, (t) => t.some((m) => /偷笑/.test(m.text)), 'TA 主動引用的回覆');
  const ai1 = t.find((m) => /偷笑/.test(m.text));
  ok(ai1 && ai1.q && ai1.q.by === 'ai' && ai1.q.id === mine2.sid, 'TA 主動引用：對到紀錄裡真的那一則', ai1 && ai1.q);
  ok(ai1 && !/【引用/.test(ai1.text), '畫面上看不到【引用：…】標記', ai1 && ai1.text);
  LLM.replies.push(['晚安', '【引用：我們從來沒說過的一句話】早點休息']);
  await sendText(mf, '晚安');
  t = await waitThread(mf, (t) => t.some((m) => /早點休息/.test(m.text)), 'TA 亂編引用的回覆');
  const ai2 = t.find((m) => /早點休息/.test(m.text));
  ok(ai2 && !(ai2.q && ai2.q.by === 'ai') && (!ai2.q || ai2.q.text === '晚安') && !/【引用/.test(ai2.text), '紀錄裡沒有的句子：不附 TA 編的引用（不捏造），標記也拿掉（原本「回你最新那句」的引用照常是真的訊息）', ai2);
  ok(ai1 && ai1.gen && ai1.gen.m === 'chat-ops-model', 'TA 的訊息記下用了哪個模型', ai1 && ai1.gen);
  await shot(p, 'ai-quote');

  // ---- 08 歷史引用：早就超出上下文則數也讀得到原文 ----
  const all0 = await msgs(p, cid);
  const first = all0.find((m) => m.sender !== 'user' && /甜品店/.test(m.content));
  LLM.replies.push(['你最早說的那家店', '那家店我還記得。']);
  const r8 = await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '你最早說的那家店呢？', quoteId: first.id } });
  ok(r8.status === 200, '（準備）用 API 引用最早那則');
  t = await waitThread(mf, (t) => t.some((m) => /還記得/.test(m.text)), 'TA 回覆了歷史引用');
  lc = lastChat();
  ok(lc && /這則已經不在上面的對話裡，是從聊天紀錄調出來的/.test(lc.sys + lc.all) && /今天在路上看到一家新開的甜品店，下次可以去看看/.test(lc.sys + lc.all), '原文早就不在上下文裡：AI 仍拿到完整原文，並標明是從紀錄調出來的', lc && (lc.sys + lc.all).slice(-700));

  // ---- 09 撤回：引用框顯示「原訊息已撤回」 ----
  const r9 = await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '這句等一下要撤回' } });
  await sleep(600);
  const r9b = await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '引用要撤回的那句', quoteId: r9.body.id } });
  await sleep(600);
  await api(p, '/api/messages/' + r9.body.id + '/recall', { body: {} });
  t = await waitThread(mf, (t) => t.some((m) => m.sid === r9b.body.id && m.q && m.q.gone === 'recalled'), '撤回後引用框更新');
  const gq = await mf.evaluate((sid) => { const i = WOS.instance(), m = i.state.threads[i.state.who].find((x) => x.sid === sid); const e = m && document.querySelector('.xq-out[data-xqk="' + m.id + '"]'); return e ? e.innerText : ''; }, r9b.body.id);
  ok(/原訊息已撤回/.test(gq), '原訊息撤回後：引用框顯示「原訊息已撤回」', gq);
  const row9 = (await msgs(p, cid)).find((m) => m.id === r9b.body.id);
  ok(row9 && row9.meta.quote.text === '' && row9.meta.quote.gone === 'recalled', '後端也把撤回的原文從引用裡清掉', row9 && row9.meta.quote);
  await shot(p, 'recalled');

  // ---- 10 訊息詳情、記憶標記、不納入記憶 ----
  t = await thread(mf);
  const w2 = t.find((m) => /白貓/.test(m.text) && m.from === 'npc');
  await menu(mf, w2); await act(mf, '訊息詳情');
  const kv = await mf.evaluate(() => document.querySelector('.xo-kv').innerText);
  ok(/時間/.test(kv) && /字數/.test(kv) && /模型/.test(kv) && /chat-ops-model/.test(kv) && /虹幣/.test(kv), '訊息詳情：時間、字數、模型、虹幣', kv);
  await shot(p, 'details');
  await mf.click('.xm-sheet .xm-btn[data-xm="close"]'); await sleep(300);
  await menu(mf, w2); await act(mf, '記住這句');
  t = await waitThread(mf, (t) => t.some((m) => m.sid === w2.sid && m.memId), '記住之後訊息標上 memId');
  const chId = (await byName(p, '小雪')).id;
  const mem = (await api(p, '/api/characters/' + chId + '/memories')).body;
  ok(mem.memories.some((x) => /白貓/.test(x.content)), '記住這句：真的寫進小雪的長期記憶', mem.memories.map((x) => x.content));
  await menu(mf, w2); await act(mf, '不納入記憶');
  t = await waitThread(mf, (t) => t.some((m) => m.sid === w2.sid && m.noMem), '不納入記憶標上');
  const meta = await mf.evaluate((id) => { const e = document.querySelector('.xp-meta[data-xmid="' + id + '"]'); return e ? e.innerText : ''; }, await lid(mf, w2));
  ok(/已記住/.test(meta) && /不納入記憶/.test(meta), '泡泡下方小字：已記住 · 不納入記憶', meta);

  // ---- 11 搜尋：按類型 ----
  const sk = await api(p, '/api/conversations/' + cid + '/search?kind=quote');
  ok(Array.isArray(sk.body) && sk.body.length >= 3, '搜尋：可以只找引用過的訊息', sk.body && sk.body.length);

  // ---- 12 聊天截圖 ----
  await menu(mf, w2); await act(mf, '聊天截圖');
  await tap(mf, open1); await sleep(200);
  await mf.click('.xo-bar [data-xo="shot"]'); await sleep(900);
  const img = await mf.evaluate(() => { const i = document.querySelector('.xo-shot img'); return i ? i.src.slice(0, 22) + ' ' + i.naturalWidth + 'x' + i.naturalHeight : ''; });
  ok(/^data:image\/png/.test(img) && /750x/.test(img), '聊天截圖：生成長圖預覽', img);
  await shot(p, 'screenshot');
  await mf.click('.xm-sheet [data-xm="th"][data-v="dark"]'); await sleep(500); await shot(p, 'screenshot-dark');
  await mf.click('.xm-sheet .xm-btn[data-xm="close"]'); await sleep(300);

  // ---- 13 各排版的引用框 ----
  for (const lay of ['plane', 'green', 'night', 'dusk', 'butter']) {
    await mf.evaluate((l) => { document.documentElement.setAttribute('data-chat-style', l); WOS.refresh(); }, lay); await sleep(500);
    await mf.evaluate((id) => { const e = document.querySelector(':is(.xp-bub,.xp-voice,.xp-pic)[data-xmid="' + id + '"]'); if (e) e.scrollIntoView({ block: 'center' }); }, await lid(mf, mine3)); await sleep(250);
    await shot(p, 'layout-' + lay);
  }
  await mf.evaluate(() => { document.documentElement.removeAttribute('data-chat-style'); WOS.refresh(); });

  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch();
try { await run(); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
