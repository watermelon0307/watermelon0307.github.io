#!/usr/bin/env node
/* 串門（角色去找朋友聊天）和悄悄話 · 在真的瀏覽器裡走一遍（Playwright／Chromium，390×844）
   用法：node tools/visit-test/visit.e2e.mjs（VISIT_SHOTS=資料夾 可以指定截圖位置）
   第一段：沒有接 AI 的示範模式——設定朋友、按「現在讓 TA 去串門」、兩邊聊天室都有整段、叫停、重新整理後還在
   第二段：接上只在測試瀏覽器裡的假模型（不連外）——悄悄話送出去的請求長怎樣、留住、編輯；串門的每一句、[[完]]、重複、上限、出錯 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.VISIT_SHOTS ? resolve(process.env.VISIT_SHOTS) : mkdtempSync(join(tmpdir(), 'visit-'));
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

/* ---------- 假的模型（第二段才用；第一段是沒有接 AI 的示範模式） ---------- */
const MOCK_HOST = 'llm.visit.invalid';
const LLM = { calls: [], visit: [], mode: 'chat' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const str = (c) => typeof c === 'string' ? c : JSON.stringify(c);
function sse(model, text) {
  return 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
    'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
}
async function mockModel(ctx) {
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'visit-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('\n');
    const json = !!body.response_format || /JSON/.test(sys.slice(0, 400));
    const raw = req.postData() || '';
    const who = /「小雪」/.test(sys) ? '小雪' : /「阿哲」/.test(sys) ? '阿哲' : '';
    const isVisit = !json && !!body.stream && msgs.some((m) => m.role === 'user' && /串門聊天/.test(str(m.content)) && /導演提示/.test(str(m.content)));
    let text = json ? '{}' : '嗯，我在。', status = 200;
    if (isVisit) {
      LLM.visit.push({ who, at: Date.now(), msgs, tools: (body.tools || []).length });
      const n = LLM.visit.length, mode = LLM.mode;
      await new Promise((r) => setTimeout(r, mode === 'slow' ? 1500 : 150));
      if (mode === 'err') status = 500;
      else if (mode === 'loop') text = '哈哈對啊，真的是這樣沒錯';
      else if (mode === 'done') text = n % 3 === 0 ? '好啦我先去忙了，下次再聊\n[[完]]' : (who + '說的第 ' + n + ' 句：最近在追一部劇，你呢');
      else text = who + '：' + ['今天天氣不錯', '晚餐想吃咖哩', '最近在讀推理小說', '週末打算去爬山', '貓咪又把杯子打翻', '公司樓下開了新的麵包店', '我在學吉他', '昨天夢到考試', '想換一支手機', '下雨天最適合睡覺', '剛剛看到彩虹', '明天要早起開會'][(n - 1) % 12];
    } else if (!json && body.stream && who) {
      LLM.calls.push({ who, at: Date.now(), msgs, raw });
      text = '收到，' + who + '在這';
    }
    if (status !== 200) return route.fulfill({ status, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ error: { message: '測試用：伺服器忙線' } }) });
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse(body.model, text) });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}

/* ---------- 開 App ---------- */
let BR, BASE;
async function open(w, h, withModel) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  if (withModel) await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  // 範本還沒填值前，SVG 屬性裡的 {{…}} 會被瀏覽器抱怨一次（本來就有，跟這次無關）；其他的錯誤都算
  // 朋友圈頁（Moments.dc.html）本來就有的問題：新角色剛發的動態還沒進名單時 sheetVals 讀不到 .who（跟這次無關，另外回報）
  const KNOWN = /reading 'who'\)\s+at Component\.sheetVals/;
  // 假模型故意回的 404（沒有 embeddings）／500（測出錯）、範本還沒填值時的 {{…}} 網址、外面的網站（天氣）連不上，也一樣不算
  p.on('console', (m) => { const u = (m.location() || {}).url || ''; if (m.type() === 'error' && !/^Error: <\w+> attribute [\w-]+: .*\{\{/.test(m.text()) && !/%7B%7B|llm\.visit\.invalid/.test(u) && !(/^Failed to load resource/.test(m.text()) && u.indexOf(BASE) !== 0) && !KNOWN.test(m.text()) && !/^Access to fetch at 'https:\/\/(?!127\.0\.0\.1)[^']*' from origin .* blocked by CORS/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 1200) + ' @ ' + ((m.location() || {}).url || '')); });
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
const thread = (mf) => mf.evaluate(() => { const i = WOS.instance(); return (i.state.threads[i.state.who] || []).map((m) => ({ id: m.id, sid: m.sid, from: m.from, xk: m.xk || '', text: m.text || (m.voice && m.voice.tx) || '', visit: m.visit || null, wh: m.wh || null })); });
async function waitThread(mf, fn, label, ms) { for (let i = 0; i < (ms || 100); i++) { const t = await thread(mf); if (fn(t)) return t; await sleep(250); } ok(false, label + '（等太久）'); const t9 = await thread(mf); console.log('  最後幾則：', JSON.stringify(t9.slice(-6).map((m) => ({ from: m.from, xk: m.xk, text: m.text.slice(0, 40), v: m.visit && Object.keys(m.visit) }))).slice(0, 900)); return t9; }
async function sendText(mf, t) {
  for (let k = 0; k < 3; k++) {
    await mf.fill('#draft', t); await mf.press('#draft', 'Enter');
    for (let i = 0; i < 12; i++) { if ((await thread(mf)).some((m) => m.from === 'me' && m.text === t)) return; await sleep(100); }
  }
  ok(false, '送不出去：' + t);
}
async function openChatOf(mf, name) {
  await mf.waitForFunction(() => window.WOS && WOS.instance && WOS.instance() && WOS.instance().__live, null, { timeout: 30000 });   // 重新整理之後，聊天頁還沒接好就先等
  const k = await mf.evaluate((n) => { const i = WOS.instance(), L = i.__live; const k = Object.keys(L.charOf || {}).find((x) => L.charOf[x] && L.charOf[x].name === n); if (k) i.openChat(k); return k || null; }, name);
  await sleep(1500);
  return k;
}
const watchFlash = (mf) => mf.evaluate(() => { const i = WOS.instance(); if (i.__fw) return; i.__fw = 1; window.__fl = []; const of = i.flash; if (typeof of === 'function') i.flash = function (t) { window.__fl.push(String(t)); return of.apply(this, arguments); }; const ot = WOS.toast; if (typeof ot === 'function') WOS.toast = function (t) { window.__fl.push(String(t)); return ot.apply(this, arguments); }; });
const flashes = (mf) => mf.evaluate(() => window.__fl || []);
const convs = (p) => api(p, '/api/conversations').then((r) => r.body || []);
async function convMsgs(p, cid) { const r = await api(p, '/api/conversations/' + encodeURIComponent(cid) + '/messages?limit=200'); const b = r.body; return Array.isArray(b) ? b : (b && (b.messages || b.items)) || []; }
async function visitConvs(p) { const out = []; for (const c of await convs(p)) if (c.type === 'direct') { const ms = await convMsgs(p, c.id); out.push({ id: c.id, ms }); } return out; }
const visitDom = (mf) => mf.evaluate(() => {
  const heads = [...document.querySelectorAll('.xv-head')].map((e) => ({ t: e.innerText.replace(/\s+/g, ' '), avs: e.querySelectorAll('.xv-av').length, stop: !!e.querySelector('[data-xv="stop"]') }));
  const lines = [...document.querySelectorAll('.xv-line')].map((e) => e.innerText.replace(/\s+/g, ' '));
  const ends = [...document.querySelectorAll('div.xv-end:not(.xv-row)')].map((e) => e.innerText.replace(/\s+/g, ' '));
  const pill = document.querySelector('.xv-pill.on'); return { heads, lines, ends, pill: pill ? pill.innerText.replace(/\s+/g, ' ') : '' };
});
const pickCall = (t0, said) => LLM.calls.filter((c) => c.at >= t0 && c.who === '小雪' && c.msgs.some((m) => m.role === 'user' && str(m.content).indexOf(said) >= 0 && !/導演提示/.test(str(m.content))))[0];
const nowRun = (p) => api(p, '/api/visits/now').then((r) => r.body);
async function waitIdle(p, ms) { for (let i = 0; i < (ms || 120); i++) { const r = await nowRun(p); if (!r || !r.running) return true; await sleep(250); } return false; }

/* ================= 第一段：示範模式（沒有接 AI） ================= */
async function partMock() {
  console.log('\n第一段：示範模式（沒有接 AI）');
  const { ctx, p, errs } = await open(390, 844, false);
  await quickCreate(p, '阿哲', '愛吃宵夜的工程師，講話很直。', '欸你吃飯了沒');
  const fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天下班好晚，你呢？');
  await fr.click('.cr-done [data-act="cset"]'); await fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
  const row = await fr.evaluate(() => { const b = document.querySelector('[data-act="cs-visit"]'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; });
  ok(/可以去找的朋友/.test(row) && /還沒勾/.test(row), '角色設定裡有「可以去找的朋友」，預設一個都沒勾', row);
  await fr.click('[data-act="cs-visit"]'); await fr.waitForSelector('.ce-visit', { timeout: 10000 }); await sleep(400);
  let v = await fr.evaluate(() => ({ names: [...document.querySelectorAll('.ce-vf .tx b')].map((e) => e.textContent), checked: [...document.querySelectorAll('[data-cv="on"]')].filter((e) => e.checked).length, cost: (document.querySelector('.ce-cost') || {}).innerText || '', go: (document.querySelector('[data-act="cv-go"]') || {}).disabled, freq: (document.querySelector('[data-cv="freq"]:checked') || {}).value }));
  ok(v.names.length === 1 && v.names[0] === '阿哲', '朋友清單列出另一位角色（不列自己）', v.names);
  ok(v.checked === 0, '預設都沒勾', v.checked);
  ok(/AI 額度/.test(v.cost) && /每一句都是一次真的 AI 回覆/.test(v.cost), '有寫「每一句都是一次真的 AI 回覆，會用掉你的額度」', v.cost);
  ok(v.go === true, '沒勾朋友時「現在讓 TA 去串門」按不下去', v.go);
  ok(v.freq === 'low', '多常自己去：預設「偶爾」', v.freq);
  const no = await api(p, '/api/characters/' + (await api(p, '/api/characters')).body.find((c) => c.name === '小雪').id + '/visit-now', { body: {} });
  ok(no.status >= 400 && /還沒有勾/.test((no.body && no.body.error) || ''), '沒勾朋友：後端也不讓 TA 去串門', no);
  await shot(p, 'settings-empty');
  await fr.click('.ce-vck'); await sleep(150);
  await fr.fill('[data-cv="note"]', '大學同學，<b>常</b>一起吃宵夜');
  v = await fr.evaluate(() => ({ on: document.querySelector('[data-cv="on"]').checked, go: document.querySelector('[data-act="cv-go"]').disabled, save: document.querySelector('[data-act="cv-save"]').textContent }));
  ok(v.on && v.go === false && v.save === '儲存', '勾了之後按鈕亮起來、「儲存」可以按', v);
  await shot(p, 'settings-checked');
  await fr.click('[data-act="cv-save"]'); await sleep(700);
  const A = (await api(p, '/api/characters')).body.find((c) => c.name === '小雪'), B = (await api(p, '/api/characters')).body.find((c) => c.name === '阿哲');
  const cfg = (await api(p, '/api/characters/' + A.id + '/visit')).body;
  ok(cfg && cfg.friends.find((f) => f.id === B.id && f.on && f.note === '大學同學，<b>常</b>一起吃宵夜'), '存好了：勾選和備註都記住了', cfg);
  // 按「現在讓 TA 去串門」
  await fr.click('[data-act="cv-go"]');
  await fr.waitForSelector('.ce-visit .ce-ok', { timeout: 15000 });
  const okTxt = await fr.evaluate(() => [...document.querySelectorAll('.ce-visit .ce-ok')].map((e) => e.innerText).join(' '));
  ok(/阿哲/.test(okTxt), '按下去之後寫著 TA 去找阿哲了', okTxt);
  await shot(p, 'settings-started');
  ok(!(await fr.evaluate(() => !!document.querySelector('.ce-vnote b'))), '備註裡的 <b> 是文字，沒有變成 HTML');
  await fr.click('[data-act="cv-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(1500);
  await watchFlash(mf);
  let t = await waitThread(mf, (t) => t.some((m) => m.visit && m.visit.end), '小雪那邊：串門整段出現並結束', 160);
  const vs = t.filter((m) => m.xk === 'visit');
  ok(vs.filter((m) => m.visit.head).length === 1 && vs.filter((m) => m.visit.end).length === 1, '小雪那邊：一個開頭、一個結尾', vs.map((m) => Object.keys(m.visit)));
  const lines = vs.filter((m) => !m.visit.head && !m.visit.end);
  ok(lines.length >= 2 && lines.length <= 8, '示範模式：兩人輪流說了幾句（2–4 輪）', lines.length);
  ok(!t.some((m) => /\[\[|【完】/.test(m.text)), '結束記號 [[完]] 沒有出現在畫面上');
  let d = await visitDom(mf);
  ok(d.heads.length === 1 && d.heads[0].avs === 2 && /小雪 去找了 阿哲 聊天/.test(d.heads[0].t), '開頭的徽章：兩個疊在一起的頭像＋「小雪 去找了 阿哲 聊天」', d.heads);
  ok(d.lines.some((x) => /阿哲/.test(x)) && d.lines.some((x) => /小雪/.test(x)), '每一句標著是誰說的', d.lines.slice(0, 4));
  ok(d.ends.length === 1 && /聊完了/.test(d.ends[0]), '結尾寫「聊完了」', d.ends);
  await mf.evaluate(() => { const L = document.getElementById('msglist'); if (L) L.scrollTop = L.scrollHeight; }); await sleep(300);
  await shot(p, 'visit-in-A');
  // 阿哲那邊也有
  await openChatOf(mf, '阿哲');
  t = await waitThread(mf, (t) => t.some((m) => m.visit && m.visit.end), '阿哲那邊也有整段', 40);
  d = await visitDom(mf);
  ok(d.heads.length === 1 && /小雪 去找了 阿哲 聊天/.test(d.heads[0].t) && d.lines.length === lines.length, '阿哲那邊：同一段串門、同樣的句數', { h: d.heads, n: d.lines.length });
  await mf.evaluate(() => { const L = document.getElementById('msglist'); if (L) L.scrollTop = L.scrollHeight; }); await sleep(300);
  await shot(p, 'visit-in-B');
  // 存在資料庫裡（重新整理、雲端同步都帶得走）
  const all = await visitConvs(p);
  const withV = all.filter((c) => c.ms.some((m) => m.meta && m.meta.visit));
  ok(withV.length === 2, '兩段聊天的訊息裡都存了串門的記號（meta.visit）', withV.length);
  ok(withV.every((c) => c.ms.filter((m) => m.meta && m.meta.visit && m.meta.visit.head).every((m) => m.meta.visit.st === 'done')), '開頭的狀態存成「聊完了」');
  ok((await nowRun(p)) && !(await nowRun(p)).running, '聊完之後沒有卡著鎖', await nowRun(p));

  // ---- 叫停 ----
  await openChatOf(mf, '小雪');
  const go = await api(p, '/api/characters/' + A.id + '/visit-now', { body: {} });
  ok(go.status === 200 && go.body.ok && go.body.with === '阿哲', '再串門一次（後端回 TA 去找誰）', go);
  const busy = await api(p, '/api/characters/' + B.id + '/visit-now', { body: {} });
  ok(busy.status >= 400, '串門中：別人不能同時再開一場（一次只有一場）', busy);
  let pillOk = false; for (let i = 0; i < 30 && !pillOk; i++) { d = await visitDom(mf); pillOk = /正在找/.test(d.pill) && /叫停/.test(d.pill); if (!pillOk) await sleep(150); }
  ok(pillOk, '串門中：輸入框上方有「小雪 正在找 阿哲 串門」＋「叫停」', d.pill);
  ok(d.heads.some((h) => h.stop), '串門中：開頭徽章上也有「叫停」', d.heads);
  await shot(p, 'visit-running');
  { let typed = 0; for (let i = 0; i < 15; i++) { if (await mf.evaluate(() => { const s = WOS.instance().state; return !!s.typing && s.typing === s.who; })) typed++; await sleep(200); }
    ok(typed === 0, '串門中：你的聊天室不會亮「輸入中」，也不會出現「停止回覆」（那是 TA 跟朋友在聊，不是在回你）', typed); }
  const n0 = (await thread(mf)).filter((m) => m.visit && m.visit.id === go.body.id && !m.visit.head && !m.visit.end).length;
  await mf.click('.xv-pill .xv-pgo');
  await waitIdle(p, 60);
  t = await waitThread(mf, (t) => t.filter((m) => m.visit && m.visit.end).length >= 2, '叫停之後有結尾', 60);
  const last = t.filter((m) => m.visit && m.visit.end).slice(-1)[0];
  ok(last && /你叫停了這次串門/.test(last.text), '結尾寫「你叫停了這次串門」', last && last.text);
  const run2 = t.filter((m) => m.visit && m.visit.id === go.body.id && !m.visit.head && !m.visit.end).length;
  ok(run2 - n0 <= 2 && run2 < 8, '叫停後沒有繼續說下去：按下去時 ' + n0 + ' 句，最後 ' + run2 + ' 句（正在說的那一輪可以說完）', [n0, run2]);
  ok((await flashes(mf)).some((x) => /叫停了/.test(x)), '按下去有提示「叫停了」', await flashes(mf));
  d = await visitDom(mf);
  ok(!d.pill && !d.heads.some((h) => h.stop), '停了之後「叫停」按鈕都收起來', d);
  ok(!(await nowRun(p)).running, '叫停之後鎖放開了', await nowRun(p));
  await sleep(1500);
  ok(!(await mf.evaluate(() => { const s = WOS.instance().state; const b = document.querySelector('.xp-stopgen'); return (s.typing && s.typing === s.who) || (b && !b.hidden); })), '停了之後沒有殘留的「輸入中」或「停止回覆」');
  await mf.evaluate(() => { const L = document.getElementById('msglist'); if (L) L.scrollTop = L.scrollHeight; }); await sleep(300);
  await shot(p, 'visit-stopped');
  // 叫停：從阿哲那邊按也行
  const go3 = await api(p, '/api/characters/' + A.id + '/visit-now', { body: {} });
  await openChatOf(mf, '阿哲');
  pillOk = false; for (let i = 0; i < 30 && !pillOk; i++) { d = await visitDom(mf); pillOk = /叫停/.test(d.pill); if (!pillOk) await sleep(150); }
  ok(go3.body && go3.body.ok && pillOk, '在阿哲那邊也看得到「叫停」', d.pill);
  if (pillOk) await mf.click('.xv-pill .xv-pgo');
  ok(await waitIdle(p, 60), '從阿哲那邊叫停也會停');

  // ---- 重新整理之後還在 ----
  await p.goto(BASE + '/index.html?from=intro');
  try { await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 }); }
  catch (e) { await shot(p, 'reload-stuck'); throw e; }
  await sleep(1500);
  const mf2 = await page(p, 'Main.dc.html'); await sleep(1200);
  await openChatOf(mf2, '小雪');
  t = await waitThread(mf2, (t) => t.filter((m) => m.visit && m.visit.head).length >= 3, '重新整理後串門紀錄還在', 40);
  d = await visitDom(mf2);
  ok(d.heads.length >= 3 && d.ends.length >= 3, '重新整理後三段串門的開頭和結尾都在', { h: d.heads.length, e: d.ends.length });
  ok(!errs.length, '第一段：沒有錯誤訊息', errs);
  await ctx.close();
}

/* ================= 第二段：接上（假的）AI：悄悄話送出去的內容、TA 記得串門、出錯也會收尾 ================= */
async function partModel() {
  console.log('\n第二段：接上測試用的假模型');
  const { ctx, p, errs } = await open(390, 844, true);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'visit-dummy', model: 'visit-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  await quickCreate(p, '阿哲', '愛吃宵夜的工程師，講話很直。', '欸你吃飯了沒');
  const fr = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天下班好晚，你呢？');
  const A = (await api(p, '/api/characters')).body.find((c) => c.name === '小雪'), B = (await api(p, '/api/characters')).body.find((c) => c.name === '阿哲');
  await fr.click('.cr-done [data-act="cset"]'); await fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
  await fr.click('[data-act="cs-chat"]');
  const mf = await waitFrame(p, 'Main.dc.html'); await sleep(2000);
  await watchFlash(mf);
  await waitThread(mf, (t) => t.some((m) => m.from === 'npc' && /下班/.test(m.text) && m.sid), '開場白出現');

  // ---- 悄悄話 ----
  const tool = mf.locator('.cr-tool', { hasText: '悄悄話' });
  for (let i = 0; i < 4 && !(await tool.count()); i++) { await mf.click('.cr-plus'); await sleep(800); }
  ok(await tool.count() === 1, '＋ 裡有「悄悄話」');
  await shot(p, 'plus-panel');
  await tool.first().click(); await sleep(500);
  ok(!!(await mf.$('.xwh-bar .xwh-in')), '點了之後輸入框上方多一格悄悄話');
  await mf.fill('.xwh-bar .xwh-in', 'XWH甲：其實我今天有點難過，<i>別問</i>太多');
  await shot(p, 'whisper-bar');
  let t0 = Date.now();
  await sendText(mf, '今天過得好嗎');
  let t = await waitThread(mf, (t) => t.some((m) => m.from === 'npc' && /收到/.test(m.text)), 'TA 回了（帶著悄悄話那一則）');
  const R1 = pickCall(t0, '今天過得好嗎');
  const m1 = R1 && R1.msgs, lastM = m1 && m1[m1.length - 1], prevM = m1 && m1[m1.length - 2];
  ok(lastM && lastM.role === 'user' && /只有你看得到的悄悄話：XWH甲：其實我今天有點難過/.test(str(lastM.content)), '送出去的請求：悄悄話是最後面另外一段「（只有你看得到的悄悄話：…）」', lastM);
  ok(prevM && /今天過得好嗎/.test(str(prevM.content)) && !/XWH甲/.test(str(prevM.content)), '你說的那句本身沒被改（悄悄話不塞進原本的訊息）', prevM);
  ok(R1 && (R1.raw.match(/XWH甲/g) || []).length === 1, '悄悄話在請求裡只出現一次', R1 && (R1.raw.match(/XWH甲/g) || []).length);
  ok(!(await mf.$('.xwh-bar.on')), '送出後悄悄話那一格收起來');
  const mine = t.filter((m) => m.from === 'me' && m.text === '今天過得好嗎')[0];
  ok(mine && mine.wh && /XWH甲/.test(mine.wh.t) && !mine.wh.keep, '你那則訊息帶著悄悄話（預設不留）', mine && mine.wh);
  let s = await mf.evaluate(() => { const e = [...document.querySelectorAll('.xwh')].slice(-1)[0]; return e ? { t: e.innerText.replace(/\s+/g, ' '), ex: (e.querySelector('[data-xwh="fold"]') || {}).getAttribute('aria-expanded'), html: e.innerHTML.indexOf('<i>') } : null; });
  ok(s && s.ex === 'false' && /悄悄話/.test(s.t) && !/XWH甲/.test(s.t), '你的泡泡下面有一條折起來的「悄悄話」，平常看不到內容', s);
  await shot(p, 'whisper-folded');
  await mf.locator('.xwh [data-xwh="fold"]').last().click(); await sleep(300);
  s = await mf.evaluate(() => { const e = [...document.querySelectorAll('.xwh')].slice(-1)[0]; return e ? { t: e.innerText.replace(/\s+/g, ' '), ex: e.querySelector('[data-xwh="fold"]').getAttribute('aria-expanded'), tag: !!e.querySelector('i') } : null; });
  ok(s && s.ex === 'true' && /XWH甲/.test(s.t), '點一下打開看得到內容', s);
  ok(s && !s.tag && /<i>別問<\/i>/.test(s.t), '悄悄話裡的 <i> 是文字，沒有變成 HTML', s);
  await shot(p, 'whisper-open');
  // 下一輪：不帶悄悄話，前面的內容一個字都不變
  t0 = Date.now();
  await sendText(mf, '那晚點再聊');
  await waitThread(mf, (t) => t.filter((m) => m.from === 'npc' && /收到/.test(m.text)).length >= 2, 'TA 回了第二次');
  const R2 = pickCall(t0, '那晚點再聊');
  ok(R2 && !/XWH甲/.test(R2.raw), '下一輪送出去的請求裡沒有悄悄話（只影響那一次回覆）');
  const body1 = m1.filter((m) => m.role !== 'system').slice(0, -1).map((m) => JSON.stringify(m)), body2 = R2 && R2.msgs.filter((m) => m.role !== 'system').map((m) => JSON.stringify(m));
  ok(body2 && body1.every((x, i) => x === body2[i]), '上一輪除了最後的悄悄話以外，送出去的對話一個字都沒變（快取可以重用）', body2 && body1.findIndex((x, i) => x !== body2[i]));
  const sys1 = m1.filter((m) => m.role === 'system').map((m) => str(m.content)).join(''), sys2 = R2.msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('');
  ok(!/XWH甲/.test(sys1), '悄悄話沒有放進系統提示裡', sys1.indexOf('XWH甲'));
  if (sys1 !== sys2) console.log('    （附註：兩輪的系統提示本來就不同，長度 ' + sys1.length + ' → ' + sys2.length + '）');
  // 留住
  await mf.locator('.xwh [data-xwh="keep"]').last().click(); await sleep(900);
  let keep = await mf.evaluate(() => { const b = [...document.querySelectorAll('.xwh [data-xwh="keep"]')].slice(-1)[0]; return b ? b.getAttribute('aria-pressed') : null; });
  ok(keep === 'true', '按眼鏡：變成「留住」', keep);
  ok((await flashes(mf)).some((x) => x === '會參與想起記憶'), '提示「會參與想起記憶」', await flashes(mf));
  await shot(p, 'whisper-kept');
  t0 = Date.now();
  await sendText(mf, '還在嗎');
  await waitThread(mf, (t) => t.filter((m) => m.from === 'npc' && /收到/.test(m.text)).length >= 3, 'TA 回了第三次');
  const R3 = pickCall(t0, '還在嗎');
  const r3u = R3 && R3.msgs.find((m) => m.role === 'user' && /今天過得好嗎/.test(str(m.content)));
  ok(r3u && /悄悄話：XWH甲/.test(str(r3u.content)), '留住之後：之後的對話裡，那則訊息後面帶著悄悄話', r3u);
  ok(R3 && !/只有你看得到的悄悄話：XWH甲/.test(str(R3.msgs[R3.msgs.length - 1].content)), '留住的悄悄話不會再當成最後面的提示');
  await mf.locator('.xwh [data-xwh="keep"]').last().click(); await sleep(900);
  keep = await mf.evaluate(() => { const b = [...document.querySelectorAll('.xwh [data-xwh="keep"]')].slice(-1)[0]; return b ? b.getAttribute('aria-pressed') : null; });
  ok(keep === 'false' && (await flashes(mf)).some((x) => /不留了/.test(x)), '再按一次：不留了', keep);
  // 編輯：多一格可以改悄悄話
  const sid = mine.sid || (await thread(mf)).find((m) => m.from === 'me' && m.text === '今天過得好嗎').sid;
  await mf.evaluate((id) => { const el = [...document.querySelectorAll('[data-xmid]')].find((e) => { const i = WOS.instance(); const m = (i.state.threads[i.state.who] || []).find((x) => String(x.id) === e.getAttribute('data-xmid')); return m && m.text === '今天過得好嗎'; }); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 300 })); }, sid);
  await sleep(500);
  await mf.click('[data-xm="edit"]'); await sleep(500);
  const ed = await mf.evaluate(() => { const w = document.querySelector('[data-in="wh"]'); return w ? { v: w.value, label: w.closest('label').innerText } : null; });
  ok(ed && /XWH甲/.test(ed.v) && /悄悄話/.test(ed.label), '編輯這則訊息時，多一格可以改悄悄話', ed);
  await mf.fill('[data-in="wh"]', 'XWH乙：改成其實我很開心');
  await shot(p, 'whisper-edit');
  await mf.click('[data-xm="save"]'); await sleep(1200);
  t = await thread(mf);
  const after = t.find((m) => m.from === 'me' && m.text === '今天過得好嗎');
  ok(after && after.wh && /XWH乙/.test(after.wh.t), '存了之後悄悄話換成新的', after && after.wh);
  const fl = await mf.evaluate(() => { const e = [...document.querySelectorAll('.xwh')]; return e.map((x) => x.innerText.replace(/\s+/g, ' ')); });
  await mf.locator('.xwh [data-xwh="fold"]').last().click().catch(() => {}); await sleep(300);
  await shot(p, 'whisper-edited');
  ok(!(await thread(mf)).some((m) => m.from === 'me' && /已編輯|（已編輯）/.test(m.text)), '只改悄悄話：訊息本身內容不變', fl);

  // ---- 串門（真的 AI 路徑）：每一句都經過角色平常的回覆流程 ----
  await api(p, '/api/characters/' + A.id + '/visit', { method: 'PUT', body: { freq: 'off', friends: [{ id: B.id, on: true, note: '大學同學' }] } });
  LLM.mode = 'done'; LLM.visit = [];
  let go = await api(p, '/api/characters/' + A.id + '/visit-now', { body: {} });
  ok(go.body && go.body.ok, '接上 AI：小雪去找阿哲', go);
  ok(await waitIdle(p, 120), '聊完了（TA 自己說了 [[完]]）');
  ok(LLM.visit.length === 3, '模型說 [[完]] 就停：一共問了 3 次', LLM.visit.length);
  const v0 = LLM.visit[0], v1 = LLM.visit[1];
  ok(v0 && v0.who === '小雪' && v1 && v1.who === '阿哲', '輪流：先小雪、再阿哲（用各自的人設）', LLM.visit.map((x) => x.who));
  const v1u = v1 && v1.msgs.filter((m) => m.role === 'user').map((m) => str(m.content));
  ok(v1u && v1u.some((x) => /小雪：小雪說的第 1 句/.test(x)), '阿哲那次：小雪剛說的話接在對話最後面（標著「小雪：」）', v1u && v1u.slice(-3));
  ok(v1 && v1.msgs.some((m) => m.role === 'user' && /欸你吃飯了沒|吃飯/.test(str(m.content))) === false && v1.msgs.some((m) => m.role === 'assistant' && /吃飯了沒/.test(str(m.content))), '阿哲那次：也帶著阿哲平常跟你的聊天（開場白）');
  ok(v0 && v0.tools === 0, '串門的回覆不給工具（不是工具呼叫，也不會轉帳、出選項）', v0 && v0.tools);
  t = await waitThread(mf, (t) => t.some((m) => m.visit && m.visit.end && /聊完了/.test(m.text)), '小雪那邊有這段串門', 40);
  ok(!t.some((m) => /\[\[完\]\]/.test(m.text)), '[[完]] 沒有出現在畫面上');
  // 之後小雪記得跟阿哲聊過
  t0 = Date.now();
  await sendText(mf, '你剛剛在幹嘛');
  await waitThread(mf, (t) => t.filter((m) => m.from === 'npc' && /收到/.test(m.text)).length >= 4, 'TA 回了');
  const R4 = pickCall(t0, '你剛剛在幹嘛');
  const r4 = R4 ? R4.msgs.map((m) => m.role + '|' + str(m.content)) : [];
  ok(r4.some((x) => /^user\|/.test(x) && /去找阿哲串門聊天/.test(x)), '之後小雪的對話裡記著「去找阿哲串門聊天」的開頭', r4.filter((x) => /阿哲/.test(x)).slice(0, 3));
  ok(r4.some((x) => /^user\|/.test(x) && /阿哲：阿哲說的第 2 句/.test(x)), '阿哲說的話標著「阿哲：」（不是你說的）', r4.filter((x) => /阿哲/.test(x)));
  ok(r4.some((x) => /^assistant\|/.test(x) && /小雪說的第 1 句/.test(x)), '小雪自己說的話是她自己的回覆');
  ok(!r4.some((x) => /^user\|[^]*小雪說的第 1 句/.test(x) && !/阿哲：/.test(x)), '沒有把小雪的話當成你說的');

  // ---- 重複就停 ----
  LLM.mode = 'loop'; LLM.visit = [];
  go = await api(p, '/api/characters/' + A.id + '/visit-now', { body: {} });
  ok(await waitIdle(p, 120), '一直重複的串門會自己停');
  t = await thread(mf);
  ok(/話開始重複了/.test((t.filter((m) => m.visit && m.visit.end).slice(-1)[0] || {}).text || ''), '結尾寫「話開始重複了，先到這裡」', t.filter((m) => m.visit && m.visit.end).slice(-1)[0]);
  ok(LLM.visit.length <= 4, '重複了就不再問模型', LLM.visit.length);

  // ---- 上限 12 句 ----
  LLM.mode = 'free'; LLM.visit = [];
  go = await api(p, '/api/characters/' + A.id + '/visit-now', { body: {} });
  ok(await waitIdle(p, 240), '一直不說再見的串門，到上限就停');
  ok(LLM.visit.length === 12, '最多 12 句', LLM.visit.length);
  t = await waitThread(mf, (t) => /聊了好一陣子/.test((t.filter((m) => m.visit && m.visit.end).slice(-1)[0] || {}).text || ''), '結尾寫「聊了好一陣子，先到這裡」', 40);

  // ---- AI 出錯：簡短說明、鎖放開 ----
  LLM.mode = 'err'; LLM.visit = [];
  go = await api(p, '/api/characters/' + A.id + '/visit-now', { body: {} });
  ok(await waitIdle(p, 120), 'AI 出錯：串門收尾，沒有卡住');
  t = await waitThread(mf, (t) => /串門中斷了/.test((t.filter((m) => m.visit && m.visit.end).slice(-1)[0] || {}).text || ''), 'AI 出錯：結尾寫「串門中斷了」', 40);
  await mf.evaluate(() => { const L = document.getElementById('msglist'); if (L) L.scrollTop = L.scrollHeight; }); await sleep(300);
  await shot(p, 'visit-error');
  LLM.mode = 'done'; LLM.visit = [];
  go = await api(p, '/api/characters/' + A.id + '/visit-now', { body: {} });
  ok(go.body && go.body.ok, '出錯之後還可以再去串門（鎖有放開）', go);
  await waitIdle(p, 120);

  // ---- 拉黑的朋友不會出現 ----
  const rel = await api(p, '/api/characters/' + B.id + '/block', { body: { on: true } });
  const cfg = (await api(p, '/api/characters/' + A.id + '/visit')).body;
  if (rel.status === 200) ok(!cfg.friends.some((f) => f.id === B.id), '拉黑的角色不會出現在朋友清單', cfg.friends.map((f) => f.name));
  else console.log('    （略過拉黑測試：' + rel.status + '）');
  ok(!errs.length, '第二段：沒有錯誤訊息（故意弄壞的那次除外）', errs);
  await ctx.close();
}

async function main() {
  const chromium = await loadPlaywright();
  const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
  BR = await chromium.launch();
  try { await partMock(); await partModel(); }
  catch (e) { fail++; failed.push('例外：' + e.message); console.log('  ✗ 例外：' + (e.stack || e.message)); }
  finally { await BR.close(); srv.close(); }
  console.log('\n截圖在：' + SHOTS);
  console.log(fail ? '\n有 ' + fail + ' 項沒過（' + pass + ' 項通過）：\n  - ' + failed.join('\n  - ') : '\n全部通過（' + pass + ' 項）');
  process.exit(fail ? 1 : 0);
}
main();
