#!/usr/bin/env node
/* ANGEL FM 電台（F1：os/angel/an-fm.js ＋ /api/an/rooms/:id/fm…）：在真的瀏覽器、真的頁內後端走一遍（Playwright／Chromium）
   用法
     node tools/perf-test/angel-fm.e2e.mjs                    （找不到 Playwright 時設 PLAYWRIGHT_MODULE）
     FM_SHOTS=資料夾 node tools/perf-test/angel-fm.e2e.mjs     截圖存到指定資料夾（沒給就放系統暫存）
   只連這個測試自己開的本機伺服器：模型的服務商換成假的（後端、計費、驗收都是真的）；網易雲的音樂伺服器換成同網域的假伺服器
   （public-config.js 指到 /fmncm，搜尋、播放地址、音檔都是測試給的；也可以讓它整個連不上）。為了不等，把兩集的間隔和每段停留時間調短。
   手機 390×844：
   1. 「直播」分頁多了「電台」子頁；沒有電台時照實說；開電台（請角色主持）
   2. 沒有模型：照實說「還沒有可用的模型」＋「去設定 AI」，按「播一集」0 集、假模型 0 次
   3. 歌單：搜尋網易雲、加一首
   4. 播一集：每一段標「AI 生成」、可以展開看根據；主持人朗讀走 /api/tts（TA 沒有雲端聲音時照實說改用系統朗讀；有聲音時每段帶上一段 prev），接著放真的歌
   5. 退出即停：歌正在放時關掉電台 → 聲音停、音檔放掉、計時器清掉、之後沒有任何朗讀或網易雲請求；回主畫面時也停，回來接著放
   6. 寫到一半就離開：請求取消、這一集沒有存
   7. 刪除一集（軟刪除）→ 復原
   8. 網易雲連不上：照實說「音樂來源暫時連不上」、不放別首、跳到下一段
   9. 每天上限 0：照實說並給「調整每天上限」
   沒有左右捲動、按鈕至少 44px、介面上沒有「他／她」、沒有程式錯誤。iPad 820×1180：列表、電台、歌單截圖與版面檢查。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.FM_SHOTS ? resolve(process.env.FM_SHOTS) : mkdtempSync(join(tmpdir(), 'angel-fm-'));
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


/* ---------- 假的模型（只在測試瀏覽器裡）：電台的提示裡列了哪些可以放的歌，就寫一集用第 1 首的節目；記下每次被問了什麼 ---------- */
const MOCK_HOST = 'llm.angelfm.invalid';
const LLM = { calls: [], delay: 0 };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const str = (c) => typeof c === 'string' ? c : JSON.stringify(c);
function sse(model, text) {
  return 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
    'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
}
let showN = 0;
// F2 的假故事：13 段、約 3100 字（沒有他／她、沒有不適合的字）
const STORY_LINES = ['雨停了以後，巷口那家舊書店還亮著一盞黃色的燈。', '店裡沒有別人，只有一隻橘色的貓趴在櫃台上，尾巴慢慢地掃過一疊明信片。', '書架很高，最上面那一層放著沒有人借過的詩集，紙頁有一點潮濕的味道。',
  '推開門的時候，門上的小鈴鐺輕輕響了一下，貓抬起頭看了一眼，又把臉埋回手臂裡。', '窗外的路燈一盞一盞暗下來，只剩水窪裡還留著一點光。', '靠窗的位子很安靜，隨手翻開一本講星星的書，字很小，像一粒一粒的沙。',
  '翻到第三頁的時候，已經不記得剛才讀了什麼，只記得那些句子很軟。', '貓走過來，在腳邊繞了一圈，找了一個最暖的地方躺下。', '雨又開始下了，很小很小，打在屋簷上像有人在遠處輕輕敲著木頭。', '書店的時鐘慢了十分鐘，可是沒有人在意，今晚也不用趕去哪裡。'];
const STORY_PARAS = Array.from({ length: 13 }, (_, k) => Array.from({ length: 8 }, (_, j) => STORY_LINES[(k + j) % STORY_LINES.length]).join(''));
async function mockModel(ctx) {
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'fm-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('\n');
    let text = '{}';
    if (/電台寫一集節目稿/.test(sys)) {
      const song = (sys.match(/^1\. 《([^》]+)》/m) || [])[1];
      showN++;
      const segs = [{ text: '晚安，這裡是第 ' + showN + ' 集，我剛從暗房出來，手上還有定影液的味道。', song: 0 }];
      if (song) segs.push({ text: '接下來這首是你加進歌單的《' + song + '》，沖洗底片的時候我也會放。', song: 1 });
      segs.push({ text: '今天就陪你到這裡，晚一點記得早點睡。', song: 0 });
      LLM.calls.push({ at: Date.now(), sys, tag: body.tag });
      text = JSON.stringify({ title: '暗房夜話 ' + showN, segs });
      if (LLM.delay) await sleep(LLM.delay);
    } else if (/睡前的深夜故事/.test(sys)) {   // F2：深夜故事（約 3000 字）
      LLM.calls.push({ at: Date.now(), sys, tag: body.tag, kind: 'story', maxTokens: body.max_tokens || body.maxTokens });
      text = JSON.stringify({ title: '雨夜的書店', paras: STORY_PARAS });
      if (LLM.delay) await sleep(LLM.delay);
    }
    try {
      if (body.stream) return await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse(body.model, text) });
      return await route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
    } catch (e) { LLM.aborted = (LLM.aborted || 0) + 1; }   // 請求已經被取消
  });
}

/* ---------- 假的網易雲音樂伺服器（同網域 /fmncm）：搜尋、播放地址、音檔；NCM.down＝整個連不上 ---------- */
function wav(sec, hz) {
  const rate = 8000, n = Math.floor(rate * sec), buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / rate * hz * 2 * Math.PI) * 2000), 44 + i * 2);
  return buf;
}
const SONG = wav(4, 440), VOICE = wav(0.6, 220), VOICE_LONG = wav(4, 196);   // F2：念故事的測試音檔放久一點（睡眠定時要在念的時候到）
const NCM = { reqs: [], down: false };
const SONGS = [{ id: 186016, name: '晴天', artists: ['周杰倫'], album: '葉惠美', cover: '', duration: 269000, fee: 0, noCopyright: false }, { id: 5257138, name: '晴天（Live）', artists: ['周杰倫'], album: '', cover: '', duration: 280000, fee: 0, noCopyright: false }];
async function mockNcm(ctx) {
  await ctx.route(/\/ncm_web\/public-config\.js$/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: 'window.WARMTH_NCM_PUBLIC_CONFIG = Object.freeze({ apiBase: location.origin + "/fmncm", timeoutMs: 2500 });' }));
  await ctx.route(/\/fmncm\//, async (route) => {
    const u = new URL(route.request().url());
    NCM.reqs.push({ at: Date.now(), path: u.pathname, q: u.searchParams.get('q') || u.searchParams.get('id') || '' });
    if (NCM.down) return route.abort('connectionrefused');
    const j = (o) => route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(o) });
    if (u.pathname.endsWith('/api/search')) return j({ songs: /晴天/.test(u.searchParams.get('q') || '') ? SONGS : [], total: 2 });
    if (u.pathname.endsWith('/api/playurl')) return j({ id: +u.searchParams.get('id'), url: u.origin + '/fmncm/audio/' + u.searchParams.get('id') + '.wav', br: 128000, freeTrial: false });
    if (u.pathname.endsWith('/api/health')) return j({ ok: true });
    if (/\/audio\//.test(u.pathname)) return route.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'none' }, body: /tts-long/.test(u.pathname) ? VOICE_LONG : /tts/.test(u.pathname) ? VOICE : SONG });
    return route.fulfill({ status: 404, body: '{}' });
  });
}
/* ---------- 開 App ---------- */
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block', hasTouch: w <= 820, isMobile: w < 500 });
  await ctx.route('**/*', (route) => { const u = route.request().url(); return u.startsWith(BASE + '/') || u.startsWith('data:') || u.startsWith('blob:') || u.indexOf(MOCK_HOST) >= 0 ? route.fallback() : route.abort(); });
  await mockModel(ctx);
  await mockNcm(ctx);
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
async function until(fn, label, ms = 15000) {
  const t = Date.now(); let last;
  while (Date.now() - t < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = e && e.message; } await sleep(200); }
  ok(false, label + '（等太久）', last); return null;
}
let shotN = 0;
const shot = async (p, f, name) => { shotN++; if (f) await f.evaluate(() => document.getElementById('antoast')?.classList.remove('on')).catch(() => {}); await sleep(500); const file = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: file }); return file; };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const createChar = async (p, name, data) => { const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data: { age: '28', relation: '朋友', persona: '說話慢慢的，喜歡分享生活裡的小事。', ...data } } }); if (r.status !== 200) throw new Error('建立角色失敗 ' + r.status + ' ' + JSON.stringify(r.body)); return r.body.character || r.body; };
const db = (p, sql, ...args) => p.evaluate(([sql, args]) => YWVecMemApp.db.all(sql, ...args), [sql, args]);
const run = (p, sql, ...args) => p.evaluate(([sql, args]) => YWVecMemApp.db.run(sql, ...args), [sql, args]);
// 版面：沒有左右捲動、看得見的按鈕至少 44px（::after 擴大的範圍也算）、介面上沒有「他／她」
async function layout(f, label, scope) {
  // 搜尋或切換歌單時，結果有時早於按壓縮放回彈（320ms）送到。
  // 只等按鈕上有限的縮放動畫，保留原本的實測範圍和尺寸門檻。
  await f.waitForFunction((scope) => {
    const root = document.querySelector(scope) || document.body;
    return [...root.querySelectorAll('button')].every(b => !b.getAnimations().some(a =>
      a.playState === 'running' && a.effect?.getComputedTiming().endTime <= 1000 &&
      a.effect.getKeyframes().some(k => k.scale != null || k.transform != null)));
  }, scope, { timeout: 3000 });
  const g = await f.evaluate((scope) => {
    const de = document.documentElement, small = [], root = document.querySelector(scope) || document.body;
    for (const b of root.querySelectorAll('button')) {
      const r = b.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden' || b.closest('[hidden]')) continue;
      const af = getComputedStyle(b, '::after'), big = af && af.content !== 'none' && af.position === 'absolute', ex = (k) => big ? Math.max(0, -parseFloat(af[k]) || 0) : 0;
      if (r.height + ex('top') + ex('bottom') < 43.5 || r.width + ex('left') + ex('right') < 43.5) small.push((b.textContent || b.getAttribute('aria-label') || b.className).trim().slice(0, 16) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
    const scrollers = [...root.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return /auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && !e.matches('.an-nav, .an-subs, .an-stories'); }).map((e) => e.className);
    const ui = (root.innerText || '').replace(/其他/g, '');
    return { sw: de.scrollWidth, cw: de.clientWidth, small, scrollers, gender: /[他她]/.test(ui) ? ui.match(/.{0,8}[他她].{0,8}/)[0] : '' };
  }, scope);
  ok(g.sw <= g.cw + 1 && !g.scrollers.length, label + '：沒有左右捲動', g);
  ok(!g.small.length, label + '：按鈕至少 44px', g.small);
  ok(!g.gender, label + '：介面上沒有「他／她」', g.gender);
}
// 這一頁對後端的請求（包住 WOS.api：AN.api 都經過它）
async function spy(f) {
  await f.evaluate(() => {
    if (window.__spy) return;
    window.__spy = [];
    const o = WOS.api;
    WOS.api = function (path, opt) {
      const e = { path, method: (opt && opt.method) || (opt && opt.body !== undefined ? 'POST' : 'GET'), at: Date.now(), body: opt && opt.body, aborted: false };
      window.__spy.push(e);
      if (opt && opt.signal) opt.signal.addEventListener('abort', () => { e.aborted = true; });
      return o.call(this, path, opt);
    };
  });
}
const reqs = (f, since) => f.evaluate((since) => (window.__spy || []).filter((e) => e.at >= since).map((e) => e.method + ' ' + e.path), since);
async function openAngel(p) {
  await p.evaluate(() => WarmthOS.nav('Angel.html', {}));
  const f = await waitFrame(p, 'Angel.html');
  // an-room.js 早於 an-main.js 載入。導覽還沒渲染時，空的主區域也沒有骨架。
  await f.waitForFunction(() => window.AN?.room && AN.S?.home && !AN.S.syncing &&
    document.querySelector('#annav [role="tab"][aria-selected="true"]') &&
    document.querySelector('#anmain > *') && !document.querySelector('#anmain .an-skel'),
    null, { timeout: 30000 });
  await spy(f);
  return f;
}
async function liveTab(f) {
  await f.click('#annav [data-tab=live]');
  await f.waitForSelector('#anmain .an-lv-head');
  await sleep(400);   // 按下去的縮放動畫結束再量
}
const closeRoom = (f) => f.evaluate(() => { const b = document.querySelector('#ansheet:not([hidden]) .an-sh-h [data-a=close], #anaside:not([hidden]) .an-sh-h [data-a=close]'); if (b) b.click(); });


/* ---------- 電台用的小工具 ---------- */
const fmState = (f) => f.evaluate(() => AN.fm.state());
const fmShows = (p, id, q) => api(p, '/api/an/rooms/' + id + '/fm' + (q || '')).then((r) => r.body);
const fmNote = (f) => f.evaluate(() => { const n = document.querySelector('.an-fm [data-note]'); return n && !n.hidden ? { kind: n.getAttribute('data-kind'), t: n.innerText, acts: [...n.querySelectorAll('button')].map((b) => b.getAttribute('data-a') + ':' + b.textContent) } : null; });
const ncmSince = (t) => NCM.reqs.filter((r) => r.at >= t && !/\/tts\./.test(r.path));
async function fast(f) {
  await f.evaluate(() => { Object.assign(AN.fm.T, { readMin: 400, perChar: 8, speakGuard: 400, skip: 900 }); });
}
// 雲端朗讀：外殼的 WarmthOS.fetch 是凍結的、轉給最上層的 window.fetch，所以在最上層包住 /api/tts
//   watch＝只記下真的 /api/tts 回了什麼；stub＝換成測試給的音檔，記下每次送了什麼（確認有帶 prev）
async function ttsHook(p, mode) {
  await p.evaluate((mode) => {
    if (window.__fmUnhook) window.__fmUnhook();
    window.__tts = []; window.__ttsReal = [];
    const of = window.fetch;
    window.fetch = function (u, o) {
      if (u === '/api/tts') {
        let b = {}; try { b = JSON.parse(o.body); } catch (e) { b = {}; }
        window.__tts.push({ at: Date.now(), ...b });
        if (mode === 'stub') return of.call(window, location.origin + '/fmncm/audio/tts.wav', { signal: o && o.signal });
        const r = of.apply(this, arguments);
        Promise.resolve(r).then((res) => window.__ttsReal.push(res.status), () => window.__ttsReal.push('err'));
        return r;
      }
      return of.apply(this, arguments);
    };
    window.__fmUnhook = () => { window.fetch = of; delete window.__fmUnhook; };
  }, mode);
}
const ttsLog = (p) => p.evaluate(() => ({ sent: window.__tts || [], real: window.__ttsReal || [] }));
async function unhook(p) { await p.evaluate(() => { if (window.__fmUnhook) window.__fmUnhook(); }).catch(() => {}); }
async function fmSub(f) {
  await f.click('#anmain .an-subs [data-sub=fm]');
  await f.waitForFunction(() => /電台/.test(document.querySelector('#anmain .an-lv-head h2')?.textContent || ''));
  await sleep(300);
}
async function openRow(f, id) {
  await f.click('#anmain [data-a=fm-open][data-id="' + id + '"]');
  await f.waitForSelector('.an-fm .an-fm-stage');
  await sleep(300);
}
async function playFrom0(f, sid) {
  await f.evaluate(() => { const b = document.querySelector('.an-fm [data-a=fm-stop]'); if (b) b.click(); });
  await f.click('.an-fm [data-a=fm-play][data-sid="' + sid + '"]');
}
const closeSheetTop = (f) => f.evaluate(() => { const b = document.querySelector('#ansheet .an-sh-h [data-a=close]'); if (b) b.click(); });

async function phone() {
  console.log('\n手機 390×844');
  const { ctx, p, errs } = await open(390, 844);
  // ---- 準備：一位角色（江嶼）整理成帳號、醒著；兩集之間的間隔調短 ----
  await createChar(p, '江嶼', {});
  await api(p, '/api/an/tick', { body: { sync: true, syncOnly: true } });
  const acc = await db(p, "SELECT id, name, habit FROM an_accounts WHERE mine = 1 AND active = 1");
  const host = (acc.find((a) => a.name === '江嶼') || {}).id;
  ok(!!host, '（準備）角色整理成 ANGEL.NET 帳號', acc.map((a) => a.name));
  for (const a of acc) { const h = JSON.parse(a.habit || '{}'); h.sleep = null; await run(p, 'UPDATE an_accounts SET habit = ? WHERE id = ?', JSON.stringify(h), a.id); }
  ok((await api(p, '/api/an/rooms?kind=chat&limit=1')).status===200, '先確認已載入房間介面，再縮短測試間隔');
  await p.evaluate(() => { YWAngelRoom.FM.gap = 300; });

  // ---- 1 「直播」分頁多了「電台」子頁；空的；開電台 ----
  let f = await openAngel(p);
  await fast(f);
  await liveTab(f);
  const subs = await f.$$eval('#anmain .an-subs [data-sub]', (b) => b.map((x) => x.textContent));
  ok(JSON.stringify(subs) === JSON.stringify(['直播', '電台']), '「直播」分頁有「直播」「電台」兩個子頁按鈕', subs);
  await fmSub(f);
  const intro=await f.textContent('#anmain .an-lv-intro');
  ok(/還沒有電台/.test(await f.textContent('#anmain')) && /自己主持/.test(intro) &&
    /字幕和原創曲/.test(intro) && /角色稿.*AI 生成/.test(intro) && /網易雲歌曲找不到時會跳過/.test(intro),
    '空清單區分自己主持和 AI 主持，缺少網易雲曲目時會跳過');
  ok(/晴雨之間.*9 首.*免模型額度/.test(await f.textContent('#anmain [data-a=fm-album]')),
    '空清單仍有九首原創曲可選');
  ok(/今天電台用了 0\/6 次模型/.test(await f.textContent('#anmain .an-lv-intro')), '列表寫今天電台用了幾次（0/6）', await f.textContent('#anmain .an-lv-intro'));
  await layout(f, '電台列表（空）', '#anroot');
  await shot(p, f, 'phone-fm-empty');
  await f.click('#anmain .an-lv-head [data-a=fm-new]');
  await f.waitForSelector('#ansheet #an-fm-t');
  const picks = await f.$$eval('#ansheet [data-acc]', (b) => b.map(x=>({id:x.dataset.acc,name:x.textContent})));
  ok(picks.length===2 && picks.some(v=>v.id===host&&/江嶼/.test(v.name)) &&
    picks.some(v=>v.id==='me'&&/自己主持/.test(v.name)), '主持人只列自己的角色與本人', picks);
  await f.click('#ansheet [data-acc=me]');
  ok(await f.isVisible('#ansheet [data-manual-note]')&&!await f.isVisible('#ansheet [data-model-note]'),
    '自己主持不要求設定模型');
  await f.click('#ansheet [data-acc="' + host + '"]');
  ok(await f.isVisible('#ansheet [data-model-note]')&&!await f.isVisible('#ansheet [data-manual-note]'),
    '改回角色主持再次說明模型額度');
  await f.click('#ansheet [data-go]');
  ok(/幫電台取個名字/.test(await f.textContent('#ansheet [data-err]')), '沒取名字：照實提醒，不送出');
  await f.fill('#an-fm-t', '深夜暗房電台');
  await f.fill('#an-fm-p', '底片和夜裡的歌');
  await sleep(400);   // 剛按過「開電台」的縮放動畫結束再量
  await layout(f, '開電台', '#ansheet');
  await shot(p, f, 'phone-fm-new');
  await f.click('#ansheet [data-go]');
  await f.waitForSelector('.an-fm .an-fm-stage');
  const rid = (await fmState(f) || {}).id;
  ok(!!rid, '開了電台就直接進到電台頁', rid);
  const room = (await api(p, '/api/an/rooms/' + rid)).body.room || {};
  ok(room.kind === 'radio' && room.host && room.host.id === host, '電台是 kind radio 的房間、主持人是江嶼', [room.kind, room.host && room.host.name]);

  // ---- 2 沒有模型：照實說，0 集、假模型 0 次 ----
  await until(async () => (await fmNote(f) || {}).kind === 'no-model', '沒有模型：說明列寫「還沒有可用的模型」');
  await f.click('.an-fm [data-a=fm-air]');
  await until(async () => !(await fmState(f)).airing, '沒有模型：按「播一集」很快就回來');
  let note = await fmNote(f);
  ok(note && note.kind === 'no-model' && /還沒有可用的模型/.test(note.t) && note.acts.some((a) => /^fix-ai:去設定 AI/.test(a)), '沒有模型：照實說＋「去設定 AI」按鈕', note);
  ok((await fmShows(p, rid)).shows.length === 0 && LLM.calls.length === 0, '沒有模型：0 集、假模型 0 次呼叫（沒有範本稿）');
  ok(/還沒有節目/.test(await f.textContent('.an-fm [data-player]')), '沒有模型：播放器照實說還沒有節目');
  ok(await f.evaluate(() => document.getElementById('ansheet').classList.contains('an-lv-full')), '手機：電台是全高的抽屜');
  await layout(f, '電台（沒有模型）', '#ansheet');
  await shot(p, f, 'phone-fm-nomodel');

  // ---- 3 歌單：搜尋網易雲、加一首 ----
  await f.click('.an-fm [data-a=fm-picks]');
  await f.waitForSelector('#ansheet #an-fm-q');
  await f.fill('#an-fm-q', '晴天');
  const tq = Date.now();
  await f.click('#ansheet [data-q]');
  await until(() => f.evaluate(() => document.querySelectorAll('#ansheet [data-found] [data-pick]').length === 2), '歌單：網易雲找到 2 首');
  ok(ncmSince(tq).some((r) => /\/api\/search$/.test(r.path) && r.q === '晴天'), '歌單的搜尋真的問了網易雲（YWNcmClient.search）', ncmSince(tq));
  ok(/網易雲找到 2 首/.test(await f.textContent('#ansheet [data-qmsg]')), '歌單：寫出找到幾首');
  await layout(f, '歌單（搜尋結果）', '#ansheet');
  await f.click('#ansheet [data-found] [data-pick="186016"]');
  await until(() => f.evaluate(() => !!document.querySelector('#ansheet [data-pick="186016"][data-on="false"]')), '歌單：《晴天》加進來了（變成「拿掉」）');
  ok(/1\/30 首/.test(await f.textContent('#ansheet')), '歌單：1/30 首');
  const st0 = await fmShows(p, rid);
  ok(st0.picks.length === 1 && st0.picks[0].ncm === 186016 && st0.picks[0].title === '晴天', '後端記下網易雲的歌（id 186016、晴天）', st0.picks);
  await shot(p, f, 'phone-fm-picks');
  await closeSheetTop(f);
  await f.waitForSelector('.an-fm .an-fm-stage');
  ok(/歌單 1 首/.test(await f.textContent('.an-fm [data-bar]')), '回到電台：歌單 1 首', await f.textContent('.an-fm [data-bar]'));

  // ---- 4 接上假模型、播一集：每一段標「AI 生成」＋根據；TA 沒有雲端聲音時照實說改用系統朗讀；接著放真的歌 ----
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'fm-test-dummy', model: 'fm-test-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  await ttsHook(p, 'watch');
  await f.fill('#an-fm-ask', '想聽底片的事');
  const tAir = Date.now();
  await f.click('.an-fm [data-a=fm-air]');
  await until(async () => (await fmState(f)).show, '有模型：寫好一集，直接開始播', 20000);
  ok(LLM.calls.length === 1, '一集只呼叫一次模型', LLM.calls.length);
  const sys1 = (LLM.calls[0] || {}).sys || '';
  ok(/1\. 《晴天》/.test(sys1) && /想聽底片的事/.test(sys1) && /深夜暗房電台/.test(sys1), '提示裡有歌單的歌、你的留言、電台名稱', sys1.slice(0, 400));
  let fs = await fmShows(p, rid);
  const show1 = fs.shows[0];
  ok(fs.shows.length === 1 && show1.gen === 'ai' && show1.genLabel === 'AI 生成' && show1.ask === '想聽底片的事', '存成一集：gen=ai、「AI 生成」、記著你的留言', show1);
  ok(show1.segs.length === 3 && show1.segs.every((g) => g.gen === 'ai' && g.genLabel === 'AI 生成' && /^根據：/.test(g.basis) && g.who === host), '每一段都是主持人的 AI 生成、附根據', show1.segs.map((g) => [g.genLabel, g.basis]));
  const songSeg = show1.segs.find((g) => g.song);
  ok(songSeg && songSeg.song.title === '晴天' && songSeg.song.ncm === 186016 && /你加進這個電台/.test(songSeg.song.fromLabel || ''), '放的歌是歌單裡那首網易雲的歌（不是編的）', songSeg && songSeg.song);
  ok(fs.day.used === 1, '今天用了 1 次', fs.day);
  await until(async () => (await ttsLog(p)).real.length > 0, '主持人朗讀先問了 /api/tts');
  const real = (await ttsLog(p)).real;
  await until(() => f.evaluate(() => /TA 還沒有設定雲端聲音|TA 的聲音這一段沒有做成/.test(document.querySelector('.an-fm [data-player]')?.innerText || '')), '沒有雲端聲音：照實說改用系統朗讀');
  console.log('    （真的 /api/tts 回 ' + JSON.stringify(real) + '）');
  ok(await f.evaluate(() => [...document.querySelectorAll('.an-fm [data-player] .an-gen')].every((x) => x.textContent === 'AI 生成') && document.querySelectorAll('.an-fm [data-player] .an-gen').length >= 1), '播放器上每一段標「AI 生成」');
  await shot(p, f, 'phone-fm-talk');
  await until(async () => { const s = await fmState(f); return s.phase === 'song' && s.song === 'playing'; }, '主持完接著放《晴天》', 20000);
  const au = await f.evaluate(() => { const a = document.querySelector('.an-fm audio[data-k=s]'); return { src: a.getAttribute('src'), paused: a.paused }; });
  ok(/\/fmncm\/audio\/186016\.wav$/.test(au.src || '') && !au.paused, '放的是網易雲給的那首（id 186016）的播放地址', au);
  ok(/《晴天》/.test(await f.textContent('.an-fm .an-fm-song')) && /網易雲 · 播放中/.test(await f.textContent('.an-fm .an-fm-song')), '歌卡寫《晴天》、網易雲 · 播放中');
  // 展開這一集的節目單、看根據
  await f.click('.an-fm .an-fm-run > summary');
  await f.click('.an-fm .an-fm-run .an-fm-why > summary');
  const why = await f.textContent('.an-fm .an-fm-run .an-fm-why');
  ok(/AI 生成/.test(why) && /根據：/.test(why) && /不是 TA 本人說的/.test(why), '節目單：每段可以展開看「AI 生成」和根據', why);
  await layout(f, '電台（放歌中）', '#ansheet');
  await shot(p, f, 'phone-fm-song');
  await unhook(p);

  // ---- 4b TA 有聲音時：每段走 /api/tts、帶上一段 prev ----
  await ttsHook(p, 'stub');
  await f.click('.an-fm [data-voice=voice]');
  await playFrom0(f, show1.id);
  await until(async () => (await ttsLog(p)).sent.length >= 2, '雲端朗讀：前兩段都送了 /api/tts', 20000);
  const tts = (await ttsLog(p)).sent;
  ok(tts[0].characterId === host && tts[0].prev === '' && tts[0].text.indexOf('晚安') >= 0, '第一段：用主持人的聲音、沒有 prev', tts[0]);
  ok(tts[1].prev && tts[1].prev === tts[0].text && tts[1].text.indexOf('晴天') >= 0, '第二段：prev 是上一段，語氣接得上', tts[1]);
  ok(!(await f.evaluate(() => /改用系統朗讀/.test(document.querySelector('.an-fm [data-player]').innerText))), '有聲音時不顯示「改用系統朗讀」');

  // ---- 5 退出即停：放歌時關掉電台 ----
  await until(async () => { const s = await fmState(f); return s.phase === 'song' && s.song === 'playing'; }, '雲端朗讀完接著放歌', 20000);
  await f.evaluate(() => { window.__fmAud = [...document.querySelectorAll('.an-fm audio')]; });
  const tLeave = Date.now();
  const ttsN = (await ttsLog(p)).sent.length;
  await closeRoom(f);
  await sleep(600);
  const after = await f.evaluate(() => ({ st: AN.fm.state(), aud: window.__fmAud.map((a) => ({ paused: a.paused, src: a.getAttribute('src') })), speaking: !!(window.speechSynthesis && window.speechSynthesis.speaking) }));
  ok(after.st === null, '關掉電台：電台狀態清空（沒有計時器、沒有進行中的請求）', after.st);
  ok(after.aud.every((a) => a.paused && !a.src), '關掉電台：歌和朗讀的音檔都停了、放掉了', after.aud);
  ok(!after.speaking, '關掉電台：系統朗讀也停了');
  await sleep(3000);
  ok(ncmSince(tLeave + 50).length === 0, '關掉之後：沒有任何網易雲請求', ncmSince(tLeave + 50));
  ok((await ttsLog(p)).sent.length === ttsN, '關掉之後：沒有任何朗讀請求');
  await unhook(p);
  ok(!(await reqs(f, tLeave + 50)).some((r) => /\/fm(\/|$)/.test(r)), '關掉之後：沒有電台的請求', await reqs(f, tLeave + 50));
  ok(await f.evaluate(() => [...document.querySelectorAll('audio')].every((a) => a.paused)), '關掉之後：頁面上沒有在出聲的音檔');

  // ---- 5b 外殼把畫面收起來（wos:park）先停，回來（wos:unpark）接著放 ----
  await liveTab(f).catch(() => {});
  await f.waitForSelector('#anmain [data-a=fm-open][data-id="' + rid + '"]');
  ok(await f.evaluate((rid) => !!document.querySelector('#anmain [data-a=fm-open][data-id="' + rid + '"] .an-lv-pill.fm'), rid), '列表的「播出中」有這個電台');
  await layout(f, '電台列表', '#anroot');
  await shot(p, f, 'phone-fm-list');
  await openRow(f, rid);
  await f.click('.an-fm [data-a=fm-play][data-sid="' + show1.id + '"]');
  await until(async () => { const s = await fmState(f); return s.phase === 'song' && s.song === 'playing'; }, '再打開：放到歌', 20000);
  await f.evaluate(() => window.dispatchEvent(new CustomEvent('wos:park')));
  await sleep(500);
  const parked = await f.evaluate(() => ({ st: AN.fm.state(), paused: document.querySelector('.an-fm audio[data-k=s]').paused }));
  ok(parked.st && !parked.st.playing && !parked.st.timer && !parked.st.busy && parked.paused, '外殼收起畫面：歌停、計時器和請求都清掉', parked);
  const tPark = Date.now();
  await sleep(1500);
  ok(ncmSince(tPark).length === 0, '收起來的時候沒有網易雲請求');
  await f.evaluate(() => window.dispatchEvent(new CustomEvent('wos:unpark')));
  await until(async () => { const s = await fmState(f); return s.playing && s.phase === 'song' && !(await f.evaluate(() => document.querySelector('.an-fm audio[data-k=s]').paused)); }, '回到畫面：剛才那首接著放');

  // ---- 6 寫到一半就離開：請求取消、這一集沒有存 ----
  await playFrom0(f, show1.id).catch(() => {});
  await f.click('.an-fm [data-a=fm-stop]');
  LLM.delay = 4000;
  const n0 = LLM.calls.length, tMid = Date.now();
  await f.click('.an-fm [data-a=fm-air]');
  await until(() => LLM.calls.length > n0, '寫到一半：模型被叫了');
  ok(await f.evaluate(() => /正在寫這一集/.test(document.querySelector('.an-fm [data-a=fm-air]').textContent)), '寫的時候按鈕寫「正在寫這一集…」');
  await closeRoom(f);
  await sleep(5500);
  LLM.delay = 0;
  const mid = await f.evaluate((t) => (window.__spy || []).filter((e) => e.at >= t && /\/fm$/.test(e.path) && e.method === 'POST'), tMid);
  ok(mid.length === 1 && mid[0].aborted, '離開電台：寫到一半的請求取消了', mid);
  fs = await fmShows(p, rid);
  ok(fs.shows.length === 1, '離開電台：寫到一半的那一集沒有存', fs.shows.map((s) => s.title));

  // ---- 7 刪除一集（軟刪除）→ 復原 ----
  await liveTab(f).catch(() => {});
  await f.waitForSelector('#anmain [data-a=fm-open][data-id="' + rid + '"]');
  await openRow(f, rid);
  await f.click('.an-fm [data-a=fm-del][data-sid="' + show1.id + '"]');
  await f.waitForSelector('.an-fm .an-fm-gone [data-a=fm-undo]');
  const gone = await db(p, 'SELECT deleted_at FROM an_shows WHERE id = ?', show1.id);
  ok(gone.length === 1 && gone[0].deleted_at > 0, '刪除是軟刪除：資料還在、記下刪除時間', gone);
  ok((await fmShows(p, rid)).shows.length === 0 && (await fmShows(p, rid, '?deleted=1')).shows.length === 1, '刪掉的不在節目單、在「最近刪除」');
  ok(/最近刪除 1 集/.test(await f.textContent('.an-fm [data-bar]')), '工具列出現「最近刪除 1 集」');
  await layout(f, '刪除一集', '#ansheet');
  await shot(p, f, 'phone-fm-deleted');
  await f.click('.an-fm .an-fm-gone [data-a=fm-undo]');
  await f.waitForSelector('.an-fm [data-a=fm-play][data-sid="' + show1.id + '"]');
  ok((await fmShows(p, rid)).shows.length === 1 && (await db(p, 'SELECT deleted_at FROM an_shows WHERE id = ?', show1.id))[0].deleted_at == null, '按「復原」：回到節目單');
  // 再刪一次，從「最近刪除」復原
  await f.click('.an-fm [data-a=fm-del][data-sid="' + show1.id + '"]');
  await f.waitForSelector('.an-fm [data-a=fm-trash]');
  await f.click('.an-fm [data-a=fm-trash]');
  await f.waitForSelector('#ansheet [data-undo="' + show1.id + '"]');
  await layout(f, '最近刪除', '#ansheet');
  await shot(p, f, 'phone-fm-trash');
  await f.click('#ansheet [data-undo="' + show1.id + '"]');
  await until(() => f.evaluate(() => /沒有刪掉的節目/.test(document.querySelector('#ansheet').innerText)), '「最近刪除」復原之後清單空了');
  await closeSheetTop(f);
  await f.waitForSelector('.an-fm [data-a=fm-play][data-sid="' + show1.id + '"]');
  ok((await fmShows(p, rid)).shows.length === 1, '從「最近刪除」復原：回到節目單');

  // ---- 8 網易雲連不上：照實說、不放別首、跳到下一段 ----
  await f.click('.an-fm [data-voice=text]');
  NCM.down = true;
  const tDown = Date.now();
  await playFrom0(f, show1.id);
  await until(async () => (await fmState(f)).song === 'fail', '網易雲連不上：歌卡標成放不了', 20000);
  const bad = await f.evaluate(() => { const s = document.querySelector('.an-fm .an-fm-song.bad'); return { t: s && s.innerText, link: s && s.querySelector('.an-fm-out') && s.querySelector('.an-fm-out').href, src: document.querySelector('.an-fm audio[data-k=s]').getAttribute('src') }; });
  ok(bad.t && /《晴天》/.test(bad.t) && /音樂來源暫時連不上/.test(bad.t), '照實說「音樂來源暫時連不上」', bad);
  ok(!bad.src, '沒有放別首（歌的音檔是空的）', bad.src);
  ok(/186016/.test(bad.link || ''), '給「在網易雲打開」這首的連結', bad.link);
  ok(ncmSince(tDown).every((r) => /186016/.test(r.q) || /health|search/.test(r.path)), '只問了這一首', ncmSince(tDown));
  await layout(f, '網易雲連不上', '#ansheet');
  await shot(p, f, 'phone-fm-ncm-down');
  await until(async () => { const s = await fmState(f); return s.i === 2 && s.phase === 'talk'; }, '停一下就跳到下一段', 10000);
  NCM.down = false;
  await f.click('.an-fm [data-a=fm-stop]');

  // ---- 9 每天上限 0：照實說並給「調整每天上限」 ----
  ok((await api(p, '/api/an/fm/cfg', { body: { dayCap: 0 } })).status === 200, '（準備）電台每天上限設成 0');
  const c0 = LLM.calls.length;
  await f.click('.an-fm [data-a=fm-air]');
  await until(async () => (await fmNote(f) || {}).kind === 'fm-off', '上限 0：說明列寫「電台的生成關著」');
  note = await fmNote(f);
  ok(/電台的生成關著/.test(note.t) && note.acts.some((a) => a === 'fm-cap:調整每天上限'), '上限 0：照實說＋「調整每天上限」', note);
  ok(LLM.calls.length === c0, '上限 0：沒有呼叫模型');
  await shot(p, f, 'phone-fm-off');
  await f.click('.an-fm [data-note] [data-a=fm-cap]');
  await f.waitForSelector('#ansheet [data-n="6"]');
  await layout(f, '每天上限', '#ansheet');
  await shot(p, f, 'phone-fm-cap');
  await f.click('#ansheet [data-n="6"]');
  await until(() => f.evaluate(() => document.querySelector('#ansheet [data-n="6"]')?.getAttribute('aria-checked') === 'true'), '上限改回 6');
  ok((await api(p, '/api/an/fm/cfg')).body.dayCap === 6, '後端存了每天上限 6');
  await closeSheetTop(f);
  await f.waitForSelector('.an-fm .an-fm-stage');
  await until(async () => !(await fmNote(f)), '改回之後說明列收起來');

  // ---- 10 停播：以前的節目照樣可以聽 ----
  await f.click('.an-fm [data-a=fm-end]');
  await f.waitForSelector('#ansheet [data-ok]');
  await f.click('#ansheet [data-ok]');
  await until(() => f.evaluate(() => /停播了/.test(document.querySelector('.an-fm [data-air]')?.innerText || '')), '停播之後照實說「停播了」');
  ok(!(await f.$('.an-fm [data-a=fm-air]')) && !!(await f.$('.an-fm [data-a=fm-play][data-sid="' + show1.id + '"]')), '停播：沒有「播一集」，以前的節目還在');
  ok((await api(p, '/api/an/rooms/' + rid + '/fm', { body: {} })).body.why === 'closed', '停播：後端不再做新節目（closed）');
  await shot(p, f, 'phone-fm-closed');
  await closeRoom(f);
  await sleep(400);
  ok(await f.evaluate(() => AN.fm.state() === null), '關掉之後沒有電台在跑');
  ok(errs.length === 0, '手機：沒有程式錯誤', errs);
  await ctx.close();
}

async function pad() {
  console.log('\niPad 820×1180');
  const { ctx, p, errs } = await open(820, 1180);
  await createChar(p, '江嶼', {});
  await api(p, '/api/an/tick', { body: { sync: true, syncOnly: true } });
  const acc = await db(p, "SELECT id, name, habit FROM an_accounts WHERE mine = 1 AND active = 1");
  const host = acc.find((a) => a.name === '江嶼').id;
  for (const a of acc) { const h = JSON.parse(a.habit || '{}'); h.sleep = null; await run(p, 'UPDATE an_accounts SET habit = ? WHERE id = ?', JSON.stringify(h), a.id); }
  await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'fm-test-dummy', model: 'fm-test-model', makeDefault: true } });
  const rid = (await api(p, '/api/an/rooms', { body: { kind: 'radio', title: '雨夜電車', host, topic: '城市夜景' } })).body.id;
  ok(!!rid, '（準備）開一個電台', rid);
  ok((await api(p, '/api/an/rooms/' + rid + '/fm/picks', { body: { song: { ncm: 186016, title: '晴天', artist: '周杰倫' }, on: true } })).status === 200, '（準備）歌單加一首');
  const made = (await api(p, '/api/an/rooms/' + rid + '/fm', { body: {} })).body;
  ok(made.made && made.show, '（準備）寫好一集', made.why);
  const f = await openAngel(p);
  await fast(f);
  await liveTab(f);
  await fmSub(f);
  await layout(f, 'iPad 電台列表', '#anroot');
  await shot(p, f, 'pad-fm-list');
  await openRow(f, rid);
  await f.click('.an-fm [data-voice=text]');
  await f.click('.an-fm [data-a=fm-play][data-sid="' + made.show.id + '"]');
  await until(async () => { const s = await fmState(f); return s.phase === 'song' && s.song === 'playing'; }, 'iPad：主持完放歌', 20000);
  await layout(f, 'iPad 電台', '#anroot');
  await shot(p, f, 'pad-fm-station');
  await f.click('.an-fm [data-a=fm-picks]');
  await f.waitForSelector('#ansheet #an-fm-q');
  await f.fill('#an-fm-q', '晴天');
  await f.click('#ansheet [data-q]');
  await until(() => f.evaluate(() => document.querySelectorAll('#ansheet [data-pick]').length >= 2), 'iPad：歌單搜尋有結果');
  await layout(f, 'iPad 歌單', '#ansheet');
  await shot(p, f, 'pad-fm-picks');
  await closeSheetTop(f);
  await sleep(500);
  // 換分頁＝離開
  const inAside = await f.evaluate(() => !!document.querySelector('#anaside .an-fm'));
  await f.evaluate(() => { if (AN.sheetOpen && AN.sheetOpen()) AN.closeSheet(true); });
  await sleep(300);
  await f.click('#annav [data-tab=feed]');
  await sleep(600);
  const st = await fmState(f);
  ok(!st || !st.playing, 'iPad：換分頁之後電台不再播（右側欄的也收起來）', { inAside, st });
  ok(await f.evaluate(() => [...document.querySelectorAll('audio')].every((a) => a.paused)), 'iPad：換分頁之後沒有在出聲的音檔');
  // 夜色
  await p.evaluate(() => { try { document.documentElement.classList.add('wk-night'); } catch (e) { /* 略過 */ } });
  await f.evaluate(() => document.documentElement.classList.add('wk-night'));
  await f.evaluate((id) => AN.fm.open(id), rid);
  await f.waitForSelector('.an-fm .an-fm-stage');
  await shot(p, f, 'pad-fm-night');
  await f.evaluate((id) => AN.openRoom && AN.openRoom(id), rid).catch(() => {});
  await sleep(400);
  ok(!!(await f.$('.an-fm .an-fm-stage')), 'iPad：深連結（AN.openRoom）指到電台時交給電台頁');
  await closeRoom(f);
  await sleep(300);
  ok(errs.length === 0, 'iPad：沒有程式錯誤', errs);
  await ctx.close();
}

/* ====================================================================================================
   深夜故事（F2）：寫一個 3000 字的故事 → 念之前先看費用 → 分段送 /api/tts（每段最多 600 字、帶上一段 prev）
   → 睡眠定時到了全部停（聲音、朗讀、請求、背景音、寫到一半的故事）→ 外殼收起這一頁時停 → 離開電台時停
   ==================================================================================================== */
// 念故事的雲端語音：外殼 YWVoiceOut.speak 用的是最上層的 window.fetch；換成測試音檔（4 秒），記下每次送了什麼
async function storyHook(p) {
  await p.evaluate(() => {
    if (window.__fmUnhook) window.__fmUnhook();
    window.__tts = []; window.__ttsReal = [];
    const of = window.fetch;
    window.fetch = function (u, o) {
      if (u === '/api/tts') {
        let b = {}; try { b = JSON.parse(o.body); } catch (e) { b = {}; }
        const e = { at: Date.now(), ...b, aborted: false };
        window.__tts.push(e);
        if (o && o.signal) o.signal.addEventListener('abort', () => { e.aborted = true; });
        return of.call(window, location.origin + '/fmncm/audio/tts-long.wav', { signal: o && o.signal });
      }
      return of.apply(this, arguments);
    };
    window.__fmUnhook = () => { window.fetch = of; delete window.__fmUnhook; };
  });
}
const voStat = (p) => p.evaluate(() => ({ speaking: window.YWVoiceOut ? YWVoiceOut.stats().speaking : -1, audios: [...document.querySelectorAll('audio')].filter((a) => !a.paused).length }));
const bgPlaying = (f) => f.evaluate(() => (window.TLSound ? TLSound.playing() : []));
async function storySetup(w, h) {
  const o = await open(w, h), p = o.p;
  await createChar(p, '江嶼', { voice: { provider: 'elevenlabs', voiceId: 'story-test-voice' } });
  await api(p, '/api/an/tick', { body: { sync: true, syncOnly: true } });
  const acc = await db(p, "SELECT id, name, habit FROM an_accounts WHERE mine = 1 AND active = 1");
  const host = (acc.find((a) => a.name === '江嶼') || {}).id;
  for (const a of acc) { const hb = JSON.parse(a.habit || '{}'); hb.sleep = null; await run(p, 'UPDATE an_accounts SET habit = ? WHERE id = ?', JSON.stringify(hb), a.id); }
  await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'fm-test-dummy', model: 'fm-test-model', makeDefault: true } });
  ok((await api(p, '/api/an/rooms?kind=chat&limit=1')).status===200, '先確認已載入房間介面，再縮短測試間隔');
  await p.evaluate(() => { YWAngelRoom.FM.gap = 300; });
  // 官方語音：當作已登入、上一句之後今天還剩 1200 字（只換掉外殼 YWOfficial 的兩個讀值，/api/tts 在上面已經換成測試音檔）
  await p.evaluate(() => { YWOfficial.voiceOn = () => true; YWOfficial.voiceLeft = () => ({ left: 1200, rc: 250 }); });
  const rid = (await api(p, '/api/an/rooms', { body: { kind: 'radio', title: '深夜書店電台', host, topic: '睡前故事' } })).body.id;
  return { ...o, host, rid };
}
async function story() {
  console.log('\n深夜故事 · 手機 390×844');
  const { ctx, p, errs, host, rid } = await storySetup(390, 844);
  ok(!!host && !!rid, '（準備）角色（有雲端聲音）、電台', [host, rid]);
  const ch = (await api(p, '/api/characters/' + host)).body || {};
  ok(ch.data && ch.data.voice && ch.data.voice.provider === 'elevenlabs', '（準備）江嶼的聲音是雲端語音', ch.data && ch.data.voice);
  const f = await openAngel(p);
  await fast(f);
  await f.evaluate(() => Object.assign(AN.fm.T, { minute: 200, fade: 1 }));   // 睡眠定時：1 分鐘＝0.2 秒（15 分＝3 秒）；背景音淡出 1 秒
  await liveTab(f);
  await fmSub(f);
  await openRow(f, rid);

  // ---- 1 深夜故事的卡片 ----
  const card = await f.textContent('.an-fm [data-story]');
  ok(/深夜故事/.test(card) && /AI 生成/.test(card) && /虛構故事/.test(card) && /和電台節目共用每天的上限（今天還能 6 次）/.test(card) && /先告訴你語音的費用/.test(card), '電台頁有「深夜故事」：標 AI 生成、說明是虛構、共用每天上限、念之前會先說費用', card);
  ok(await f.evaluate(() => document.querySelectorAll('.an-fm [data-story] [data-len]').length === 3 && document.querySelector('.an-fm [data-story] [data-len="m"]').getAttribute('aria-checked') === 'true'), '長度三個（短／中／長），預設中');
  await layout(f, '深夜故事卡片', '#ansheet');
  await f.evaluate(() => document.querySelector('.an-fm [data-story]').scrollIntoView({ block: 'center' }));
  await shot(p, f, 'story-phone-card');

  // ---- 2 很難受的主題：不交給模型 ----
  const c0 = LLM.calls.length;
  await f.fill('#an-fm-theme', '我不想活了');
  await f.click('.an-fm [data-a=fm-story]');
  await f.waitForSelector('#ansheet .an-help');
  ok(LLM.calls.length === c0 && (await fmShows(p, rid)).shows.length === 0, '很難受的主題：沒有呼叫模型、沒有存，給可以聯絡的地方');
  await closeSheetTop(f);
  await f.waitForSelector('.an-fm .an-fm-stage');
  await until(async () => (await fmNote(f) || {}).kind === 'crisis', '很難受的主題：說明列寫「先停一下」');

  // ---- 3 寫一個長的故事（3000 字）：一次模型呼叫、存成一集、放進播放器但不自己出聲 ----
  await storyHook(p);
  await f.fill('#an-fm-theme', '下雨的書店');
  await f.click('.an-fm [data-story] [data-len="l"]');
  await f.click('.an-fm [data-a=fm-story]');
  await until(async () => { const s = await fmState(f); return s && s.show && s.kind === 'story'; }, '寫好的故事放進播放器', 20000);
  const sc = LLM.calls.filter((x) => x.kind === 'story');
  ok(sc.length === 1 && /下雨的書店/.test(sc[0].sys) && /大約 3000 字/.test(sc[0].sys) && /不寫恐怖、血腥、暴力、死亡、自傷/.test(sc[0].sys), '一次模型呼叫：提示裡有你想聽的、長度約 3000 字、睡前不寫恐怖死亡自傷', sc.length);
  const fs1 = await fmShows(p, rid), st1 = fs1.shows[0];
  ok(st1 && st1.kind === 'story' && st1.gen === 'ai' && st1.chars >= 2900 && st1.chars <= 3200 && st1.ask === '下雨的書店', '存成一集：kind story、AI 生成、' + (st1 && st1.chars) + ' 字、記著你想聽的', st1 && [st1.kind, st1.chars, st1.ask]);
  ok(st1.segs.length >= 5 && st1.segs.every((g) => Array.from(g.text).length <= 600 && g.genLabel === 'AI 生成' && /^根據：/.test(g.basis)), '分成 ' + st1.segs.length + ' 段，每段最多 600 字、標 AI 生成＋根據', st1.segs.map((g) => Array.from(g.text).length));
  const s1 = await fmState(f);
  ok(!s1.playing && (await ttsLog(p)).sent.length === 0, '寫好之後不自己出聲（按播放才念），沒有任何 /api/tts');
  const row = await f.textContent('.an-fm [data-shows] .an-fm-show');
  ok(/深夜故事/.test(row) && /AI 生成/.test(row) && /你想聽的：下雨的書店/.test(row) && /字/.test(row), '節目單那一列：深夜故事、AI 生成、你想聽的、字數', row);
  ok(/深夜故事/.test(await f.textContent('.an-fm [data-player] .an-fm-ttl')), '播放器標「深夜故事」');
  ok((await fmShows(p, rid)).day.used === 1, '和電台共用每天上限：今天用了 1 次');
  await layout(f, '故事寫好了', '#ansheet');
  await f.evaluate(() => document.querySelector('.an-fm [data-player]').scrollIntoView({ block: 'start' }));
  await shot(p, f, 'story-phone-ready');

  // ---- 4 用 TA 的聲音念：先看費用（段數、虹幣、今天剩的字數），按了才念 ----
  await f.click('.an-fm [data-voice=voice]');
  await f.click('.an-fm [data-a=fm-toggle]');
  await f.waitForSelector('#ansheet [data-cost=voice]');
  const cost = await f.textContent('#ansheet .an-fm-cost');
  ok(new RegExp('分成 ' + st1.segs.length + ' 段').test(cost) && /每段最多 600 字/.test(cost) && new RegExp('最多約 ' + (st1.segs.length * 250) + ' 虹幣').test(cost) && /以錢包明細為準/.test(cost), '費用：段數、每段 250 虹幣、這個故事最多約 ' + (st1.segs.length * 250) + ' 虹幣（以錢包明細為準）', cost);
  ok(/還剩 1200 字/.test(cost) && /比剩下的多/.test(cost) && /每天最多 20000 字/.test(cost), '今天剩的字數：1200 字，故事比剩下的多時照實說', cost);
  ok((await ttsLog(p)).sent.length === 0 && !(await fmState(f)).playing, '還沒按「知道費用了」：沒有送任何雲端語音');
  ok(await f.evaluate(() => [...document.querySelectorAll('#ansheet [data-cost]')].map((b) => b.textContent).join('|') === '知道費用了，用 TA 的聲音念|改用系統朗讀（免費）|只看文字'), '三個選擇：用 TA 的聲音念、改用系統朗讀（免費）、只看文字');
  await layout(f, '念故事的費用', '#ansheet');
  await shot(p, f, 'story-phone-cost');
  await f.click('#ansheet [data-cost=voice]');
  await until(async () => (await ttsLog(p)).sent.length >= 2, '按了才念：一段一段送 /api/tts', 25000);
  let sent = (await ttsLog(p)).sent;
  ok(sent[0].characterId === host && !sent[0].prev && Array.from(sent[0].text).length <= 600, '第一段：TA 的聲音、最多 600 字、沒有 prev', [sent[0].characterId, Array.from(sent[0].text).length, sent[0].prev]);
  ok(sent[1].prev && sent[1].prev === sent[0].text.slice(-240) && Array.from(sent[1].text).length <= 600, '第二段：prev 是上一段（最後 240 字），語氣接得上', [sent[1].prev && sent[1].prev.slice(0, 30), Array.from(sent[1].text).length]);
  ok((await voStat(p)).speaking === 1 && (await fmState(f)).vo, '念的時候用外殼的 YWVoiceOut（一次只念一段）');
  ok(/an-fm-tale/.test(await f.evaluate(() => document.querySelector('.an-fm .an-fm-now .an-txt').className)), '播放器照段落顯示故事');
  await layout(f, '念故事中', '#ansheet');
  await shot(p, f, 'story-phone-reading');
  // 念到最後：每段都送了、每段都帶上一段 prev（為了不等，把後面幾段直接跳過去）
  const overlap = [];
  for (let k = 2; k < st1.segs.length; k++) {
    await f.click('.an-fm [data-a=fm-next]');
    await until(async () => (await ttsLog(p)).sent.length >= k + 1, '第 ' + (k + 1) + ' 段送出', 15000);
    await sleep(250);
    overlap.push((await voStat(p)).speaking);
  }
  sent = (await ttsLog(p)).sent;
  ok(sent.length === st1.segs.length && sent.every((x) => Array.from(x.text).length <= 600) && sent.slice(1).every((x, k) => x.prev === sent[k].text.slice(-240)), '3000 字的故事分成 ' + sent.length + ' 段送出，每段最多 600 字、第二段起每段都帶上一段 prev', sent.map((x) => [Array.from(x.text).length, !!x.prev]));
  ok(overlap.every((n) => n <= 1), '跳到下一段時，上一段先停掉（外殼同時最多念一段）', overlap);
  await f.click('.an-fm [data-a=fm-stop]');
  await sleep(300);
  ok((await voStat(p)).speaking === 0, '按停止：外殼沒有在念');

  // ---- 5 睡眠定時（15 分＝測試的 3 秒）＋背景音：時間到全部停 ----
  await f.click('.an-fm [data-a=fm-night]');
  await f.waitForSelector('#ansheet [data-sleep="15"]');
  await f.click('#ansheet [data-bg="rainlight"]');
  await f.click('#ansheet [data-sleep="15"]');
  ok(/會在 \d+:\d\d 停/.test(await f.textContent('#ansheet .an-fm-night')), '睡眠定時：寫出幾點停');
  await layout(f, '睡眠定時與背景音', '#ansheet');
  await shot(p, f, 'story-phone-night');
  await closeSheetTop(f);
  await f.waitForSelector('.an-fm .an-fm-stage');
  ok(/定時 \d+:\d\d 停 · 細雨/.test(await f.textContent('.an-fm [data-bar]')), '工具列寫「定時 幾點 停 · 細雨」', await f.textContent('.an-fm [data-bar]'));
  const n5 = (await ttsLog(p)).sent.length;
  await f.click('.an-fm [data-a=fm-play][data-sid="' + st1.id + '"]');
  ok(!(await f.$('#ansheet [data-cost]')), '看過費用的故事：不再問一次');
  await until(async () => (await ttsLog(p)).sent.length > n5 && (await bgPlaying(f)).includes('rainlight'), '開始念，背景音（細雨）一起響', 10000);
  await until(async () => (await fmState(f)).slept, '睡眠定時到了', 10000);
  const tSlept = Date.now();
  const sl = await fmState(f), vs = await voStat(p);
  ok(!sl.playing && !sl.show && !sl.vo && !sl.sleepT && !sl.timer && !sl.busy, '睡眠定時到了：播放器清掉、沒有在念、沒有計時器、沒有進行中的請求', sl);
  ok(vs.speaking === 0 && vs.audios === 0, '睡眠定時到了：外殼和電台都沒有在出聲的音檔', vs);
  ok(await f.evaluate(() => [...document.querySelectorAll('audio')].every((a) => a.paused) && !(window.speechSynthesis && window.speechSynthesis.speaking)), '睡眠定時到了：系統朗讀也停了');
  ok(/睡眠定時到了/.test(await f.textContent('.an-fm [data-player]')), '播放器寫「睡眠定時到了…晚安」');
  await sleep(2600);
  ok((await bgPlaying(f)).length === 0, '背景音淡出、停了');
  ok((await ttsLog(p)).sent.filter((x) => x.at > tSlept).length === 0 && !(await reqs(f, tSlept)).some((r) => /\/fm/.test(r)), '之後沒有任何朗讀或電台的請求', await reqs(f, tSlept));
  await shot(p, f, 'story-phone-slept');
  // 睡眠定時到了也會取消寫到一半的故事（不存）
  await f.click('.an-fm [data-a=fm-night]');
  await f.waitForSelector('#ansheet [data-sleep="15"]');
  await f.click('#ansheet [data-bg=""]');
  await f.click('#ansheet [data-sleep="15"]');
  await closeSheetTop(f);
  await f.waitForSelector('.an-fm .an-fm-stage');
  LLM.delay = 6000;
  const tW = Date.now(), cnt0 = (await fmShows(p, rid)).count;
  await f.fill('#an-fm-theme', '星星');
  await f.click('.an-fm [data-a=fm-story]');
  ok(/正在寫故事/.test(await f.textContent('.an-fm [data-a=fm-story]')) && await f.evaluate(() => document.querySelector('.an-fm [data-a=fm-air]').disabled), '寫故事的時候：按鈕寫「正在寫故事…」，「播一集」也先不能按');
  await until(async () => (await fmState(f)).slept, '寫的時候睡眠定時到了', 10000);
  await sleep(6500);
  LLM.delay = 0;
  const mid = await f.evaluate((t) => (window.__spy || []).filter((e) => e.at >= t && /\/fm\/story$/.test(e.path)), tW);
  ok(mid.length === 1 && mid[0].aborted, '睡眠定時到了：寫到一半的故事請求取消', mid);
  ok((await fmShows(p, rid)).count === cnt0, '寫到一半的故事沒有存');

  // ---- 6 外殼把這一頁收起來（wos:park）：念到一半的馬上停，收著的時候不再送請求 ----
  await f.click('.an-fm [data-a=fm-play][data-sid="' + st1.id + '"]');
  await until(async () => (await voStat(p)).speaking === 1, '再念一次（不用再看費用）', 10000);
  await f.evaluate(() => window.dispatchEvent(new CustomEvent('wos:park')));
  await sleep(500);
  const pk = await fmState(f), pv = await voStat(p), tPk = Date.now();
  ok(pk && !pk.playing && !pk.vo && !pk.timer && pv.speaking === 0 && pv.audios === 0, '外殼收起來：念到一半的停了、沒有在出聲', { pk, pv });
  await sleep(2000);
  ok((await ttsLog(p)).sent.filter((x) => x.at > tPk).length === 0, '收著的時候沒有任何朗讀請求');
  await f.evaluate(() => window.dispatchEvent(new CustomEvent('wos:unpark')));
  await until(async () => (await fmState(f)).playing && (await voStat(p)).speaking === 1, '回到畫面：從這一段接著念');

  // ---- 7 離開電台：全部停 ----
  await f.click('.an-fm [data-a=fm-night]');
  await f.waitForSelector('#ansheet [data-bg="wavesoft"]');
  await f.click('#ansheet [data-bg="wavesoft"]');
  await f.click('#ansheet [data-sleep=""]');
  await closeSheetTop(f);
  await until(async () => (await fmState(f)).playing && (await bgPlaying(f)).includes('wavesoft') && (await voStat(p)).speaking === 1, '念著、背景音（海浪）響著', 10000);
  const tLv = Date.now();
  await closeRoom(f);
  await sleep(600);
  const lv = await voStat(p);
  ok((await fmState(f)) === null && lv.speaking === 0 && lv.audios === 0, '離開電台：狀態清空、外殼沒有在念、沒有在出聲的音檔', lv);
  await sleep(2600);
  ok((await bgPlaying(f)).length === 0, '離開電台：背景音停了');
  ok((await ttsLog(p)).sent.filter((x) => x.at > tLv).length === 0 && !(await reqs(f, tLv + 50)).some((r) => /\/fm/.test(r)), '離開之後：沒有朗讀或電台的請求');
  await unhook(p);
  ok(errs.length === 0, '深夜故事（手機）：沒有程式錯誤', errs);
  await ctx.close();
}
async function storyPad() {
  console.log('\n深夜故事 · iPad 820×1180');
  const { ctx, p, errs, rid } = await storySetup(820, 1180);
  const made = (await api(p, '/api/an/rooms/' + rid + '/fm/story', { body: { theme: '會發光的貓', len: 'm' } })).body;
  ok(made.made && made.show && made.show.kind === 'story', '（準備）寫好一個故事', made.why);
  const f = await openAngel(p);
  await fast(f);
  await liveTab(f);
  await fmSub(f);
  await openRow(f, rid);
  await layout(f, 'iPad 電台（有故事）', '#anroot');
  await f.evaluate(() => document.querySelector('.an-fm [data-story]').scrollIntoView({ block: 'center' }));
  await shot(p, f, 'story-pad-card');
  await storyHook(p);
  await f.click('.an-fm [data-voice=voice]');
  await f.click('.an-fm [data-a=fm-play][data-sid="' + made.show.id + '"]');
  await f.waitForSelector('#ansheet [data-cost=voice]');
  await layout(f, 'iPad 念故事的費用', '#anroot');
  await shot(p, f, 'story-pad-cost');
  await f.click('#ansheet [data-cost=system]');
  await sleep(800);
  const sys = await fmState(f);
  ok((await ttsLog(p)).sent.length === 0 && sys.show === made.show.id && (sys.playing || sys.phase === 'end'), '選「改用系統朗讀（免費）」：沒有送雲端語音，照樣念', sys);
  ok(await f.evaluate(() => document.querySelector('.an-fm [data-voice=system]').getAttribute('aria-pressed') === 'true'), '朗讀方式切到「系統朗讀」');
  await f.click('.an-fm [data-a=fm-night]');
  await f.waitForSelector('#ansheet [data-sleep="30"]');
  await layout(f, 'iPad 睡眠定時', '#anroot');
  await shot(p, f, 'story-pad-night');
  await closeSheetTop(f);
  await closeRoom(f);
  await sleep(400);
  ok(await f.evaluate(() => AN.fm.state() === null), 'iPad：關掉之後沒有電台在跑');
  await unhook(p);
  ok(errs.length === 0, '深夜故事（iPad）：沒有程式錯誤', errs);
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--autoplay-policy=no-user-gesture-required'] });
try { await phone(); await pad(); await story(); await storyPad(); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
