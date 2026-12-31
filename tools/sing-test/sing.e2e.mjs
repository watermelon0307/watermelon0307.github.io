#!/usr/bin/env node
/* 請 TA 唱歌（自己架的唱歌服務）· 在真的瀏覽器裡走一遍（Playwright／Chromium，390×844）
   用法：node tools/sing-test/sing.e2e.mjs
     SING_PY=有裝 fastapi、uvicorn、python-multipart 的 python（預設 python3；tools/sing-server/requirements.txt）
     SING_SHOTS=截圖資料夾（預設暫存資料夾）
   會在本機開一個 MOCK=1 的唱歌服務（不載入任何模型、不需要顯示卡：唱歌回測試旋律、練聲音跑假進度），然後：
     設定唱歌服務（密碼錯、連不到、正確）→ 角色設定 › 唱歌的聲音 → 上傳樣本、開始練（進度）→ 練好
     → 聊天室 ＋ › 請 TA 唱歌 → 選歌、調音高 → 進度、取消 → TA 傳來「歌」：播放、波形、秒數、「這是 TA 唱的」、收藏
     → 重新整理後還在、還能播 → 聊天室裡「連不到」「密碼不對」的白話說明 → 歌名的 HTML 當純文字 → 密碼沒有進到後端或雲端存檔 */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createReadStream, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import net from 'node:net';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.SING_SHOTS ? resolve(process.env.SING_SHOTS) : mkdtempSync(join(tmpdir(), 'sing-'));
mkdirSync(SHOTS, { recursive: true });
const TMP = mkdtempSync(join(tmpdir(), 'singdata-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TOKEN = 'e2e-only-token-' + Math.random().toString(36).slice(2, 10);   // 只在這次測試用、跑完就丟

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
const freePort = () => new Promise((ok) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

// 測試用的聲音：正弦波 WAV（16k 單聲道）
function wav(sec, hz) {
  const sr = 16000, n = Math.round(sec * sr), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * hz * i / sr) * 9000 * (0.6 + 0.4 * Math.sin(i / sr * 3))), 44 + i * 2);
  return b;
}

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700))); } };

/* ---------- 唱歌服務（MOCK=1） ---------- */
let SVC = null, SVC_URL = '';
async function startService() {
  const port = await freePort(), py = process.env.SING_PY || 'python3';
  SVC_URL = 'http://127.0.0.1:' + port + '/sing';
  SVC = spawn(py, ['-m', 'uvicorn', '--app-dir', join(ROOT, 'tools/sing-server'), 'server:app', '--host', '127.0.0.1', '--port', String(port), '--log-level', 'warning'], {
    env: Object.assign({}, process.env, { MOCK: '1', SING_TOKEN: TOKEN, SING_DATA: join(TMP, 'data'), MOCK_TRAIN_SEC: '5', MOCK_SING_SEC: '4' }), stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = ''; SVC.stdout.on('data', (d) => { log += d; }); SVC.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(SVC_URL + '/health', { headers: { authorization: 'Bearer ' + TOKEN } }); if (r.ok) return; } catch (e) { /* 還沒好 */ }
    if (SVC.exitCode != null) break;
    await sleep(250);
  }
  console.error('唱歌服務（MOCK）開不起來。需要 fastapi、uvicorn、python-multipart：pip install -r tools/sing-server/requirements.txt，或用 SING_PY 指定 python。\n' + log.slice(-1500));
  process.exit(2);
}

/* ---------- 開 App ---------- */
let BR, BASE;
async function open() {
  const ctx = await BR.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  const p = await ctx.newPage(), errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  // 範本還沒填值前的 {{…}}、外面的網站（天氣）連不上、故意測的「連不到」「密碼不對」不算
  p.on('console', (m) => { const u = (m.location() || {}).url || ''; if (m.type() === 'error' && !/^Error: <\w+> attribute [\w-]+: .*\{\{/.test(m.text()) && !/%7B%7B/.test(u) && !(/^Failed to load resource/.test(m.text()) && u.indexOf(BASE) !== 0) && !/^Access to fetch at 'https:\/\/(?!127\.0\.0\.1)[^']*' from origin .* blocked by CORS/.test(m.text()) && !/127\.0\.0\.1:(1|9)\//.test(m.text() + u)) errs.push('CONSOLE ' + m.text().slice(0, 600) + ' @ ' + u); });
  p.on('request', (r) => reqs.push({ url: r.url(), auth: r.headers().authorization || '' }));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await boot(p);
  return { ctx, p, errs, reqs };
}
async function boot(p) {
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
async function page(p, name) { await p.evaluate((n) => WarmthOS.nav(n, {}), name); const fr = await waitFrame(p, name); await sleep(1200); return fr; }
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(500); const f = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: f }); console.log('    📷 ' + f); return f; };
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
const thread = (mf) => mf.evaluate(() => { const i = WOS.instance(); return (i.state.threads[i.state.who] || []).map((m) => ({ id: m.id, sid: m.sid, from: m.from, xk: m.xk || '', text: m.text || '', sng: m.sng || null })); });
async function waitFor(fn, label, ms) { for (let i = 0; i < (ms || 80); i++) { let v = null; try { v = await fn(); } catch (e) { v = null; } if (v) return v; await sleep(250); } ok(false, label + '（等太久）'); return null; }
async function openChatOf(mf, name) {
  // The list deliberately does not load the singing client. Wait for
  // the person, open their thread and only then wait for its tools.
  await mf.waitForFunction(n =>
    Object.values(window.WOS?.instance?.()?.__live?.charOf || {}).some(c => c?.name === n), name);
  const k = await mf.evaluate((n) => { const i = WOS.instance(), L = i.__live; const k = Object.keys(L.charOf || {}).find((x) => L.charOf[x] && L.charOf[x].name === n); if (k) i.openChat(k); return k || null; }, name);
  await mf.waitForFunction(key => {
    const i = WOS.instance();
    return i?.state?.who === key && window.YWSingSvc && i.__ysg;
  }, k);
  return k;
}
const watchFlash = (mf) => mf.evaluate(() => { const i = WOS.instance(); if (i.__fw) return; i.__fw = 1; window.__fl = []; const of = i.flash; if (typeof of === 'function') i.flash = function (t) { window.__fl.push(String(t)); return of.apply(this, arguments); }; });
const flashes = (mf) => mf.evaluate(() => window.__fl || []);
const sheetText = (mf) => mf.evaluate(() => { const s = document.querySelector('.ysg-sing .ysg-card'); return s ? s.innerText.replace(/\s+/g, ' ') : ''; });
async function openSingSheet(mf, p) {
  await mf.evaluate(() => WOS.instance().setState({ sheet: 'more' })); await sleep(500);
  if (p) await shot(p, 'chat-plus-panel');
  const has = await mf.evaluate(() => { const b = [...document.querySelectorAll('button, a')].find((x) => /請 TA 唱歌/.test(x.innerText || '')); if (b) b.click(); return !!b; });
  if (!has) return false;
  await sleep(500);
  const ch = await mf.$('.ysg-choose [data-o="pick"]');
  if (ch) { if (p) { const tx = await mf.evaluate(() => document.querySelector('.ysg-choose .ysg-card').innerText.replace(/\s+/g, ' ')); ok(/唱你選的歌/.test(tx) && /幫你寫一首新歌/.test(tx), '「請 TA 唱歌」先問要唱你選的歌、還是寫一首新歌（原本的功能還在）', tx); await shot(p, 'chat-choose'); } await ch.click(); await sleep(500); }
  return !!(await mf.$('.ysg-sing'));
}

async function main() {
  const chromium = await loadPlaywright();
  await startService();
  const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
  BR = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const songFile = join(TMP, 'my-song.wav'), sampFile = join(TMP, 'voice-sample.wav');
  writeFileSync(songFile, wav(6, 330)); writeFileSync(sampFile, wav(8, 220));
  try {
    const { ctx, p, errs, reqs } = await open();
    console.log('\n一、設定唱歌服務');
    let sf = await page(p, 'Settings.dc.html');
    await sf.click('.sh-cat[data-cat="service"]'); await sleep(600);
    const row = await sf.evaluate(() => { const b = document.querySelector('button.row[data-wos="sing"]'); return b ? { t: b.innerText.replace(/\s+/g, ' '), on: b.offsetParent !== null } : null; });
    ok(row && /唱歌服務/.test(row.t) && row.on, '我的 › 連線與服務 裡有「唱歌服務」', row);
    await shot(p, 'settings-row');
    await sf.click('button.row[data-wos="sing"]');
    let gf = await waitFrame(p, 'Sing.html'); await sleep(900);
    let t = await gf.evaluate(() => document.body.innerText);
    ok(/自己架的唱歌服務/.test(t) && /只存在這台手機/.test(t), '唱歌服務頁：說明是自己架的、密碼只存在這台手機');
    // 密碼不對
    await gf.fill('#fUrl', SVC_URL); await gf.fill('#fTok', 'wrong-password-123');
    await gf.click('[data-act="test"]');
    t = await waitFor(() => gf.evaluate(() => { const r = document.querySelector('.result.bad'); return r ? r.innerText : ''; }), '密碼不對的說明', 60);
    ok(/服務密碼不對/.test(t || '') && /password --show/.test(t || ''), '密碼不對：白話說明，告訴你怎麼看密碼', t);
    await shot(p, 'svc-wrong-password');
    // 連不到
    await gf.fill('#fUrl', 'http://127.0.0.1:9/sing'); await gf.fill('#fTok', TOKEN);
    await gf.click('[data-act="test"]');
    t = await waitFor(() => gf.evaluate(() => { const r = document.querySelector('.result.bad'); return r && /連不到/.test(r.innerText) ? r.innerText : ''; }), '連不到的說明', 80);
    ok(/連不到唱歌服務/.test(t || '') && /Tailscale/.test(t || ''), '連不到：白話說明要檢查什麼', t);
    await shot(p, 'svc-unreachable');
    // http 被擋（假裝是 https 網頁時的檢查）
    const mixed = await gf.evaluate(() => { try { Object.defineProperty(window, '__lp', { value: 1 }); } catch (e) { /* 略過 */ } return window.YWSingSvc.urlProblem('ftp://x'); });
    ok(/https:\/\//.test(mixed), '網址格式不對也有白話說明', mixed);
    // 正確
    await gf.fill('#fUrl', SVC_URL); await gf.fill('#fTok', TOKEN);
    await gf.click('[data-act="save-svc"]');
    t = await waitFor(() => gf.evaluate(() => { const r = document.querySelector('.sg-st'); return r && /連上了/.test(r.innerText) ? r.innerText.replace(/\s+/g, ' ') : ''; }), '連上了', 60);
    ok(/連上了/.test(t || '') && /可以唱歌、可以練聲音/.test(t || ''), '正確的網址和密碼：連上了，說明這台能做什麼', t);
    await shot(p, 'svc-connected');
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('warmth.sing.server') || 'null'));
    ok(saved && saved.token === TOKEN && /\/sing$/.test(saved.url), '網址和密碼存在這台裝置', saved && { url: saved.url, hasToken: !!saved.token });

    console.log('\n二、角色設定 › 唱歌的聲音：練一個');
    await p.evaluate(() => WarmthOS.home()); await sleep(1200);   // 從主畫面重新開（跟玩家一樣；設定頁那一疊先收起來）
    const cf = await quickCreate(p, '小雪', '冷淡但很照顧人的大學學姊。', '今天下班好晚，你呢？');
    const chars = (await api(p, '/api/characters')).body, A = chars.find((c) => c.name === '小雪');
    await cf.click('.cr-done [data-act="cset"]'); await cf.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
    const srow = await waitFor(() => cf.evaluate(() => { const b = document.querySelector('[data-act="cs-sing"]'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; }), '角色設定的「唱歌的聲音」', 60);
    ok(/唱歌的聲音/.test(srow || '') && /自己架唱歌服務/.test(srow || ''), '角色設定 › 在別的地方設定：有「唱歌的聲音」', srow);
    await cf.evaluate(() => document.querySelector('[data-act="cs-sing"]').scrollIntoView({ block: 'center' }));
    await shot(p, 'charset-row');
    await cf.click('[data-act="cs-sing"]');
    gf = await waitFrame(p, 'Sing.html#c='); await sleep(1500);
    t = await gf.evaluate(() => document.body.innerText);
    ok(/小雪 唱歌的聲音/.test(t) && /只用你有權使用的聲音/.test(t) && /不要拿真人歌手或別人的聲音/.test(t), '角色的「唱歌的聲音」：有版權提醒', t.slice(0, 300));
    ok(await gf.evaluate(() => document.querySelector('[data-act="train"]').disabled), '還沒選樣本、還沒勾確認：「開始練」按不下去');
    // 用 TA 現在的語音產生（示範模式沒有雲端聲音 → 白話說明）
    await gf.click('[data-act="gen"]');
    t = await waitFor(() => gf.evaluate(() => { const r = document.querySelector('.result.bad'); return r ? r.innerText : ''; }), '產生樣本的說明', 60);
    ok(/瀏覽器內建的聲音|沒辦法用 TA 的語音/.test(t || ''), '用 TA 現在的語音產生：沒有雲端聲音時白話說明', t);
    await gf.setInputFiles('#fSamp', sampFile); await sleep(800);
    await gf.check('#fOk'); await sleep(300);
    await shot(p, 'voice-ready-to-train');
    await gf.click('[data-act="train"]');
    t = await waitFor(() => gf.evaluate(() => { const l = document.querySelector('#tline'), p = document.querySelector('#tpct'); return l && p && /%/.test(p.textContent) && +p.textContent.replace('%', '') > 1 ? l.textContent + ' ' + p.textContent : ''; }), '練習進度', 80);
    ok(!!t, '開始練：看得到進度百分比和在做什麼', t);
    await shot(p, 'voice-training');
    t = await waitFor(() => gf.evaluate(() => { const c = document.querySelector('.sg-cur'); return c && /自己練的/.test(c.innerText) ? c.innerText.replace(/\s+/g, ' ') : ''; }), '練好', 120);
    ok(/小雪 的聲音/.test(t || ''), '練好了：顯示「小雪 的聲音」', t);
    await shot(p, 'voice-done');
    const vmap = await p.evaluate((id) => (JSON.parse(localStorage.getItem('warmth.sing.voices') || '{}') || {})[id], A.id);
    ok(vmap && vmap.state === 'ready' && /^v_/.test(vmap.id), '這台記得小雪用哪一個聲音', vmap);

    console.log('\n三、聊天室：請 TA 唱歌');
    await page(p, 'Main.dc.html');
    const mf = await waitFrame(p, 'Main.dc.html');
    await openChatOf(mf, '小雪'); await watchFlash(mf);
    ok(await openSingSheet(mf, p), '＋ › 請 TA 唱歌 → 唱你選的歌：打開唱歌的面板');
    await mf.setInputFiles('#ysgFile', songFile); await sleep(500);
    await mf.fill('#ysgTitle', '小星星 <img src=x onerror="window.__xss=1">');
    await mf.evaluate(() => { const r = document.querySelector('#ysgPitch'); r.value = '-4'; r.dispatchEvent(new Event('input', { bubbles: true })); });
    t = await sheetText(mf);
    ok(/my-song\.wav/.test(t) && /-4/.test(t) && /整首歌/.test(t) && /只有清唱人聲/.test(t), '選了歌、音高 -4、可以選整首歌或清唱', t);
    await shot(p, 'chat-sheet-form');
    // 送出後取消
    await mf.click('[data-a="send"]');
    await waitFor(() => mf.$('[data-a="cancel"]'), '出現取消鍵', 40);
    await sleep(800);
    await mf.click('[data-a="cancel"]');
    t = await waitFor(() => mf.evaluate(() => !!document.querySelector('#ysgFile') && !document.querySelector('[data-a="cancel"]')), '取消後回到選歌', 60);
    ok(!!t, '處理中可以取消：取消後回到選歌');
    ok((await thread(mf)).every((m) => m.xk !== 'song'), '取消的那首沒有出現在聊天裡');
    // 正式送出
    await mf.setInputFiles('#ysgFile', songFile); await sleep(300);
    await mf.fill('#ysgTitle', '小星星 <img src=x onerror="window.__xss=1">');
    await mf.click('[data-a="send"]');
    t = await waitFor(() => mf.evaluate(() => { const b = document.querySelector('#ysgPct'), l = document.querySelector('#ysgLine'); return b && /\d+%/.test(b.textContent) && +b.textContent.replace('%', '') > 0 ? b.textContent + ' ' + (l ? l.textContent : '') : ''; }), '唱歌進度', 60);
    ok(!!t, '送出後看得到進度', t);
    await shot(p, 'chat-singing');
    // 先關掉面板：輸入框上方有藥丸
    await mf.click('[data-a="hide"]'); await sleep(700);
    t = await mf.evaluate(() => { const x = document.querySelector('.ysg-pill.on'); return x ? x.innerText.replace(/\s+/g, ' ') : ''; });
    ok(/正在練唱|唱好了/.test(t), '關掉面板後，輸入框上方的藥丸顯示進度', t);
    await shot(p, 'chat-pill');
    const msgs = await waitFor(async () => { const th = await thread(mf); return th.some((m) => m.xk === 'song') ? th : null; }, 'TA 傳來歌', 120);
    const song = (msgs || []).find((m) => m.xk === 'song');
    ok(song && song.from === 'npc' && /^\/uploads\/u_/.test(song.sng.url) && song.sng.sec > 3 && song.sng.peaks.length === 48, 'TA 在聊天裡傳來一則「歌」（存在這台、有秒數和波形）', song);
    await sleep(800);
    let dom = await mf.evaluate(() => { const c = [...document.querySelectorAll('.ysg')].pop(); return c ? { t: c.innerText.replace(/\s+/g, ' '), bars: c.querySelectorAll('.ysg-w0 i').length, play: !!c.querySelector('.ysg-play'), fav: !!c.querySelector('.ysg-fav'), img: !!c.querySelector('img'), xss: !!window.__xss } : null; });
    ok(dom && dom.play && dom.fav && dom.bars === 32, '歌的卡片：播放鍵、波形、收藏', dom);
    ok(dom && /這是 TA 唱的/.test(dom.t) && /0:0\d|0:\d\d/.test(dom.t), '卡片上有「這是 TA 唱的」和秒數', dom && dom.t);
    ok(dom && !dom.img && !dom.xss && /<img src=x/.test(dom.t), '歌名裡的 HTML 當純文字顯示（沒有變成圖片、沒有執行）', dom && dom.t);
    const fl = await flashes(mf);
    ok(fl.some((x) => /小雪 唱好了/.test(x)), '唱好了有提示', fl);
    await shot(p, 'chat-song-message');
    // 播放
    await mf.evaluate(() => [...document.querySelectorAll('.ysg .ysg-play')].pop().click());
    t = await waitFor(() => mf.evaluate(() => { const c = [...document.querySelectorAll('.ysg')].pop(); return c && c.classList.contains('ysg-on') && !c.classList.contains('ysg-load') ? (c.style.getPropertyValue('--p') || 'on') : ''; }), '播放', 40);
    await sleep(1200);
    const prog = await mf.evaluate(() => { const c = [...document.querySelectorAll('.ysg')].pop(); return { p: c.style.getPropertyValue('--p'), now: (c.querySelector('.ysg-now') || {}).textContent || '' }; });
    ok(!!t && parseFloat(prog.p) > 0 && /\d:\d\d \//.test(prog.now), '按播放：真的在播（進度往前走）', prog);
    await shot(p, 'chat-song-playing');
    await mf.evaluate(() => [...document.querySelectorAll('.ysg .ysg-play')].pop().click()); await sleep(400);
    ok(await mf.evaluate(() => !document.querySelector('.ysg.ysg-on')), '再按一次停止');
    // 收藏
    await mf.evaluate(() => [...document.querySelectorAll('.ysg .ysg-fav')].pop().click()); await sleep(600);
    const favs = await p.evaluate(() => JSON.parse(localStorage.getItem('warmth.favorites.v1') || '[]'));
    ok(favs.some((f) => /小雪 唱給你聽的歌/.test(f.text) && /小星星/.test(f.text)), '收藏：進到收藏夾', favs.map((f) => f.text));
    ok(await mf.evaluate(() => { const b = [...document.querySelectorAll('.ysg .ysg-fav')].pop(); return b.classList.contains('on') && b.getAttribute('aria-pressed') === 'true'; }), '收藏後愛心亮起來');

    console.log('\n四、重新整理後還在');
    await boot(p);
    await page(p, 'Main.dc.html');
    const mf2 = await waitFrame(p, 'Main.dc.html');
    await openChatOf(mf2, '小雪'); await sleep(1000);
    const after = (await thread(mf2)).filter((m) => m.xk === 'song');
    ok(after.length === 1 && after[0].sng.url === song.sng.url, '重新整理後，歌的訊息還在', after);
    await mf2.evaluate(() => [...document.querySelectorAll('.ysg .ysg-play')].pop().click());
    t = await waitFor(() => mf2.evaluate(() => { const c = [...document.querySelectorAll('.ysg')].pop(); return c && c.classList.contains('ysg-on') && !c.classList.contains('ysg-load') && parseFloat(c.style.getPropertyValue('--p') || '0') > 0; }), '重新整理後播放', 40);
    ok(!!t, '重新整理後一樣能播');
    await shot(p, 'reload-song-still-there');
    await mf2.evaluate(() => [...document.querySelectorAll('.ysg .ysg-play')].pop().click());
    ok(await mf2.evaluate(() => { const b = [...document.querySelectorAll('.ysg .ysg-fav')].pop(); return b && b.classList.contains('on'); }), '重新整理後收藏狀態還在');

    console.log('\n五、聊天室裡：連不到、密碼不對');
    await watchFlash(mf2);
    await p.evaluate(() => localStorage.setItem('warmth.sing.server', JSON.stringify({ url: 'http://127.0.0.1:9/sing', token: 'whatever-123456' })));
    ok(await openSingSheet(mf2), '再打開唱歌的面板');
    t = await waitFor(async () => { const s = await sheetText(mf2); return /連不到唱歌服務/.test(s) ? s : ''; }, '聊天室：連不到的說明', 60);
    ok(/連不到唱歌服務/.test(t || ''), '聊天室：連不到時，面板上直接用白話說', t);
    await mf2.setInputFiles('#ysgFile', songFile); await sleep(300);
    await mf2.click('[data-a="send"]');
    t = await waitFor(async () => { const e = await mf2.evaluate(() => { const r = document.querySelector('.ysg-sing .ysg-err'); return r ? r.innerText : ''; }); return /連不到/.test(e) && !(await mf2.$('[data-a="abort-up"]')) ? e : ''; }, '送出時連不到', 60);
    ok(!!t, '送出時連不到：白話錯誤，可以再試', t);
    await shot(p, 'chat-unreachable');
    await mf2.evaluate(() => { const c = document.querySelector('.ysg-sing .ysg-close'); if (c) c.click(); }); await sleep(500);
    await p.evaluate(([u]) => localStorage.setItem('warmth.sing.server', JSON.stringify({ url: u, token: 'wrong-password-123' })), [SVC_URL]);
    ok(await openSingSheet(mf2), '換成錯的密碼再打開');
    t = await waitFor(async () => { const s = await sheetText(mf2); return /服務密碼不對/.test(s) ? s : ''; }, '聊天室：密碼不對的說明', 60);
    ok(/服務密碼不對/.test(t || ''), '聊天室：密碼不對時白話說明', t);
    await shot(p, 'chat-wrong-password');
    await mf2.evaluate(() => { const c = document.querySelector('.ysg-sing .ysg-close'); if (c) c.click(); }); await sleep(300);
    // 沒設定
    await p.evaluate(() => localStorage.removeItem('warmth.sing.server'));
    ok(await openSingSheet(mf2), '沒有設定時打開');
    t = await sheetText(mf2);
    ok(/還沒有設定唱歌服務/.test(t) && /去設定唱歌服務/.test(t), '沒設定唱歌服務：說明要自己架，有「去設定」', t);
    await shot(p, 'chat-not-configured');
    await mf2.evaluate(() => { const c = document.querySelector('.ysg-sing .ysg-close'); if (c) c.click(); });
    await p.evaluate(([u, k]) => localStorage.setItem('warmth.sing.server', JSON.stringify({ url: u, token: k })), [SVC_URL, TOKEN]);

    console.log('\n六、密碼只在這台、只送到唱歌服務');
    const leakAt = reqs.filter((r) => (r.auth.indexOf(TOKEN) >= 0 || r.url.indexOf(TOKEN) >= 0) && r.url.indexOf(SVC_URL.replace(/\/sing$/, '')) !== 0 && r.url.indexOf('http://127.0.0.1:9/') !== 0);   // :9 是測試自己填的「連不到」網址
    ok(leakAt.length === 0, '服務密碼沒有送到唱歌服務以外的地方', leakAt.slice(0, 3));
    ok(reqs.some((r) => r.url.indexOf(SVC_URL) === 0 && r.auth === 'Bearer ' + TOKEN), '送到唱歌服務的請求都帶 Bearer 密碼');
    const dump = JSON.stringify((await api(p, '/api/conversations')).body || '') + JSON.stringify(after);
    ok(dump.indexOf(TOKEN) < 0, '聊天資料（頁內後端）裡沒有服務密碼');
    // 雲端存檔拿掉密碼：tools/cloud-save-test（warmth.sing.server 的 token）
    ok(errs.length === 0, '沒有程式錯誤', errs.slice(0, 6));
    await ctx.close();
  } finally {
    await BR.close();
    srv.close();
    if (SVC) SVC.kill('SIGTERM');
  }
  console.log('\n' + (fail ? '✗' : '✓') + ' 通過 ' + pass + ' 項，失敗 ' + fail + ' 項' + (fail ? '：\n  - ' + failed.join('\n  - ') : '') + '\n截圖：' + SHOTS);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); if (SVC) SVC.kill('SIGTERM'); process.exit(1); });
