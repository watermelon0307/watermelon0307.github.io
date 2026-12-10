#!/usr/bin/env node
/* 話題中心 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/topics-test/topics.e2e.mjs（TOPIC_SHOTS=資料夾 可以指定截圖位置）
   做的事：本機伺服器 → 示範帳號進 App → 接上假模型（只在測試瀏覽器裡，回固定的話）→ 建角色 → 聊天室裡：
   輸入框旁的「話題」鍵、面板（分類、推薦、換一批、搜尋）、填進輸入框、①②③分開傳（手動與等回覆自動）、小遊戲（開始與結束）、
   深度話題的追問（引用 TA 的話）、戀愛向話題的門檻、收藏／隱藏／自訂／匯入、繁簡切換、排版不溢出、沒有程式錯誤。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.TOPIC_SHOTS ? resolve(process.env.TOPIC_SHOTS) : mkdtempSync(join(tmpdir(), 'topics-'));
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
const MOCK_HOST = 'llm.topics.invalid';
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


/* ================= 話題中心 ================= */
const MAIN = (p) => frameOf(p, 'Main.dc.html');
const thread = (mf) => mf.evaluate(() => { const i = WOS.instance(); return (i.state.threads[i.state.who] || []).map((m) => ({ id: m.id, sid: m.sid, from: m.from, text: m.text || '' })); });
async function waitFor(fn, label, ms) { for (let i = 0; i < (ms || 60); i++) { const v = await fn(); if (v) return v; await sleep(250); } ok(false, label + '（等太久）'); return null; }
const convId = (p) => p.evaluate(async () => { const r = await fetch('/api/conversations'); const l = await r.json(); return (l.find((c) => c.type === 'direct') || {}).id; });
const msgs = async (p, cid) => (await api(p, '/api/conversations/' + cid + '/messages?limit=200')).body;
const draft = (mf) => mf.evaluate(() => WOS.instance().state.draft);
const panelOpen = (mf) => mf.evaluate(() => !!document.querySelector('.tp-ov.in'));
const cards = (mf) => mf.evaluate(() => [...document.querySelectorAll('.tp-ov .tp-card')].map((c) => ({ id: c.getAttribute('data-card'), rec: c.classList.contains('rec'), text: c.querySelector('.tp-txt').innerText })));
const dataInfo = (mf) => mf.evaluate(() => { const D = window.YWTopicData; if (!D) return null; return { n: D.items.length, r: D.items.filter((x) => x[1] & 1).length }; });
async function openPanel(mf) { if (!(await panelOpen(mf))) { await mf.click('.cr-inbar [data-tp="open"]'); } await mf.waitForSelector('.tp-ov.in .tp-tabs', { timeout: 15000 }); await sleep(450); }
async function search(mf, q) { await mf.fill('.tp-ov [data-tp="q"]', q); await sleep(450); }
async function idsAreRomance(mf, ids) {
  return mf.evaluate((ids) => {
    const D = window.YWTopicData, F = (s, t) => s + '|' + JSON.stringify(t);
    const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
    const map = {}; D.items.forEach((a) => { map['b' + fnv(F(D.subs[a[0]].id, a[2]))] = a[1] & 1; });
    return ids.map((id) => map[id] === 1);
  }, ids);
}

async function run() {
  console.log('\n話題中心：入口、面板、推薦、填入、分開傳送、小遊戲、追問、戀愛門檻、收藏、自訂、匯入、繁簡');
  const { ctx, p, errs } = await open(390, 844);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'topics-dummy', model: 'topics-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  let fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊，喜歡咖啡和音樂。', '今天在路上看到一家新開的甜品店。');
  await fr.click('.cr-done [data-act="cset"]'); await hubReady(fr);
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2200);
  const cid = await convId(p);
  ok(!!cid, '（準備）有一段私聊', cid);
  await waitFor(async () => (await thread(mf)).some((m) => m.from === 'npc' && /甜品店/.test(m.text)), '開場白出現');

  // ---- 01 入口 ----
  const btn = await mf.evaluate(() => { const b = document.querySelector('.cr-inbar [data-tp="open"]'); if (!b || !b.offsetParent) return null; const bar = b.closest('.cr-inbar'), br = bar.getBoundingClientRect(), r = b.getBoundingClientRect(), d = document.getElementById('draft').getBoundingClientRect(); return { w: b.offsetWidth, h: b.offsetHeight, inside: r.right <= br.right + 1 && r.left >= br.left - 1, draftW: Math.round(d.width), aria: b.getAttribute('aria-label') }; });
  ok(btn && btn.aria === '話題', '輸入框旁有獨立的「話題」鍵（不用開「＋」）', btn);
  ok(btn && btn.h >= 40 && btn.w >= 34 && btn.inside, '話題鍵夠大、沒有擠出輸入列', btn);
  ok(btn && btn.draftW >= 90, '輸入框還有足夠的寬度', btn && btn.draftW);

  // ---- 02 面板 ----
  await openPanel(mf);
  const head = await mf.evaluate(() => ({ h: document.querySelector('.tp-head h2').textContent, tabs: [...document.querySelectorAll('.tp-tabs button')].map((b) => b.textContent), sec: [...document.querySelectorAll('.tp-sec b')].map((b) => b.textContent) }));
  ok(head.h === '話題靈感', '面板標題「話題靈感」', head.h);
  eq(head.tabs, ['一般話題', '深度話題', '聊天梗', '我的'], '三大類＋我的');
  ok(head.sec.some((s) => /^為你推薦/.test(s)), '有「為你推薦」', head.sec);
  const info = await dataInfo(mf);
  ok(info && info.n >= 60, '題庫載入（' + (info && info.n) + ' 則，其中戀愛向 ' + (info && info.r) + ' 則）', info);
  await shot(p, 'panel');

  // 聊天梗分頁：推薦三則、換一批會換
  await mf.click('.tp-tabs [data-v="meme"]'); await sleep(350);
  let c1 = (await cards(mf)).filter((c) => c.rec).map((c) => c.id);
  ok(c1.length >= 1 && c1.length <= 3, '聊天梗：為你推薦 1～3 則', c1.length);
  await mf.click('.tp-ov [data-tp="recmore"]'); await sleep(300);
  let c2 = (await cards(mf)).filter((c) => c.rec).map((c) => c.id);
  ok(c2.length && c2.some((id) => c1.indexOf(id) < 0), '換一批：推薦換成別的', [c1, c2]);

  // ---- 03 戀愛向門檻：示範帳號不是成年認證 → 一則都不出現 ----
  const gate = await api(p, '/api/theater/gate?ids=' + encodeURIComponent((await chars(p))[0].id));
  const allIds = (await cards(mf)).map((c) => c.id);
  const rflags = await idsAreRomance(mf, allIds);
  if (gate.body && gate.body.adult === true && gate.body.chars && gate.body.chars[0] && gate.body.chars[0].romance) ok(true, '（這個測試帳號是成年認證，略過「藏起來」的檢查）');
  else {
    ok(rflags.every((x) => !x), '沒通過 18+ 門檻：聊天梗裡看不到任何戀愛向的話題', allIds.filter((id, i) => rflags[i]));
    const note = await mf.evaluate(() => { const n = [...document.querySelectorAll('.tp-note')].map((x) => x.textContent).join(' '); return n; });
    ok(/戀愛向的 \d+ 則沒有顯示/.test(note), '說明有幾則戀愛向的話題沒顯示、為什麼', note.slice(0, 80));
    await search(mf, '寶寶');
    const rs = (await cards(mf)).map((c) => c.id), rf2 = await idsAreRomance(mf, rs);
    ok(rf2.every((x) => !x), '搜尋「寶寶」也搜不出戀愛向的話題', rs.length);
    await search(mf, '');
  }
  // 門檻通過時才出現（直接設定這個角色的門檻結果）
  await sleep(1500);   // 等第一次打開面板時問的門檻回來，才不會蓋掉下面設定的結果
  await mf.evaluate(() => { const I = WOS.instance(), L = I.__live, ch = L.charOf[I.state.who]; I.__topics.gate[ch.id] = { ok: true, at: Date.now() }; I.__topics.close(); });
  await sleep(500); await openPanel(mf);
  await mf.click('.tp-tabs [data-v="meme"]'); await sleep(300);
  await search(mf, '寶寶');
  const ids2 = (await cards(mf)).map((c) => c.id), rf3 = await idsAreRomance(mf, ids2);
  ok(rf3.some((x) => x), '門檻通過（成年＋角色允許）時，戀愛向的話題才出現', rf3.filter(Boolean).length);
  await search(mf, '');
  await mf.evaluate(() => { const I = WOS.instance(), L = I.__live, ch = L.charOf[I.state.who]; I.__topics.gate[ch.id] = { ok: false, at: Date.now() }; I.__topics.close(); });
  await sleep(500);

  // ---- 04 單則：填進輸入框，確認後才送 ----
  await openPanel(mf);
  await mf.click('.tp-tabs [data-v="meme"]'); await sleep(300);
  await search(mf, '富豪排行榜');
  const n0 = (await thread(mf)).length;
  await mf.click('.tp-ov .tp-card [data-tp="use"]'); await sleep(700);
  const d1 = await draft(mf);
  ok(/富豪排行榜|富豪世界排行榜/.test(d1), '使用話題：填進輸入框', d1.slice(0, 30));
  ok(!(await panelOpen(mf)), '填好後面板收起來');
  ok((await thread(mf)).length === n0, '還沒送出（等你確認）');
  const focus = await mf.evaluate(() => document.activeElement && document.activeElement.id);
  ok(focus === 'draft', '游標停在輸入框，可以直接改', focus);
  await mf.fill('#draft', d1 + '（改過）'); await mf.press('#draft', 'Enter');
  await waitFor(async () => (await thread(mf)).some((m) => m.from === 'me' && /（改過）$/.test(m.text)), '改過的話題送出');

  // ---- 05 ①②分開傳：手動 ----
  await waitFor(async () => !(await mf.evaluate(() => WOS.instance().state.typing)), 'TA 回完');
  await sleep(800);
  await openPanel(mf);
  await search(mf, '小豬和小狗');
  await mf.click('.tp-ov .tp-card [data-tp="use"]'); await sleep(400);
  const parts = await mf.$$eval('.tp-ov [data-ed="parts"] textarea', (a) => a.map((x) => x.value));
  eq(parts.length, 2, '連環套路：編輯框分成兩段（①②）');
  await mf.evaluate(() => { const c = document.querySelector('.tp-ov [data-ed="wait"]'); if (c) c.checked = false; });
  const before = (await thread(mf)).filter((m) => m.from === 'me').length;
  await mf.click('.tp-ov [data-tp="runstart"]'); await sleep(900);
  let mine = (await thread(mf)).filter((m) => m.from === 'me');
  ok(mine.length === before + 1 && /小豬不吃飯了/.test(mine[mine.length - 1].text) && !/果然/.test(mine[mine.length - 1].text), '①先單獨送出一則（沒有和②合在一起）', mine.slice(-1));
  const barTxt = await mf.evaluate(() => { const b = document.querySelector('.tp-bar'); return b && !b.hidden ? b.innerText : ''; });
  ok(/分開傳送 1／2/.test(barTxt) && /果然小豬更了解豬/.test(barTxt), '聊天上方顯示進度和下一則', barTxt.replace(/\s+/g, ' ').slice(0, 60));
  await shot(p, 'run-bar');
  await mf.click('.tp-bar [data-tpb="next"]'); await sleep(900);
  mine = (await thread(mf)).filter((m) => m.from === 'me');
  ok(mine.length === before + 2 && mine[mine.length - 1].text === '果然小豬更了解豬', '按「傳送②」：②是另一則獨立訊息', mine.slice(-2).map((m) => m.text));
  ok(await mf.evaluate(() => { const b = document.querySelector('.tp-bar'); return !b || b.hidden; }), '傳完，進度條收起來');
  const server = await waitFor(async () => { const l = await msgs(p, cid); const me = (l || []).filter((m) => m.sender === 'user' || m.role === 'user' || m.from === 'me'); const a = me.findIndex((m) => /小豬不吃飯了/.test(m.text || m.content || '')); return a >= 0 && me[a + 1] && /果然小豬更了解豬/.test(me[a + 1].text || me[a + 1].content || '') ? true : null; }, '伺服器上也是兩則');
  ok(!!server, '伺服器上存成兩則各自的訊息');

  // ---- 06 ①②③自動：等 TA 回完再送下一則 ----
  await waitFor(async () => !(await mf.evaluate(() => WOS.instance().state.typing)), 'TA 回完');
  await sleep(1500);
  await openPanel(mf);
  await search(mf, '只能排第二');
  await mf.click('.tp-ov .tp-card [data-tp="use"]'); await sleep(400);
  await mf.evaluate(() => { const c = document.querySelector('.tp-ov [data-ed="wait"]'); if (c) c.checked = true; });
  const b2 = (await thread(mf)).filter((m) => m.from === 'me').length;
  await mf.click('.tp-ov [data-tp="runstart"]'); await sleep(600);
  ok((await thread(mf)).filter((m) => m.from === 'me').length === b2 + 1, '自動模式：先送①');
  const auto = await waitFor(async () => { const t = await thread(mf); const me = t.filter((m) => m.from === 'me'); return me.length >= b2 + 3 ? t : null; }, '②③在 TA 回覆後自動送出', 140);
  if (auto) {
    const seq = auto.slice(-12).map((m) => m.from + ':' + m.text.slice(0, 8));
    const i1 = auto.findIndex((m) => m.from === 'me' && /只能排第二/.test(m.text)), i2 = auto.findIndex((m) => m.from === 'me' && m.text === '你知道為什麼嗎？'), i3 = auto.findIndex((m) => m.from === 'me' && m.text === '因為老子才是老大');
    ok(i1 >= 0 && i2 > i1 && i3 > i2 && auto.slice(i1 + 1, i2).some((m) => m.from === 'npc') && auto.slice(i2 + 1, i3).some((m) => m.from === 'npc'), '①②③各自一則，而且每則之間都等到 TA 的回覆', seq);
  }

  // ---- 07 小遊戲：開始、遊戲中、結束 ----
  await waitFor(async () => !(await mf.evaluate(() => WOS.instance().state.typing)), 'TA 回完');
  await sleep(1500);
  await openPanel(mf);
  await search(mf, '只能發 emoji');
  await mf.click('.tp-ov .tp-card [data-tp="use"]'); await sleep(400);
  const g = await mf.evaluate(() => ({ r: document.querySelector('[data-ed="g1"]').value, w: document.querySelector('[data-ed="g2"]').value, e: document.querySelector('[data-ed="g3"]').value }));
  ok(/只能發 emoji/.test(g.r) && g.w && g.e, '小遊戲：規則、勝負條件、結束的話都可以先看、先改', g);
  await mf.click('.tp-ov [data-tp="gamestart"]'); await sleep(900);
  let last = (await thread(mf)).filter((m) => m.from === 'me').pop();
  ok(last && /只能發 emoji/.test(last.text) && /勝負：/.test(last.text), '開場送出規則＋勝負條件', last && last.text.slice(-40));
  let gb = await mf.evaluate(() => { const b = document.querySelector('.tp-bar'); return b && !b.hidden ? b.innerText : ''; });
  ok(/遊戲中：只能發 emoji/.test(gb), '聊天上方顯示「遊戲中」和結束鍵', gb.replace(/\s+/g, ' ').slice(0, 50));
  await shot(p, 'game-bar');
  await mf.click('.tp-bar [data-tpb="gend"]'); await sleep(900);
  last = (await thread(mf)).filter((m) => m.from === 'me').pop();
  ok(last && last.text === g.e, '按「結束遊戲」送出結束的話', last && last.text);
  gb = await mf.evaluate(() => { const b = document.querySelector('.tp-bar'); return b && !b.hidden ? b.innerText : ''; });
  ok(!/遊戲中/.test(gb), '遊戲條收起來');

  // ---- 08 深度話題：TA 回答後給追問 ----
  await waitFor(async () => !(await mf.evaluate(() => WOS.instance().state.typing)), 'TA 回完');
  await sleep(1200);
  LLM.replies.push(['最怕被誰忘記', '我覺得人活著最重要的是被記得，被某個人好好記住，就不算白來一趟。']);
  await openPanel(mf);
  await mf.click('.tp-tabs [data-v="my"]'); await sleep(250);
  await mf.click('.tp-chips [data-v="custom"]'); await sleep(250);
  await mf.fill('.tp-ov [data-tp="newtext"]', '你最怕被誰忘記？為什麼？');
  await mf.selectOption('.tp-ov [data-tp="newcat"]', 'deep');
  await mf.click('.tp-ov [data-tp="add"]'); await sleep(300);
  await mf.click('.tp-tabs [data-v="deep"]'); await sleep(250);
  await mf.click('.tp-chips [data-v="mine"]'); await sleep(250);
  const deepCard = (await cards(mf)).find((c) => /最怕被誰忘記/.test(c.text));
  ok(!!deepCard, '自訂的深度話題出現在「深度話題 → 自訂」');
  await mf.click('.tp-ov .tp-card[data-card="' + (deepCard && deepCard.id) + '"] [data-tp="use"]'); await sleep(600);
  ok(/最怕被誰忘記/.test(await draft(mf)), '深度話題填進輸入框');
  await mf.press('#draft', 'Enter');
  const fu = await waitFor(async () => mf.evaluate(() => { const b = document.querySelector('.tp-bar .tp-fu'); return b && b.offsetParent ? [...b.querySelectorAll('.q')].map((x) => x.textContent) : null; }), 'TA 回答後出現追問', 120);
  ok(fu && fu.length >= 2, 'TA 回答後出現 2～3 個追問，由你決定要不要問', fu);
  const lastNpc = (await thread(mf)).filter((m) => m.from === 'npc').slice(-3).map((m) => m.text);
  ok(fu && fu.some((q) => /被記得|好好記住|白來一趟|最重要的是/.test(q)), '追問裡引用了 TA 剛剛說的話', { fu, lastNpc, calls: LLM.calls.slice(-2).map((c) => c.sys.slice(0, 60)) });
  await shot(p, 'followup');
  if (fu) {
    await mf.click('.tp-bar .tp-fu .q'); await sleep(500);
    ok((await draft(mf)) === fu[0], '點追問：填進輸入框（不會直接送出）', await draft(mf));
    await mf.fill('#draft', '');
  }

  // ---- 09 收藏、不感興趣、恢復 ----
  await openPanel(mf);
  await mf.click('.tp-tabs [data-v="gen"]'); await sleep(250);
  await search(mf, '');
  const any = (await cards(mf)).find((c) => !c.rec) || (await cards(mf))[0];
  if (any) {
    await mf.click('.tp-ov .tp-card[data-card="' + any.id + '"] [data-tp="fav"]'); await sleep(250);
    await mf.click('.tp-tabs [data-v="my"]'); await sleep(250);
    await mf.click('.tp-chips [data-v="fav"]'); await sleep(250);
    ok((await cards(mf)).some((c) => c.id === any.id), '收藏：出現在「我的 → 收藏」');
    await mf.click('.tp-tabs [data-v="gen"]'); await sleep(250);
    await mf.click('.tp-ov .tp-card[data-card="' + any.id + '"] [data-tp="hide"]'); await sleep(300);
    ok(!(await cards(mf)).some((c) => c.id === any.id), '不感興趣：之後不再出現');
    await mf.click('.tp-tabs [data-v="my"]'); await sleep(250);
    await mf.click('.tp-chips [data-v="hidden"]'); await sleep(250);
    ok((await cards(mf)).some((c) => c.id === any.id), '「已隱藏」看得到它');
    await mf.click('.tp-ov .tp-card[data-card="' + any.id + '"] [data-tp="unhide"]'); await sleep(250);
    ok(!(await cards(mf)).some((c) => c.id === any.id), '按「恢復顯示」就回到題庫');
  } else ok(false, '一般話題沒有卡片');
  await mf.click('.tp-chips [data-v="recent"]'); await sleep(250);
  ok((await cards(mf)).length >= 3, '「最近使用」記得剛剛用過的話題', (await cards(mf)).length);

  // ---- 10 匯入 JSON／TXT ----
  await mf.click('.tp-chips [data-v="custom"]'); await sleep(250);
  const tmp = mkdtempSync(join(tmpdir(), 'topics-imp-'));
  writeFileSync(join(tmp, 'a.json'), JSON.stringify([{ text: '匯入測試：你最近最常聽哪首歌？', cat: '一般話題' }, { parts: ['匯入測試：猜猜我在想什麼', '答錯了，是你'] }, { name: '匯入測試接龍', rules: '我們來玩文字接龍', win: '接不下去就輸', end: '接龍結束' }, '匯入測試：你最近最常聽哪首歌？']));
  await mf.setInputFiles('.tp-ov [data-tp="file"]', join(tmp, 'a.json')); await sleep(600);
  let cs = (await cards(mf)).filter((c) => /匯入測試/.test(c.text));
  ok(cs.length === 3, '匯入 JSON：一般、分段、遊戲各一則，重複的那則略過', cs.map((c) => c.text.slice(0, 16)));
  writeFileSync(join(tmp, 'b.txt'), '# 註解\n匯入測試TXT：今天天氣怎麼樣？\n①匯入測試TXT：我有個秘密②騙你的\n');
  await mf.setInputFiles('.tp-ov [data-tp="file"]', join(tmp, 'b.txt')); await sleep(600);
  cs = (await cards(mf)).filter((c) => /匯入測試TXT/.test(c.text));
  ok(cs.length === 2 && cs.some((c) => /①/.test(c.text) && /②/.test(c.text)), '匯入 TXT：一行一則，①②會變成分段', cs.map((c) => c.text.slice(0, 20)));
  await mf.fill('.tp-ov [data-tp="newtext"]', '寶寶今天有沒有想我');
  await mf.click('.tp-ov [data-tp="add"]'); await sleep(300);
  const toast1 = await mf.evaluate(() => { const t = WOS.instance().state.toast; return t && t.text ? String(t.text) : ''; });
  ok(/戀愛向/.test(toast1), '自訂的戀愛向話題：沒過門檻的角色不會看到（並說明）', toast1);

  // ---- 11 繁／簡 ----
  await mf.click('.tp-tabs [data-v="gen"]'); await sleep(250);
  await mf.click('.tp-ov [data-tp="hans"]');
  await waitFor(async () => mf.evaluate(() => document.querySelector('.tp-ov [data-tp="hans"]').textContent === '简'), '切成簡體');
  await sleep(300);
  const hansTxt = (await cards(mf)).map((c) => c.text).join('');
  ok(!/[們這說時會麼個來為對沒還進過發點問樣經開關頭動現讓認識應該誰嗎]/.test(hansTxt) && /[们这说时会么个来为对没还进过发点问样经开关头动现让认识应该谁吗]/.test(hansTxt), '簡體：卡片文字轉成簡體', hansTxt.slice(0, 40));
  await search(mf, '富豪');
  await mf.click('.tp-ov .tp-card [data-tp="use"]'); await sleep(700);
  const dh = await draft(mf);
  ok(/排行榜/.test(dh) && /后悔|这|个/.test(dh), '簡體：填進輸入框的也是簡體', dh.slice(0, 30));
  await mf.fill('#draft', '');
  await openPanel(mf);
  await mf.click('.tp-ov [data-tp="hans"]'); await sleep(400);

  // ---- 12 排版、返回鍵 ----
  await mf.click('.tp-tabs [data-v="meme"]'); await sleep(300);
  const lay = await mf.evaluate(() => { const ov = document.querySelector('.tp-ov'), r = ov.getBoundingClientRect(), bad = []; ov.querySelectorAll('*').forEach((e) => { if (!e.offsetParent || e.closest('.tp-chips')) return; const q = e.getBoundingClientRect(); if (q.right > r.right + 1 || q.left < r.left - 1) bad.push(e.className || e.tagName); }); const small = [...ov.querySelectorAll('button')].filter((b) => b.offsetParent && b.offsetHeight < 30).map((b) => b.textContent.slice(0, 8)); const fs = [...ov.querySelectorAll('.tp-txt,.tp-tags span,.tp-note,.tp-chips button')].filter((e) => e.offsetParent).map((e) => parseFloat(getComputedStyle(e).fontSize)); const ch = ov.querySelector('.tp-chips').getBoundingClientRect(); if (ch.right > r.right + 1) bad.push('tp-chips'); return { over: [...new Set(bad)].slice(0, 5), small: small.slice(0, 5), minFont: Math.min.apply(null, fs) }; });
  ok(!lay.over.length, '面板沒有左右溢出', lay.over);
  ok(!lay.small.length, '按鈕都夠大（至少 30px 高）', lay.small);
  ok(lay.minFont >= 11.5, '字不會太小（最小 ' + lay.minFont + 'px）', lay.minFont);
  await shot(p, 'panel-meme');
  await p.evaluate(() => WarmthOS.back()); await sleep(600);
  ok(!(await panelOpen(mf)), '按返回：先收起話題面板，不會直接離開聊天室');
  ok(await mf.evaluate(() => WOS.instance().state.view === 'chat'), '還在聊天室');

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
