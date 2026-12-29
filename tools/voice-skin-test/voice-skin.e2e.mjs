#!/usr/bin/env node
/* 語音條樣式 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/voice-skin-test/voice-skin.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置；CHAT_STYLE=排版代號 換一種聊天排版跑）
   做的事：本機伺服器 → 示範帳號進 App → 建角色 → 聊天室裡放兩則語音（TA 的、我的）：
   預設不套樣式；長按語音 →「語音條樣式」；六款皮膚、角色色系、自己調（顏色、聲波、拉桿）；套到所有聊天／只有這位；
   播放時聲波染色；真的音檔進來後照音量重畫；複製／貼上設定；聊天設定的入口；夜色。
   測試架子（伺服器、假模型、開 App、建角色）跟 tools/chat-ops-test 是同一套。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'voice-skin-'));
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

async function run() {
  console.log('\n語音條樣式');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'voice-skin-dummy', model: 'voice-skin-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  let fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天在路上看到一家新開的甜品店，下次可以去看看。');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2000);
  const cid = await convId(p);
  ok(!!cid, '（準備）有一段私聊', cid);
  await mf.evaluate(() => { const I = WOS.instance(), f = I.flash; window.__flashLog = []; I.flash = function (t) { window.__flashLog.push(String(t)); return f.apply(this, arguments); }; });
  await waitThread(mf, (t) => t.some((m) => m.from === 'npc' && /甜品店/.test(m.text) && m.sid), '開場白出現');
  // 兩則語音：我的（短）、TA 用語音回的（長）。朗讀換成假的：馬上開始、叫它結束才結束（測試機沒有聲音）
  LLM.replies.push(['用語音回我', '今天有點累不過看到你傳的訊息就好多了晚點再打給你']);
  await api(p, '/api/conversations/' + cid + '/messages', { body: { text: '用語音回我好嗎', kind: 'voice', replyAs: 'voice' } });
  for (let i = 0; i < 80; i++) { if (await mf.evaluate(() => { const I = WOS.instance(), t = I.state.threads[I.state.who] || []; return t.some((m) => m.voice && m.from === 'npc' && m.sid) && t.some((m) => m.voice && m.from === 'me'); })) break; await sleep(250); }
  await mf.evaluate(() => {
    window.speechSynthesis.cancel = () => {};
    window.speechSynthesis.speak = (u) => { setTimeout(() => u.onstart && u.onstart(), 60); window.__sayEnd = () => u.onend && u.onend(); };
  });
  await sleep(500);
  const bars = () => mf.evaluate(() => [...document.querySelectorAll('.xp-voice[data-xmid]')].sort((x, y) => Number(y.classList.contains('xp-npc')) - Number(x.classList.contains('xp-npc'))).slice(0, 2).map((b) => { const cs = getComputedStyle(b), r = b.getBoundingClientRect(), wv = b.querySelector('.vk-wave');
    return { on: b.classList.contains('vk-on'), cls: b.className, w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundImage + '|' + cs.backgroundColor, radius: cs.borderTopLeftRadius, n: b.querySelectorAll('.vk-wave i').length,
      hs: [...b.querySelectorAll('.vk-wave i')].map((i) => Math.round(i.getBoundingClientRect().height)), fit: wv ? wv.scrollWidth <= wv.clientWidth + 1 : true, inView: r.left >= 0 && r.right <= innerWidth, oldIc: getComputedStyle(b.querySelector('.xp-vw')).display, px: b.style.getPropertyValue('--vk-px') }; }));
  let B = await bars();
  ok(B.length === 2 && B.every((b) => !b.on && b.n === 0 && b.oldIc !== 'none'), '預設不套樣式：語音條照原本的樣子', B);
  await shot(p, 'default');

  // ---- 長按語音 → 語音條樣式 ----
  const vm = await mf.evaluate(() => { const I = WOS.instance(); return (I.state.threads[I.state.who] || []).filter((m) => m.voice).map((m) => ({ id: m.id, sid: m.sid || '', from: m.from })).sort((x, y) => Number(y.from === 'npc') - Number(x.from === 'npc')); });
  const openPicker = async () => { await mf.evaluate(() => { const I = WOS.instance(); I.__voiceSkin(I.state.who); }); await mf.waitForSelector('.xm-sheet.in .vk-grid', { timeout: 8000 }); await sleep(350); };
  const acts = await mf.evaluate((id) => { const I = WOS.instance(), m = (I.state.threads[I.state.who] || []).find((x) => x.id === id), txtM = (I.state.threads[I.state.who] || []).find((x) => !x.voice && x.from === 'npc');
    const lab = (mm) => (I.__xmExt || []).filter((x) => x.key === 'vskin').map((x) => x.label({ who: I.state.who, m: mm }))[0]; return [lab(m), lab(txtM)]; }, vm[0].id);
  eq(acts, ['語音條樣式', ''], '長按語音訊息才有「語音條樣式」，文字訊息沒有');
  await openPicker();
  const pk = await mf.evaluate(() => ({ cards: [...document.querySelectorAll('.xm-sheet.in .vk-card > b')].map((b) => b.innerText), tones: [...document.querySelectorAll('.xm-sheet.in .vk-tone')].map((b) => b.innerText.trim()),
    cur: document.querySelector('.xm-sheet.in .vk-card[aria-pressed="true"] > b').innerText, seg: [...document.querySelectorAll('.xm-sheet.in .vk-seg button')].map((b) => b.innerText + ':' + b.getAttribute('aria-pressed')),
    over: document.querySelector('.xm-sheet.in .xm-card').scrollWidth > document.querySelector('.xm-sheet.in .xm-card').clientWidth + 1, mini: [...document.querySelectorAll('.xm-sheet.in .vk-card .vk-demo')].every((d) => d.getBoundingClientRect().right <= d.parentNode.getBoundingClientRect().right + 1) }));
  eq(pk.cards, ['跟著聊天', '薄霧玻璃', '千禧銀', '心動頻率', '深夜電台', '手帳錄音', '純白聲息'], '七張卡：跟著聊天＋六款皮膚');
  eq(pk.tones, ['溫柔', '傲嬌', '病嬌', '三無', '犬系', '腹黑', '電波', '成熟'], '八種角色色系');
  ok(pk.cur === '跟著聊天' && pk.seg[0] === '所有聊天:true' && /只有 小雪:false/.test(pk.seg[1]) && !pk.over && pk.mini, '目前選的是「跟著聊天」、套用範圍是所有聊天，抽屜沒有左右溢出', pk);
  await shot(p, 'picker');
  await mf.click('.xm-sheet.in .vk-card[data-v="mist"]'); await sleep(250);
  await mf.click('.xm-sheet.in [data-xm="try"]'); await sleep(900);
  ok(await mf.evaluate(() => { const b = document.querySelector('.xm-sheet.in .vk-big'); return b.classList.contains('xp-play') && parseFloat(b.style.getPropertyValue('--vk-px')) > 10; }), '點預覽：看得到播放時聲波染色的樣子');
  await shot(p, 'picker-mist-playing');
  await mf.click('.xm-sheet.in [data-xm="ok"]'); await sleep(700);
  B = await bars();
  ok(B.every((b) => b.on && /vk-s-mist/.test(b.cls) && b.n >= 8 && b.h === 46 && b.fit && b.inView && b.oldIc === 'none'), '套用薄霧玻璃：兩則語音都換了，聲波放得下、沒有超出畫面', B);
  ok(B[0].w > B[1].w && B[0].n > B[1].n, '長的語音條比較寬、聲波也比較多根', B.map((b) => [b.w, b.n]));
  ok(new Set(B[0].hs).size >= 4 && Math.min(...B[0].hs) >= 4 && Math.max(...B[0].hs) <= 26, '聲波有高有低（4–24px）', B[0].hs);
  ok((await flashes(mf)).some((x) => /語音條換成「薄霧玻璃」/.test(x)) && (await p.evaluate(() => JSON.parse(localStorage.getItem('warmth.voice.skin.v1') || '{}').id)) === 'mist', '存在這台裝置（所有聊天）');
  const same = await mf.evaluate(() => { const I = WOS.instance(); I.setState({}); return [...document.querySelectorAll('.xp-voice[data-xmid]')].map((b) => [...b.querySelectorAll('.vk-wave i')].map((i) => i.style.height).join(',')); });
  await sleep(200);
  eq(await mf.evaluate(() => [...document.querySelectorAll('.xp-voice[data-xmid]')].map((b) => [...b.querySelectorAll('.vk-wave i')].map((i) => i.style.height).join(','))), same, '同一則語音每次畫出來的聲波都一樣');
  await shot(p, 'mist');

  // ---- 播放：聲波染色、放完歸零 ----
  await mf.evaluate((id) => document.querySelector('.xp-voice[data-xmid="' + id + '"]').click(), vm[0].id); await sleep(900);
  B = await bars();
  ok(/xp-play/.test(B[0].cls) && parseFloat(B[0].px) > 0, '播放中：已經播過的部分染上主色', [B[0].cls, B[0].px]);
  await shot(p, 'playing');
  await mf.evaluate(() => window.__sayEnd && window.__sayEnd()); await sleep(500);
  B = await bars();
  ok(!/xp-play/.test(B[0].cls) && !B[0].px, '放完：染色歸零', [B[0].cls, B[0].px]);

  // ---- 真的音檔進來：照音量重畫 ----
  const real = await mf.evaluate(async (id) => {
    const I = WOS.instance(), m = (I.state.threads[I.state.who] || []).find((x) => x.id === id), sr = 8000, n = sr * 2, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 6) * 30000 * (i < n / 2 ? 1 : 0.04)), true);   // 前半大聲、後半幾乎沒聲音
    return I.__vkBlob(m, new Blob([buf], { type: 'audio/wav' }));
  }, vm[0].id);
  await sleep(400);
  B = await bars();
  const half = Math.floor(B[0].hs.length / 2), avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  ok(real === true && avg(B[0].hs.slice(0, half - 1)) > avg(B[0].hs.slice(half + 1)) * 2.5, '拿到真的音檔：聲波照音量重畫（前半大聲、後半小聲）', [real, B[0].hs]);

  // ---- 每一款都畫得出來 ----
  const each = await mf.evaluate(() => { const V = window.WarmthVoiceSkin, out = [];
    for (const night of [false, true]) for (const s of V.skins.concat(V.tones)) { const R = V.resolve({ id: s.id }, night); if (s.id === 'default') continue; out.push([s.id, night, !!(R.on && R.bg && R.ink && R.pl && R.un && R.btn && R.wave)]); } return out; });
  ok(each.length === 28 && each.every((x) => x[2]), '六款皮膚＋八種色系，白天、夜色都有完整的配色', each.filter((x) => !x[2]));
  for (const id of ['silver', 'heart', 'fm', 'diary', 'pure']) {
    await openPicker(); await mf.click('.xm-sheet.in .vk-card[data-v="' + id + '"]'); await sleep(150); await mf.click('.xm-sheet.in [data-xm="ok"]'); await sleep(500);
    B = await bars();
    ok(B.every((b) => b.on && new RegExp('vk-s-' + id).test(b.cls) && b.fit && b.inView), '換成 ' + id + '：畫得出來、沒有超出', B.map((b) => b.cls));
    await shot(p, 'skin-' + id);
  }

  // ---- 只有這位：角色色系 ----
  await openPicker();
  await mf.click('.xm-sheet.in .vk-seg [data-v="conv"]'); await sleep(150);
  await mf.evaluate(() => document.querySelector('.xm-sheet.in .vk-tone[data-v="t-yan"]').click()); await sleep(200);
  await shot(p, 'picker-tone');
  await mf.click('.xm-sheet.in [data-xm="ok"]'); await sleep(900);
  let st = await settings(p, cid);
  ok(st.voiceSkin && st.voiceSkin.id === 't-yan' && (await p.evaluate(() => JSON.parse(localStorage.getItem('warmth.voice.skin.v1')).id)) === 'pure', '「只有小雪」存在這段對話，所有聊天的設定不動', st.voiceSkin);
  B = await bars();
  ok(B.every((b) => /vk-s-t-yan/.test(b.cls) && /vk-w-line/.test(b.cls) && /vk-a-pulse/.test(b.cls)), '病嬌系：細線聲波、心跳式的跳動', B.map((b) => b.cls));
  ok(await mf.evaluate(() => /病嬌系（只有這位）/.test(WOS.instance().__voiceSkinName(WOS.instance().state.who))), '樣式名字標著「只有這位」');
  await shot(p, 'tone-yan');

  // ---- 自己調 ----
  await openPicker();
  await mf.click('.xm-sheet.in .vk-dot[data-v="#DDB16E"]'); await sleep(150);
  await mf.click('.xm-sheet.in .vk-waves [data-v="dot"]'); await sleep(150);
  const setR = (k, v) => mf.evaluate(([k, v]) => { const i = document.querySelector('.xm-sheet.in input[data-in="' + k + '"]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]);
  await setR('r', 6); await setR('amp', 30); await setR('alpha', 60); await sleep(200);
  const cu = await mf.evaluate(() => ({ outs: [...document.querySelectorAll('.xm-sheet.in .vk-sl em')].map((e) => e.innerText), big: document.querySelector('.xm-sheet.in .vk-big').className, radius: getComputedStyle(document.querySelector('.xm-sheet.in .vk-big')).borderTopLeftRadius,
    dot: document.querySelector('.xm-sheet.in .vk-dot[aria-pressed="true"]').getAttribute('data-v'), wave: document.querySelector('.xm-sheet.in .vk-waves [aria-pressed="true"]').innerText, none: !document.querySelector('.xm-sheet.in .vk-card[aria-pressed="true"]') }));
  ok(cu.outs.join() === '6px,30px,60%' && /vk-w-dot/.test(cu.big) && cu.radius === '6px' && cu.dot === '#DDB16E' && cu.wave === '粒子' && cu.none, '自己調：顏色、粒子聲波、三支拉桿，預覽馬上跟著變', cu);
  await mf.evaluate(() => document.querySelector('.xm-sheet.in .vk-sl').scrollIntoView({ block: 'center' })); await sleep(250);
  await shot(p, 'picker-custom');
  // 複製 → 貼上
  await mf.evaluate(() => { window.__copied = ''; WOS.instance().__xmApi.copyText = (t) => { window.__copied = t; }; });
  await mf.click('.xm-sheet.in [data-xm="copy"]'); await sleep(150);
  const copied = await mf.evaluate(() => window.__copied);
  ok(/"warmthVoiceSkin":1/.test(copied) && JSON.parse(copied).skin.custom.wave === 'dot', '複製設定：拿到一段可以貼給別人的設定', copied);
  await mf.click('.xm-sheet.in [data-xm="ok"]'); await sleep(900);
  st = await settings(p, cid);
  eq(st.voiceSkin, { id: 'custom', custom: { c: '#DDB16E', wave: 'dot', r: 6, amp: 30, alpha: 60 } }, '自己調的存進這段對話');
  B = await bars();
  ok(B.every((b) => /vk-s-custom/.test(b.cls) && b.radius === '6px' && Math.max(...b.hs) <= 30 && b.hs.every((h) => h % 5 === 0)), '聊天室裡：圓角 6、粒子一顆一顆（高度是 5 的倍數）', B.map((b) => [b.radius, b.hs]));
  await shot(p, 'custom');
  await openPicker();
  await mf.click('.xm-sheet.in .vk-card[data-v="fm"]'); await sleep(120);
  await mf.click('.xm-sheet.in [data-xm="paste"]'); await sleep(150);
  await mf.fill('.xm-sheet.in [data-in="json"]', '不是設定');
  await mf.click('.xm-sheet.in [data-xm="paste-ok"]'); await sleep(150);
  ok((await flashes(mf)).some((x) => /這不是語音條設定/.test(x)) && await mf.evaluate(() => document.querySelector('.xm-sheet.in .vk-card[aria-pressed="true"]').getAttribute('data-v') === 'fm'), '貼上亂七八糟的字：說清楚不是設定，原本選的不動');
  await mf.fill('.xm-sheet.in [data-in="json"]', copied);
  await mf.click('.xm-sheet.in [data-xm="paste-ok"]'); await sleep(200);
  ok(await mf.evaluate(() => /vk-w-dot/.test(document.querySelector('.xm-sheet.in .vk-big').className) && !document.querySelector('.xm-sheet.in .vk-card[aria-pressed="true"]')), '貼上剛剛複製的：換成那一組');
  await mf.click('.xm-sheet.in .xm-card [data-xm="close"]'); await sleep(400);

  // ---- 聊天設定的入口 ----
  await mf.evaluate(() => { const I = WOS.instance(); I.__chatSettings(I.state.who); });
  await mf.waitForSelector('.xm-sheet.in [data-xm="vskin"]', { timeout: 8000 });
  ok(/自己調的（只有這位）/.test(await mf.evaluate(() => document.querySelector('.xm-sheet.in [data-xm="vskin"]').innerText)), '聊天設定有「語音條」一列，寫著現在用的樣式');
  await mf.click('.xm-sheet.in [data-xm="vskin"]');
  await mf.waitForSelector('.xm-sheet.in .vk-grid', { timeout: 8000 }); await sleep(300);
  // 改回所有聊天：這位自己的設定拿掉
  await mf.click('.xm-sheet.in .vk-seg [data-v="all"]'); await sleep(120);
  await mf.evaluate(() => document.querySelector('.xm-sheet.in .vk-card[data-v="heart"]').click()); await sleep(120);
  await mf.click('.xm-sheet.in [data-xm="ok"]'); await sleep(900);
  st = await settings(p, cid);
  B = await bars();
  ok(st.voiceSkin == null && B.every((b) => /vk-s-heart/.test(b.cls)), '套到所有聊天：這位自己的設定也拿掉，馬上看得到變化', [st.voiceSkin, B.map((b) => b.cls)]);

  // ---- 快速美化的入口：快捷面板的「美化」（docs/quick.md；面板本身在 quick-panel.e2e） ----
  await mf.evaluate(() => YWQuickChat.run('look')); await sleep(700);
  const lkRow = await mf.evaluate(() => { const b = document.querySelector('button.lk-vsk'); if (!b) return null; const r = b.getBoundingClientRect(); return { t: b.innerText, h: r.height, w: r.width }; });
  ok(!!lkRow && /心動頻率/.test(lkRow.t) && lkRow.h > 40, '快速美化的「氣泡」分頁有「語音條」一列，寫著現在用的樣式', lkRow);
  await mf.evaluate(() => document.querySelector('button.lk-vsk').scrollIntoView({ block: 'center' })); await sleep(200);
  await shot(p, 'quick-beautify');
  await mf.click('button.lk-vsk');
  await mf.waitForSelector('.xm-sheet.in .vk-grid', { timeout: 8000 }); await sleep(300);
  const lkGone = await mf.evaluate(() => { const d = document.querySelector('[role="dialog"][aria-label="快速美化"]'); return d ? getComputedStyle(d).visibility : 'none'; });
  ok(lkGone === 'hidden', '按下去：快速美化收起來，語音條樣式打開', lkGone);
  await mf.evaluate(() => document.querySelector('.xm-sheet.in [data-xm="close"]').click()); await sleep(600);

  // ---- 語音條功能：長按選單 ----
  const labels = () => mf.evaluate(() => [...document.querySelectorAll('.xm-sheet.in .xm-acts .xm-act')].slice(0, 6).map((b) => b.innerText.trim()));
  await menu(mf, vm[0]);
  eq(await labels(), ['從頭播放', '轉成文字', '聲音收藏', '儲存音訊', '語音條樣式', '語音資訊'], '長按 TA 的語音：最前面六格是語音的功能');
  await shot(p, 'voice-menu');
  await mf.click('.xm-sheet.in [data-xm="x-vtx"]'); await sleep(500);
  ok(await mf.evaluate(() => [...document.querySelectorAll('.xp-vtx')].some((e) => /今天有點累/.test(e.innerText) && e.getBoundingClientRect().height > 0)), '轉成文字：語音下面出現文字');
  await menu(mf, vm[1]);
  eq((await labels()).slice(0, 4), ['轉成文字', '聲音收藏', '語音條樣式', '語音資訊'], '長按自己的語音：沒有從頭播放、儲存音訊（自己傳的沒有音檔）');
  await mf.click('.xm-sheet.in .xm-dim', { position: { x: 20, y: 20 } }); await sleep(400);

  // ---- 雲端聲音（有音檔）：暫停、接著播、拖進度、倍速、從頭播放 ----
  const stubbed = await mf.evaluate(() => {
    const sr = 8000, n = sr * 4, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 9) * 600), true);   // 4 秒、很小聲
    const wav = new Blob([buf], { type: 'audio/wav' }), I = WOS.instance(), L = I.__live;
    window.__tts = 'ok';
    I.__ttsFake = () => (window.__tts === 'ok' ? wav : null);
    // 測試角色預設是裝置朗讀；__tts＝ok 時當成有雲端聲音（角色資料重新載入也照樣）
    setInterval(() => { for (const k in L.charOf) { const c = L.charOf[k]; if (!c) continue; c.data = c.data || {}; c.data.voice = Object.assign({}, c.data.voice, { provider: window.__tts === 'ok' ? 'cloudtest' : 'browser' }); } }, 40);
    for (const k in L.charOf) { const c = L.charOf[k]; if (c) { c.data = c.data || {}; c.data.voice = Object.assign({}, c.data.voice, { provider: 'cloudtest' }); } }
    return typeof I.__xpVoice.blob === 'function';
  });
  ok(stubbed, '（測試準備）語音服務換成假的：回一段 4 秒的音檔');
  const vst = () => mf.evaluate(() => { const P = WOS.instance().__xpVoice, s = P.state(), a = P.audio(); return { id: s.id, st: s.st, mode: s.mode || '', paused: a ? a.paused : null, t: a ? a.currentTime : 0, d: a ? a.duration : 0, rate: a ? a.playbackRate : 0 }; });
  await tap(mf, vm[0]); await sleep(1100);
  let V = await vst(); B = await bars();
  ok(V.mode === 'audio' && V.st === 'play' && V.paused === false && /xp-play/.test(B[0].cls) && parseFloat(B[0].px) > 0, '有音檔：開始播，聲波照真的進度染色', [V, B[0].cls, B[0].px]);
  await tap(mf, vm[0]); await sleep(450);
  V = await vst(); B = await bars(); const pausedAt = V.t;
  ok(V.st === 'pause' && V.paused === true && /xp-pause/.test(B[0].cls) && !/xp-play/.test(B[0].cls) && parseFloat(B[0].px) > 0, '再點一下：暫停，染到哪停在哪', [V, B[0].cls, B[0].px]);
  await shot(p, 'paused');
  await sleep(500);
  ok(Math.abs((await vst()).t - pausedAt) < 0.05, '暫停的時候時間不會偷偷往前');
  const cancelled=await mf.evaluate(async id=>{
    const wave=document.querySelector('.xp-voice[data-xmid="'+id+'"] .vk-wave'),box=wave.getBoundingClientRect();
    const event=(type,x,pointerId=71)=>wave.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId,
      isPrimary:true,pointerType:'touch',clientX:box.left+box.width*x,clientY:box.top+box.height/2}));
    const bar=wave.closest('button'),progress=()=>parseFloat(bar.style.getPropertyValue('--vk-px'));
    const before=progress(), time=WOS.instance().__xpVoice.audio().currentTime;
    event('pointerdown',.05);event('pointermove',.88);
    const moved=progress(),memory=!!document.querySelector('.xm-swiping');
    event('pointerup',.88,72);
    const retained=bar.classList.contains('vk-seek');
    event('pointercancel',.88);
    event('pointerdown',.95);event('pointermove',.07);
    const quote=!!document.querySelector('.xo-swq.on') || !!WOS.instance().sg?.drag;
    event('pointercancel',.07);
    await new Promise(resolve=>setTimeout(resolve,160));
    return {before,moved,after:progress(),retained,memory,quote,delta:WOS.instance().__xpVoice.audio().currentTime-time};
  },vm[0].id);
  ok(!cancelled.memory && !cancelled.quote,'聲波前後拖曳不會開啟記憶館、引用或側欄',cancelled);
  ok(cancelled.retained && cancelled.moved>cancelled.before && Math.abs(cancelled.after-cancelled.before)<1 &&
    Math.abs(cancelled.delta)<.02,'拖曳聲波時忽略另一根手指，取消會復原播放位置與進度',cancelled);
  await tap(mf, vm[0]); await sleep(600);
  V = await vst();
  ok(V.st === 'play' && V.paused === false && V.t > pausedAt, '第三下：從剛剛停的地方接著播', V);
  // 拖聲波到七成
  const seek = await mf.evaluate(async (id) => {
    const wv = document.querySelector('.xp-voice[data-xmid="' + id + '"] .vk-wave'), r = wv.getBoundingClientRect(), y = r.top + r.height / 2, ev = (t, x) => wv.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: y, pointerId: 1 }));
    ev('pointerdown', r.left + 4); ev('pointermove', r.left + r.width * 0.4); ev('pointermove', r.left + r.width * 0.7); ev('pointerup', r.left + r.width * 0.7);
    wv.closest('.xp-voice').click();   // 放開之後多出來的那一下 click 要被吞掉，不能變成暫停
    await new Promise((res) => setTimeout(res, 250));
    const P = WOS.instance().__xpVoice, a = P.audio(); return { f: a.currentTime / a.duration, st: P.state().st };
  }, vm[0].id);
  ok(seek.f > 0.66 && seek.f < 0.85 && seek.st === 'play', '拖聲波：跳到拖到的位置，放開後繼續播（不會誤觸暫停）', seek);
  await mf.evaluate(() => WOS.instance().__xpVoice.rate(1.5)); await sleep(150);
  ok((await vst()).rate === 1.5, '倍速 1.5×：正在播的這則馬上變快');
  await menu(mf, vm[0]);
  await mf.click('.xm-sheet.in [data-xm="x-vplay"]'); await sleep(900);
  V = await vst();
  ok(V.st === 'play' && V.t < 1.6 && V.rate === 1.5, '從頭播放：回到開頭重新播，速度照舊', V);
  await mf.evaluate(() => WOS.instance().__xpVoice.stop()); await sleep(300);

  // ---- 語音資訊 ----
  await menu(mf, vm[0]);
  await mf.click('.xm-sheet.in [data-xm="x-vinfo"]');
  await mf.waitForSelector('.xm-sheet.in .vk-info', { timeout: 8000 }); await sleep(350);
  const info = await mf.evaluate(() => ({ rows: [...document.querySelectorAll('.xm-sheet.in .vk-irow')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()), rates: [...document.querySelectorAll('.xm-sheet.in .vk-rates .xm-chip')].map((b) => b.innerText + ':' + b.getAttribute('aria-pressed')), over: document.querySelector('.xm-sheet.in .xm-card').scrollWidth > document.querySelector('.xm-sheet.in .xm-card').clientWidth + 1 }));
  ok(info.rows.length === 4 && /誰說的 小雪/.test(info.rows[0]) && /秒 · \d+ 個字/.test(info.rows[2]) && /^聲音 /.test(info.rows[3]) && !info.rows.some((r) => /聽過了嗎|聲波/.test(r)) && !info.over, '語音資訊：只有誰說的、時間、長度、聲音來源（沒有「聽過了嗎」「聲波」）', info.rows);
  eq(info.rates, ['0.75×:false', '1×:false', '1.25×:false', '1.5×:true', '2×:false'], '播放速度五檔，現在是 1.5×');
  await shot(p, 'voice-info');
  await mf.click('.xm-sheet.in .vk-rates [data-v="1"]'); await sleep(200);
  ok((await p.evaluate(() => localStorage.getItem('warmth.voice.rate'))) === '1' && await mf.evaluate(() => document.querySelector('.xm-sheet.in .vk-rates [data-v="1"]').getAttribute('aria-pressed') === 'true'), '改回 1×：記在這台裝置');
  await mf.click('.xm-sheet.in .xm-card [data-xm="close"]'); await sleep(400);

  // ---- 儲存音訊 ----
  await mf.evaluate(() => { window.__dl = []; HTMLAnchorElement.prototype.click = function () { window.__dl.push(this.download || this.href); }; });
  await menu(mf, vm[0]);
  await mf.click('.xm-sheet.in [data-xm="x-vsave"]'); await sleep(900);
  const dl = await mf.evaluate(() => window.__dl);
  ok(dl.length === 1 && /^小雪-語音-.+\.wav$/.test(dl[0]) && (await flashes(mf)).some((x) => /音檔存好了/.test(x)), '儲存音訊：存成一個音檔，檔名有角色名和時間', dl);
  await mf.evaluate(() => { window.__tts = 'none'; }); await sleep(120);
  await menu(mf, vm[0]);
  await mf.click('.xm-sheet.in [data-xm="x-vsave"]'); await sleep(900);
  ok((await mf.evaluate(() => window.__dl.length)) === 1 && (await flashes(mf)).some((x) => /沒有音檔可以存/.test(x)), '沒有雲端聲音時：說清楚沒有音檔，不會存一個空檔');

  // ---- 沒播成：標出來，點一下再試 ----
  await mf.evaluate(() => { window.speechSynthesis.speak = (u) => { setTimeout(() => u.onerror && u.onerror({ error: 'synthesis-failed' }), 60); }; });
  await tap(mf, vm[0]); await sleep(700);
  B = await bars();
  ok(/xp-fail/.test(B[0].cls) && !/xp-play|xp-load/.test(B[0].cls) && (await flashes(mf)).some((x) => /沒播成，點一下再試/.test(x)), '念不出來：語音條標成沒播成，提示點一下再試', B[0].cls);
  const fm = await mf.evaluate(() => { const b = document.querySelector('.xp-voice.xp-fail'), d = b && b.querySelector('.xp-vd'), on = b && b.classList.contains('vk-on'), ic = b && getComputedStyle(b.querySelector(on ? '.vk-btn' : '.xp-vw'), '::after'); return b ? { on, txt: b.innerText.replace(/\s+/g, ' ').trim(), after: getComputedStyle(d, '::after').content, icon: ic.content !== 'none' && parseFloat(ic.width) >= 14 } : null; });
  ok(fm && !/再試|重試/.test(fm.txt + fm.after) && (fm.after === 'none' || fm.after === 'normal') && fm.icon, '沒播成的語音條只有「再試一次」的圖示，沒有字', fm);
  await shot(p, 'failed');
  await mf.evaluate(() => { window.__tts = 'ok'; }); await sleep(120);
  await tap(mf, vm[0]); await sleep(900);
  B = await bars(); V = await vst();
  ok(!/xp-fail/.test(B[0].cls) && V.st === 'play', '再點一下：重試成功，標記拿掉', [B[0].cls, V]);
  await mf.evaluate(() => WOS.instance().__xpVoice.stop()); await sleep(300);

  // ---- 聲音收藏 ----
  await p.evaluate(() => localStorage.removeItem('warmth.favorites.v1'));
  await menu(mf, vm[0]);
  await mf.click('.xm-sheet.in [data-xm="x-valbum"]');
  await mf.waitForSelector('.xm-sheet.in [data-xm="keep"]', { timeout: 8000 }); await sleep(350);
  ok(/還沒有收藏的語音/.test(await mf.evaluate(() => document.querySelector('.xm-sheet.in .xm-card').innerText)), '聲音收藏一開始是空的，有「把這一則收進來」');
  await mf.click('.xm-sheet.in [data-xm="keep"]'); await sleep(300);
  let al = await mf.evaluate(() => ({ rows: document.querySelectorAll('.xm-sheet.in .vk-arow').length, keep: !!document.querySelector('.xm-sheet.in [data-xm="keep"]'), tx: (document.querySelector('.xm-sheet.in .vk-arow p') || {}).innerText || '', bars: document.querySelectorAll('.xm-sheet.in .vk-arow .vk-wave i').length,
    fit: [...document.querySelectorAll('.xm-sheet.in .vk-arow')].every((r) => r.getBoundingClientRect().right <= document.querySelector('.xm-sheet.in .xm-card').getBoundingClientRect().right), fav: JSON.parse(localStorage.getItem('warmth.favorites.v1') || '[]').map((x) => x.kind) }));
  ok(al.rows === 1 && !al.keep && /今天有點累/.test(al.tx) && al.bars >= 12 && al.fit, '收進來：相簿多一則，有語音條和文字', al);
  eq(al.fav, ['voice'], '存在收藏夾裡（收藏夾頁面也看得到）');
  await mf.click('.xm-sheet.in .vk-alb'); await sleep(1000);
  V = await vst();
  ok(/^fav-/.test(String(V.id)) && V.st === 'play' && await mf.evaluate(() => document.querySelector('.xm-sheet.in .vk-alb').classList.contains('xp-play')), '在相簿裡點一下就播', V);
  await shot(p, 'voice-album');
  await mf.click('.xm-sheet.in .vk-alb'); await sleep(400);
  ok(!(await vst()).id, '再點一下：停');
  await mf.click('.xm-sheet.in [data-xm="adel"]'); await sleep(300);
  ok(await mf.evaluate(() => !document.querySelector('.xm-sheet.in .vk-arow') && !!document.querySelector('.xm-sheet.in [data-xm="keep"]')), '拿掉：相簿空了，可以再收一次');
  await mf.click('.xm-sheet.in .xm-card [data-xm="close"]'); await sleep(400);
  await mf.evaluate(() => { window.speechSynthesis.speak = (u) => { setTimeout(() => u.onstart && u.onstart(), 60); window.__sayEnd = () => u.onend && u.onend(); }; window.__tts = 'none'; });

  // ---- 夜色 ----
  await mf.evaluate(() => { document.documentElement.classList.add('wk-night'); WOS.instance().setState({}); }); await sleep(400);
  const nb = (await bars())[0].bg;
  ok(/rgba\(240, 150, 185/.test(nb), '夜色：心動頻率換成深色版', nb);
  await shot(p, 'night-heart');
  await mf.evaluate(() => { document.documentElement.classList.remove('wk-night'); });

  // ---- 改回跟著聊天 ----
  await openPicker();
  await mf.click('.xm-sheet.in .vk-card[data-v="default"]'); await sleep(120);
  await mf.click('.xm-sheet.in [data-xm="ok"]'); await sleep(600);
  B = await bars();
  ok(B.every((b) => !b.on && b.n === 0 && b.oldIc !== 'none') && (await flashes(mf)).some((x) => /改回跟著聊天排版/.test(x)), '選「跟著聊天」：語音條變回原本的樣子', B.map((b) => b.cls));

  await mf.evaluate(()=>{window.__tts='ok';});
  await sleep(120);
  await tap(mf,vm[0]);await sleep(520);
  const meter=()=>mf.evaluate(id=>{
    const button=document.querySelector('.xp-voice[data-xmid="'+id+'"]'),track=WOS.instance().__xpVoice.audio();
    return {progress:Number(button.style.getPropertyValue('--wm-played')),audio:track.currentTime/track.duration,
      active:button.classList.contains('wm-meter'),height:Number(button.style.getPropertyValue('--wm-mid'))};
  },vm[0].id);
  const start=await meter();
  ok(start.active && start.height>0 && start.progress>0 && Math.abs(start.progress-start.audio)<.09,
    '預設語音泡泡會取樣已有聲波，進度跟隨播放時間',start);
  await tap(mf,vm[0]);await sleep(250);
  const paused=await meter();await sleep(200);
  ok(paused.progress>0 && (await meter()).progress===paused.progress,'預設語音泡泡暫停時進度停住',paused);
  await mf.evaluate(()=>WOS.instance().__xpVoice.stop());await sleep(240);
  const cleared=await meter();
  ok(!cleared.active && !cleared.height && !cleared.progress,'停止時釋放聲波樣式與進度',cleared);
  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try { await run(); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
