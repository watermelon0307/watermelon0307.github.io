// 餘溫 WARMTH · 上線前檢查
//
// 把每一頁真的打開一次：簡體／繁體、六種色調（霧、夜、深夜、灰、粉、薄荷）、三種尺寸（手機 390、平板 820、電腦 1280）。
// 抓這幾種問題，有就回傳失敗（exit 1），不該上線：
//   卡死    頁面打開後 30 多秒都叫不動（像 12 月 4 日簡體開場卡死那種）；只是很忙、最後有回應的算「很慢」，只提醒
//   開不了  載入失敗、白畫面
//   入口    開場的「輕觸，進入夢境」一直沒有好、顯示載入失敗、按了沒反應、或按了之後卡死
//   主畫面  打開網站（index.html）後，沒有進到開場（沒登入）或主畫面，或卡死
//   錯誤    沒接住的程式錯誤
//   缺檔    頁面要的本站檔案不存在（404）
//   跑版    畫面比螢幕寬、可以左右滑
//   搶字    有程式一直把簡體轉換改回去（簡體卡死的前兆）
// 「錯誤／缺檔／跑版／搶字」本來就有的舊問題記在 baseline.json，只擋新出現的；卡死、開不了、入口、主畫面一律擋。
//
// 用法（在專案根目錄）：
//   node tools/check/check.mjs                 每頁 6 種組合（兩種語言、六種色調、三種尺寸都會輪到）
//   node tools/check/check.mjs --full          每頁 36 種組合全部跑（慢）
//   node tools/check/check.mjs --pages Music.dc,Store   只跑這幾頁（os/ 底下的檔名，不含 .html；shell＝主畫面、gate＝開場入口）
//   node tools/check/check.mjs --timings         輸出每個組合觀察到的最長主執行緒任務（毫秒）
//   node tools/check/check.mjs --out 資料夾     有問題的畫面截圖存到這裡
//   node tools/check/check.mjs --update-baseline   把目前的舊問題記成基準（修好舊問題、或確認新的不是問題之後才用）
// 需要 Playwright（Chromium）：CI 會自動裝；本機沒有的話 npm i --no-save playwright && npx playwright install chromium。
// 外部網址一律擋掉（結果不受網路影響），所以登入、雲端、付款這些要連後端的功能不在這裡檢查。

import { createServer } from 'node:http';
import { createReadStream, readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as os from 'node:os';
import { contextLimit, rotateCases, drain } from './page-pool.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const BASELINE = join(HERE, 'baseline.json');

// ---------- 參數 ----------
const argv = process.argv.slice(2);
const flag = (k) => argv.includes(k);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const FULL = flag('--full'), UPDATE = flag('--update-baseline');
const ONLY = opt('--pages') ? opt('--pages').split(',').map((s) => s.trim()).filter(Boolean) : null;
const OUT = opt('--out') ? resolve(opt('--out')) : null;
const JOBS = contextLimit({
  requested: opt('--jobs'), ci: process.env.GITHUB_ACTIONS === 'true',
  cpus: os.availableParallelism?.() || os.cpus().length,
  memory: Math.min(os.totalmem(), process.constrainedMemory?.() || Infinity)
});
if (OUT) mkdirSync(OUT, { recursive: true });

// ---------- Playwright：專案裡裝的優先，其次是這台機器上現成的 ----------
async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) {}
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}

// ---------- 本機靜態伺服器（只送專案裡的檔案） ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.moc3': 'application/octet-stream' };
function serve() {
  const srv = createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) {}
    let st; try { st = statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    if (!st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

// ---------- 要檢查的頁 ----------
const SKIP = /demo|bg-style/;                                         // 開發用的示範頁
function pageList() {
  const os = readdirSync(join(ROOT, 'os')).filter((f) => f.endsWith('.html') && !SKIP.test(f)).sort().map((f) => 'os/' + f);
  // 先保留全站排序再取子集，單獨重跑告警頁才會用到相同語言與尺寸。
  const all = os.concat(['intro/index.html']).map((pg, index) => ({ pg, index }));
  if (!ONLY) return all;
  return all.filter(({ pg }) => ONLY.some((n) => pg === n || pg === 'os/' + n + '.html' || pg === 'os/' + n));
}
const TONES = ['mist', 'night', 'deep', 'graphite', 'sakura', 'mint'];
const SIZES = [[390, 844], [820, 1180], [1280, 800]];
const LANGS = ['zh-Hant', 'zh-Hans'];
// 每頁 6 種組合：六種色調各一次，語言和尺寸輪流（兩種語言、三種尺寸都會輪到）；第幾頁從哪裡開始輪也錯開
function combos(i) {
  if (FULL) { const l = []; for (const lang of LANGS) for (const tone of TONES) for (const size of SIZES) l.push({ lang, tone, size }); return l; }
  return TONES.map((tone, k) => ({ tone, lang: LANGS[(i + k) % 2], size: SIZES[(i + k) % 3] }));
}

// ---------- 每個瀏覽器分頁一開始就裝好的東西 ----------
function initScript(o) {
  try {
    if (window.top === window) {
      localStorage.setItem('warmth.lang', o.lang);
      if (o.tone === 'mist') localStorage.removeItem('warmth.ui.tone'); else localStorage.setItem('warmth.ui.tone', o.tone);
      localStorage.setItem('warmth.intro.v2', '1'); localStorage.setItem('warmth.intro.seen', '1');
      if (o.skipIntro) sessionStorage.setItem('warmth.intro.session', '1');   // 主畫面：這個分頁當作已經看過開場（開場另外在 checkGate 測）
    }
  } catch (e) {}
  try {
    window.__ckLong = 0;
    new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (e.duration > window.__ckLong) window.__ckLong = e.duration; }); }).observe({ type: 'longtask', buffered: true });
  } catch (e) {}
}
// 頁面「還活著嗎」：回傳一些版面資訊；頁面卡死時這個不會回來。
// 看得到的字與元素連 shadow DOM（例如新霓市入口把畫面放在 shadow root 裡）也一起算。
function probe() {
  var d = document, se = d.scrollingElement || d.documentElement, b = d.body;
  var vis = 0, media = 0, text = 0, n = 0;
  function scan(root) {
    var all = root.querySelectorAll('*');
    for (var i = 0; i < all.length && n < 6000; i++, n++) {
      var el = all[i], r = el.getBoundingClientRect();
      if (r.width > 1 && r.height > 1 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth) {
        vis++;
        if (/^(CANVAS|IMG|SVG|VIDEO|IFRAME|EMBED|OBJECT|svg)$/.test(el.tagName)) media++;
        if (text < 40) for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 3) text += c.nodeValue.trim().length;
      }
      if (el.shadowRoot) scan(el.shadowRoot);
    }
  }
  if (b) scan(b);
  return { sw: se.scrollWidth, iw: innerWidth, text: text, vis: vis, media: media, long: Math.round(window.__ckLong || 0) };
}

const TIMEOUT = Symbol('timeout');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const race = (p, ms) => Promise.race([p.catch((e) => ({ __err: String(e && e.message || e) })), sleep(ms).then(() => TIMEOUT)]);
// 同一個問題在不同次執行時文字會有數字、版本號不同：比對前先統一
const norm = (s) => String(s).replace(/https?:\/\/127\.0\.0\.1:\d+/g, '').replace(/\?[^\s'")]*/g, '').replace(/"\{\{[^"]*\}\}"/g, '"{{…}}"').replace(/\d+/g, 'N').replace(/\s+/g, ' ').trim().slice(0, 160);

const issues = [];                                                    // { page, kind, msg, run, hard }
const add = (page, kind, msg, run, hard) => issues.push({ page, kind, msg: String(msg).slice(0, 300), run, hard: !!hard });
const runName = (o) => o.lang + ' · ' + o.tone + ' · ' + o.size[0];
// 問頁面一次。8 秒沒回答不一定是卡死（3D 頁面用軟體繪圖、剛開的時候會忙好幾秒）：同一個問題再等 25 秒，還是沒回答才算卡死。
const PATIENCE = 8000, MORE = 25000;
async function ask(page, fn) {
  const t0 = Date.now(), p = page.evaluate(fn);
  let r = await race(p, PATIENCE);
  if (r === TIMEOUT) r = await race(p, MORE);
  return { r, ms: Date.now() - t0 };
}
const slowNote = (ms) => '頁面 ' + Math.round(ms / 1000) + ' 秒才有反應（很忙，但沒有卡死）';

async function newCtx(browser, o) {
  const [w, h] = o.size;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000, isMobile: w < 600, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript(initScript, { lang: o.lang, tone: o.tone, skipIntro: !!o.skipIntro });
  // 外部網址一律擋掉：結果只看專案自己的檔案，不受網路與後端影響
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort('blockedbyclient'));
  return ctx;
}
function watch(page, base, sink) {
  page.on('pageerror', (e) => sink.errors.push(String(e && e.message || e)));
  page.on('console', (m) => { const t = m.text(); if (/\[yw-hans\]/.test(t)) sink.fights.push(t.replace(/^.*：/, '')); });
  page.on('response', (r) => { const u = r.url(); if (u.startsWith(base) && r.status() >= 400) sink.missing.push(r.status() + ' ' + u.slice(base.length).split('?')[0]); });
  page.on('requestfailed', (r) => { const u = r.url(); if (u.startsWith(base)) { const f = (r.failure() && r.failure().errorText) || ''; if (!/ERR_ABORTED|BLOCKED_BY_CLIENT/.test(f)) sink.missing.push(f + ' ' + u.slice(base.length).split('?')[0]); } });
}
async function shot(page, name) {
  if (!OUT) return;
  await race(page.screenshot({ path: join(OUT, name.replace(/[^\w.-]+/g, '_') + '.png') }), 8000);
}

// ---------- 一頁一種組合 ----------
async function checkPage(browser, base, pg, o) {
  const ctx = await newCtx(browser, o), run = runName(o);
  const sink = { errors: [], fights: [], missing: [] };
  const page = await ctx.newPage();
  watch(page, base, sink);
  try {
    const nav = await race(page.goto(base + pg, { waitUntil: 'domcontentloaded', timeout: 25000 }), 30000);
    if (nav === TIMEOUT || (nav && nav.__err)) { add(pg, '開不了', nav === TIMEOUT ? '30 秒內沒有載入' : nav.__err, run, true); return; }
    await sleep(2500);
    let info = null;
    for (let k = 0; k < 2; k++) {                                     // 問兩次（中間隔 1.5 秒）：有些頁面是過一下子才卡住
      const { r, ms } = await ask(page, probe);
      if (r === TIMEOUT) { add(pg, '卡死', '頁面 ' + Math.round((PATIENCE + MORE) / 1000) + ' 秒沒有反應', run, true); await shot(page, pg + '-' + run); return; }
      if (ms > PATIENCE) add(pg, '很慢', slowNote(ms), run);
      if (r && r.__err) { if (/Execution context was destroyed|navigat/i.test(r.__err)) { await sleep(2000); continue; } add(pg, '開不了', r.__err, run, true); return; }
      info = r; if (k === 0) await sleep(1500);
    }
    if (!info) { add(pg, '開不了', '頁面一直在跳轉', run, true); return; }
    if (info.text === 0 && info.media === 0 && info.vis < 5) { add(pg, '開不了', '白畫面（沒有字、沒有圖）', run, true); await shot(page, pg + '-' + run); }
    if (info.sw > info.iw + 1) { add(pg, '跑版', '畫面比螢幕寬（' + info.sw + ' > ' + info.iw + '）@' + o.size[0], run); await shot(page, pg + '-' + run); }
    if (flag('--timings')) console.log(JSON.stringify({ pg, run, peak: info.long }));
    if (info.long > 4000) add(pg, '很慢', '主執行緒一次卡了 ' + info.long + ' ms', run);
  } finally {
    for (const e of sink.errors) add(pg, '錯誤', e, run);
    for (const m of sink.missing) add(pg, '缺檔', m, run);
    for (const f of new Set(sink.fights)) add(pg, '搶字', f, run);
    await race(ctx.close(), 5000);
  }
}

// ---------- 開場入口：「輕觸，進入夢境」要在時間內好、按得下去、按了畫面會往下走，而且一直叫得動 ----------
// 等按鈕好了，再像使用者一樣按下去：畫面要往下走（開場動畫開始），而且之後一直叫得動。
// 今天簡體卡死就是這種：按鈕看起來好了，過一兩秒整頁沒反應、按了沒用——只「看」不「按」，電腦一忙就會漏掉。
// 回傳 true＝都正常；有問題就記下來回傳 false
async function waitGate(page, pg, run, tag) {
  const t0 = Date.now(), stuck = (when) => (when || '開場') + '卡死（' + Math.round((PATIENCE + MORE) / 1000) + ' 秒沒有反應）';
  const fail = async (msg) => { add(pg, '入口', msg, run, true); await shot(page, tag); return false; };
  for (;;) {
    const { r, ms } = await ask(page, () => { const b = document.getElementById('gateSound'); const s = b && b.querySelector('span'); return { has: !!b, wait: !!b && (b.classList.contains('wait') || b.getAttribute('aria-disabled') === 'true'), label: s ? s.textContent : '' }; });
    if (r === TIMEOUT) return fail(stuck());
    if (ms > PATIENCE) add(pg, '很慢', slowNote(ms), run);
    if (r && r.__err) { if (/Execution context was destroyed|navigat/i.test(r.__err) && Date.now() - t0 < 40000) { await sleep(1000); continue; } return fail(r.__err); }
    if (!r.has) return fail('找不到「輕觸，進入夢境」按鈕');
    if (/重新載入|重新载入/.test(r.label)) return fail('開場程式沒有載入完成（按鈕變成「重新載入」）');
    if (!r.wait) break;
    if (Date.now() - t0 > 40000) return fail('40 秒後「輕觸，進入夢境」還不能按');
    await sleep(1000);
  }
  await sleep(1000);
  // 按下去（Playwright 會等按鈕看得到、不再移動、沒被別的東西蓋住）
  const tap = await race(page.locator('#gateSound').click({ timeout: 20000 }), 25000);
  if (tap === TIMEOUT || (tap && tap.__err)) {
    const { r } = await ask(page, () => 1);
    if (r === TIMEOUT) return fail(stuck('按鈕好了之後'));
    return fail('「輕觸，進入夢境」按不下去' + (tap && tap.__err ? '：' + String(tap.__err).split('\n')[0].slice(0, 120) : ''));
  }
  // 畫面要往下走：開場層收起來（#gate.out）或狀態離開 gate
  const t1 = Date.now();
  for (;;) {
    const { r, ms } = await ask(page, () => { const g = document.getElementById('gate'), a = document.getElementById('app'); return (!!g && g.classList.contains('out')) || (!!a && !!a.dataset.state && a.dataset.state !== 'gate') || !document.getElementById('gateSound'); });
    if (r === TIMEOUT) return fail(stuck('按了「輕觸，進入夢境」之後'));
    if (ms > PATIENCE) add(pg, '很慢', slowNote(ms), run);
    if (r === true || (r && r.__err)) break;                         // 往下走了（或換頁了）
    if (Date.now() - t1 > 15000) return fail('按了「輕觸，進入夢境」15 秒還停在開場');
    await sleep(500);
  }
  for (let k = 0; k < 3; k++) {                                       // 開場動畫開始後再看幾秒：不能接著卡死
    await sleep(1500);
    const { r, ms } = await ask(page, () => 1);
    if (r === TIMEOUT) return fail(stuck('開場動畫開始後'));
    if (ms > PATIENCE) add(pg, '很慢', slowNote(ms), run);
  }
  return true;
}
async function withPage(browser, base, o, pg, fn) {
  const run = runName(o), ctx = await newCtx(browser, o), sink = { errors: [], fights: [], missing: [] };
  const page = await ctx.newPage();
  watch(page, base, sink);
  try { await fn(page, run); }
  finally {
    for (const e of sink.errors) add(pg, '錯誤', e, run);
    for (const m of sink.missing) add(pg, '缺檔', m, run);
    for (const f of new Set(sink.fights)) add(pg, '搶字', f, run);
    await race(ctx.close(), 5000);
  }
}
// 開場頁本身（App 裡的 os/Abyss.html 與登入前的 intro/）
function checkGate(browser, base, lang, path) {
  const o = { lang, tone: 'mist', size: [390, 844] }, pg = path + '（入口）';
  return withPage(browser, base, o, pg, async (page, run) => {
    const nav = await race(page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 25000 }), 30000);
    if (nav === TIMEOUT || (nav && nav.__err)) { add(pg, '入口', '開場頁沒有載入', run, true); return; }
    await waitGate(page, pg, run, 'gate-' + path + '-' + lang);
  });
}
// ---------- 打開網站（index.html）：沒登入的人會被帶到開場，開場要能按 ----------
// App 要登入才用得到；這裡不假裝登入（不放假帳號），所以檢查的是第一次來的人走的那條路：網站 → 開場 → 「輕觸，進入夢境」。
// 如果哪天不用登入也能進主畫面（window.__yuwenLocal 出現），就改看主畫面開得起來、叫得動。
function checkShell(browser, base, o) {
  const pg = 'index.html（打開網站）';
  return withPage(browser, base, o, pg, async (page, run) => {
    const nav = await race(page.goto(base + 'index.html', { waitUntil: 'domcontentloaded', timeout: 45000 }), 50000);
    if (nav === TIMEOUT || (nav && nav.__err)) { add(pg, '主畫面', '網站沒有載入', run, true); return; }
    const t0 = Date.now();
    for (;;) {
      if (/\/intro\//.test(page.url())) { await waitGate(page, pg, run, 'shell-' + run); return; }
      const { r, ms } = await ask(page, () => !!window.__yuwenLocal);
      if (r === TIMEOUT) { add(pg, '主畫面', '網站卡死（' + Math.round((PATIENCE + MORE) / 1000) + ' 秒沒有反應）', run, true); await shot(page, 'shell-' + run); return; }
      if (ms > PATIENCE) add(pg, '很慢', slowNote(ms), run);
      if (r === true) break;
      if (Date.now() - t0 > 60000) { add(pg, '主畫面', '60 秒後還沒有進到開場或主畫面', run, true); await shot(page, 'shell-' + run); return; }
      await sleep(1000);
    }
    await sleep(2500);
    const { r } = await ask(page, probe);
    if (r === TIMEOUT) { add(pg, '主畫面', '主畫面開好之後卡死', run, true); await shot(page, 'shell-' + run); return; }
    if (r && !r.__err && r.sw > r.iw + 1) { add(pg, '跑版', '畫面比螢幕寬（' + r.sw + ' > ' + r.iw + '）@' + o.size[0], run); await shot(page, 'shell-' + run); }
  });
}

// ---------- 跑 ----------
const chromium = await loadPlaywright();
const srv = await serve();
const base = 'http://127.0.0.1:' + srv.address().port + '/';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const pages = pageList();
const pageJobs = rotateCases(pages, combos, ({pg}, o) => () => checkPage(browser, base, pg, o));
const jobs = [];
if (!ONLY || ONLY.includes('gate')) for (const lang of LANGS) for (const path of ['os/Abyss.html', 'intro/index.html']) jobs.push(() => checkGate(browser, base, lang, path));
if (!ONLY || ONLY.includes('shell')) SIZES.forEach((size, i) => jobs.push(() => checkShell(browser, base, { lang: LANGS[i % 2], tone: TONES[(i * 2) % 5], size })));
const started = Date.now();
let done = 0;
const total = pageJobs.length + jobs.length;
console.log('檢查 ' + pages.length + ' 頁、共 ' + total + ' 次（同時 ' + JOBS + ' 個）…');
async function runCase(j) {
  try { await j(); } catch (e) { add('（檢查程式）', '開不了', String(e && e.stack || e).slice(0, 300), '', true); }
  done++;
  if (done % 100 === 0 || done === total) {
    console.log('  ' + done + ' / ' + total + '　' + Math.round((Date.now() - started) / 1000) + ' 秒');
  }
}
await drain(pageJobs, JOBS, runCase);
// Keep the interactive gate and full app launch checks in a smaller batch.
await drain(jobs, Math.min(3, JOBS), runCase);
if (done !== total) throw new Error('未執行所有頁面組合');
await race(browser.close(), 10000);
srv.close();

// ---------- 和基準比 ----------
const SOFT = new Set(['錯誤', '缺檔', '跑版', '搶字']);
const keyOf = (i) => i.page + ' | ' + i.kind + ' | ' + norm(i.msg);
const base0 = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : { known: [] };
const known = new Set(base0.known || []);
const seen = new Map();
for (const i of issues) { const k = keyOf(i); if (!seen.has(k)) seen.set(k, Object.assign({ runs: [] }, i)); seen.get(k).runs.push(i.run); }
const all = [...seen.entries()];
const hard = all.filter(([, i]) => i.hard);
const fresh = all.filter(([k, i]) => !i.hard && SOFT.has(i.kind) && !known.has(k));
const warn = all.filter(([, i]) => !i.hard && !SOFT.has(i.kind));
const gone = [...known].filter((k) => !seen.has(k) && (!ONLY || ONLY.some((n) => k.startsWith('os/' + n + '.html') || k.startsWith(n))));

const show = ([k, i]) => '  ' + i.page + '  [' + i.kind + ']  ' + i.msg.replace(/\s+/g, ' ').slice(0, 200) + (i.runs.length ? '\n      出現在：' + [...new Set(i.runs)].slice(0, 4).join('、') + (new Set(i.runs).size > 4 ? '…' : '') : '');
console.log('\n用時 ' + Math.round((Date.now() - started) / 1000) + ' 秒');
if (hard.length) { console.log('\n✗ 一定要修（卡死、開不了、入口、主畫面）：' + hard.length); hard.forEach((x) => console.log(show(x))); }
if (fresh.length) { console.log('\n✗ 新出現的問題：' + fresh.length); fresh.forEach((x) => console.log(show(x))); }
if (warn.length) { console.log('\n△ 提醒（不擋）：' + warn.length); warn.forEach((x) => console.log(show(x))); }
if (gone.length) console.log('\n○ 基準裡有、這次沒看到（可能修好了，可以用 --update-baseline 更新）：' + gone.length);
console.log('\n舊問題（基準裡有的）：' + all.filter(([k, i]) => !i.hard && known.has(k)).length + ' 種');

if (UPDATE) {
  if (ONLY) { console.log('\n只跑部分頁面時不更新基準（會把其他頁的舊問題洗掉）'); }
  else {
    const list = all.filter(([, i]) => !i.hard && SOFT.has(i.kind)).map(([k]) => k).sort();
    writeFileSync(BASELINE, JSON.stringify({ note: '上線前檢查的基準：這些是已知的舊問題，只擋新出現的。修好舊問題後執行 node tools/check/check.mjs --update-baseline 更新。', known: list }, null, 1) + '\n');
    console.log('\n已更新基準：' + list.length + ' 種舊問題 → ' + BASELINE);
  }
}
const failed = hard.length > 0 || (!UPDATE && fresh.length > 0);
console.log(failed ? '\n結果：✗ 不能上線' : '\n結果：✓ 可以上線');
process.exit(failed ? 1 : 0);
