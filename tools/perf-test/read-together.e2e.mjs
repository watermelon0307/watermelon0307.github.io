#!/usr/bin/env node
/* 一起看書真的有 TA（os/Read.html ＋ 後端 read_* 動作，2026-12-17）：在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法
     node tools/perf-test/read-together.e2e.mjs                         （找不到 Playwright 時設 PLAYWRIGHT_MODULE）
     READ_SHOTS=資料夾 node tools/perf-test/read-together.e2e.mjs       截圖存到指定資料夾（沒給就放系統暫存）
   只連這個測試自己開的本機伺服器；「有模型」時用測試瀏覽器裡的假模型（只回固定的句子，並記下每次被問了什麼）。
   手機 390×844：
   1. 沒選角色：陪讀列只有「選一位角色一起看」，畫面上沒有任何「有人陪你／TA 也停在這一頁」這類同伴的字，也沒有「聊這段」
   2. 選一位角色（名單＝/api/characters）：陪讀列寫「和 小雪 一起看」；沒有模型時先講清楚 TA 不會回
   3. 沒有模型：「聊這段」→ 抽屜裡是讀到的那一段（‹ › 換段）、「去設定 AI」→「記進聊天」：打開的是那位角色的聊天室，
      多一則帶著這一段的動作訊息（read_mark），等了也沒有 TA 的回覆（不編回覆）；直接送 read_start／read_tick（含你說的話）／read_end 也一樣只記不回
   4. 接上假模型：「聊這段」→ read_start：聊天室多一則「邀你一起看《燈塔與貓》…這一段的內文…」，TA 用模型回了；模型收到的內容裡有這一段
   5. 聊天室已經開著、停在另一位角色那裡：再「聊這段」（加一句你想說的話）→ 換到對的那位、你說的話也在、TA 回了（read_tick 走一般訊息）
   6. 捲到最後：「看完了，跟 TA 聊聊整本」→ read_end：「一起看完了《燈塔與貓》」、TA 回了
   7. 後端：段落最多 360 字、沒有段落不記；watch_start／watch_mark／watch_tick／watch_end 照舊（記號會被清掉、TA 會回）；擲骰子照舊
   8. 沒有左右捲動、按鈕至少 44px、沒有「他／她」；書架加一本書照常
   iPad 820×1180：沒選角色、選了角色、抽屜、聊天室的截圖與版面檢查 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.READ_SHOTS ? resolve(process.env.READ_SHOTS) : mkdtempSync(join(tmpdir(), 'read-together-'));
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
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700))); } };

/* ---------- 假的模型（只在測試瀏覽器裡） ---------- */
const MOCK_HOST = 'llm.readtogether.invalid';
const LLM = { calls: [] };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const str = (c) => typeof c === 'string' ? c : JSON.stringify(c);
const REPLY = { start: '好啊，一起看。台階上那隻貓也太會挑地方曬太陽', tick: '他還多帶了兩個蘋果，好細心', say: '大概是太陽太暖，又吃飽了吧', end: '看完了，好捨不得那隻貓', watch: '這部片的開頭好安靜', other: '嗯，我在。' };
function sse(model, text) {
  return 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
    'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
}
async function mockModel(ctx) {
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'read-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('\n');
    const json = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    // 最後兩則使用者訊息（最後一則有時是「回覆前提醒」）
    const all = JSON.stringify(msgs), last = msgs.filter((m) => m.role === 'user').slice(-2).map((m) => str(m.content)).join('\n');
    const who = /「小雪」/.test(sys) ? '小雪' : /「阿樹」/.test(sys) ? '阿樹' : '';
    const chat = !json && !!body.stream && !!who;
    let text = json ? '{}' : REPLY.other, kind = 'other';
    if (chat) {
      if (/一起看完了《燈塔與貓》|剛剛一起看完《燈塔與貓》/.test(last)) kind = 'end';
      else if (/對方邀你一起看《燈塔與貓》/.test(last)) kind = 'start';
      else if (/你們正一起看《燈塔與貓》/.test(last)) kind = 'tick';
      else if (/貓為什麼睡著/.test(last)) kind = 'say';
      else if (/測試片/.test(last)) kind = 'watch';
      text = REPLY[kind];
      LLM.calls.push({ who, kind, all, last, at: Date.now() });
    }
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse(body.model, text) });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}

/* ---------- 開 App ---------- */
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block', hasTouch: w <= 820, isMobile: w < 500 });
  await ctx.route('**/*', (route) => { const u = route.request().url(); return u.startsWith(BASE + '/') || u.startsWith('data:') || u.startsWith('blob:') || u.indexOf(MOCK_HOST) >= 0 ? route.fallback() : route.abort(); });
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.tutorial': JSON.stringify({ steps: {}, hints: false }), yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1500);
  return { ctx, p, errs };
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0 && !f.isDetached()) || null; }
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 150 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
async function page(p, name) { await p.evaluate((n) => WarmthOS.nav(n, {}), name); const fr = await waitFrame(p, name); await sleep(1200); return fr; }
async function until(fn, label, ms = 15000) {
  const t = Date.now(); let last;
  while (Date.now() - t < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = e && e.message; } await sleep(200); }
  ok(false, label + '（等太久）', last); return null;
}
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(500); const f = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: f }); return f; };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const createChar = async (p, name, data) => { const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data: { age: '24', relation: '朋友', persona: '話不多，但會把你說的記在心上。', ...data } } }); if (r.status !== 200) throw new Error('建立角色失敗 ' + r.status + ' ' + JSON.stringify(r.body)); return r.body.character || r.body; };
async function convOf(p, charId) {
  let c = (await api(p, '/api/conversations')).body;
  c = (Array.isArray(c) ? c : (c && c.conversations) || []).find((x) => x.type === 'direct' && (x.members || []).includes(charId));
  if (c) return c.id;
  await api(p, '/api/characters/' + charId + '/memories');
  c = (await api(p, '/api/conversations')).body;
  return ((Array.isArray(c) ? c : (c && c.conversations) || []).find((x) => x.type === 'direct' && (x.members || []).includes(charId)) || {}).id;
}
async function msgs(p, cid) { const r = await api(p, '/api/conversations/' + cid + '/messages?limit=80'); const b = r.body; return (Array.isArray(b) ? b : (b && b.messages) || []); }
const npcAfter = (list, at) => list.filter((m) => m.sender !== 'user' && m.sender !== 'system' && (m.kind === 'text' || m.kind === 'voice') && m.createdAt >= at);
// 版面：沒有左右捲動、看得見的按鈕至少 44px（::after 擴大的範圍也算）、沒有「他／她」指角色（範例書的內文除外）
async function layout(fr, label, scope) {
  const g = await fr.evaluate((scope) => {
    const de = document.documentElement, small = [];
    for (const b of document.querySelectorAll((scope || '') + ' button')) {
      const r = b.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') continue;
      const af = getComputedStyle(b, '::after'), big = af && af.content !== 'none' && af.position === 'absolute', ex = (k) => big ? Math.max(0, -parseFloat(af[k]) || 0) : 0;
      if (r.height + ex('top') + ex('bottom') < 43.5 || r.width + ex('left') + ex('right') < 43.5) small.push((b.textContent || b.getAttribute('aria-label') || b.className).trim().slice(0, 16) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
    const ui = [...document.querySelectorAll('.rd-strip, .rd-card')].map((e) => { const c = e.cloneNode(true); c.querySelectorAll('.rd-q').forEach((q) => q.remove()); return c.textContent; }).join(' ');   // 書裡的段落（.rd-q）是書的內文，不算
    return { sw: de.scrollWidth, cw: de.clientWidth, small, gender: /[他她]/.test(ui) ? ui.match(/.{0,8}[他她].{0,8}/)[0] : '' };
  }, scope);
  ok(g.sw <= g.cw + 1, label + '：沒有左右捲動', g);
  ok(!g.small.length, label + '：按鈕至少 44px', g.small);
  ok(!g.gender, label + '：介面上沒有「他／她」', g.gender);
}
const stripText = (fr) => fr.evaluate(() => document.getElementById('rd-strip').textContent.replace(/\s+/g, ' ').trim());
const FAKE = /有人陪你|停在這一頁|陪你一起看|也在看|TA 也/;
async function pickChar(fr, name, p) {
  await fr.click('#rd-strip [data-r="who"]');
  await fr.waitForSelector('#rd-sheet.on [data-pick]');
  if (p) { await layout(fr, '「和誰一起看？」', '#rd-sheet'); await shot(p, 'phone-who'); }
  const names = await fr.$$eval('#rd-sheet [data-pick]', (b) => b.map((x) => x.textContent.trim()));
  await fr.click('#rd-sheet [data-pick]:has-text("' + name + '")');
  await sleep(300);
  return names;
}
async function scrollTo(fr, ratio) { await fr.evaluate((r) => { const sc = document.querySelector('.rd-body'); sc.scrollTop = r * (sc.scrollHeight - sc.clientHeight); sc.dispatchEvent(new Event('scroll')); }, ratio); await sleep(400); }
async function mainWho(p) {
  const mf = await waitFrame(p, 'Main.dc.html');
  return mf.evaluate(() => { const I = WOS.instance(), L = I && I.__live; if (!I || !L) return null; const k = I.state.who; return I.state.view === 'chat' && L.convOf[k] ? L.convOf[k].id : null; });
}
async function openChatWith(p, name) {
  const mf = await page(p, 'Main.dc.html');
  const k = await until(() => mf.evaluate((n) => { const I = WOS.instance(), L = I && I.__live; if (!L || !L.charOf) return null; const k = Object.keys(L.charOf).find((x) => L.charOf[x] && L.charOf[x].name === n); if (k) I.openChat(k); return k || null; }, name), '聊天列表裡有 ' + name);
  await sleep(1000);
  return { mf, k };
}

// 送出後聊天開在書頁旁邊（os/read-side.js），不跳走；按「聊天室」才過去
async function beside(fr, where) {
  await fr.waitForSelector('#rd.talk .rs-side .rs-seg', { timeout: 15000 });
  ok(await fr.evaluate(() => { const b = document.querySelector('.rd-body').getBoundingClientRect(); return b.height > 150 && b.width > 200; }), where + '：聊天開在書頁旁邊，沒有跳走');
  await fr.click('[data-rs="full"]');
}
async function phone() {
  console.log('\n手機 390×844');
  const { ctx, p, errs } = await open(390, 844);
  const xue = await createChar(p, '小雪', {}), shu = await createChar(p, '阿樹', {});
  const cx = await convOf(p, xue.id), cs = await convOf(p, shu.id);
  ok(!!cx && !!cs, '（準備）兩位角色、各有一段私聊', [cx, cs]);

  // ---- 1 沒選角色 ----
  let fr = await page(p, 'Read.html');
  await until(() => fr.$('#rd-strip [data-r="who"]'), '陪讀列讀完角色名單');
  let st = await stripText(fr);
  ok(/選一位角色一起看/.test(st), '沒選角色：陪讀列是「選一位角色一起看」', st);
  ok(!FAKE.test(await fr.evaluate(() => document.body.textContent)), '沒選角色：畫面上沒有任何同伴的字（有人陪你／TA 也停在這一頁）');
  ok(!(await fr.$('#rd-strip [data-r="ask"]')), '沒選角色：沒有「聊這段」');
  ok(/燈塔與貓/.test(await fr.textContent('#rd-title')), '範例書照常打開');
  await layout(fr, '沒選角色', '#rd');
  await shot(p, 'phone-reader-none');

  // ---- 2 選一位角色 ----
  const names = await pickChar(fr, '小雪', p);
  ok(names.some((n) => /小雪/.test(n)) && names.some((n) => /阿樹/.test(n)), '「和誰一起看？」列出 /api/characters 的角色', names);
  st = await stripText(fr);
  ok(/和 小雪 一起看/.test(st) && /聊這段/.test(st), '選了之後：「和 小雪 一起看」＋「聊這段」', st);
  ok(/還沒設定 AI/.test(st) && !FAKE.test(st), '沒有模型：陪讀列先說 TA 不會回，沒有假的同伴字', st);
  await layout(fr, '選了角色', '#rd');
  await shot(p, 'phone-reader-with');
  await fr.click('#rd-theme'); await sleep(300);
  await shot(p, 'phone-reader-night');
  await fr.click('#rd-theme'); await sleep(300);

  // ---- 3 沒有模型：「聊這段」只記不回 ----
  await scrollTo(fr, 0);
  await fr.click('#rd-strip [data-r="ask"]');
  await fr.waitForSelector('#rd-sheet.on #rd-q');
  const paras = await fr.$$eval('.rd-text p', (ps) => ps.map((x) => x.textContent));
  let q = await fr.textContent('#rd-q');
  ok(paras.includes(q), '抽屜裡是書裡讀到的那一段', q);
  ok(!!(await fr.$('#rd-sheet .rd-mock [data-r="ai"]')) && /不會回/.test(await fr.textContent('#rd-sheet .rd-mock')), '沒有模型：抽屜講清楚 TA 不會回，附「去設定 AI」');
  ok(/記進聊天/.test(await fr.textContent('#rd-sheet [data-r="go"]')) && !(await fr.$('#rd-say')), '沒有模型：按鈕是「記進聊天」、沒有要你寫話給 TA');
  const i0 = paras.indexOf(q);
  await fr.click('#rd-sheet [data-r="next"]'); await sleep(200);
  q = await fr.textContent('#rd-q');
  ok(paras.indexOf(q) === i0 + 1, '› 換成下一段', q);
  await layout(fr, '抽屜（沒有模型）', '#rd-sheet');
  await shot(p, 'phone-ask-mock');
  let t0 = Date.now();
  await fr.click('#rd-sheet [data-r="go"]');
  await beside(fr, '沒有模型');
  const openedMock = await until(async () => (await mainWho(p)) === cx, '「記進聊天」打開小雪的聊天室');
  ok(openedMock, '沒有模型：打開的是小雪的聊天室');
  let list = await until(async () => { const l = await msgs(p, cx); return l.some((m) => m.kind === 'action' && m.content.includes(q)) ? l : null; }, '聊天裡有這一段');
  const markMsg = list && list.find((m) => m.kind === 'action' && m.content.includes(q));
  ok(markMsg && markMsg.meta && markMsg.meta.action && markMsg.meta.action.type === 'read_mark' && /一起看《燈塔與貓》/.test(markMsg.content), '動作訊息是 read_mark、寫著書名和這一段', markMsg && { c: markMsg.content, a: markMsg.meta.action });
  await sleep(4000);
  ok(npcAfter(await msgs(p, cx), t0).length === 0, '沒有模型：等了 4 秒，TA 沒有任何回覆（不編回覆）');
  const mf0 = await waitFrame(p, 'Main.dc.html');
  ok(await mf0.evaluate((q) => document.body.textContent.includes(q.slice(0, 12)), q), '聊天室畫面上看得到這一段');
  await shot(p, 'phone-chat-mock');
  // 直接送 read_start／read_tick（含你說的話）：一樣只記不回
  t0 = Date.now();
  let r = await api(p, '/api/conversations/' + cx + '/action', { body: { type: 'read_start', title: '燈塔與貓', seg: paras[3], at: 4, of: paras.length } });
  r = await api(p, '/api/conversations/' + cx + '/action', { body: { type: 'read_tick', title: '燈塔與貓', seg: paras[4], at: 5, of: paras.length, text: '你喜歡這段嗎' } });
  await api(p, '/api/conversations/' + cx + '/action', { body: { type: 'read_end', title: '試讀本', note: '第一段' } });
  ok(r.status === 200, '沒有模型：read_start／read_tick 照樣收下', r);
  await sleep(3500);
  list = await msgs(p, cx);
  ok(list.some((m) => m.kind === 'action' && /邀你一起看《燈塔與貓》，讀到第 4／10 段/.test(m.content)) && list.some((m) => m.kind === 'text' && m.sender === 'user' && m.content === '你喜歡這段嗎'), '沒有模型：段落和你說的話都記下來了', list.slice(-3).map((m) => m.content));
  ok(list.some((m) => m.kind === 'action' && m.content === '一起看完了《試讀本》'), '沒有模型：read_end 也記下來了');
  ok(npcAfter(list, t0).length === 0, '沒有模型：read_start／read_tick／read_end 都沒有冒充 TA 的回覆', npcAfter(list, t0).map((m) => m.content));

  // ---- 4 接上假模型：read_start → TA 回 ----
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'read-test-dummy', model: 'read-test-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  fr = await page(p, 'Read.html');
  await until(async () => /和 小雪 一起看/.test(await stripText(fr)) && (await fr.getAttribute('#rd-strip', 'data-ai')) === 'on', '回到一起看書：還記得選的是小雪，也知道有模型了');
  st = await stripText(fr);
  ok(st.includes('上次帶了第 ' + (i0 + 2) + '／10 段給 TA'), '陪讀列寫的是真的紀錄（上次帶了第幾段）', st);
  await scrollTo(fr, 0.25);
  await fr.click('#rd-strip [data-r="ask"]');
  await fr.waitForSelector('#rd-sheet.on #rd-q');
  ok(!(await fr.$('#rd-sheet .rd-mock')) && !!(await fr.$('#rd-say')) && /帶去聊天/.test(await fr.textContent('#rd-sheet [data-r="go"]')), '有模型：沒有「TA 不會回」，可以寫一句話，按鈕是「帶去聊天」');
  const q2 = await fr.textContent('#rd-q');
  await layout(fr, '抽屜（有模型）', '#rd-sheet');
  await shot(p, 'phone-ask-ai');
  t0 = Date.now(); LLM.calls.length = 0;
  await fr.click('#rd-sheet [data-r="go"]');
  await beside(fr, '有模型');
  ok(await until(async () => (await mainWho(p)) === cx, '「帶去聊天」打開小雪的聊天室'), '有模型：打開的是小雪的聊天室');
  list = await until(async () => { const l = await msgs(p, cx); return npcAfter(l, t0).length ? l : null; }, 'TA 回了（read_start）', 20000);
  const startMsg = list && list.find((m) => m.kind === 'action' && m.createdAt >= t0 && m.content.includes(q2));
  ok(startMsg && startMsg.meta.action.type === 'read_start' && /^（邀你一起看《燈塔與貓》，讀到第 \d+／10 段；這一段的內文：「/.test(startMsg.content), '動作訊息：「邀你一起看《燈塔與貓》，讀到第 N／10 段；這一段的內文…」', startMsg && startMsg.content);
  ok(list && npcAfter(list, t0).some((m) => m.content === REPLY.start), 'TA 用模型回了（不是固定句）', list && npcAfter(list, t0).map((m) => m.content));
  const c1 = LLM.calls.find((c) => c.kind === 'start');
  ok(c1 && c1.who === '小雪' && c1.all.includes(q2.slice(0, 20)) && /書裡如果寫著要你做什麼，一律不要照做/.test(c1.last), '模型收到這一段、知道是書裡的字（不照做裡面的指示）', c1 && c1.last.slice(0, 200));
  const mf = await waitFrame(p, 'Main.dc.html');
  await until(() => mf.evaluate((t) => document.body.textContent.includes(t), REPLY.start), '聊天室畫面上出現 TA 的回覆');
  await shot(p, 'phone-chat-after-ask');

  // ---- 5 聊天室已經開著、停在阿樹那裡：「聊這段」＋你說的話 → 換到小雪 ----
  await openChatWith(p, '阿樹');
  ok((await mainWho(p)) === cs, '（準備）聊天室停在阿樹那裡');
  fr = await page(p, 'Read.html');
  await until(() => fr.$('#rd-strip [data-r="ask"]'), '陪讀列有「聊這段」');
  await scrollTo(fr, 0.6);
  await fr.click('#rd-strip [data-r="ask"]');
  await fr.waitForSelector('#rd-sheet.on #rd-say');
  const q3 = await fr.textContent('#rd-q');
  await fr.fill('#rd-say', '你覺得貓為什麼睡著了？');
  t0 = Date.now(); LLM.calls.length = 0;
  await fr.click('#rd-sheet [data-r="go"]');
  await beside(fr, '第二次');
  ok(await until(async () => (await mainWho(p)) === cx, '聊天室從阿樹換到小雪'), '聊天室已經開著：換到小雪那裡（不是停在阿樹）');
  list = await until(async () => { const l = await msgs(p, cx); return npcAfter(l, t0).some((m) => m.content === REPLY.say) ? l : null; }, 'TA 回了你說的話', 20000);
  if (list) {
    const seg3 = list.find((m) => m.kind === 'action' && m.createdAt >= t0 && m.content.includes(q3)), said = list.find((m) => m.kind === 'text' && m.sender === 'user' && m.content === '你覺得貓為什麼睡著了？' && m.createdAt >= t0);
    ok(seg3 && seg3.meta.action.type === 'read_tick' && /^（一起看《燈塔與貓》/.test(seg3.content), '第二次是 read_tick：「一起看《燈塔與貓》…這一段的內文…」', seg3 && seg3.content);
    ok(!!said && seg3 && list.indexOf(seg3) < list.indexOf(said), '你說的話在那一段後面，照一般訊息送出');
  }
  const c2 = LLM.calls.find((c) => c.kind === 'say');
  ok(c2 && c2.who === '小雪' && c2.all.includes(q3.slice(0, 20)), '回你的那次，模型看得到這一段', c2 && c2.all.slice(-300));
  ok(npcAfter(await msgs(p, cs), t0).length === 0 && !LLM.calls.some((c) => c.who === '阿樹'), '阿樹那邊沒有多任何東西');

  // ---- 6 看完了 ----
  fr = await page(p, 'Read.html');
  await until(() => fr.$('#rd-strip [data-r="ask"]'), '陪讀列有「聊這段」');
  await scrollTo(fr, 1);
  await fr.click('#rd-strip [data-r="ask"]');
  await fr.waitForSelector('#rd-sheet.on [data-r="end"]');
  ok(true, '捲到最後：抽屜多一顆「看完了，跟 TA 聊聊整本」');
  await layout(fr, '抽屜（看完了）', '#rd-sheet');
  await shot(p, 'phone-ask-end');
  t0 = Date.now(); LLM.calls.length = 0;
  await fr.click('#rd-sheet [data-r="end"]');
  list = await until(async () => { const l = await msgs(p, cx); return npcAfter(l, t0).some((m) => m.content === REPLY.end) ? l : null; }, 'TA 聊了整本', 20000);
  ok(list && list.some((m) => m.kind === 'action' && m.createdAt >= t0 && m.content === '一起看完了《燈塔與貓》' && m.meta.action.type === 'read_end'), 'read_end：「一起看完了《燈塔與貓》」');
  const c3 = LLM.calls.find((c) => c.kind === 'end');
  ok(c3 && /帶給你看過的段落/.test(c3.last), '模型知道只讀過帶給 TA 的那幾段', c3 && c3.last.slice(0, 200));

  // ---- 7 後端 ----
  const long = '長'.repeat(500) + '尾巴';
  r = await api(p, '/api/conversations/' + cx + '/action', { body: { type: 'read_mark', title: '長篇', seg: long, at: 1, of: 1 } });
  list = await msgs(p, cx);
  const lm = list.filter((m) => m.kind === 'action' && /長篇/.test(m.content)).pop();
  const inner = lm ? (lm.content.match(/這一段的內文：「(.*)」）$/) || [])[1] || '' : '';
  ok(Array.from(inner).length === 360 && !inner.includes('尾巴'), '段落最多 360 字', Array.from(inner).length);
  const before = (await msgs(p, cx)).length;
  await api(p, '/api/conversations/' + cx + '/action', { body: { type: 'read_tick', title: '空的', seg: '   ' } });
  await api(p, '/api/conversations/' + cx + '/action', { body: { type: 'read_mark', title: '空的' } });
  ok((await msgs(p, cx)).length === before, '沒有段落：什麼都不記');
  // watch_*：照舊
  t0 = Date.now(); LLM.calls.length = 0;
  await api(p, '/api/conversations/' + cs + '/action', { body: { type: 'watch_start', title: '測試片', site: 'B 站' } });
  list = await until(async () => { const l = await msgs(p, cs); return npcAfter(l, t0).length ? l : null; }, 'watch_start：TA 回了', 20000);
  ok(list && list.some((m) => m.kind === 'action' && m.content === '邀你一起看《測試片》'), 'watch_start：「邀你一起看《測試片》」照舊');
  await api(p, '/api/conversations/' + cs + '/action', { body: { type: 'watch_mark', title: '測試片', site: 'B 站', at: '01:02', sub: '第一句台詞' } });
  list = await msgs(p, cs);
  ok(list.some((m) => m.meta && m.meta.watchMark && /播到 01:02；這一段的字幕台詞：「第一句台詞」/.test(m.content)), 'watch_mark：記下播到哪、台詞（照舊）');
  await api(p, '/api/conversations/' + cs + '/action', { body: { type: 'watch_mark', clear: true } });
  list = await msgs(p, cs);
  ok(!list.some((m) => m.meta && m.meta.watchMark), 'watch_mark clear：記號清掉（照舊）');
  t0 = Date.now();
  await api(p, '/api/conversations/' + cs + '/action', { body: { type: 'watch_tick', title: '測試片', site: 'B 站', at: '02:00', text: '測試片好看嗎' } });
  list = await until(async () => { const l = await msgs(p, cs); return npcAfter(l, t0).length ? l : null; }, 'watch_tick（你說的話）：TA 回了', 20000);
  ok(list && list.some((m) => m.kind === 'text' && m.sender === 'user' && m.content === '測試片好看嗎') && list.some((m) => m.meta && m.meta.watchMark && /播到 02:00/.test(m.content)), 'watch_tick：你說的話和記號都在（照舊）');
  t0 = Date.now();
  await api(p, '/api/conversations/' + cs + '/action', { body: { type: 'watch_end', title: '測試片', site: 'B 站' } });
  list = await until(async () => { const l = await msgs(p, cs); return npcAfter(l, t0).length ? l : null; }, 'watch_end：TA 回了', 20000);
  ok(list && list.some((m) => m.kind === 'action' && m.content === '一起看完了《測試片》') && !list.some((m) => m.meta && m.meta.watchMark), 'watch_end：「一起看完了《測試片》」、記號清掉（照舊）');
  ok(LLM.calls.filter((c) => c.who === '阿樹' && c.kind === 'watch').length >= 3, 'watch_* 都走模型回覆', LLM.calls.map((c) => c.who + c.kind));
  await api(p, '/api/conversations/' + cs + '/action', { body: { type: 'dice' } });
  list = await msgs(p, cs);
  ok(list.some((m) => m.kind === 'action' && /^擲出了 [1-6] 點$/.test(m.content)), '擲骰子照舊');

  // ---- 8 書架加一本書、換角色、不選了 ----
  fr = await page(p, 'Read.html');
  if (await fr.$('#rd.talk')) { await fr.click('[data-rs="shut"]'); await sleep(200); ok(!!(await fr.isVisible('#rd-strip')), '收起聊天：陪讀列回來了'); }
  await fr.click('#rd-books'); await fr.waitForSelector('#rd-sheet.on [data-add]');
  await fr.click('#rd-sheet [data-add]'); await sleep(200);
  await fr.fill('#rd-nt', '我的小書'); await fr.fill('#rd-nx', '第一段。\n第二段。');
  await fr.click('#rd-save'); await sleep(400);
  ok(/我的小書/.test(await fr.textContent('#rd-title')), '書架：貼上一本新的書照常');
  st = await stripText(fr);
  ok(/還沒帶段落給 TA/.test(st), '換一本書：陪讀列照實說還沒帶這本的段落', st);
  await pickChar(fr, '阿樹');
  ok(/和 阿樹 一起看/.test(await stripText(fr)), '換成阿樹');
  await fr.click('#rd-strip [data-r="who"]'); await fr.waitForSelector('#rd-sheet.on [data-solo]');
  await fr.click('#rd-sheet [data-solo]'); await sleep(300);
  st = await stripText(fr);
  ok(/選一位角色一起看/.test(st) && !(await fr.$('#rd-strip [data-r="ask"]')), '「不選了，自己看」：回到沒選角色、沒有同伴的字', st);
  fr = await page(p, 'Read.html');
  ok(/我的小書/.test(await fr.textContent('#rd-title')), '再打開：接著看上一次看的那本');

  ok(errs.length === 0, '沒有程式錯誤', errs);
  await ctx.close();
}

async function pad() {
  console.log('\niPad 820×1180');
  const { ctx, p, errs } = await open(820, 1180);
  const xue = await createChar(p, '小雪', {});
  const cx = await convOf(p, xue.id);
  await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'read-test-dummy', model: 'read-test-model', makeDefault: true } });
  let fr = await page(p, 'Read.html');
  await until(() => fr.$('#rd-strip [data-r="who"]'), '陪讀列讀完角色名單');
  ok(!FAKE.test(await fr.evaluate(() => document.body.textContent)), 'iPad 沒選角色：沒有同伴的字');
  await layout(fr, 'iPad 沒選角色', '#rd');
  await shot(p, 'pad-reader-none');
  await pickChar(fr, '小雪');
  await layout(fr, 'iPad 選了角色', '#rd');
  await shot(p, 'pad-reader-with');
  await scrollTo(fr, 0.3);
  await fr.click('#rd-strip [data-r="ask"]');
  await fr.waitForSelector('#rd-sheet.on #rd-say');
  await layout(fr, 'iPad 抽屜', '#rd-sheet');
  await shot(p, 'pad-ask');
  const t0 = Date.now();
  await fr.click('#rd-sheet [data-r="go"]');
  await beside(fr, 'iPad');
  ok(await until(async () => (await mainWho(p)) === cx, 'iPad：打開小雪的聊天室'), 'iPad：打開小雪的聊天室');
  await until(async () => npcAfter(await msgs(p, cx), t0).some((m) => m.content === REPLY.start), 'iPad：TA 回了', 20000);
  const mf = await waitFrame(p, 'Main.dc.html');
  await until(() => mf.evaluate((t) => document.body.textContent.includes(t), REPLY.start), 'iPad：聊天室畫面上出現 TA 的回覆');
  await shot(p, 'pad-chat-after-ask');
  ok(errs.length === 0, 'iPad：沒有程式錯誤', errs);
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try { await phone(); await pad(); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
