#!/usr/bin/env node
/* 情侶空間 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/couple-test/couple.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置）
   做的事：本機伺服器 → 示範帳號進 App → 接上假模型（記下送給模型的內容）→ 建一位戀人角色 → 走真的邀請與接受 →
   情侶空間裡：日子（改在一起的日子、里程碑、紀念日）、心情（今天、一週、月曆）、每日一問（TA 的回答先藏著）、
   約定（寫進 TA 的人設）、兌換券（做給 TA、TA 送的、撕下使用會在聊天裡說一聲）、信箱（寫信、TA 晚一點才回）、沒有模型時的樣子。
   測試架子（伺服器、假模型、開 App）跟 tools/chat-ops-test 是同一套。時間用後端的 now() 往後撥（只在這個測試的瀏覽器裡）。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'couple-'));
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
const MOCK_HOST = 'llm.couple.invalid';
const LLM = { calls: [], replies: [], down: false };
function replyFor(msgs) {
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
    if (LLM.down) return route.fulfill({ status: 500, headers: { 'content-type': 'application/json', 'x-should-retry': 'false', ...cors }, body: JSON.stringify({ error: { message: 'mock down' } }) });   // 模型壞掉的時候
    const text = /整理長期記憶/.test(sys) ? '{}' : wantsJson ? '{}' : (body.stream && /「小雪」/.test(sys) ? replyFor(msgs) : '嗯，我在。');
    if (body.stream) {
      const sse = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
        'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}

/* ---------- 開瀏覽器、進 App ---------- */
let BR, BASE;
async function open(w, h, scheme) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: scheme || 'light', serviceWorkers: 'block' });
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.guide.offer.v1': '1' /* 新手引導的邀請卡會蓋住畫面：當作看過 */, 'warmth.beta.welcome.v1': '1' /* 內測歡迎卡也一樣；機器忙時準備資料變慢，卡片會在測試途中跳出來擋住按鈕 */, yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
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
let shotN = 0;
const shot = async (p, name) => { shotN++; const f = frameOf(p, 'Couple.html'); if (f) await f.waitForFunction(() => { const t = document.getElementById('cptoast'); return !t || !t.classList.contains('on'); }, null, { timeout: 5000 }).catch(() => {}); await sleep(450); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
/** 把後端的時鐘往後撥（毫秒，累加）。只動這個測試頁面裡的後端；頁面重新整理之後用 reclock 接回去 */
let OFF = 0;
const reclock = (p) => p.evaluate((off) => { globalThis.YWVecMemApp.now = () => new Date(Date.now() + off); }, OFF);
const skip = (p, ms) => { OFF += ms; return reclock(p); };
/** 把後端的時鐘對到早上八點：測試裡往後撥幾個小時也不會不小心跨到隔天 */
const morning = (p) => { const d = new Date(); OFF = 8 * 36e5 - (d.getHours() * 36e5 + d.getMinutes() * 6e4 + d.getSeconds() * 1e3); return reclock(p); };
const DAY = 864e5, HOUR = 36e5;

/* ---------- 準備：一位戀人角色，走真的邀請與接受 ---------- */
/** 等 TA 的邀請。App 剛打開時自己也會檢查一次，後端 30 秒內不重複檢查，所以這裡每兩秒問一次、最多等 50 秒（不動後端的門檻） */
async function invited(p) {
  for (let i = 0; i < 25; i++) {
    const r = await api(p, '/api/couple/check', { body: {} });
    if (r.body && r.body.state.invites[0]) return r.body.state.invites[0];
    await sleep(2000);
  }
  return null;
}
async function couple(p) {
  await morning(p);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'couple-dummy', model: 'couple-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  const made = await api(p, '/api/characters', { body: { name: '小雪', data: { age: '24', relation: '女友', growth: { enabled: false }, persona: '冷淡但很照顧人的大學學姊，說話簡短。' } } });
  ok(made.status === 200 && made.body.character, '（準備）建一位已經是戀人的角色', made.body);
  const cid = made.body.character.id;
  await skip(p, 4 * DAY);   // 認識三天以上，TA 才會開口邀請
  LLM.replies.push(['建立「情侶空間」', '我想跟你有一個只屬於我們的地方，要不要？']);
  const inv = await invited(p);
  ok(inv && inv.characterId === cid, '（準備）TA 發出邀請（照原本的門檻）', inv);
  const acc = await api(p, '/api/couple/invites/' + inv.id + '/accept', { body: { adultConfirm: true } });
  ok(acc.status === 200 && acc.body.space && acc.body.space.characterId === cid, '（準備）接受邀請，空間開好了', acc.body);
  return cid;
}

/* ---------- 小工具 ---------- */
const state = async (p) => (await api(p, '/api/couple/state')).body;
const spc = async (p) => (await state(p)).spaces[0] || null;
const check = (p) => api(p, '/api/couple/check', { body: {} });
async function until(fn, ms) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > (ms || 12000)) return null; await sleep(250); } }
const dn = (s) => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY);
const ds = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const plus = (day, k) => ds(dn(day) + k);
const txt = (fr, sel) => fr.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
const viewText = (fr) => txt(fr, '#cpview');
const toast = (fr) => txt(fr, '#cptoast');
const title = (fr) => txt(fr, '.cp-tt b');
async function sheetOpen(fr) { await fr.waitForSelector('#cpsheet.on', { timeout: 8000 }); await sleep(450); }
async function sheetShut(fr) { await fr.waitForFunction(() => document.getElementById('cpsheet').hidden, null, { timeout: 8000 }); await sleep(350); }
/** 到「我們」的某一頁（先回首頁） */
async function goSub(fr, t) {
  if (await fr.evaluate(() => !document.querySelector('.us-hub'))) { await fr.click('[data-a="back"]'); await fr.waitForSelector('.us-hub', { timeout: 8000 }); }
  await fr.click('.us-hub [data-a="us-go"][data-t="' + t + '"]');
  await fr.waitForSelector('.us-sub.us-p-' + t, { timeout: 8000 }); await sleep(450);
}
async function goHub(fr) { if (await fr.evaluate(() => !document.querySelector('.us-hub'))) await fr.click('[data-a="back"]'); await fr.waitForSelector('.us-hub', { timeout: 8000 }); await sleep(350); }
/** 版面：不能左右溢出、文字不能被切掉；看得到的按鈕至少 40px（量頁面自己的座標，不受外殼縮放影響） */
const layout = (fr) => fr.evaluate(() => {
  const root = document.getElementById('cproot'), rw = root.clientWidth, rr = root.getBoundingClientRect(), k = rr.width / rw || 1, over = [], small = [], clip = [];
  const vis = (el) => !!el.offsetParent && getComputedStyle(el).visibility !== 'hidden';
  root.querySelectorAll('#cpview *, #cpsheet.on *').forEach((el) => {
    if (!vis(el)) return;
    const r = el.getBoundingClientRect();
    if ((r.right - rr.left) / k > rw + 1 || (r.left - rr.left) / k < -1) over.push((el.className && el.className.baseVal === undefined ? el.className : el.tagName) + '');
  });
  root.querySelectorAll('#cpview button, #cpsheet.on button, .cp-top button').forEach((el) => { if (!vis(el)) return; if (el.offsetHeight < 40 || el.offsetWidth < 40) small.push((el.innerText || el.getAttribute('aria-label') || el.className).replace(/\s+/g, ' ').slice(0, 14) + ' ' + el.offsetWidth + 'x' + el.offsetHeight); });
  // 單行、不該被切的標題：字比框寬就是被切了（有省略號設計的不算）
  root.querySelectorAll('.us-ch > b, .us-d, .us-ago, .us-leaf b, .us-tile b, .us-week b, .us-grid b, .cp-btn, .cp-ghost, .us-tear, .us-stamp').forEach((el) => { if (vis(el) && el.scrollWidth > el.clientWidth + 1) clip.push((el.innerText || '').slice(0, 14) + ' ' + el.scrollWidth + '>' + el.clientWidth); });
  return { over: over.slice(0, 6), small: small.slice(0, 8), clip: clip.slice(0, 6) };
});
async function tidy(fr, label) { const l = await layout(fr); ok(!l.over.length && !l.small.length && !l.clip.length, '版面：' + label + '（沒有溢出、沒有被切的字、按鈕夠大）', l); }
/** 同一個畫面拍白天和夜晚 */
async function shots(p, fr, name) {
  await shot(p, name);
  await fr.evaluate(() => document.documentElement.classList.add('wk-night')); await sleep(250);
  await shot(p, name + '-night');
  await fr.evaluate(() => document.documentElement.classList.remove('wk-night')); await sleep(150);
}
/** 沒有套統一介面時的原本配色（暖夜色）：新畫面的顏色都走變數，這裡也要看得清楚 */
async function baseShot(p, fr, name) {
  const had = await fr.evaluate(() => { const h = document.documentElement, on = h.classList.contains('wk'); h.classList.remove('wk'); return on; });
  await sleep(300); await shot(p, name + '-base');
  if (had) await fr.evaluate(() => document.documentElement.classList.add('wk'));
  await sleep(200);
}
/** 後端的資料被測試直接改過之後，請頁面重讀（跟後端自己通知頁面是同一條路） */
const refresh = async (p) => { await p.evaluate(() => globalThis.YWVecMemApp.bus.publish({ type: 'refresh', scope: 'couple' })); await sleep(1100); };
const convOf = async (p, cid) => ((await api(p, '/api/conversations')).body.find((c) => c.type === 'direct' && (c.members || []).indexOf(cid) >= 0) || {}).id;
const msgs = async (p, conv) => (await api(p, '/api/conversations/' + conv + '/messages?limit=100')).body;
const chatCalls = () => LLM.calls.filter((c) => !c.json && /「小雪」/.test(c.sys) && !/導演提示）你和|信箱裡寫了/.test(c.all));

async function run() {
  console.log('\n情侶空間：日子、心情、每日一問、約定、兌換券、信箱');
  const { ctx, p, errs } = await open(390, 844);
  await p.addStyleTag({ content: '#wos-island, #wos-isl-scrim { display: none !important; }' });   // 聊天通知的小膠囊會蓋住截圖的頂部
  const cid = await couple(p);
  // TA 在空間裡留的東西（心情、每日一問的回答、兌換券）、回信、撕券之後在聊天裡的回覆：都由假模型回固定的字
  const DAILY = { mood: 'flower', line: '想到你就覺得今天不錯。', answer: '下課經過那家甜品店的時候。', voucher: { title: '一起去甜品店', note: '我請客，不准推。' } };
  LLM.replies.push(['你在嗎', '在。怎麼了。']);   // 先放最一般的：後面放的優先
  LLM.replies.push(['在裡面留下這幾樣東西', JSON.stringify(DAILY)]);
  LLM.replies.push(['信箱裡寫了', JSON.stringify({ title: '讀完了', text: '你的信我讀了兩遍。\n\n平常這些話我說不出口，所以寫在這裡：那天你等我下課，我其實很高興。\n\n下次換我等你。' })]);
  LLM.replies.push(['撕下來用了', '好，這週六下課就帶你去，說到做到。']);

  let fr = await page(p, 'Couple.html');
  await fr.waitForSelector('.us-hub', { timeout: 15000 });
  ok(await fr.evaluate(() => document.querySelector('.cp-tabs [aria-selected="true"]').textContent) === '我們', '打開空間先看到「我們」分頁；原本的回憶、布置、情頭還在', await fr.$$eval('.cp-tabs button', (a) => a.map((x) => x.textContent)));
  eq(await fr.$$eval('.cp-tabs button', (a) => a.map((x) => x.textContent)), ['我們', '回憶', '布置', '情頭'], '分頁列是四個');
  let sp = await spc(p);
  const T0 = sp.dates.today;

  // ================= A 日子 =================
  console.log('\nA 日子');
  ok(sp.days === 1 && sp.dates.start === T0 && sp.dates.auto === true, '一開始：在一起的日子＝接受邀請那天，今天是第 1 天', { days: sp.days, start: sp.dates.start, today: T0 });
  ok(sp.dates.upcoming[0].title === '第 100 天' && sp.dates.upcoming[0].in === 99 && sp.dates.upcoming.some((x) => x.title === '1 週年'), '自動排進來：第 100 天（還有 99 天）、第 200、300 天、1 週年', sp.dates.upcoming.map((x) => x.title + ' D-' + x.in));
  // TA 今天留的東西是背景寫的：等它寫好再看首頁
  sp = await until(async () => { const s = await spc(p); return s.mood.days[T0] && s.mood.days[T0].ta && s.vouchers.length ? s : null; });
  ok(!!sp, '（準備）TA 今天的心情、回答、兌換券在背景寫好了');
  await fr.waitForFunction(() => /想到你就覺得今天不錯/.test(document.querySelector('#cpview').innerText), null, { timeout: 10000 }).catch(() => {});
  await sleep(500);
  ok(/第 100 天/.test(await txt(fr, '.us-hub [data-t="dates"]')) && /D-99/.test(await txt(fr, '.us-hub [data-t="dates"]')), '首頁的「日子」卡：下一個是第 100 天，D-99', await txt(fr, '.us-hub [data-t="dates"]'));
  await tidy(fr, '首頁');
  await shots(p, fr, 'hub');
  await fr.evaluate(() => { document.getElementById('cpview').scrollTop = 9999; }); await sleep(300);
  await shots(p, fr, 'hub-bottom');
  await fr.evaluate(() => { document.getElementById('cpview').scrollTop = 0; });
  await baseShot(p, fr, 'hub');

  await goSub(fr, 'dates');
  ok(await title(fr) === '日子', '點進去：標題換成「日子」', await title(fr));
  await fr.click('[data-a="us-start"]'); await sheetOpen(fr);
  await shot(p, 'dates-start-sheet');
  await fr.fill('#us-start', plus(T0, -99));
  await fr.click('[data-a="us-start-save"]'); await sheetShut(fr);
  sp = await spc(p);
  ok(sp.days === 100 && sp.dates.start === plus(T0, -99) && sp.dates.auto === false, '把在一起的日子改成 99 天前：今天變成第 100 天', { days: sp.days, start: sp.dates.start });
  ok(sp.dates.upcoming[0].title === '第 100 天' && sp.dates.upcoming[0].in === 0 && sp.dates.upcoming[1].title === '第 200 天' && sp.dates.upcoming[1].in === 100, '里程碑跟著重算：第 100 天就是今天、第 200 天還有 100 天', sp.dates.upcoming.map((x) => x.title + ' D-' + x.in));
  ok(/今天是第 100 天/.test(await viewText(fr)) && /今天/.test(await txt(fr, '.us-list .us-d.hot')), '畫面：今天是第 100 天，第一列的倒數寫「今天」', await txt(fr, '.us-list li'));
  ok(/改好了，今天是第 100 天/.test(await toast(fr)), '改完有提示', await toast(fr));
  const future = await api(p, '/api/couple/' + cid + '/start', { method: 'PUT', body: { date: plus(T0, 3) } });
  ok(future.status === 400, '在一起的日子不能填還沒到的那天', future.body);
  await api(p, '/api/couple/' + cid + '/start', { method: 'PUT', body: { date: plus(T0, -400) } });
  sp = await spc(p);
  ok(sp.days === 401 && sp.dates.upcoming.some((x) => x.title === '第 500 天' && x.in === 99) && sp.dates.upcoming.some((x) => x.title === '2 週年') && sp.dates.past.some((x) => x.title === '第 400 天' && x.ago === 1) && sp.dates.past.some((x) => x.title === '1 週年') && sp.dates.past.some((x) => x.kind === 'start' && x.ago === 400),
    '改成 400 天前：第 401 天；接下來有第 500 天、2 週年；走過的有第 400 天（1 天前）、1 週年、在一起那天（400 天前）', { up: sp.dates.upcoming.map((x) => x.title + ' D-' + x.in), past: sp.dates.past.map((x) => x.title + ' ' + x.ago) });
  // 自己加紀念日
  await refresh(p); await goSub(fr, 'dates');
  await fr.click('[data-a="us-date-new"]'); await sheetOpen(fr);
  await fr.fill('#us-d-title', '第一次見面'); await fr.fill('#us-d-date', plus(T0, 10));
  await shot(p, 'dates-new-sheet');
  await fr.click('[data-a="us-date-save"]'); await sheetShut(fr);
  sp = await spc(p);
  let mine = sp.dates.upcoming.find((x) => x.kind === 'user');
  ok(mine && mine.title === '第一次見面' && mine.in === 10 && sp.dates.upcoming[0].id === mine.id, '加一個十天後的紀念日：排在最前面，D-10', sp.dates.upcoming.map((x) => x.title + ' D-' + x.in));
  ok(/第一次見面/.test(await txt(fr, '.us-list li:first-child')) && /D-10/.test(await txt(fr, '.us-list li:first-child .us-d')), '畫面第一列：第一次見面 D-10', await txt(fr, '.us-list li:first-child'));
  await tidy(fr, '日子');
  await shots(p, fr, 'dates');
  await fr.click('.us-list [data-a="us-date-edit"]'); await sheetOpen(fr);
  await fr.fill('#us-d-title', '第一次見面的日子'); await fr.fill('#us-d-date', plus(T0, -30)); await fr.check('#us-d-yearly');
  await fr.click('[data-a="us-date-save"]'); await sheetShut(fr);
  sp = await spc(p);
  mine = sp.dates.upcoming.find((x) => x.kind === 'user');
  ok(mine && mine.title === '第一次見面的日子' && mine.yearly && mine.in >= 334 && mine.in <= 336 && mine.n === 1, '編輯：改名、改成 30 天前、每年都過 → 倒數到明年那一天', mine);
  ok((await fr.$$eval('.us-tag', (a) => a.map((x) => x.textContent))).indexOf('每年') >= 0, '每年的紀念日有「每年」的小標');
  const pastOne = await api(p, '/api/couple/' + cid + '/dates', { body: { title: '搬家那天', date: plus(T0, -12), yearly: false } });
  sp = await spc(p);
  ok(pastOne.status === 200 && sp.dates.past.some((x) => x.title === '搬家那天' && x.ago === 12), '過去的、不是每年的日子放在「走過的」：12 天前', sp.dates.past.map((x) => x.title + ' ' + x.ago));
  await fr.click('.us-list [data-a="us-date-edit"]'); await sheetOpen(fr);
  await fr.click('[data-a="us-date-del"]'); await sleep(200);
  ok(/確定刪掉/.test(await txt(fr, '[data-a="us-date-del"]')), '刪除要再按一次確認', await txt(fr, '[data-a="us-date-del"]'));
  await fr.click('[data-a="us-date-del"]'); await sheetShut(fr);
  sp = await spc(p);
  ok(!sp.dates.custom.some((x) => x.title === '第一次見面的日子') && sp.dates.custom.length === 1, '刪掉了：只剩「搬家那天」', sp.dates.custom);
  await api(p, '/api/couple/' + cid + '/start', { method: 'PUT', body: { date: '' } });
  sp = await spc(p);
  ok(sp.days === 1 && sp.dates.auto, '可以改回接受邀請那天（第 1 天）', sp.days);
  await api(p, '/api/couple/' + cid + '/start', { method: 'PUT', body: { date: plus(T0, -99) } });

  // ================= B 心情 =================
  console.log('\nB 心情');
  await goHub(fr);
  sp = await spc(p);
  eq(sp.mood.days[T0].ta && [sp.mood.days[T0].ta.mood, sp.mood.days[T0].ta.line], ['flower', '想到你就覺得今天不錯。'], 'TA 今天的心情是模型用 TA 的口吻寫的');
  const dailyCalls = LLM.calls.filter((c) => /在裡面留下這幾樣東西/.test(c.all));
  ok(dailyCalls.length === 1 && /「小雪」/.test(dailyCalls[0].sys) && /冷淡但很照顧人/.test(dailyCalls[0].sys), '那一次問模型用的是角色自己的人設（只問了一次）', dailyCalls.length);
  ok(/小雪・浪漫/.test(await txt(fr, '.us-duo')) && /你 寫下心情/.test(await txt(fr, '.us-duo')), '首頁：TA 的心情在，我的還沒寫', await txt(fr, '.us-duo'));
  await fr.click('.us-duo [data-a="us-mood-edit"]'); await sheetOpen(fr);
  await fr.click('#cpsheet [data-a="us-mood-pick"][data-k="sun"]'); await fr.fill('#us-m-line', '放晴了，想出門走走');
  await shot(p, 'mood-sheet');
  await fr.click('[data-a="us-mood-save"]'); await sheetShut(fr);
  sp = await spc(p);
  eq(sp.mood.days[T0].me && [sp.mood.days[T0].me.mood, sp.mood.days[T0].me.line], ['sun', '放晴了，想出門走走'], '我今天的心情存好了');
  ok(/你・出門/.test(await txt(fr, '.us-duo')) && /放晴了/.test(await txt(fr, '.us-duo')), '首頁看得到我寫的', await txt(fr, '.us-duo'));
  await goSub(fr, 'mood');
  const marks = await fr.evaluate(() => { const w = document.querySelector('.us-week button:last-child'), c = document.querySelector('.us-grid button.today'), on = (el) => [...el.querySelectorAll('.us-marks i')].map((i) => i.className); return { week: on(w), cal: on(c), weekN: document.querySelectorAll('.us-week button').length, cells: document.querySelectorAll('.us-grid button').length }; });
  ok(marks.weekN === 7 && marks.week.join() === 'ta on,me on', '一週：七天，今天有兩個人的記號', marks);
  ok(marks.cal.join() === 'ta on,me on' && marks.cells >= 28, '月曆：今天那一格有兩個人的記號', marks);
  ok(/想到你就覺得今天不錯/.test(await txt(fr, '.us-dayc')) && /放晴了，想出門走走/.test(await txt(fr, '.us-dayc')), '下面的卡片：今天兩個人寫的都看得到', await txt(fr, '.us-dayc'));
  await tidy(fr, '心情');
  await shots(p, fr, 'mood');
  await baseShot(p, fr, 'mood');
  await fr.click('.us-week button:nth-child(6)'); await sleep(350);
  ok(/這天沒有寫/.test(await txt(fr, '.us-dayc')) && !/放晴了/.test(await txt(fr, '.us-dayc')), '點昨天：那天沒有寫', await txt(fr, '.us-dayc'));
  await fr.click('.us-grid button.today'); await sleep(350);
  ok(/放晴了/.test(await txt(fr, '.us-dayc')), '在月曆點今天：又看到今天的');
  await fr.click('.us-dayc [data-a="us-mood-edit"]'); await sheetOpen(fr);
  ok(await fr.evaluate(() => document.querySelector('#cpsheet [data-k="sun"]').getAttribute('aria-checked') === 'true' && document.getElementById('us-m-line').value === '放晴了，想出門走走'), '再打開是改：帶著剛剛選的');
  await fr.click('#cpsheet [data-a="us-mood-pick"][data-k="heart"]'); await fr.click('[data-a="us-mood-save"]'); await sheetShut(fr);
  sp = await spc(p);
  ok(sp.mood.days[T0].me.mood === 'heart' && Object.keys(sp.mood.days).length === 1, '改成「心動」：同一天還是只有一則', sp.mood.days);
  const badMood = await api(p, '/api/couple/' + cid + '/mood', { method: 'PUT', body: { mood: 'nope' } });
  ok(badMood.status === 400, '不在八種裡的心情存不進去', badMood.body);

  // ================= C 每日一問 =================
  console.log('\nC 每日一問');
  sp = await spc(p);
  const Q0 = sp.qa.today.q;
  ok(Q0 && sp.qa.today.taDone === true && sp.qa.today.ta === null && sp.qa.today.me === null, '我還沒回答：只知道 TA 寫好了，拿不到內容', sp.qa.today);
  ok(JSON.stringify(await state(p)).indexOf('甜品店的時候') < 0, '後端給頁面的資料裡完全沒有 TA 的回答');
  ok(dailyCalls[0].all.indexOf(Q0) >= 0, '模型拿到的是今天這一題', Q0);
  await goSub(fr, 'qa');
  let qv = await viewText(fr);
  ok(qv.indexOf(Q0) >= 0 && /已經寫好了。你回答之後就看得到/.test(qv) && !/甜品店的時候/.test(qv), '畫面：題目、TA「已經寫好了。你回答之後就看得到」，看不到內容', qv);
  await shots(p, fr, 'qa-locked');
  await fr.click('[data-a="us-qa-write"]'); await sheetOpen(fr);
  await fr.fill('#us-q-text', '早上醒來看到你傳的訊息的時候。');
  await shot(p, 'qa-sheet');
  await fr.click('[data-a="us-qa-save"]'); await sheetShut(fr);
  sp = await spc(p);
  ok(sp.qa.today.me && sp.qa.today.ta && sp.qa.today.ta.text === DAILY.answer, '我回答之後：拿得到 TA 的回答', sp.qa.today);
  qv = await viewText(fr);
  ok(/下課經過那家甜品店的時候/.test(qv) && /早上醒來看到你傳的訊息的時候/.test(qv), '畫面上兩個人的回答都看得到', qv);
  await tidy(fr, '每日一問');
  await shots(p, fr, 'qa-open');
  ok(LLM.calls.filter((c) => /在裡面留下這幾樣東西/.test(c.all)).length === 1, '我回答時沒有再多問一次模型（TA 今天已經寫過了）');

  // ================= D 約定 =================
  console.log('\nD 約定');
  await goSub(fr, 'vows');
  ok(/還沒有約定/.test(await viewText(fr)), '一開始沒有約定');
  await shot(p, 'vows-empty');
  for (const t of ['吵架不過夜', '每天說一次晚安']) {
    await fr.click('[data-a="us-vow-new"]'); await sheetOpen(fr);
    await fr.fill('#us-v-text', t);
    await fr.click('[data-a="us-vow-save"]'); await sheetShut(fr);
  }
  sp = await spc(p);
  eq(sp.vows.map((v) => v.text), ['吵架不過夜', '每天說一次晚安'], '加了兩條約定');
  await fr.click('.us-vows li:first-child [data-a="us-vow-edit"]'); await sheetOpen(fr);
  await fr.fill('#us-v-text', '吵架不可以過夜');
  await fr.click('[data-a="us-vow-save"]'); await sheetShut(fr);
  await fr.click('.us-vows li:nth-child(2) [data-a="us-vow-edit"]'); await sheetOpen(fr);
  await fr.click('[data-a="us-vow-del"]'); await sleep(200); await fr.click('[data-a="us-vow-del"]'); await sheetShut(fr);
  sp = await spc(p);
  eq(sp.vows.map((v) => v.text), ['吵架不可以過夜'], '編輯第一條、拿掉第二條');
  await api(p, '/api/couple/' + cid + '/vows', { body: { text: '出門要報備' } });
  await api(p, '/api/couple/' + cid + '/vows', { body: { text: '生氣的時候先抱一下再說' } });
  await refresh(p); await goSub(fr, 'vows');
  await tidy(fr, '約定');
  await shots(p, fr, 'vows');
  // TA 在聊天裡知道這些約定：看假模型收到的人設
  const conv = await convOf(p, cid);
  const n0 = chatCalls().length;
  await api(p, '/api/conversations/' + conv + '/messages', { body: { text: '你在嗎' } });
  const call = await until(() => chatCalls().slice(n0).find((c) => /你在嗎/.test(c.all)) || null, 15000);
  ok(call && /情侶空間/.test(call.sys) && /吵架不可以過夜/.test(call.sys) && /出門要報備/.test(call.sys) && /生氣的時候先抱一下再說/.test(call.sys), '聊天時送給模型的人設裡有現在的三條約定', call ? (call.sys.match(/你們在情侶空間寫下的約定[^\n]*/) || [call.sys.slice(-200)])[0] : null);
  ok(call && !/每天說一次晚安/.test(call.sys), '拿掉的那條不在裡面');
  ok(call && /在一起第 100 天/.test(call.sys), '人設裡的天數跟著改過的日子（第 100 天）', call && (call.sys.match(/在一起第 \d+ 天/) || [])[0]);
  for (let i = 0; i < 7; i++) await api(p, '/api/couple/' + cid + '/vows', { body: { text: '第 ' + (i + 4) + ' 條約定' } });
  const eleven = await api(p, '/api/couple/' + cid + '/vows', { body: { text: '第十一條' } });
  sp = await spc(p);
  ok(sp.vows.length === 10 && eleven.status === 400 && /最多十條/.test(eleven.body.error), '最多十條，第十一條加不進去', [sp.vows.length, eleven.body]);
  await refresh(p); await goSub(fr, 'vows');
  ok(await fr.evaluate(() => document.querySelector('[data-a="us-vow-new"]').getAttribute('aria-disabled') === 'true'), '滿十條時「加一條約定」不能按');
  await tidy(fr, '約定（十條）');
  for (const v of sp.vows.slice(3)) await api(p, '/api/couple/' + cid + '/vows/' + v.id, { method: 'DELETE' });

  // ================= E 兌換券 =================
  console.log('\nE 兌換券');
  sp = await spc(p);
  const gift = sp.vouchers.find((v) => v.from === 'ta');
  ok(gift && gift.title === '一起去甜品店' && gift.note === '我請客，不准推。' && gift.state === 'new', 'TA 送了一張兌換券（模型寫的）', sp.vouchers);
  await goSub(fr, 'vouchers');
  ok(/一起去甜品店/.test(await txt(fr, '.us-tks')) && /撕下 ?使用/.test(await txt(fr, '.us-tk .us-tear')), '「我的」券夾裡有這張，可以撕下使用', await txt(fr, '.us-tks'));
  await fr.click('[data-a="us-wallet"][data-t="ta"]'); await sleep(350);
  ok(/還沒有做給 小雪 的券/.test(await viewText(fr)), '「小雪 的」券夾一開始是空的');
  await fr.click('[data-a="us-vch-new"]'); await sheetOpen(fr);
  await fr.fill('#us-k-title', '肩頸按摩一次'); await fr.fill('#us-k-note', '累的時候拿出來用'); await fr.fill('#us-k-exp', plus(T0, 30));
  await shot(p, 'voucher-new-sheet');
  await fr.click('[data-a="us-vch-save"]'); await sheetShut(fr);
  sp = await spc(p);
  const made = sp.vouchers.find((v) => v.from === 'me');
  ok(made && made.title === '肩頸按摩一次' && made.expires === plus(T0, 30) && made.state === 'new', '做了一張給 TA（有附註、有期限）', made);
  ok(/肩頸按摩一次/.test(await txt(fr, '.us-tks')) && /還沒用/.test(await txt(fr, '.us-tks')) && /前有效/.test(await txt(fr, '.us-tks')), '出現在「小雪 的」券夾：還沒用、到期日', await txt(fr, '.us-tks'));
  await api(p, '/api/couple/' + cid + '/vouchers', { body: { title: '陪你看一部你選的電影' } });
  await refresh(p); await goSub(fr, 'vouchers'); await fr.click('[data-a="us-wallet"][data-t="ta"]'); await sleep(400);
  await tidy(fr, '兌換券（TA 的）');
  await shots(p, fr, 'vouchers-ta');
  await fr.click('[data-a="us-wallet"][data-t="me"]'); await sleep(400);
  await tidy(fr, '兌換券（我的）');
  await shots(p, fr, 'vouchers-me');
  await baseShot(p, fr, 'vouchers-me');
  // 撕下使用
  const before = (await msgs(p, conv)).length;
  await fr.click('.us-tk [data-a="us-vch-redeem"]'); await sheetOpen(fr);
  ok(/不能復原/.test(await txt(fr, '#cpsheet')) && /會在聊天裡告訴 小雪/.test(await txt(fr, '#cpsheet')), '撕之前先說清楚：不能復原、會在聊天裡告訴 TA', await txt(fr, '#cpsheet'));
  await shot(p, 'voucher-redeem-sheet');
  await fr.click('[data-a="us-vch-redeem-go"]');
  await fr.waitForSelector('#cpsheet.on [data-a="us-chat"]', { timeout: 10000 }); await sleep(450);
  sp = await spc(p);
  ok(sp.vouchers.find((v) => v.id === gift.id).state === 'used' && sp.vouchers.find((v) => v.id === gift.id).usedAt > 0, '這張券記成用掉了（有時間）', sp.vouchers.find((v) => v.id === gift.id));
  const got = await until(async () => { const m = await msgs(p, conv); return m.length > before && m.some((x) => x.sender !== 'user' && /這週六下課就帶你去/.test(x.content || '')) ? m : null; }, 15000);
  const act = got && got.find((x) => x.kind === 'action' && /用掉了兌換券「一起去甜品店」/.test(x.content));
  ok(act && act.sender === 'user' && act.meta.action.type === 'couple_reply' && act.meta.action.what === 'voucher', '聊天裡多了一則你的動作訊息：「用掉了兌換券「一起去甜品店」」', got && got.slice(-3).map((x) => [x.sender, x.kind, x.content]));
  ok(!!got, 'TA 在聊天裡回了（模型照導演提示回的那句）', (await msgs(p, conv)).slice(-3).map((x) => [x.sender, x.kind, x.content]));
  const rc = LLM.calls.find((c) => /撕下來用了/.test(c.all));
  ok(rc && /一起去甜品店/.test(rc.all) && /我請客，不准推/.test(rc.all), '模型知道撕的是哪一張、當時附的話');
  await shot(p, 'voucher-used-sheet');
  // 「去聊天」：聊天畫面裡看得到那則動作訊息和 TA 的回覆
  await fr.click('#cpsheet [data-a="us-chat"]');
  const chat = await until(async () => { const f = frameOf(p, 'Main.dc.html'); if (!f) return null; const t = await f.evaluate(() => { let v = ''; try { const I = WOS.instance(); v = (I.state.threads[I.state.who] || []).filter((m) => m.voice && document.querySelector('.xp-voice')).map((m) => '\n［語音］' + (m.voice.tx || '')).join(''); } catch (e) { /* 沒有語音 */ } return document.body.innerText + v; }).catch(() => ''); return /用掉了兌換券/.test(t) ? { f, t } : null; }, 20000);   // TA 的回覆常變成語音條：字在語音裡，畫面上是一條語音   // 聊天列表先出現，等到那段對話真的打開
  ok(chat && /用掉了兌換券「一起去甜品店」/.test(chat.t) && /這週六下課就帶你去/.test(chat.t), '按「去聊天」：聊天畫面裡有「用掉了兌換券…」和 TA 的回覆', chat ? chat.t.slice(-200) : '聊天畫面沒有打開或沒有那句回覆');
  await shot(p, 'voucher-chat');
  fr = await page(p, 'Couple.html');
  await fr.waitForSelector('.us-sub.us-p-vouchers', { timeout: 15000 }); await sleep(600);
  ok(/已使用/.test(await txt(fr, '.us-tk.used')) && !(await fr.$('.us-tk.used .us-tear')), '券上蓋了「已使用」，不能再撕', await txt(fr, '.us-tks'));
  await shots(p, fr, 'vouchers-used');
  const again = await api(p, '/api/couple/' + cid + '/vouchers/' + gift.id + '/redeem', { body: {} });
  ok(again.status === 400, '同一張不能撕第二次', again.body);
  // 人設裡有我送 TA、TA 還沒用的券
  const n1 = chatCalls().length;
  await api(p, '/api/conversations/' + conv + '/messages', { body: { text: '你在嗎' } });
  const call2 = await until(() => chatCalls().slice(n1).find((c) => /你在嗎/.test(c.all)) || null, 15000);
  ok(call2 && /對方送過你兌換券/.test(call2.sys) && /「肩頸按摩一次」/.test(call2.sys), '聊天時 TA 知道自己手上有哪些券', call2 && (call2.sys.match(/對方送過你兌換券[^\n]*/) || [])[0]);
  // TA 的券夾：記成用掉、收回
  await fr.click('[data-a="us-wallet"][data-t="ta"]'); await sleep(350);
  await fr.click('.us-tk [data-a="us-vch-open"]'); await sheetOpen(fr);
  await shot(p, 'voucher-manage-sheet');
  await fr.click('[data-a="us-vch-used"]'); await sheetShut(fr);
  sp = await spc(p);
  ok(sp.vouchers.filter((v) => v.from === 'me' && v.state === 'used').length === 1, 'TA 在聊天裡說要用的時候，可以把那張記成「用掉了」');
  const leftOne = sp.vouchers.find((v) => v.from === 'me' && v.state === 'new');
  const del = await api(p, '/api/couple/' + cid + '/vouchers/' + leftOne.id, { method: 'DELETE' });
  const delGift = await api(p, '/api/couple/' + cid + '/vouchers/' + gift.id, { method: 'DELETE' });
  ok(del.status === 200 && delGift.status === 400 && (await spc(p)).vouchers.length === 2, '自己做的可以收回；TA 送的不能刪', [del.status, delGift.status]);

  // ================= F 信箱 =================
  console.log('\nF 信箱');
  await goSub(fr, 'letters');
  ok(/信箱是空的/.test(await viewText(fr)), '一開始信箱是空的');
  await shot(p, 'letters-empty');
  await fr.click('[data-a="us-let-new"]'); await sheetOpen(fr);
  await fr.fill('#us-l-title', '那天下課'); await fr.fill('#us-l-text', '那天你下課出來，看到我在門口等的時候愣了一下。\n我其實站了很久，但看到你就覺得值得。\n\n以後也想這樣等你。');
  await shot(p, 'letter-write-sheet');
  await fr.click('[data-a="us-let-send"]'); await sheetShut(fr);
  sp = await spc(p);
  ok(sp.letters.length === 1 && sp.letters[0].from === 'me' && sp.letters[0].title === '那天下課' && !sp.letters[0].replied, '信寄出了', sp.letters);
  ok(/信在路上/.test(await viewText(fr)) && /通常要幾個小時/.test(await viewText(fr)), '畫面：信在路上，TA 過幾個小時才回', await txt(fr, '.us-wait'));
  await check(p); await sleep(1800);
  sp = await spc(p);
  ok(sp.letters.length === 1 && !LLM.calls.some((c) => /信箱裡寫了/.test(c.all)), '馬上再打開空間：TA 還沒回，也沒有去問模型', sp.letters.length);
  await skip(p, 2 * HOUR); await check(p); await sleep(1500);
  ok((await spc(p)).letters.length === 1, '兩個小時後：還沒回');
  await skip(p, 7 * HOUR);   // 寄出 9 小時後（還是同一天：時鐘一開始對在早上八點）
  await check(p);
  sp = await until(async () => { const s = await spc(p); return s.letters.some((l) => l.from === 'ta') ? s : null; }, 15000);
  const reply = sp && sp.letters.find((l) => l.from === 'ta');
  ok(reply && reply.title === '讀完了' && /你的信我讀了兩遍/.test(reply.text) && reply.read === false && sp.unread === 1, '九個小時後再打開空間：TA 的回信到了，還沒讀', sp && sp.letters.map((l) => [l.from, l.title, l.read]));
  ok(sp && sp.letters.find((l) => l.from === 'me').replied === true && reply.replyTo === sp.letters.find((l) => l.from === 'me').id, '我那封信標成回過了');
  const lc = LLM.calls.find((c) => /信箱裡寫了/.test(c.all));
  ok(lc && /看到我在門口等的時候愣了一下/.test(lc.all) && /「小雪」/.test(lc.sys), '模型讀到的是我寫的那封信，用的是角色的人設');
  await refresh(p); await goHub(fr);
  ok(/1 封新的/.test(await txt(fr, '.us-tile[data-t="letters"]')) && !!(await fr.$('.us-tile[data-t="letters"] .us-dot')), '首頁的信箱：1 封新的，有紅點', await txt(fr, '.us-tile[data-t="letters"]'));
  await goSub(fr, 'letters');
  await tidy(fr, '信箱');
  await shots(p, fr, 'letters');
  await fr.click('.us-let.ta'); await sheetOpen(fr);
  ok(/你的信我讀了兩遍/.test(await txt(fr, '.us-paper')) && /— 小雪/.test(await txt(fr, '.us-paper')), '點開讀信：內容、署名', await txt(fr, '.us-paper'));
  await tidy(fr, '讀信');
  await shot(p, 'letter-read');
  await fr.evaluate(() => document.documentElement.classList.add('wk-night')); await sleep(250); await shot(p, 'letter-read-night'); await fr.evaluate(() => document.documentElement.classList.remove('wk-night'));
  sp = await until(async () => { const s = await spc(p); return s.unread === 0 ? s : null; }, 5000);
  ok(!!sp, '讀過之後紅點消失（後端記下已讀）');
  await fr.click('#cpsheet [data-a="us-let-new"]'); await sleep(500);
  ok(/寫信給 小雪/.test(await txt(fr, '#cpsheet h2')), '讀信的地方可以直接回信', await txt(fr, '#cpsheet h2'));
  await fr.fill('#us-l-text', '好，那下次換你等我。');
  await fr.click('[data-a="us-let-send"]'); await sheetShut(fr);
  sp = await spc(p);
  const second = sp.letters.find((l) => l.from === 'me' && !l.replied);
  ok(sp.letters.length === 3 && second, '又寄了一封', sp.letters.length);
  const dl = await api(p, '/api/couple/' + cid + '/letters/' + second.id, { method: 'DELETE' });
  ok(dl.status === 200 && (await spc(p)).letters.length === 2, '信可以刪');

  // ================= 隔天：以前的題目、補答 =================
  console.log('\n隔天');
  const T1 = (await spc(p)).dates.today;
  await skip(p, DAY); await check(p);
  sp = await until(async () => { const s = await spc(p); return s.qa.today.taDone && s.dates.today !== T1 ? s : null; }, 15000);
  ok(sp && sp.qa.today.q !== Q0 && sp.qa.today.me === null && sp.qa.today.ta === null, '隔天換一題，TA 又寫好了（我還沒答，一樣看不到）', sp && sp.qa.today);
  const arch0 = sp.qa.archive.find((x) => x.day === T0);
  ok(arch0 && arch0.q === Q0 && arch0.me && arch0.ta, '昨天那題收進「以前的題目」，兩個人的回答都在', sp.qa.archive.map((x) => [x.day, !!x.me, !!x.ta]));
  await skip(p, DAY); await check(p);
  sp = await until(async () => { const s = await spc(p); return s.qa.archive.some((x) => !x.me && x.taDone) && s.qa.today.taDone ? s : null; }, 15000);
  const late = sp && sp.qa.archive.find((x) => !x.me && x.taDone);
  ok(late && late.ta === null, '有一天我沒回答：那天 TA 的回答還是藏著', late);
  await refresh(p); await goSub(fr, 'qa');
  await fr.click('.us-arh[data-d="' + late.day + '"]'); await sleep(350);
  ok(/已經寫好了。你回答之後就看得到/.test(await txt(fr, '.us-arch li.open')) && /補上我的回答/.test(await txt(fr, '.us-arch li.open')), '展開那一天：TA 寫好了、可以補上我的回答', await txt(fr, '.us-arch li.open'));
  await tidy(fr, '以前的題目');
  await shots(p, fr, 'qa-archive');
  await fr.click('.us-arch li.open [data-a="us-qa-write"]'); await sheetOpen(fr);
  await fr.fill('#us-q-text', '補上：那天其實想了很久。');
  await fr.click('[data-a="us-qa-save"]'); await sheetShut(fr);
  sp = await spc(p);
  const fixed = sp.qa.archive.find((x) => x.day === late.day);
  ok(fixed && fixed.me && fixed.ta && fixed.ta.text === DAILY.answer, '補答之後：那天 TA 的回答看得到了', fixed);
  const noQ = await api(p, '/api/couple/' + cid + '/qa', { body: { text: '亂補', day: plus(T0, -50) } });
  ok(noQ.status === 400, '沒有題目的日子不能補答', noQ.body);
  ok(Object.keys(sp.mood.days).length === 3 && sp.mood.days[sp.dates.today].ta, '月曆上三天都有 TA 的記號（每天各寫一次）', Object.keys(sp.mood.days));
  ok(sp.vouchers.filter((v) => v.from === 'ta').length === 1, '這幾天 TA 沒有每天都送券（隔三天以上才會再送）', sp.vouchers.length);
  await refresh(p); await goSub(fr, 'mood');
  await shots(p, fr, 'mood-3days');

  // ================= 模型壞掉的那天 =================
  console.log('\n模型沒回好的時候');
  LLM.down = true;
  await skip(p, DAY);
  const nBefore = LLM.calls.length;
  await check(p); await sleep(4000); await check(p); await sleep(4000); await check(p); await sleep(1500);
  sp = await spc(p);
  const TD = sp.dates.today;
  ok(!sp.mood.days[TD] && sp.qa.today.taDone === false && sp.writing === false, '模型壞掉：TA 今天的心情、回答都是空的，不會自己編', { mood: sp.mood.days[TD], qa: sp.qa.today });
  const tries = LLM.calls.slice(nBefore).filter((c) => /在裡面留下這幾樣東西/.test(c.all)).length;
  ok(tries >= 1 && sp.caps.daily === 0, '一天最多問兩次（用完就不再問）', { tries, caps: sp.caps });
  LLM.down = false;
  await check(p); await sleep(1500);
  ok(!(await spc(p)).mood.days[TD], '今天的次數用完了：模型好了也不會再問，等明天');
  await refresh(p); await goHub(fr);
  ok(/今天還沒寫/.test(await txt(fr, '.us-duo')) && /小雪 還沒回答/.test(await txt(fr, '.us-qs')), '首頁老實寫：TA 今天還沒寫、還沒回答', [await txt(fr, '.us-duo'), await txt(fr, '.us-qs')]);
  await shots(p, fr, 'hub-ta-empty');

  // ================= 原本的三個分頁、重新整理、關掉空間 =================
  console.log('\n原本的分頁、重新整理、關掉空間');
  for (const [t, sel] of [['mem', '[data-a="mem-new"]'], ['deco', '#cpboard'], ['av', '.cp-slots']]) {
    await fr.click('.cp-tabs [data-t="' + t + '"]'); await sleep(500);
    ok(!!(await fr.$(sel)), '分頁「' + { mem: '回憶', deco: '布置', av: '情頭' }[t] + '」照常打開');
  }
  await tidy(fr, '情頭分頁（四個分頁的列）');
  await fr.click('.cp-tabs [data-t="us"]'); await fr.waitForSelector('.us-hub');
  const keep = await spc(p);
  await p.evaluate(() => window.__yuwenLocal.flush && window.__yuwenLocal.flush()); await sleep(800);
  await boot(p); await reclock(p);
  await p.addStyleTag({ content: '#wos-island, #wos-isl-scrim { display: none !important; }' });
  const st2 = await state(p), sp2 = st2.spaces[0];
  ok(sp2 && sp2.dates.start === keep.dates.start && sp2.dates.custom.length === 1 && sp2.vows.length === 3 && sp2.vouchers.length === 2 && sp2.letters.length === 2 && Object.keys(sp2.mood.days).length === 3 && sp2.qa.archive.length + (sp2.qa.today.me || sp2.qa.today.taDone ? 1 : 0) >= 3,
    '重新整理整個 App 之後：日子、紀念日、約定、兌換券、信、心情、每日一問都還在', sp2 && { start: sp2.dates.start, custom: sp2.dates.custom.length, vows: sp2.vows.length, vouchers: sp2.vouchers.length, letters: sp2.letters.length, moods: Object.keys(sp2.mood.days).length, qa: sp2.qa.archive.length });
  const fr2 = await page(p, 'Couple.html');
  await fr2.waitForSelector('.us-hub', { timeout: 15000 });
  ok(/吵架|約定/.test(await txt(fr2, '.us-tile[data-t="vows"]')) && /3 條/.test(await txt(fr2, '.us-tile[data-t="vows"]')), '重新整理後頁面照常打開', await txt(fr2, '.us-tiles'));
  const closed = await api(p, '/api/couple/' + cid + '/close', { body: { confirm: true, keepMemories: false } });
  const exp = (await api(p, '/api/export')).body;
  const leftRows = ['couple_moods', 'couple_answers', 'couple_vouchers', 'couple_letters'].map((t) => (exp[t] || []).filter((r) => r.character_id === cid).length);
  ok(closed.status === 200 && (await state(p)).spaces.length === 0 && leftRows.join() === '0,0,0,0', '離開空間並選「一起刪掉」：不會出錯，心情、回答、兌換券、信也刪乾淨', { status: closed.status, leftRows });
  ok(['couple_moods', 'couple_answers', 'couple_vouchers', 'couple_letters'].every((t) => Array.isArray(exp[t])), '備份匯出裡有這四張新表');
  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

/* ---------- 寬螢幕（平板、電腦）：同一份資料，版面不能跑掉 ---------- */
async function runWide() {
  console.log('\n寬螢幕');
  const { ctx, p, errs } = await open(1280, 800);
  await p.addStyleTag({ content: '#wos-island, #wos-isl-scrim { display: none !important; }' });
  const cid = await couple(p);
  await until(async () => { const s = await spc(p); return s.vouchers.length ? s : null; });
  await api(p, '/api/couple/' + cid + '/vows', { body: { text: '吵架不可以過夜' } });
  await api(p, '/api/couple/' + cid + '/mood', { method: 'PUT', body: { mood: 'smile', line: '今天很順' } });
  await api(p, '/api/couple/' + cid + '/letters', { body: { title: '給你', text: '寬螢幕上也要好好的。' } });
  const fr = await page(p, 'Couple.html');
  await fr.waitForSelector('.us-hub', { timeout: 15000 }); await sleep(600);
  await tidy(fr, '寬螢幕首頁');
  await shot(p, 'wide-hub');
  for (const t of ['dates', 'mood', 'qa', 'vows', 'vouchers', 'letters']) { await goSub(fr, t); await tidy(fr, '寬螢幕 ' + t); if (t === 'mood' || t === 'vouchers') await shot(p, 'wide-' + t); }
  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

/* ---------- 沒有接上 AI 服務（示範回覆）的時候：TA 的部分全部留白，不用模板假裝 ---------- */
async function runNoAI() {
  console.log('\n沒有接上 AI 服務的時候');
  const { ctx, p, errs } = await open(390, 844);
  await p.addStyleTag({ content: '#wos-island, #wos-isl-scrim { display: none !important; }' });
  const n0 = LLM.calls.length;
  await morning(p);
  const made = await api(p, '/api/characters', { body: { name: '小雪', data: { age: '24', relation: '女友', growth: { enabled: false }, persona: '冷淡但很照顧人的大學學姊，說話簡短。' } } });
  const cid = made.body.character.id;
  await skip(p, 4 * DAY);
  const inv = await invited(p);
  const acc = inv && await api(p, '/api/couple/invites/' + inv.id + '/accept', { body: { adultConfirm: true } });
  ok(acc && acc.status === 200, '（準備）沒有模型也能照原本的方式收到邀請、打開空間', acc && acc.body);
  const fr = await page(p, 'Couple.html');
  await fr.waitForSelector('.us-hub', { timeout: 15000 });
  await sleep(2500);
  let sp = await spc(p);
  const T0 = sp.dates.today;
  ok(sp.model === false && !sp.mood.days[T0] && sp.qa.today.taDone === false && sp.vouchers.length === 0, 'TA 沒有心情、沒有回答、沒有送券（沒有模型就不寫）', { model: sp.model, mood: sp.mood.days, qa: sp.qa.today, v: sp.vouchers.length });
  ok(/今天還沒寫/.test(await txt(fr, '.us-duo')) && sp.writing === false, '首頁：小雪 今天還沒寫（不會寫「正在寫」）', await txt(fr, '.us-duo'));
  await api(p, '/api/couple/' + cid + '/mood', { method: 'PUT', body: { mood: 'coffee', line: '普通的一天' } });
  await api(p, '/api/couple/' + cid + '/qa', { body: { text: '我先回答。' } });
  await sleep(1500);
  sp = await spc(p);
  ok(sp.qa.today.me && sp.qa.today.ta === null && sp.qa.today.taDone === false && sp.mood.days[T0].me && !sp.mood.days[T0].ta, '我照樣可以寫心情、回答；TA 那邊還是空的', sp.qa.today);
  await refresh(p);
  await goSub(fr, 'mood');
  ok(/今天還沒寫/.test(await txt(fr, '.us-dayc')) && /現在沒有接上 AI 服務/.test(await txt(fr, '.us-dayc')) && /不會替 TA 編/.test(await txt(fr, '.us-dayc')), '心情頁：TA 今天還沒寫，並說明是因為沒有接上 AI 服務', await txt(fr, '.us-dayc'));
  await tidy(fr, '心情（沒有 AI）');
  await shots(p, fr, 'noai-mood');
  await goSub(fr, 'qa');
  ok(/還沒回答/.test(await txt(fr, '.us-ans.ta')) && /現在沒有接上 AI 服務/.test(await txt(fr, '.us-qat')), '每日一問：TA 還沒回答，並說明原因', await txt(fr, '.us-qat'));
  await shots(p, fr, 'noai-qa');
  await goSub(fr, 'vouchers');
  ok(/還沒有收到兌換券/.test(await viewText(fr)) && /沒辦法自己寫券送你/.test(await viewText(fr)), '兌換券：沒有收到，並說明原因', await txt(fr, '.cp-empty'));
  await shot(p, 'noai-vouchers');
  await api(p, '/api/couple/' + cid + '/letters', { body: { title: '', text: '這封信寫給還不能回信的你。' } });
  await skip(p, 10 * HOUR); await check(p); await sleep(2000);
  sp = await spc(p);
  ok(sp.letters.length === 1 && !sp.letters[0].replied, '信寄得出去；過了十個小時也沒有假的回信', sp.letters);
  await refresh(p);
  await goSub(fr, 'letters');
  ok(/信收著了/.test(await txt(fr, '.us-wait')) && /還沒辦法回信/.test(await txt(fr, '.us-wait')), '信箱：信收著了，TA 還沒辦法回信', await txt(fr, '.us-wait'));
  await tidy(fr, '信箱（沒有 AI）');
  await shots(p, fr, 'noai-letters');
  ok(LLM.calls.length === n0, '整段都沒有呼叫模型', LLM.calls.length - n0);
  const closed = await api(p, '/api/couple/' + cid + '/close', { body: { confirm: true, keepMemories: true } });
  ok(closed.status === 200 && (await state(p)).spaces.length === 0, '離開空間（保留回憶）不會出錯', closed.body);
  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch();
try { await run(); await runNoAI(); await runWide(); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
