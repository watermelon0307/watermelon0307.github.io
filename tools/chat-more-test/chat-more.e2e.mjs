#!/usr/bin/env node
/* 一對一聊天室的新功能 · 在真的瀏覽器裡走一遍（Playwright／Chromium，390×844）
   用法：node tools/chat-more-test/chat-more.e2e.mjs（CHATMORE_SHOTS=資料夾 可以指定截圖位置）
   第一段（接上只在測試瀏覽器裡的假模型，不連外）：
     回覆版本「‹ 2/3 ›」、停在哪版就用哪版、重新整理還在；長按看上下文用量／快取命中率；
     「選到這裡」→ 合併轉發給另一位角色 → 對方收到「A 與 B 的聊天記錄」卡片、點開看全部、對方的 AI 看得到內容；
     想起記憶：相關的在、不相干的沒被塞進去；記憶整理（AI 給建議）
   第二段（沒有接 AI 的示範模式）：記憶管理 →「整理」五類示範建議、勾選／略過、按確定才改
   另外：tools/chat-more-test/recall.test.mjs 是不用瀏覽器的記憶召回測試 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHATMORE_SHOTS ? resolve(process.env.CHATMORE_SHOTS) : mkdtempSync(join(tmpdir(), 'chatmore-'));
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

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900))); } };

/* ---------- 假的模型 ---------- */
const MOCK_HOST = 'llm.chatmore.invalid';
const LLM = { calls: [], n: {}, cache: true, tidy: 0 };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const str = (c) => typeof c === 'string' ? c : JSON.stringify(c);
function usage() {
  // 這次的上下文 15234 tokens，其中 14300 是快取讀到的（94%）；關掉快取時就不回報 cached_tokens
  return LLM.cache ? { prompt_tokens: 15234, completion_tokens: 42, total_tokens: 15276, prompt_tokens_details: { cached_tokens: 14300 } } : { prompt_tokens: 15234, completion_tokens: 42, total_tokens: 15276 };
}
function sse(model, text) {
  return 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
    'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: usage() }) + '\n\ndata: [DONE]\n\n';
}
// 記憶整理：照請求裡列的代號（[m1]…）給建議
function tidyJson(user) {
  const ref = (re) => { const m = user.split('\n').find((l) => re.test(l)); const r = m && /\[(m\d+|u\d+)\]/.exec(m); return r ? r[1] : null; };
  const tea = ref(/綠茶/), cat = ref(/芒果/), exam = ref(/期末考還沒考/);
  return JSON.stringify({
    retag: tea ? [{ ref: tea, kind: 'preference', why: '講的是喜歡喝什麼' }] : [],
    keywords: cat ? [{ ref: cat, keys: ['主子', '<i>喵</i>'], why: '平常會叫牠主子' }] : [],
    files: [], merges: [],
    resolve: exam ? [{ ref: exam, why: '後來說考完了' }] : []
  });
}
async function mockModel(ctx) {
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'gpt-4o-mini', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('\n');
    const raw = req.postData() || '';
    let text;
    if (/記憶整理師/.test(sys)) { LLM.tidy++; text = tidyJson(msgs.filter((m) => m.role === 'user').map((m) => str(m.content)).join('\n')); }
    else {
      const json = !!body.response_format || /JSON/.test(sys.slice(0, 400));
      const who = /「小雪」/.test(sys) ? '小雪' : /「阿哲」/.test(sys) ? '阿哲' : '';
      text = json ? '{}' : '嗯，我在。';
      if (!json && body.stream && who) {
        LLM.n[who] = (LLM.n[who] || 0) + 1;
        LLM.calls.push({ who, at: Date.now(), msgs, raw, sys, k: LLM.n[who] });
        text = who + '第' + LLM.n[who] + '號回覆';
      }
    }
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse(body.model, text) });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: usage() }) });
  });
}

/* ---------- 開 App ---------- */
let BR, BASE;
async function open(w, h, withModel) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  if (withModel) await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const KNOWN = /reading 'who'\)\s+at Component\.sheetVals/;
  p.on('console', (m) => { const u = (m.location() || {}).url || ''; if (m.type() === 'error' && !/^Error: <\w+> attribute [\w-]+: .*\{\{/.test(m.text()) && !/%7B%7B|llm\.chatmore\.invalid/.test(u) && !(/^Failed to load resource/.test(m.text()) && u.indexOf(BASE) !== 0) && !KNOWN.test(m.text()) && !/^Access to fetch at 'https:\/\/(?!127\.0\.0\.1)[^']*' from origin .* blocked by CORS/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 1200) + ' @ ' + u); });
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
  return { ctx, p, errs };
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
async function page(p, name) { await p.evaluate((n) => WarmthOS.nav(n, {}), name); const fr = await waitFrame(p, name); await sleep(1200); return fr; }
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(450); const f = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: f }); return f; };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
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
const thread = (mf) => mf.evaluate(() => { const i = WOS.instance(); return (i.state.threads[i.state.who] || []).map((m) => ({ id: String(m.id), sid: m.sid, from: m.from, turn: m.turn || null, xk: m.xk || '', text: m.text || (m.voice && m.voice.tx) || '', usage: m.usage || null, fwd: m.fwd || null })); });
async function waitThread(mf, fn, label, ms) { for (let i = 0; i < (ms || 100); i++) { const t = await thread(mf); if (fn(t)) return t; await sleep(250); } ok(false, label + '（等太久）'); const t9 = await thread(mf); console.log('  最後幾則：', JSON.stringify(t9.slice(-6).map((m) => [m.from, m.xk, m.turn, m.text.slice(0, 30)]))); if (process.env.CM_DEBUG) console.log('  模型呼叫：', JSON.stringify(LLM.calls.map((c) => [c.who, c.k, str((c.msgs.filter((m) => m.role === 'user').slice(-1)[0] || {}).content).slice(-60)]))); return t9; }
async function sendText(mf, t) {
  for (let k = 0; k < 3; k++) {
    await mf.fill('#draft', t); await mf.press('#draft', 'Enter');
    for (let i = 0; i < 12; i++) { if ((await thread(mf)).some((m) => m.from === 'me' && m.text === t)) return; await sleep(100); }
  }
  ok(false, '送不出去：' + t);
}
async function openChatOf(mf, name) {
  const k = await mf.evaluate((n) => { const i = WOS.instance(), L = i.__live; const k = Object.keys(L.charOf || {}).find((x) => L.charOf[x] && L.charOf[x].name === n); if (k) i.openChat(k); return k || null; }, name);
  await sleep(1500);
  return k;
}
const watchFlash = (mf) => mf.evaluate(() => { const i = WOS.instance(); if (i.__fw) return; i.__fw = 1; window.__fl = []; const of = i.flash; if (typeof of === 'function') i.flash = function (t) { window.__fl.push(String(t)); return of.apply(this, arguments); }; const ot = WOS.toast; if (typeof ot === 'function') WOS.toast = function (t) { window.__fl.push(String(t)); return ot.apply(this, arguments); }; });
const flashes = (mf) => mf.evaluate(() => window.__fl || []);
async function menuOn(mf, id) {
  for (let i = 0; i < 20; i++) {
    const done = await mf.evaluate((id) => { const e = document.querySelector(':is(.xp-bub,.xp-voice,.xp-pic,.xp-card)[data-xmid="' + id + '"]'); if (!e) return false; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 })); return true; }, id);
    if (done) break; await sleep(250);
  }
  await mf.waitForSelector('.xm-sheet.in .xm-acts', { timeout: 5000 }); await sleep(300);
}
async function act(mf, label) { await mf.locator('.xm-sheet .xm-act', { hasText: label }).first().click(); await sleep(350); }
const closeMenu = (mf) => mf.evaluate(() => { const X = WOS.instance().__xmApi; if (X && X.closeSheet) X.closeSheet(); }).then(() => sleep(450));
const xvr = (mf) => mf.evaluate(() => [...document.querySelectorAll('.xvr')].map((e) => ({ t: (e.querySelector('.xvr-n') || {}).textContent || '', turn: (e.querySelector('[data-xvr]') || { getAttribute() { return ''; } }).getAttribute('data-turn'), prev: e.querySelector('[data-xvr="prev"]').getAttribute('aria-disabled'), next: e.querySelector('[data-xvr="next"]').getAttribute('aria-disabled') })));
const toBottom = (mf) => mf.evaluate(() => { const L = document.getElementById('msglist'); if (L) L.scrollTop = L.scrollHeight; }).then(() => sleep(300));
const callsOf = (who, t0, said) => LLM.calls.filter((c) => c.who === who && c.at >= t0 && (!said || c.msgs.some((m) => m.role === 'user' && str(m.content).indexOf(said) >= 0)));

/* ================= 第一段：接上假模型 ================= */
async function partModel() {
  console.log('\n第一段：接上測試用的假模型（gpt-4o-mini，不連外）');
  const { ctx, p, errs } = await open(390, 844, true);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'chatmore-dummy', model: 'gpt-4o-mini', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  await quickCreate(p, '阿哲', '愛吃宵夜的工程師，講話很直。', '欸你吃飯了沒');
  const fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天下班好晚，你呢？');
  const chars = (await api(p, '/api/characters')).body;
  const A = chars.find((c) => c.name === '小雪'), B = chars.find((c) => c.name === '阿哲');
  // 記憶：一條相關（芒果）、幾條不相干
  for (const m of [
    { kind: 'fact', content: '對方養了一隻橘貓叫芒果，很愛咬紙箱', importance: 4 },
    { kind: 'event', content: '對方下週三要考統計學期末考，很緊張', state: '還在準備', importance: 4 },
    { kind: 'event', content: '對方喜歡喝無糖綠茶', importance: 2 },   // 標籤放錯（喜好被標成事件），給 AI 整理用
    { kind: 'event', content: '對方的媽媽上個月住院開刀', state: '已經出院', importance: 5 },
    { kind: 'event', content: '對方週末去爬了七星山，腳很痠', importance: 3 }
  ]) await api(p, '/api/characters/' + A.id + '/memories', { body: m });
  await fr.click('.cr-done [data-act="cset"]'); await fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2000);
  await watchFlash(mf);
  await waitThread(mf, (t) => t.some((m) => m.from === 'npc' && /下班/.test(m.text) && m.sid), '開場白出現');

  // ---------- 想起記憶：相關的在、不相干的沒塞進去 ----------
  console.log('\n想起記憶');
  let t0 = Date.now();
  const seen = new Set();
  const RE = /小雪第\d+號回覆/;
  // 等一則新的回覆（還沒看過的那個版本），回傳那一則
  async function fresh(mf, label, extra) {
    const t = await waitThread(mf, (t) => t.some((m) => m.from === 'npc' && m.sid && RE.test(m.text) && !seen.has(m.text) && (!extra || extra(m, t))), label);
    const m = t.filter((m) => m.from === 'npc' && m.sid && RE.test(m.text) && !seen.has(m.text)).slice(-1)[0];
    if (m) seen.add(m.text);
    return m || { text: '（沒有）', id: '' };
  }
  await sendText(mf, '芒果今天又把紙箱咬爛了');
  const v1 = await fresh(mf, 'TA 回了第一次');
  let t;
  const R0 = callsOf('小雪', t0, '芒果今天又把紙箱咬爛了')[0];
  const sys0 = R0 ? R0.sys : '';
  const blk = (sys0.split('你想起的相關回憶：')[1] || '').split('\n\n')[0];
  const recall = blk.split('\n').filter((l) => l.trim() && !/（忽然想起）/.test(l));
  const vecBlk = (sys0.split('【隱約想起的舊事】')[1] || '').split('\n\n')[0];
  ok(recall.some((l) => /芒果/.test(l)), '聊到芒果：「想起的相關回憶」裡有芒果那條', blk);
  ok(!recall.some((l) => /統計學|綠茶|七星山/.test(l)), '不相干的（期末考、綠茶、爬山）沒有被塞進去', recall);
  ok(!/統計學|綠茶|七星山/.test(vecBlk), '向量那段「隱約想起的舊事」也沒有不相干的', vecBlk.slice(0, 300));
  if (/（忽然想起）/.test(blk)) console.log('    （附註：這次有一條「忽然想起」，那是刻意保留的隨機回想，不算在召回裡）');

  // ---------- 用量 ----------
  console.log('\n長按看這次回覆的用量');
  await sleep(600);
  const r1 = (await thread(mf)).find((m) => m.text === v1.text);
  ok(r1 && r1.usage && r1.usage.in === 15234 && r1.usage.cr === 14300 && r1.usage.win === 131072, '這則回覆記下了用量（上下文 15234、快取 14300、上限 128K）', r1 && r1.usage);
  const stored = r1 ? (await api(p, '/api/messages/' + encodeURIComponent(r1.sid))).body : null;
  ok(stored && stored.meta && stored.meta.usage && stored.meta.usage.in === 15234, '用量存在訊息的 meta 裡（重新整理、雲端存檔都帶得走）', stored && stored.meta);
  await menuOn(mf, r1.id);
  let use = await mf.evaluate(() => { const e = document.querySelector('.xm-sheet.in .xmo-use'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
  ok(/上下文 已用 12%（15\.2K \/ 128K）/.test(use), '長按：「上下文 已用 12%（15.2K / 128K）」', use);
  ok(/快取命中率 94%/.test(use), '長按：「快取命中率 94%」', use);
  const labels = await mf.$$eval('.xm-sheet.in .xm-act span', (a) => a.map((x) => x.textContent));
  ok(['複製', '收藏', '刪除訊息'].every((w) => labels.indexOf(w) >= 0) && labels.indexOf('選到這裡') >= 0, '同一個選單裡還是有複製、收藏、刪除，也多了「選到這裡」', labels);
  await shot(p, 'usage-menu');
  await closeMenu(mf);

  // ---------- 重新生成：舊的留著，逐版翻看 ----------
  console.log('\n重新生成、翻看版本');
  const vs = [v1];
  for (const k of [2, 3]) {
    await menuOn(mf, (await thread(mf)).find((m) => m.text === vs[vs.length - 1].text).id);
    await act(mf, '重新生成');
    vs.push(await fresh(mf, '重新生成第 ' + (k - 1) + ' 次'));
    await sleep(900);
  }
  ok((await flashes(mf)).some((x) => /舊的那版會留著/.test(x)), '按重新生成時提示「舊的那版會留著，回覆下方可以左右翻」', await flashes(mf));
  let bars = []; for (let i = 0; i < 20; i++) { bars = await xvr(mf); if (bars.length && bars[0].t === '3/3') break; await sleep(250); }
  ok(bars.length === 1 && bars[0].t === '3/3' && bars[0].next === 'true' && bars[0].prev === 'false', '回覆下方出現「‹ 3/3 ›」（最新一版，右邊不能再按）', bars);
  t = await thread(mf);
  ok(t.filter((m) => vs.some((v) => v.text === m.text)).length === 1 && t.some((m) => m.text === vs[2].text), '畫面上一次只顯示一個版本（最新的）', t.filter((m) => m.from === 'npc').map((m) => m.text));
  await toBottom(mf);
  await shot(p, 'variants-3of3');
  await mf.click('.xvr [data-xvr="prev"]');
  await waitThread(mf, (t) => t.some((m) => m.text === vs[1].text), '往左翻：看到第 2 版');
  await sleep(500);
  await mf.click('.xvr [data-xvr="prev"]');
  t = await waitThread(mf, (t) => t.some((m) => m.text === v1.text), '再往左翻：看到第 1 版');
  for (let i = 0; i < 20; i++) { bars = await xvr(mf); if (bars[0] && bars[0].t === '1/3') break; await sleep(200); }
  ok(bars[0] && bars[0].t === '1/3' && bars[0].prev === 'true' && bars[0].next === 'false', '顯示「‹ 1/3 ›」，左邊不能再按', bars);
  ok(!t.some((m) => m.text === vs[1].text || m.text === vs[2].text), '翻回第 1 版時，第 2、3 版不在畫面上');
  await toBottom(mf);
  await shot(p, 'variants-1of3');
  // 接著聊：送給 AI 的是畫面上那一版
  t0 = Date.now();
  await sendText(mf, '那我們明天見');
  const v4 = await fresh(mf, 'TA 回了下一句');
  const R4 = callsOf('小雪', t0, '那我們明天見')[0], hist = R4 ? R4.msgs.filter((m) => m.role !== 'system').map((m) => m.role + '|' + str(m.content)) : [];
  ok(hist.some((x) => x.indexOf('assistant|') === 0 && x.indexOf(v1.text) >= 0), '接著聊：送給 AI 的對話裡是第 1 版（畫面上那版）', hist.slice(-4));
  ok(R4 && R4.raw.indexOf(vs[1].text) < 0 && R4.raw.indexOf(vs[2].text) < 0, '沒翻到的第 2、3 版不會送給 AI', R4 && (R4.raw.match(/小雪第\d+號回覆/g) || []));
  await sleep(800);
  bars = await xvr(mf);
  ok(bars.length === 1 && bars[0].t === '1/3', '新的回覆沒有版本列（只有重新生成過的那輪有）', bars);

  // ---------- 重新整理之後還在 ----------
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1500);
  let mf2 = await page(p, 'Main.dc.html'); await sleep(1000);
  await openChatOf(mf2, '小雪');
  for (let i = 0; i < 30; i++) { bars = await xvr(mf2); if (bars.length) break; await sleep(250); }
  t = await thread(mf2);
  ok(bars.length === 1 && bars[0].t === '1/3' && t.some((m) => m.text === v1.text), '重新整理之後：還是「1/3」、停在第 1 版', bars);
  const vlist = (await api(p, '/api/conversations/' + encodeURIComponent((await api(p, '/api/conversations')).body.find((c) => c.type === 'direct' && (c.members || []).indexOf(A.id) >= 0).id) + '/variants')).body;
  ok(Array.isArray(vlist) && vlist.length === 1 && vlist[0].count === 3 && vlist[0].active === 0, '三個版本都存在 App 的資料庫裡', vlist);
  await mf2.click('.xvr [data-xvr="next"]');
  await waitThread(mf2, (t) => t.some((m) => m.text === vs[1].text), '重新整理之後往右翻到第 2 版');
  await sleep(500);
  await mf2.click('.xvr [data-xvr="next"]');
  t = await waitThread(mf2, (t) => t.some((m) => m.text === vs[2].text), '再往右翻到第 3 版');
  // 重新生成較早的那一輪：新的版本留在原本的位置，不會跑到最下面
  const old = t.find((m) => m.text === vs[2].text);
  await watchFlash(mf2);
  await menuOn(mf2, old.id); await act(mf2, '重新生成');
  const v5 = await fresh(mf2, '較早那輪重新生成');
  let iNew = -1, iNext = -1;
  for (let i = 0; i < 20; i++) { t = await thread(mf2); iNew = t.findIndex((m) => m.text === v5.text); iNext = t.findIndex((m) => m.from === 'me' && m.text === '那我們明天見'); if (iNew >= 0 && iNext > iNew) break; await sleep(250); }
  ok(iNew >= 0 && iNext > iNew, '較早那輪重新生成：新的版本留在原本的位置（在「那我們明天見」前面）', t.map((m) => m.from + ':' + m.text.slice(0, 12)));
  for (let i = 0; i < 20; i++) { bars = await xvr(mf2); if (bars[0] && bars[0].t === '4/4') break; await sleep(250); }
  ok(bars[0] && bars[0].t === '4/4', '變成「4/4」', bars);
  await mf2.evaluate(() => { const e = document.querySelector('.xvr'); if (e) e.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await shot(p, 'variants-older-turn');

  // ---------- 沒有快取資訊時不顯示快取那行 ----------
  LLM.cache = false;
  await toBottom(mf2);
  await sendText(mf2, '看這個<b>粗</b>字');
  const v6 = await fresh(mf2, 'TA 回了（這次服務商沒回報快取）');
  await sleep(600); t = await thread(mf2);
  await menuOn(mf2, t.find((m) => m.text === v6.text).id);
  use = await mf2.evaluate(() => { const e = document.querySelector('.xm-sheet.in .xmo-use'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
  ok(/上下文 已用 12%/.test(use) && !/快取/.test(use), '沒有快取資訊：只有上下文那行，不顯示快取命中率', use);
  await closeMenu(mf2);
  const opening = t.find((m) => m.from === 'npc' && /下班/.test(m.text));
  await menuOn(mf2, opening.id);
  use = await mf2.evaluate(() => !!document.querySelector('.xm-sheet.in .xmo-use'));
  ok(!use, '開場白（沒有經過 AI）長按：沒有用量那條');
  await closeMenu(mf2);

  // ---------- 選到這裡 → 合併轉發給阿哲 ----------
  console.log('\n選到這裡、合併轉發');
  t = await thread(mf2);
  const from = t.find((m) => m.from === 'me' && m.text === '芒果今天又把紙箱咬爛了');
  await menuOn(mf2, from.id); await act(mf2, '選到這裡');
  await sleep(400);
  const want = t.slice(t.indexOf(from)).filter((m) => (m.from === 'me' || m.from === 'npc') && !m.xk).length;
  const nSel = await mf2.evaluate(() => +((document.querySelector('.xo-bar .xo-bhd i') || {}).textContent || 0));
  ok(nSel === want && nSel >= 5, '「選到這裡」：從這則一路選到最新（' + want + ' 則）', nSel);
  ok((await flashes(mf2)).some((x) => /選了 \d+ 則/.test(x)), '提示「選了 N 則，可以再點訊息調整」');
  await shot(p, 'select-upto');
  t0 = Date.now();
  await mf2.click('.xo-bar [data-xo="merge"]');
  await mf2.waitForSelector('.xm-sheet.in [data-xm="to"]', { timeout: 8000 }); await sleep(300);
  const targets = await mf2.$$eval('.xm-sheet.in [data-xm="to"] b', (a) => a.map((x) => x.textContent));
  ok(targets.indexOf('阿哲') >= 0 && targets.indexOf('小雪') < 0, '轉發給誰：列出阿哲，不列現在這個聊天', targets);
  await shot(p, 'forward-pick');
  await mf2.locator('.xm-sheet.in [data-xm="to"]', { hasText: '阿哲' }).first().click();
  await sleep(1200);
  ok((await flashes(mf2)).some((x) => /已轉發給阿哲：一張聊天記錄/.test(x)), '提示「已轉發給阿哲：一張聊天記錄」', await flashes(mf2));
  await openChatOf(mf2, '阿哲');
  t = await waitThread(mf2, (t) => t.some((m) => m.fwd), '阿哲那邊收到聊天記錄');
  const fw = t.find((m) => m.fwd);
  ok(fw && fw.from === 'me' && fw.fwd.b === '小雪' && fw.fwd.items.length === want, '阿哲那邊：一則「聊天記錄」，裡面有 ' + want + ' 則', fw && { from: fw.from, b: fw.fwd.b, n: fw.fwd.items.length });
  let card = await mf2.evaluate((id) => { const e = document.querySelector('.xp-card.xmo-fwd[data-xmid="' + id + '"]'); return e ? { t: e.innerText.replace(/\s+/g, ' '), bold: [...e.querySelectorAll('b')].some((b) => b.textContent === '粗') } : null; }, fw.id);
  ok(card && /與 小雪 的聊天記錄/.test(card.t) && /共 \d+ 則 · 點開看全部/.test(card.t), '卡片寫著「… 與 小雪 的聊天記錄」「共 N 則 · 點開看全部」', card);
  await waitThread(mf2, (t) => t.some((m) => m.from === 'npc' && /阿哲第\d+號回覆/.test(m.text)), '阿哲回了');
  const RZ = callsOf('阿哲', t0, '轉發的聊天記錄').slice(-1)[0];
  // TA 有時會把回覆變成語音訊息（tuning.chat.voiceMessageChance）：卡片裡那一句前面會多「［語音］」，一樣算看得到
  const zu = RZ ? RZ.msgs.filter((m) => m.role === 'user').map((m) => str(m.content)).join('\n') : '';
  ok(/轉發的聊天記錄/.test(zu) && (zu.indexOf('小雪：' + v5.text) >= 0 || zu.indexOf('小雪：［語音］' + v5.text) >= 0) && /芒果今天又把紙箱咬爛了/.test(zu), '阿哲的 AI 看得到卡片裡的每一句（誰說的、說了什麼）', zu.slice(0, 600));
  ok(/<b>粗<\/b>/.test(zu), '你打的 <b> 原樣給 AI（當文字）');
  await toBottom(mf2);
  await shot(p, 'forward-card');
  await mf2.click('.xp-card.xmo-fwd[data-xmid="' + fw.id + '"]');
  await mf2.waitForSelector('.xm-sheet.in .xmo-flist', { timeout: 5000 }); await sleep(300);
  const list = await mf2.evaluate(() => { const l = document.querySelector('.xm-sheet.in .xmo-flist'); return { n: l.querySelectorAll('.xmo-fi').length, tags: l.querySelectorAll('.xmo-fi p b, .xmo-fi p *').length, txt: l.innerText }; });
  ok(list.n === want, '點卡片：列出全部 ' + want + ' 則', list.n);
  ok(list.tags === 0 && /<b>粗<\/b>/.test(list.txt), '玩家打的 <b> 在清單裡是文字，沒有變成粗體', list);
  await shot(p, 'forward-list');
  await closeMenu(mf2);
  ok(!card.bold, '卡片預覽裡的 <b> 也是文字');

  // ---------- 記憶整理（接 AI：AI 給建議） ----------
  console.log('\n記憶整理（AI 給建議）');
  await api(p, '/api/characters/' + A.id + '/unresolved', { body: { content: '期末考還沒考' } });
  const plan = await api(p, '/api/characters/' + A.id + '/memories/tidy', { body: {} });
  const P = plan.body || {};
  ok(plan.status === 200 && P.mock === false && LLM.tidy === 1, '接上 AI：由 AI 看過記憶再給建議', { s: plan.status, mock: P.mock, tidy: LLM.tidy });
  const ty = (k) => (P.items || []).filter((x) => x.type === k);
  ok(ty('tag').length === 1 && ty('keys').length === 1 && ty('resolve').length === 1, 'AI 的建議：換標籤、補關鍵詞、改回已解決各一條', (P.items || []).map((x) => x.type));
  const memsBefore = (await api(p, '/api/characters/' + A.id + '/memories')).body;
  const teaB = memsBefore.memories.find((m) => /綠茶/.test(m.content));
  ok(teaB && teaB.kind === 'event', '還沒按確定：什麼都沒改', teaB && teaB.kind);
  const ap = await api(p, '/api/characters/' + A.id + '/memories/tidy/apply', { body: { planId: P.planId, accept: ty('keys').concat(ty('resolve')).map((x) => x.id) } });
  const memsAfter = (await api(p, '/api/characters/' + A.id + '/memories')).body;
  const catA = memsAfter.memories.find((m) => /芒果/.test(m.content));
  ok(ap.status === 200 && ap.body.done === 2, '只接受兩條：改了 2 條', ap.body);
  ok(catA && (catA.keys || []).indexOf('主子') >= 0, '芒果那條補上了關鍵詞「主子」', catA && catA.keys);
  ok(!(memsAfter.unresolved || []).some((u) => /期末考還沒考/.test(u.content || u.text || '')), '「期末考還沒考」改成已解決', memsAfter.unresolved);
  // 補上的關鍵詞會被想起
  t0 = Date.now();
  await openChatOf(mf2, '小雪');
  await sendText(mf2, '主子今天很乖');
  await fresh(mf2, 'TA 回了');
  const R7 = callsOf('小雪', t0, '主子今天很乖')[0];
  const blk7 = ((R7 ? R7.sys : '').split('你想起的相關回憶：')[1] || '').split('\n\n')[0];
  ok(/芒果/.test(blk7), '說「主子」（記憶裡沒有這兩個字）：靠補上的關鍵詞想起芒果', blk7);
  const teaA = memsAfter.memories.find((m) => /綠茶/.test(m.content));
  ok(teaA && teaA.kind === 'event', '沒接受的換標籤建議：綠茶那條還是原本的標籤', teaA && teaA.kind);
  const again = await api(p, '/api/characters/' + A.id + '/memories/tidy/apply', { body: { planId: P.planId, accept: ty('tag').map((x) => x.id) } });
  ok(again.status >= 400, '同一份建議按過確定就不能再用（要重新整理一次）', again);

  ok(!errs.length, '第一段：沒有錯誤訊息', errs);
  await ctx.close();
}

/* ================= 第二段：示範模式的記憶整理 ================= */
async function partDemo() {
  console.log('\n第二段：示範模式（沒有接 AI）· 記憶管理 →「整理」');
  const { ctx, p, errs } = await open(390, 844, false);
  await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天下班好晚，你呢？');
  const A = (await api(p, '/api/characters')).body.find((c) => c.name === '小雪');
  const seed = [
    { kind: 'event', content: '對方最愛喝<b>無糖</b>綠茶', importance: 2 },
    { kind: 'fact', content: '對方養了一隻橘貓叫芒果', importance: 3 },
    { kind: 'fact', content: '對方的貓芒果怕打雷', importance: 3 },
    { kind: 'fact', content: '對方的貓芒果今年三歲', importance: 3 },
    { kind: 'event', content: '對方下週要去餐廳面試', importance: 3 },
    { kind: 'event', content: '對方餐廳面試完了，覺得還不錯', importance: 3 },
    { kind: 'event', content: '對方期末考考完了，覺得還好', importance: 3 },
    { kind: 'event', content: '對方週末去爬了七星山', importance: 3 }
  ];
  for (const m of seed) { const r = await api(p, '/api/characters/' + A.id + '/memories', { body: m }); if (r.status !== 200) ok(false, '（準備）寫入記憶', r); await sleep(30); }
  await api(p, '/api/characters/' + A.id + '/unresolved', { body: { content: '期末考還沒考' } });
  const before = (await api(p, '/api/characters/' + A.id + '/memories')).body;
  await p.evaluate((cid) => sessionStorage.setItem('warmth.memory.char', cid), A.id);
  const fr = await page(p, 'Memory.html');
  await fr.waitForFunction(() => window.MM && window.MM.S && window.MM.S.ch, null, { timeout: 15000 });
  await fr.evaluate(() => window.MM.go('control', false)); await sleep(800);
  await fr.waitForSelector('#mtidy [data-mt="start"]', { timeout: 8000 });
  // 第一次進記憶館的教學提示會蓋住畫面，先按「知道了」
  for (const f of [p.mainFrame(), fr]) { const b = f.locator('button', { hasText: '知道了' }); if (await b.count()) await b.first().click().catch(() => {}); }
  await sleep(300);
  const panel = await fr.innerText('#mtidy');
  ok(/整理/.test(panel) && /示範建議/.test(panel) && /按「確定」才會真的改/.test(panel), '記憶管理裡有「整理」，寫著還沒接 AI 先給示範建議、按確定才改', panel);
  await fr.evaluate(() => document.getElementById('mtidy').scrollIntoView({ block: 'center' }));
  await shot(p, 'tidy-panel');
  await fr.click('#mtidy [data-mt="start"]');
  await fr.waitForSelector('.mt-cat', { timeout: 15000 }); await sleep(400);
  const cats = await fr.$$eval('.mt-cat h4', (a) => a.map((x) => x.firstChild.textContent));
  ok(['換標籤', '補上常用的關鍵詞', '整理成檔案', '合併同一件事的脈絡', '改回已解決'].every((k) => cats.indexOf(k) >= 0), '五類建議都有：換標籤、補上常用的關鍵詞、整理成檔案、合併同一件事的脈絡、改回已解決', cats);
  ok(/示範建議：還沒接 AI/.test(await fr.innerText('.mm-sheet')), '上面寫「示範建議：還沒接 AI…」');
  const x = await fr.evaluate(() => { const s = document.querySelector('.mm-sheet'); return { bold: [...s.querySelectorAll('.mt-refs b, .mt-refs span b')].length, txt: s.innerText }; });
  ok(x.bold === 0 && /<b>無糖<\/b>/.test(x.txt), '記憶裡的 <b> 在建議裡是文字，沒有變成粗體', x.bold);
  const all = await fr.$$eval('[data-mt="pick"]', (a) => a.map((e) => ({ id: e.getAttribute('data-id'), on: e.checked })));
  ok(all.length >= 5 && all.every((e) => e.on), '每條建議預設勾選（' + all.length + ' 條）', all);
  ok(/確定（改 \d+ 條）/.test(await fr.innerText('[data-mt="apply"]')), '按鈕寫「確定（改 N 條）」');
  await shot(p, 'tidy-sheet');
  await fr.evaluate(() => { const s = document.querySelectorAll('.mt-cat'); s[s.length - 1].scrollIntoView({ block: 'end' }); }); await sleep(200);
  await shot(p, 'tidy-sheet-bottom');
  // 略過「換標籤」那一條
  await fr.click('.mt-cat:has(h4:text("換標籤")) .mt-it');
  await sleep(300);
  const after1 = await fr.$$eval('[data-mt="pick"]', (a) => a.filter((e) => e.checked).length);
  ok(after1 === all.length - 1, '取消勾選一條：剩 ' + (all.length - 1) + ' 條', after1);
  ok(new RegExp('確定（改 ' + (all.length - 1) + ' 條）').test(await fr.innerText('[data-mt="apply"]')), '按鈕跟著變成「確定（改 ' + (all.length - 1) + ' 條）」');
  const mid = (await api(p, '/api/characters/' + A.id + '/memories')).body;
  ok(JSON.stringify(mid.memories.map((m) => [m.id, m.kind, m.content, m.keys])) === JSON.stringify(before.memories.map((m) => [m.id, m.kind, m.content, m.keys])), '還沒按確定：記憶一條都沒動');
  await fr.click('[data-mt="apply"]');
  await fr.waitForFunction(() => !document.querySelector('.mt-cat'), null, { timeout: 8000 }); await sleep(800);
  const done = (await api(p, '/api/characters/' + A.id + '/memories')).body;
  const ms = done.memories;
  const tea = ms.find((m) => /綠茶/.test(m.content));
  ok(tea && tea.kind === 'event', '略過的那條（綠茶換標籤）沒有改', tea && tea.kind);
  ok(tea && (tea.keys || []).length > 0, '綠茶那條補上了關鍵詞', tea && tea.keys);
  ok(ms.some((m) => /^關於貓：/.test(m.content)) && !ms.some((m) => m.content === '對方的貓芒果怕打雷'), '三條貓的小事整理成一份「關於貓」，原本零散的收起來了', ms.map((m) => m.content));
  ok(ms.some((m) => /面試/.test(m.content) && /後來/.test(m.content)) && ms.filter((m) => /面試/.test(m.content)).length === 1, '面試的前後合成一條', ms.filter((m) => /面試/.test(m.content)).map((m) => m.content));
  ok(!(done.unresolved || []).some((u) => /期末考還沒考/.test(u.content || u.text || '')), '「期末考還沒考」改回已解決', done.unresolved);
  const all2 = (await api(p, '/api/characters/' + A.id + '/memories?all=1')).body.memories;
  const gone = all2.find((m) => m.content === '對方的貓芒果怕打雷');
  ok(gone && gone.retracted, '整理掉的原文還留著（收起來，不是刪掉）', gone);
  await shot(p, 'tidy-done');
  // 再整理一次：已經整理過的不會再建議
  await fr.click('#mtidy [data-mt="start"]').catch(async () => { await fr.evaluate(() => window.MM.go('control', false)); await sleep(500); await fr.click('#mtidy [data-mt="start"]'); });
  await fr.waitForSelector('.mt-cat, .mt-none', { timeout: 15000 }); await sleep(300);
  const cats2 = await fr.$$eval('.mt-cat h4', (a) => a.map((x) => x.firstChild.textContent));
  ok(cats2.indexOf('整理成檔案') < 0 && cats2.indexOf('合併同一件事的脈絡') < 0 && cats2.indexOf('改回已解決') < 0, '再整理一次：做過的不會再出現（只剩剛剛略過的）', cats2);
  await fr.click('[data-mt="skip"]').catch(() => {}); await sleep(500);
  ok(!errs.length, '第二段：沒有錯誤訊息', errs);
  await ctx.close();
}

async function main() {
  const chromium = await loadPlaywright();
  const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
  BR = await chromium.launch();
  try { await partModel(); await partDemo(); }
  catch (e) { fail++; failed.push('例外：' + e.message); console.log('  ✗ 例外：' + (e.stack || e.message)); }
  finally { await BR.close(); srv.close(); }
  console.log('\n截圖在：' + SHOTS);
  console.log(fail ? '\n有 ' + fail + ' 項沒過（' + pass + ' 項通過）：\n  - ' + failed.join('\n  - ') : '\n全部通過（' + pass + ' 項）');
  process.exit(fail ? 1 : 0);
}
main();
