#!/usr/bin/env node
/* 聊天整理 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/chat-tidy-test/chat-tidy.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置；CHAT_STYLE=排版代號 換一種聊天排版跑）
   做的事：本機伺服器 → 示範帳號進 App → 接上假模型（記下送給模型的內容）→ 建角色 → 聊天室裡：
   內心獨白（折起來、點開、設定關掉）、封檔線（只封檔：AI 收不到線以上的話、移線、解除；封成一章在 chapters.e2e.mjs）、
   補記一則（接在某一則後面、選時間、不觸發回覆）、聊天日曆（每天幾則、點一天跳回去）、
   表情鍵盤的顏文字（八組預設、自己新增、長按刪除與還原）。
   測試架子（伺服器、假模型、開 App、建角色）跟 tools/chat-ops-test 是同一套。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'chat-tidy-'));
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

const flashes = (mf) => mf.evaluate(() => (window.__flashLog || []).slice());
const sheetText = (mf) => mf.evaluate(() => { const e = document.querySelector('.xm-sheet.in .xm-card'); return e ? e.innerText : ''; });
const tool = (mf, n) => mf.evaluate((n) => { const I = WOS.instance(), t = (I.renderVals().tools || []).find((x) => x && x.n === n); if (!t) return false; t.run(); return true; }, n);
const settings = async (p, cid) => ((await api(p, '/api/conversations')).body.find((c) => c.id === cid) || {}).settings || {};

async function run() {
  console.log('\n聊天整理：內心獨白、封檔線、補記一則、聊天日曆');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'chat-tidy-dummy', model: 'chat-tidy-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  let fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天在路上看到一家新開的甜品店，下次可以去看看。');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2000);
  const cid = await convId(p);
  ok(!!cid, '（準備）有一段私聊', cid);
  await mf.evaluate(() => { const I = WOS.instance(), f = I.flash; window.__flashLog = []; I.flash = function (t) { window.__flashLog.push(String(t)); return f.apply(this, arguments); }; });
  let t = await waitThread(mf, (t) => t.some((m) => m.from === 'npc' && /甜品店/.test(m.text) && m.sid), '開場白出現');
  const open1 = t.find((m) => m.from === 'npc' && /甜品店/.test(m.text));
  const full = () => mf.evaluate(() => { const I = WOS.instance(); return (I.state.threads[I.state.who] || []).map((m) => ({ id: m.id, sid: m.sid, from: m.from, text: m.text || (m.voice && m.voice.tx) || '', xk: m.xk || '', os: m.os || '', manual: !!m.manual, seal: m.seal || null, ts: m.ts })); });

  // ---- 00 思考中的流光 ----
  // Feed the same event as an active reply. A background refresh can
  // legitimately clear a synthetic setState without a matching generation.
  const typingSignal = on => p.evaluate(({cid,on}) => {
    YWVecMemApp.bus.publish({type:'typing',conversationId:cid,on,generation:'test-shimmer'});
  },{cid,on});
  await typingSignal(true);
  await mf.waitForSelector('.cr-typing .cr-tybub',{timeout:10000});
  const shim = await mf.evaluate(() => { const b = document.querySelector('.cr-typing .cr-tybub'); if (!b) return null; const c = getComputedStyle(b, '::after'); return { anim: c.animationName, over: getComputedStyle(b).overflow, dots: [...b.children].some((x) => getComputedStyle(x).animationName !== 'none') }; });
  // 自己畫泡泡尾巴或外框的排版（照片主題、聖堂、掌機、第三批）不能把超出的部分裁掉，也可以只用跳動的點
  ok(shim && (shim.anim === 'xl-shim' && shim.over === 'hidden' || ['curtain', 'snow', 'street', 'grove', 'chapel', 'pocket', 'sprout', 'doodle', 'tears', 'dialup', 'skywin', 'candywin', 'capsule', 'scrapdot', 'scrapbow', 'crystal', 'bluefly', 'jadedesk', 'liquid', 'lime', 'green', 'sky', 'plane', 'dusk', 'mint', 'butter', 'night', 'ink'].includes(process.env.CHAT_STYLE) && (shim.anim === 'xl-shim' || shim.dots)), 'TA 輸入中的泡泡有一道流光掃過', shim);
  await shot(p, 'typing-shimmer');
  await typingSignal(false);
  await mf.waitForSelector('.cr-typing .cr-tybub',{state:'hidden',timeout:10000});

  // ---- 01 內心獨白 ----
  console.log('\n內心獨白');
  LLM.replies.push(['今天好累', '辛苦了，先去喝點水。\n[[os text=其實很想抱抱你，但說不出口]]']);
  await sendText(mf, '今天好累');
  await waitThread(mf, (t) => t.some((m) => /喝點水/.test(m.text)), 'TA 回覆了');
  await sleep(900);
  let f = await full();
  const withOs = f.find((m) => m.from === 'npc' && /喝點水/.test(m.text)) || {};
  ok(withOs && /抱抱你/.test(withOs.os), 'TA 的回覆帶著心裡的話（後端 meta.os → 畫面資料）', withOs);
  ok(withOs && !/\[\[os/.test(withOs.text), '泡泡裡的字沒有露出 [[os …]]', withOs && withOs.text);
  let fold = await mf.evaluate(() => { const b = document.querySelector('.xz-os'); return b ? { vis: !!b.offsetParent, txt: b.innerText, exp: b.getAttribute('aria-expanded'), h: b.getBoundingClientRect().height } : null; });
  ok(fold && fold.vis && /心裡還有一句/.test(fold.txt) && !/抱抱你/.test(fold.txt) && fold.exp === 'false', '泡泡下方有一條折起來的「心裡還有一句」，沒點開看不到內容', fold);
  await shot(p, 'os-folded');
  await mf.click('.xz-os'); await sleep(350);
  fold = await mf.evaluate(() => { const b = document.querySelector('.xz-os'); return b ? { txt: b.innerText, exp: b.getAttribute('aria-expanded') } : null; });
  ok(fold && /抱抱你，但說不出口/.test(fold.txt) && fold.exp === 'true', '點一下展開：看得到那句心裡的話', fold);
  await shot(p, 'os-open');
  await mf.click('.xz-os'); await sleep(250);
  ok(await mf.evaluate(() => document.querySelector('.xz-os').getAttribute('aria-expanded') === 'false'), '再點一下收起來');
  await mf.click('.xz-os'); await sleep(250);

  // ---- 02 封檔線 ----
  console.log('\n封檔線');
  LLM.replies.push(['晚餐吃咖哩', '咖哩不錯，記得配飯。']);
  await sendText(mf, '晚餐吃咖哩');
  const rice = (await waitThread(mf, (t) => t.some((m) => /配飯/.test(m.text) && m.sid), 'TA 回覆了咖哩')).find((m) => /配飯/.test(m.text));   // 之後用 id 找：TA 的回覆有時會變成語音，重新載入後沒有字
  let lc = lastChat();
  ok(lc && /今天好累/.test(lc.all) && /甜品店/.test(lc.all), '封檔前：AI 收得到前面每一句', lc && lc.all.slice(-300));
  t = await thread(mf);
  const water = withOs;
  await menu(mf, water);
  let labels = await mf.$$eval('.xm-sheet .xm-act span', (a) => a.map((x) => x.textContent));
  ok(labels.indexOf('封檔到這裡') > labels.indexOf('回溯到這裡') && labels.indexOf('後面補一則') > 0 && labels[labels.length - 1] === '刪除訊息', '長按選單多了「封檔到這裡」「後面補一則」（刪除還是最後一個）', labels);
  await shot(p, 'menu');
  // 封成一章、寫提要在 chapters.e2e.mjs；這裡走「只封檔」
  const onlySeal = async () => { await mf.click('.xm-sheet.in .xzc-opt[data-v="seal"]'); await mf.click('.xm-sheet.in [data-xm="ok"]'); };
  await act(mf, '封檔到這裡');
  await mf.waitForSelector('.xm-sheet.in .xzc-opt');
  ok(/之後不會再讀到原文/.test(await sheetText(mf)) && /那段聊天記下的長期記憶\s*小雪 還想得起來/.test(await sheetText(mf)), '先問一次：說清楚封檔之後會怎樣，長期記憶還在不在由你決定', await sheetText(mf));
  await shot(p, 'seal-confirm');
  await onlySeal();
  await waitThread(mf, () => true, '');
  for (let i = 0; i < 30; i++) { f = await full(); if (f.some((m) => m.xk === 'seal')) break; await sleep(200); }
  const si = f.findIndex((m) => m.xk === 'seal'), wi = f.findIndex((m) => m.sid === water.sid), ci = f.findIndex((m) => m.text === '晚餐吃咖哩');
  ok(si > wi && si < ci && wi >= 0, '封檔線排在那一則的後面、下一則的前面', f.map((m) => m.xk || m.text.slice(0, 8)));
  ok(f[si].seal && f[si].seal.n === 3, '線上寫著以上幾則（開場白、你、TA＝3 則）', f[si].seal);
  const st1 = await settings(p, cid);
  ok(st1.sealAt > 0, '對話設定記下了封檔線的位置', st1);
  await sleep(900);
  const line = await mf.evaluate(() => { const e = document.querySelector('.xz-seal'); if (!e) return null; const b = e.querySelector('.xz-seal-b'), r = e.getBoundingClientRect(), root = document.querySelector('#msglist').getBoundingClientRect(); return { txt: e.innerText.replace(/\s+/g, ' '), vis: !!e.offsetParent, w: r.width, lw: root.width, sys: !!document.querySelector('.cr-sys span') && [...document.querySelectorAll('.cr-sys span')].some((x) => /已封檔/.test(x.textContent)) }; });
  ok(line && line.vis && /以上已封檔/.test(line.txt) && /3 則 · 小雪 不再讀取/.test(line.txt), '畫面上是一條封檔線：「以上已封檔 · 3 則 · 小雪 不再讀取」', line);
  ok(line && !line.sys, '不會又多畫一行系統小字', line);
  ok((await flashes(mf)).some((x) => /已封檔：以上 3 則/.test(x)), '提示「已封檔：以上 3 則，小雪 不再讀取」', await flashes(mf));
  await shot(p, 'seal-line');
  LLM.replies.push(['還記得我剛剛說什麼嗎', '你說晚餐吃咖哩。']);
  await sendText(mf, '還記得我剛剛說什麼嗎');
  await waitThread(mf, (t) => t.some((m) => /你說晚餐吃咖哩/.test(m.text)), 'TA 回覆了');
  lc = lastChat();
  ok(lc && !/今天好累/.test(lc.all) && !/甜品店/.test(lc.all) && !/喝點水/.test(lc.all), '封檔後：線以上的話不再送給 AI', lc && lc.all.slice(0, 600));
  ok(lc && /晚餐吃咖哩/.test(lc.all) && /配飯/.test(lc.all), '線以下的話照常送給 AI');
  ok((await thread(mf)).some((m) => m.text === '今天好累'), '聊天畫面上，線以上的訊息都還在');
  const hit = await api(p, '/api/conversations/' + cid + '/search?q=' + encodeURIComponent('今天好累'));
  ok(JSON.stringify(hit.body).indexOf('今天好累') >= 0, '線以上的訊息照樣搜得到');

  // 移線
  await menu(mf, rice);
  labels = await mf.$$eval('.xm-sheet .xm-act span', (a) => a.map((x) => x.textContent));
  ok(labels.indexOf('封檔線移到這') >= 0, '已經有線：選單改成「封檔線移到這」', labels);
  await act(mf, '封檔線移到這');
  await mf.waitForSelector('.xm-sheet.in .xzc-opt');
  await onlySeal();
  for (let i = 0; i < 30; i++) { f = await full(); if (f.filter((m) => m.xk === 'seal').length === 1 && f.findIndex((m) => m.xk === 'seal') > f.findIndex((m) => m.sid === rice.sid)) break; await sleep(200); }
  ok(f.filter((m) => m.xk === 'seal').length === 1 && f.findIndex((m) => m.xk === 'seal') === f.findIndex((m) => m.sid === rice.sid) + 1, '再封一次：線移過去，一段聊天只有一條', f.map((m) => m.xk || m.text.slice(0, 8)));
  ok(f.find((m) => m.xk === 'seal').seal.n === 5, '線上的則數跟著更新（5 則）', f.find((m) => m.xk === 'seal').seal);

  // 解除
  await sleep(700);
  await mf.click('.xz-seal-b'); await sleep(450);
  ok(/這條線以上的 5 則對話/.test(await sheetText(mf)), '點線：說明這條線是什麼', await sheetText(mf));
  await shot(p, 'seal-sheet');
  await mf.click('.xm-sheet.in [data-xm="un"]');
  for (let i = 0; i < 30; i++) { f = await full(); if (!f.some((m) => m.xk === 'seal')) break; await sleep(200); }
  ok(!f.some((m) => m.xk === 'seal') && !(await settings(p, cid)).sealAt, '解除封檔：線拿掉，設定也清掉', await settings(p, cid));
  LLM.replies.push(['那更早之前呢', '更早你說今天好累。']);
  await sendText(mf, '那更早之前呢');
  await waitThread(mf, (t) => t.some((m) => /更早你說/.test(m.text)), 'TA 回覆了');
  lc = lastChat();
  ok(lc && /今天好累/.test(lc.all) && /甜品店/.test(lc.all), '解除後：AI 又讀得到之前的對話');

  // ---- 03 補記一則 ----
  console.log('\n補記一則');
  const nCalls = LLM.calls.length;
  await menu(mf, open1);
  await act(mf, '後面補一則');
  ok(/接在「今天在路上看到一家新開的甜品店/.test(await sheetText(mf)), '從長按進來：寫清楚接在哪一則後面', await sheetText(mf));
  await mf.click('.xm-sheet.in [data-xm="as"][data-v="me"]');
  await mf.fill('.xm-sheet.in [data-in="t"]', '我那天其實有偷偷去那家店');
  await shot(p, 'insert-after');
  await mf.click('.xm-sheet.in [data-xm="ok"]');
  for (let i = 0; i < 30; i++) { f = await full(); if (f.some((m) => /偷偷去那家店/.test(m.text))) break; await sleep(200); }
  let ins = f.findIndex((m) => /偷偷去那家店/.test(m.text));
  ok(ins === f.findIndex((m) => m.sid === open1.sid) + 1 && f[ins].from === 'me' && f[ins].manual, '補上的那一則排在開場白後面，是你說的，標成補記', f.map((m) => m.from + ':' + m.text.slice(0, 8)));
  await sleep(1500);
  ok(LLM.calls.filter((c) => !c.json && /「小雪」/.test(c.sys)).length === LLM.calls.slice(0, nCalls).filter((c) => !c.json && /「小雪」/.test(c.sys)).length, '補記不會讓 TA 回覆');
  const mark = await mf.evaluate((id) => { const e = document.querySelector('.xp-meta[data-xmid="' + id + '"]'); return e ? e.innerText : ''; }, String(f[ins].id));
  ok(/補記/.test(mark), '泡泡下方標「補記」', mark);
  await shot(p, 'insert-done');

  // 從 ＋ 面板：TA 說的、選時間（三天前）
  ok(await tool(mf, '補記一則'), '＋ 面板有「補記一則」');
  await sleep(500);
  ok(await mf.evaluate(() => document.querySelector('.xm-sheet.in [data-xm="as"][data-v="npc"]').getAttribute('aria-pressed') === 'true' && document.querySelector('.xm-sheet.in .xz-when').hidden), '預設是 TA 說的、放最後面');
  await mf.click('.xm-sheet.in [data-xm="when"][data-v="at"]');
  const d3 = new Date(Date.now() - 3 * 864e5); d3.setHours(21, 30, 0, 0);
  const pad = (n) => String(n).padStart(2, '0'), iso3 = d3.getFullYear() + '-' + pad(d3.getMonth() + 1) + '-' + pad(d3.getDate());
  await mf.fill('.xm-sheet.in [data-in="at"]', iso3 + 'T21:30');
  await mf.fill('.xm-sheet.in [data-in="t"]', '晚安，記得蓋被子。');
  await shot(p, 'insert-time');
  await mf.click('.xm-sheet.in [data-xm="ok"]');
  for (let i = 0; i < 30; i++) { f = await full(); if (f.some((m) => /蓋被子/.test(m.text))) break; await sleep(200); }
  ok(f[0] && /蓋被子/.test(f[0].text) && f[0].from === 'npc' && f[0].manual && Math.abs(f[0].ts - d3.getTime()) < 1000, '選了三天前的時間：排到最前面，是 TA 說的', f[0]);
  const bad = await api(p, '/api/conversations/' + cid + '/insert', { body: { as: 'c_nobody', text: '亂入' } });
  ok(bad.status === 400, '不是這段聊天裡的人：補不進去', bad);
  const empty = await api(p, '/api/conversations/' + cid + '/insert', { body: { as: 'user', text: '   ' } });
  ok(empty.status === 400, '空白的不補', empty.status);
  LLM.replies.push(['你之前有跟我說晚安嗎', '有啊，叫你蓋被子。']);
  await sendText(mf, '你之前有跟我說晚安嗎');
  await waitThread(mf, (t) => t.some((m) => /叫你蓋被子/.test(m.text)), 'TA 回覆了');
  lc = lastChat();
  ok(lc && /晚安，記得蓋被子/.test(lc.all) && /偷偷去那家店/.test(lc.all), '之後聊天：AI 讀得到補記的那兩則');

  // ---- 04 聊天日曆 ----
  console.log('\n聊天日曆');
  ok(await tool(mf, '聊天日曆'), '＋ 面板有「聊天日曆」');
  await mf.waitForSelector('.xm-sheet.in .xz-grid', { timeout: 8000 }); await sleep(400);
  const now = new Date(), isoT = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  const days = (await api(p, '/api/conversations/' + cid + '/days?tz=' + now.getTimezoneOffset())).body.days;
  const dT = days.find((d) => d.day === isoT), dP = days.find((d) => d.day === iso3);
  ok(days.length === 2 && dT && dT.n >= 10 && dP && dP.n === 1, '後端：兩天有聊天（今天很多則、三天前 1 則）', days);
  const cal = await mf.evaluate(() => { const g = document.querySelector('.xz-grid'); const cells = [...g.querySelectorAll('button.xz-c')].map((b) => ({ d: b.querySelector('b').textContent, n: b.querySelector('small').textContent, cls: b.className, h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width) })); return { cells, mon: document.querySelector('.xz-mon').innerText, ft: document.querySelector('.xz-ft').innerText, today: !!g.querySelector('.xz-today'), all: g.children.length }; });
  const sameMonth = d3.getMonth() === now.getMonth();
  ok(cal.cells.length === (sameMonth ? 2 : 1) && cal.today, '日曆上有聊天的日子可以點，今天有圈起來', cal);
  ok(cal.cells.every((c) => c.h >= 40 && c.w >= 40), '每一格都夠大好點', cal.cells);
  const cT = cal.cells.find((c) => +c.d === now.getDate());
  ok(cT && /xz-l4/.test(cT.cls) && +cT.n === dT.n, '今天聊得最多：顏色最深，格子裡寫著則數', cT);
  if (sameMonth) { const cP = cal.cells.find((c) => +c.d === d3.getDate()); ok(cP && /xz-l1/.test(cP.cls) && cP.n === '1', '只聊 1 則的那天：顏色最淺', cP); }
  ok(/一共 2 天/.test(cal.ft) && /最長連續 1 天/.test(cal.ft), '下方有總結：一共幾天、幾則、最長連續', cal.ft);
  await shot(p, 'calendar');
  if (!sameMonth) { await mf.click('.xm-sheet.in [data-xm="mon"][data-d="-1"]'); await sleep(300); }
  await mf.click('.xm-sheet.in button.xz-c[aria-label*="' + (d3.getMonth() + 1) + ' 月 ' + d3.getDate() + ' 日"]');
  let hl = false; for (let i = 0; i < 20 && !hl; i++) { await sleep(150); hl = await mf.evaluate(() => { const e = document.querySelector('.xo-flash'); return !!e && /蓋被子/.test(e.innerText); }); }
  ok(hl, '點三天前那一格：回到那天的第一則並亮一下');
  ok(!(await mf.$('.xm-sheet.in')), '日曆收起來了');
  await shot(p, 'calendar-jump');

  // ---- 04a 選到這裡：往上、往下 ----
  console.log('\n多選：往上、往下全選');
  f = await full();
  const talk = f.filter((m) => (m.from === 'me' || m.from === 'npc') && !m.xk), ri = talk.findIndex((m) => m.sid === rice.sid);
  await menu(mf, rice); await act(mf, '選到這裡'); await sleep(400);
  const nSel = () => mf.evaluate(() => +((document.querySelector('.xo-bar .xo-bhd i') || {}).textContent || 0));
  ok((await nSel()) === talk.length - ri && ri > 0, '「選到這裡」：從這則選到最新（' + (talk.length - ri) + ' 則）', await nSel());
  const hd = await mf.evaluate(() => { const h = document.querySelector('.xo-bhd'); return { btns: [...h.querySelectorAll('button')].map((b) => b.textContent), over: h.scrollWidth > h.clientWidth + 1, small: [...h.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width < 44).length }; });
  ok(hd.btns.join('|') === '↑ 往上|↓ 往下|完成' && !hd.over && !hd.small, '多選列多了「↑ 往上」「↓ 往下」，一排放得下', hd);
  await mf.click('.xo-bar [data-xo="down"]'); await sleep(250);
  ok((await nSel()) === talk.length - ri && (await flashes(mf)).some((x) => /下面的都已經選了/.test(x)), '下面都選了：按「↓ 往下」不會多選');
  await mf.click('.xo-bar [data-xo="up"]'); await sleep(300);
  ok((await nSel()) === talk.length, '按「↑ 往上」：連上面的一起選（全部 ' + talk.length + ' 則）', await nSel());
  ok((await flashes(mf)).some((x) => new RegExp('往上多選了 ' + ri + ' 則，一共 ' + talk.length + ' 則').test(x)), '提示多選了幾則');
  await shot(p, 'select-up');
  await mf.click('.xo-bar [data-xo="x"]'); await sleep(300);

  // ---- 04c 多選 → 生成記憶 ----
  console.log('\n生成記憶');
  const generateMemo = async () => {
    await mf.click('.xo-bar [data-xo="mem"]');
    await mf.waitForSelector('.xm-sheet.in .xz-memo textarea', { timeout: 15000 }).catch(async err => {
      const state = await mf.evaluate(() => ({
        open:!!document.querySelector('.xm-sheet.in'),selected:!!document.querySelector('.xo-bar'),
        note:document.querySelector('.xm-sheet.in .xz-memo .xm-wait')?.innerText?.slice(0,100),
        alert:window.__flashLog?.slice(-1)[0]?.slice(0,80)
      }));
      console.warn('生成記憶未就緒',state);
      throw err;
    }); await sleep(300);
  };
  const xue = await byName(p, '小雪');
  LLM.memo = JSON.stringify({ memories: [{ content: '測試今天很累，我叫對方先去喝水。', kind: 'event', importance: 4 }, { content: '測試晚餐吃了咖哩。', kind: 'fact', importance: 2 }] });
  await menu(mf, open1); await act(mf, '選到這裡'); await sleep(400);
  const bar7 = await mf.evaluate(() => [...document.querySelectorAll('.xo-bacts button')].map((b) => ({ t: b.innerText.trim(), over: b.scrollWidth > b.clientWidth + 1, dis: b.disabled })));
  ok(bar7.length === 8 && bar7.some((b) => b.t === '生成記憶' && !b.dis) && !bar7.some((b) => b.over), '多選列有「生成記憶」，八顆分兩排放得下', bar7);
  await shot(p, 'multi-bar');
  await generateMemo();
  let memo = await mf.evaluate(() => ({ tas: [...document.querySelectorAll('.xz-memo textarea')].map((t) => t.value), note: document.querySelector('.xz-memo .xm-note').innerText, ok: document.querySelector('.xm-sheet.in [data-xm="ok"]').innerText, kinds: [...document.querySelectorAll('.xz-mi')].map((d) => d.querySelector('[data-xm="kind"][aria-pressed="true"]').innerText) }));
  ok(memo.tas.length === 2 && /喝水/.test(memo.tas[0]) && /咖哩/.test(memo.tas[1]) && /AI 整理的草稿/.test(memo.note) && memo.ok === '記下來（2 條）', 'AI 整理出兩條草稿，先給你看、還沒存', memo);
  eq(memo.kinds, ['發生的事', '關於你'], '每條標著是哪一種記憶');
  const memCall = LLM.calls.filter((c) => /整理長期記憶/.test(c.sys)).pop();
  ok(memCall && /甜品店/.test(memCall.all) && /挑出來的訊息/.test(memCall.all), '送給 AI 的是你挑的那幾則', memCall && memCall.all.slice(0, 300));
  const before = (await api(p, '/api/characters/' + xue.id + '/memories')).body.memories.length;
  await mf.fill('.xz-memo textarea[data-i="0"]', '測試說今天很累，我請對方先喝水休息。');
  await mf.click('.xz-mi:nth-child(2) [data-xm="kind"][data-v="preference"]');
  await shot(p, 'memorize-draft');
  await mf.click('.xm-sheet.in [data-xm="ok"]'); await sleep(900);
  let mems = (await api(p, '/api/characters/' + xue.id + '/memories')).body.memories;
  const m1 = mems.find((m) => m.content === '測試說今天很累，我請對方先喝水休息。'), m2 = mems.find((m) => /晚餐吃了咖哩/.test(m.content));
  ok(mems.length === before + 2 && m1 && m2, '按「記下來」才寫進長期記憶（改過的字照改過的存）', mems.map((m) => m.content));
  ok(m1 && m1.source === 'user' && m1.sourceMessageId === open1.sid && m2 && m2.kind === 'preference', '記下來源訊息；你改的類型照改的存', [m1, m2]);
  ok((await flashes(mf)).some((x) => /記下了 2 條/.test(x)), '提示「記下了 2 條，記憶館裡看得到」');
  // 沒有 AI（或 AI 沒回）：先放原話
  LLM.memo = null;
  await menu(mf, rice); await act(mf, '多選'); await sleep(300);
  await generateMemo();
  memo = await mf.evaluate(() => ({ tas: [...document.querySelectorAll('.xz-memo textarea')].map((t) => t.value), note: document.querySelector('.xz-memo .xm-note').innerText }));
  ok(memo.tas.length === 1 && /聊到：小雪：/.test(memo.tas[0]) && /沒有用到 AI/.test(memo.note), 'AI 沒整理出來：草稿先放原話，說清楚這次沒用到 AI', memo);
  await mf.click('.xz-memo [data-xm="drop"]'); await sleep(250);
  ok(await mf.evaluate(() => document.querySelector('.xm-sheet.in [data-xm="ok"]').disabled && !document.querySelector('.xz-memo textarea')), '草稿可以拿掉；都拿掉就不能存');
  await mf.click('.xm-sheet.in [data-xm="close"]'); await sleep(400);
  ok((await api(p, '/api/characters/' + xue.id + '/memories')).body.memories.length === before + 2, '按「不存」：什麼都沒寫進去');

  // ---- 04d 靜默模式 ----
  console.log('\n靜默模式');
  await mf.evaluate(() => { const I = WOS.instance(); I.__chatSettings(I.state.who); });
  await mf.waitForSelector('.xm-sheet.in [data-k="quiet"]', { timeout: 8000 });
  await mf.evaluate(() => document.querySelector('.xm-sheet.in [data-k="quiet"]').scrollIntoView({ block: 'center' })); await sleep(200);
  await mf.click('.xm-sheet.in [data-k="quiet"][data-v="on"]'); await sleep(200);
  await shot(p, 'settings-quiet');
  await mf.click('.xm-sheet.in [data-xm="save"]'); await sleep(900);
  ok((await settings(p, cid)).quiet === true, '聊天設定打開靜默模式', await settings(p, cid));
  LLM.replies.push(['這件事不要記', '好，這件事我不記。']);
  await sendText(mf, '這件事不要記');
  await waitThread(mf, (t) => t.some((m) => /這件事我不記/.test(m.text)), 'TA 回覆了');
  let raw = await msgs(p, cid);
  const q1 = raw.find((m) => m.content === '這件事不要記'), q2 = raw.find((m) => /這件事我不記/.test(m.content));
  ok(q1 && q1.meta.noMem && q1.meta.quiet && q2 && q2.meta.noMem, '靜默模式開著：你說的、TA 回的都標成不納入記憶', [q1 && q1.meta, q2 && q2.meta]);
  await api(p, '/api/conversations/' + cid, { method: 'PUT', body: { settings: { quiet: false } } });
  await mf.evaluate(() => { const I = WOS.instance(); I.__live.convOf[I.state.who].settings.quiet = false; });
  LLM.replies.push(['這件事可以記', '好，這個我記著。']);
  await sendText(mf, '這件事可以記');
  await waitThread(mf, (t) => t.some((m) => /這個我記著/.test(m.text)), 'TA 回覆了');
  raw = await msgs(p, cid);
  ok(!raw.find((m) => m.content === '這件事可以記').meta.noMem, '關掉之後：新的訊息照常會被記住');

  // ---- 04e 回看想起：過時了／跟這句無關 ----
  console.log('\n回看想起');
  LLM.replies.push(['很累想喝水休息', '那就先喝水，休息一下。']);
  await sendText(mf, '今天真的很累想喝水休息');
  await waitThread(mf, (t) => t.some((m) => /先喝水，休息一下/.test(m.text)), 'TA 回覆了');
  await sleep(500);
  raw = await msgs(p, cid);
  const tk = raw.filter((m) => m.kind === 'thinking' && m.meta && m.meta.memIds && Object.keys(m.meta.memIds).length).pop();
  ok(tk && Object.values(tk.meta.memIds).includes(m1.id), 'TA 這一輪想起了剛剛記下的那條，思路卡片記著是記憶館的哪一條', tk && tk.meta);
  const tkText = Object.keys(tk.meta.memIds).find((k) => tk.meta.memIds[k] === m1.id);
  // One memory can appear in more than one turn. Resolve the original
  // message again after reloading, when its local row key may change.
  const thinkKey = () => lid(mf, { sid: tk.id });
  const openThink = async () => {
    const header = mf.locator('.xt-hd[data-xid="' + await thinkKey() + '"]');
    if (await header.getAttribute('aria-expanded') !== 'true') await header.evaluate(b => b.click());
    await mf.locator('button.xz-mem[data-xid="' + await thinkKey() + '"]').first().waitFor();
  };
  await openThink();
  ok(await mf.evaluate(() => { const b = document.querySelector('button.xz-mem'); return !!b && b.getBoundingClientRect().height >= 40 && /點一下標記/.test(b.getAttribute('aria-label')); }), '想起的那一段可以點（夠大、讀得出用途）');
  await shot(p, 'recall-think');
  const tapMem = async () => {
    const group = mf.locator('button.xz-mem[data-xid="' + await thinkKey() + '"]');
    await group.filter({ has: mf.getByText(tkText, {exact:true}) }).evaluate(b => b.click());
    await mf.waitForSelector('.xm-sheet.in .xz-rq', {timeout:8000});
  };
  await tapMem();
  ok(await mf.evaluate(() => [...document.querySelectorAll('.xm-sheet.in .xz-rc b')].map((b) => b.innerText).join('|')) === '過時了|跟這句無關', '點開有「過時了」「跟這句無關」兩個選擇');
  await shot(p, 'recall-sheet');
  await mf.click('.xm-sheet.in [data-xm="miss"]'); await sleep(700);
  const memOf = async (id) => (await api(p, '/api/characters/' + xue.id + '/memories?all=1')).body.memories.find((m) => m.id === id);
  let rm = await memOf(m1.id);
  ok(rm && !rm.retracted && (await flashes(mf)).some((x) => /七天內先不主動想起/.test(x)), '「跟這句無關」：記憶留著', rm);
  ok(await mf.evaluate(() => { const b = document.querySelector('button.xz-mem.xz-marked'); return !!b && b.querySelector('.xz-mtag').innerText === '跟這句無關'; }), '卡片上那一段劃掉、標著「跟這句無關」');
  LLM.replies.push(['又累又想喝水休息', '辛苦了。']);
  await sendText(mf, '又累又想喝水休息');
  await waitThread(mf, (t) => t.some((m) => m.text === '辛苦了。' && m.sid), '這一輪的回覆已儲存');
  raw = await msgs(p, cid);
  const lastUser = raw.findLastIndex((m) => m.content === '又累又想喝水休息');
  ok(lastUser >= 0 && raw[lastUser].content === '又累又想喝水休息' && !raw.slice(lastUser).some((m) => m.kind === 'thinking' && m.meta && m.meta.memIds && Object.values(m.meta.memIds).includes(m1.id)), '之後再聊到同樣的事，TA 先不主動想起這條', raw.slice(lastUser).map((m) => [m.kind, m.meta]));
  // 復原 → 改標「過時了」
  await tapMem();
  ok(await mf.evaluate(() => /已經標成「跟這句無關」/.test(document.querySelector('.xm-sheet.in .xz-rn').innerText)), '再點一次：說明現在的標記，可以復原');
  await mf.click('.xm-sheet.in [data-xm="undo"]'); await sleep(700);
  ok(await mf.evaluate(() => !document.querySelector('button.xz-mem.xz-marked')), '復原後標記拿掉');
  await tapMem();
  await mf.click('.xm-sheet.in [data-xm="stale"]'); await sleep(700);
  rm = await memOf(m1.id);
  ok(rm && rm.retracted, '「過時了」：這條記憶收回（記憶館的「收回的」裡拿得回來）', rm);
  ok(await mf.evaluate(() => { const b = document.querySelector('button.xz-mem.xz-marked'); return !!b && b.querySelector('.xz-mtag').innerText === '過時了'; }), '卡片上標著「過時了」');
  await shot(p, 'recall-marked');
  await mf.evaluate(() => { const I = WOS.instance(); return I.__loadThread(I.state.who); }); await sleep(500);
  await openThink();
  ok(await mf.evaluate(() => { const b = document.querySelector('button.xz-mem.xz-marked'); return !!b && b.querySelector('.xz-mtag').innerText === '過時了'; }), '重新載入後標記還在');
  await tapMem();
  await mf.click('.xm-sheet.in [data-xm="undo"]'); await sleep(700);
  rm = await memOf(m1.id);
  ok(rm && !rm.retracted, '復原「過時了」：記憶拿回來了', rm);

  // ---- 04b 顏文字 ----
  console.log('\n顏文字');
  await mf.evaluate(() => WOS.instance().setState({ draft: '' }));
  if (!await mf.locator('.emobtn').first().isVisible()) { { const sb = mf.locator('.cr-inbar .stkbtn:not(.tpbtn):not(.emobtn)').first(); if (await sb.isVisible()) await sb.click(); else { await mf.locator('.cr-plus').first().click(); await sleep(500); await mf.locator('button:visible', { hasText: '表情包' }).last().click(); } } await mf.waitForSelector('.stkp', { timeout: 5000 }); }   // 通訊軟體那九款：表情收在貼圖面板裡
  await mf.locator('[data-emo="toggle"]:visible').first().click(); await mf.waitForSelector('.emop', { timeout: 5000 });
  await mf.click('.emot [data-emo="tab"][data-k="kao"]'); await sleep(500);
  let kp = await mf.evaluate(() => ({ subs: [...document.querySelectorAll('.emok button')].map((b) => b.textContent), cells: [...document.querySelectorAll('.emog .emoc-kao')].map((b) => ({ t: b.textContent, h: Math.round(b.getBoundingClientRect().height), over: b.scrollWidth > b.clientWidth + 1 })), sw: document.querySelector('.emog').scrollWidth, cw: document.querySelector('.emog').clientWidth }));
  eq(kp.subs, ['我的', '開心', '喜歡', '害羞', '難過', '生氣', '驚訝', '無奈', '招呼'], '表情鍵盤多了「顏文字」：我的＋八組預設');
  ok(kp.cells.length === 12 && kp.cells.every((c) => c.h >= 44), '一組 12 個，每個都夠大好點', kp.cells);
  ok(kp.sw <= kp.cw + 1 && !kp.cells.some((c) => c.over), '不會左右溢出、字沒有被切掉', kp);
  await shot(p, 'kaomoji');
  await mf.locator('.emog .emoc-kao').first().click(); await sleep(250);
  ok((await mf.evaluate(() => WOS.instance().state.draft)) === '(≧▽≦)', '點一下：加進輸入框（不直接送出）', await mf.evaluate(() => WOS.instance().state.draft));
  for (const g of ['love', 'shy', 'sad', 'angry', 'wow', 'meh', 'hi']) {
    await mf.click('.emok [data-k="' + g + '"]'); await sleep(350);
    const o = await mf.evaluate(() => ({ over: [...document.querySelectorAll('.emog .emoc-kao')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent), sw: document.querySelector('.emog').scrollWidth, cw: document.querySelector('.emog').clientWidth }));
    ok(!o.over.length && o.sw <= o.cw + 1, '「' + g + '」那一組：長的顏文字也放得下', o);
  }
  await shot(p, 'kaomoji-long');
  await mf.click('.emok [data-k="mine"]'); await sleep(350);
  eq(await mf.$$eval('.emog .emoc-kao', (a) => a.map((b) => b.textContent)), ['＋ 新增'], '「我的」一開始只有「＋ 新增」');
  await mf.locator('.emog .emoc-kao').first().click(); await mf.waitForSelector('.xm-sheet.in [data-in="k"]', { timeout: 5000 });
  await mf.fill('.xm-sheet.in [data-in="k"]', '(=^･ω･^=)');
  await shot(p, 'kaomoji-add');
  await mf.click('.xm-sheet.in [data-xm="ok"]'); await sleep(600);
  eq(await mf.$$eval('.emog .emoc-kao', (a) => a.map((b) => b.textContent)), ['＋ 新增', '(=^･ω･^=)'], '加了一個自己的');
  await mf.locator('.emog .emoc-kao').nth(1).click(); await sleep(250);
  ok((await mf.evaluate(() => WOS.instance().state.draft)) === '(≧▽≦)(=^･ω･^=)', '自己的也是點一下就加進輸入框');
  await mf.locator('.emog .emoc-kao').first().click(); await mf.waitForSelector('.xm-sheet.in [data-in="k"]', { timeout: 5000 });
  await mf.fill('.xm-sheet.in [data-in="k"]', '(=^･ω･^=)'); await mf.click('.xm-sheet.in [data-xm="ok"]'); await sleep(300);
  ok((await flashes(mf)).some((x) => /已經加過了/.test(x)) && !!(await mf.$('.xm-sheet.in')), '重複的不會再加一次');
  await mf.click('.xm-sheet.in [data-xm="close"]'); await sleep(400);
  const kaoMenu=mf.locator('.warmth-context[open]');
  const kaoItem=name=>kaoMenu.getByRole('menuitem',{name,exact:true});
  const openKao=async name=>{
    await mf.locator('.emog .emoc-kao').nth(1).click({button:'right'});
    await kaoItem(name).click({timeout:5000});
  };
  const dropConfirm=kaoMenu.getByRole('alertdialog');
  await openKao('刪掉');
  ok(await dropConfirm.locator('[data-confirm=no]').evaluate(b=>b===document.activeElement),
    '刪除自訂顏文字先確認，預設焦點在取消');
  await dropConfirm.locator('[data-confirm=no]').click();
  eq(await mf.locator('.emog .emoc-kao').nth(1).innerText(),'(=^･ω･^=)','取消後仍保留自訂顏文字');
  await kaoItem('刪掉').click();
  await mf.evaluate(()=>{
    const set=Storage.prototype.setItem;
    window.restoreKaoTest=()=>{Storage.prototype.setItem=set;delete window.restoreKaoTest;};
    Storage.prototype.setItem=function(key,value){
      if (key==='warmth.kaomoji.v1') throw new DOMException('quota','QuotaExceededError');
      return set.call(this,key,value);
    };
  });
  try {
    await dropConfirm.locator('[data-confirm=ok]').click();
    await kaoMenu.waitFor({state:'detached'});
    ok((await flashes(mf)).some(x=>x.includes('顏文字未儲存')),'儲存失敗會提示未儲存');
    eq(await mf.evaluate(()=>JSON.parse(localStorage.getItem('warmth.kaomoji.v1')).mine),['(=^･ω･^=)'],'容量不足未刪除顏文字');
  } finally { await mf.evaluate(()=>window.restoreKaoTest()); }
  await openKao('刪掉');
  await dropConfirm.locator('[data-confirm=ok]').click();
  await mf.waitForFunction(()=>document.querySelectorAll('.emog .emoc-kao').length===1);
  eq(await mf.$$eval('.emog .emoc-kao', (a) => a.map((b) => b.textContent)), ['＋ 新增'], '長按自己加的：刪掉');
  await mf.click('.emok [data-k="joy"]'); await sleep(350);
  await openKao('不要這個');
  await mf.waitForFunction(()=>document.querySelectorAll('.emog .emoc-kao').length===11);
  ok((await mf.$$eval('.emog .emoc-kao', (a) => a.length)) === 11, '長按預設的：收起來（剩 11 個）');
  await mf.click('.emok [data-k="mine"]'); await sleep(350);
  eq(await mf.$$eval('.emog .emoc-kao', (a) => a.map((b) => b.textContent)), ['＋ 新增', '還原預設（1）'], '「我的」裡出現「還原預設（1）」');
  await mf.locator('.emog .emoc-kao').nth(1).click(); await sleep(400);
  await mf.click('.emok [data-k="joy"]'); await sleep(350);
  ok((await mf.$$eval('.emog .emoc-kao', (a) => a.length)) === 12, '還原之後預設都回來了');
  LLM.replies.push(['(≧▽≦)', '看你這麼開心我也開心。']);
  await mf.click('.cr-send'); 
  await waitThread(mf, (t) => t.some((m) => m.from === 'me' && /\(≧▽≦\)\(=\^･ω･\^=\)/.test(m.text)), '顏文字送得出去');
  await mf.evaluate(() => WOS.instance().setState({ emoOn: false, emoK: 'recent' }));
  await waitThread(mf, (t) => t.some((m) => /我也開心/.test(m.text)), 'TA 回覆了顏文字');

  // ---- 05 設定：內心獨白可以關 ----
  console.log('\n聊天設定');
  await mf.evaluate(() => { const I = WOS.instance(); I.__chatSettings(I.state.who); });
  await mf.waitForSelector('.xm-sheet.in [data-k="os"]', { timeout: 8000 });
  await mf.evaluate(() => document.querySelector('.xm-sheet.in [data-k="os"]').scrollIntoView({ block: 'center' })); await sleep(200);
  await shot(p, 'settings-os');
  await mf.click('.xm-sheet.in [data-k="os"][data-v="off"]'); await sleep(200);
  await mf.click('.xm-sheet.in [data-xm="save"]'); await sleep(900);
  ok((await settings(p, cid)).os === false, '設定存進這段對話', await settings(p, cid));
  ok(!(await mf.$('.xz-os')), '關掉之後：泡泡下方不再有心裡的話');
  await api(p, '/api/conversations/' + cid, { method: 'PUT', body: { settings: { os: true } } });
  // 想起的記憶：可以選不顯示（TA 照樣會想起，只是不寫出來；改回來以前的也都還在）
  const memCards = () => mf.evaluate(() => { const v = WOS.instance().renderVals(), L = (v.msgs || []).filter((m) => m.xThink); return { n: L.filter((m) => m.xtMemOn).length, labels: L.map((m) => m.xtLabel) }; });
  const mc0 = await memCards();
  ok(mc0.n > 0 && mc0.labels.some((l) => /想起/.test(l)), '（準備）聊天裡有「想起了…段記憶」', mc0);
  await mf.evaluate(() => { const I = WOS.instance(); I.__chatSettings(I.state.who); });
  await mf.waitForSelector('.xm-sheet.in [data-k="memShow"]', { timeout: 8000 });
  await mf.evaluate(() => document.querySelector('.xm-sheet.in [data-k="memShow"]').scrollIntoView({ block: 'center' })); await sleep(200);
  await mf.click('.xm-sheet.in [data-k="memShow"][data-v="off"]'); await sleep(200);
  ok(/照樣記得、照樣會想/.test(await mf.evaluate(() => document.querySelector('.xm-sheet.in .xm-card').innerText)), '選「不顯示」：說明寫清楚 TA 照樣會想起');
  await shot(p, 'settings-memshow');
  // Another view can change an unrelated field while this sheet is edited.
  await api(p,'/api/conversations/'+cid,{method:'PUT',body:{settings:{web:false}}});
  await mf.click('.xm-sheet.in [data-xm="save"]'); await sleep(900);
  const mc1 = await memCards();
  ok((await settings(p,cid)).web===false,'編輯中另一個視窗關掉聯網搜尋，這次儲存不會覆寫');
  ok((await settings(p,cid)).os===true,'只改記憶顯示，保留另一個視窗開啟的內心獨白');
  ok((await settings(p, cid)).memShow === false && mc1.n === 0 && !mc1.labels.some((l) => /想起/.test(l)), '存好之後：回覆上方不再寫「想起了…段記憶」', mc1);
  ok((await msgs(p, cid)).some((m) => m.meta && Array.isArray(m.meta.mems) && m.meta.mems.length), '想起的內容還留著，只是沒顯示');
  await mf.evaluate(() => { const I = WOS.instance(); I.__chatSettings(I.state.who); });
  await mf.waitForSelector('.xm-sheet.in [data-k="think"]', { timeout: 8000 });
  await mf.click('.xm-sheet.in [data-k="think"][data-v="off"]'); await sleep(200);
  ok(!(await mf.$('.xm-sheet.in [data-k="memShow"]')), '整個思路關掉時，這一列就收起來');
  await mf.click('.xm-sheet.in [data-k="think"][data-v="on"]'); await sleep(200);
  await mf.click('.xm-sheet.in [data-k="memShow"][data-v="on"]'); await sleep(200);
  await mf.click('.xm-sheet.in [data-xm="save"]'); await sleep(900);
  eq((await memCards()).n, mc0.n, '改回「顯示」：以前想起的都回來了');

  await mf.evaluate(() => { const I = WOS.instance(); I.__chatSettings(I.state.who); });
  await mf.click('.xm-sheet.in [data-k="os"][data-v="off"]');
  await api(p,'/api/conversations/'+cid,{method:'PUT',body:{settings:{os:false}}});
  await mf.click('.xm-sheet.in [data-xm="save"]');
  await mf.waitForFunction(()=>window.__flashLog.some(x=>x.includes('其他視窗已修改聊天設定')));
  ok(await mf.locator('.xm-sheet.in [data-xm="save"]').isVisible(),'同一欄位已變更時提示重新核對，保留編輯中的面板');
  await mf.locator('.xm-sheet.in .xm-card [data-xm="close"]').first().click();
  await api(p,'/api/conversations/'+cid,{method:'PUT',body:{settings:{os:true}}});
  // ---- 06 夜間 ----
  await mf.evaluate(() => { const I = WOS.instance(), c = I.__live.convOf[I.state.who]; c.settings.os = true; document.documentElement.classList.add('wk-night'); I.setState({}); });
  // The early message can now be outside the virtual window. Navigate to
  // its true row before opening the night-mode menu, just like a quote.
  await mf.evaluate(sid=>WOS.instance().__xops.jump(sid),rice.sid);
  await (await bub(mf,rice)).waitFor({ state:'visible',timeout:6000 });
  await menu(mf, rice); await act(mf, '封檔到這裡'); await mf.click('.xm-sheet.in [data-xm="ok"]');
  await sleep(1800);
  await shot(p, 'night');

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
