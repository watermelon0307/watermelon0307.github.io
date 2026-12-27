#!/usr/bin/env node
/* TA 的手機 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法
     node tools/char-test/ta-phone.e2e.mjs                       全部跑一次（390×844 手機、820×1180 平板）
     TAPHONE_SHOTS=資料夾 node tools/char-test/ta-phone.e2e.mjs   截圖存到指定資料夾（沒給就放系統暫存）
   做的事：自己開一個只送本專案檔案的本機伺服器；除了本機和測試自己假造的網址（.invalid），其他網路一律擋掉（不連外）。
     1. 沒有接上 AI（手機 390 寬）：手機裡看不到任何範本（rv 那十首歌、範本照片說明、範本聊天）；每一塊不是標了
        「AI 生成」／「依資料整理」，就是說實話的「這次沒有接上 AI」，「重試」「去設定 AI」「去設定生圖服務」都是真的按鈕。
        相冊（生圖服務的照片、讀不到的圖、聊天裡的文字照片、手機裡 AI 寫的文字照片、「回到聊天看這張」）、
        音樂（最近常聽、分享過、一起聽過、試聽）、日記都走一遍。
     2. 上鎖的手機「向 TA 申請查看」：沒有接上 AI 時只有一行系統通知，不替 TA 編一句話；聊天裡也只記那一行。
     3. 接上假的模型（只在測試瀏覽器裡）：AI 第一次沒有回應 → 說實話；按「重試」→ 這次寫好了，標「AI 生成」，次數少一次；
        AI 寫好的那一塊再重試不會被蓋掉、不扣次數；重試還是失敗會照實說；一天 3 次用完就停。
     3b. 行事曆、動態：/phone/open 收得下、上鎖和養成門檻擋得住；行事曆只排真的紀錄（生日、你的計畫、TA 的提醒、待辦、AI 寫的日記和行程），
        每一筆的來源跟 GET /api/life/calendar?char=TA 一樣；關掉「讓 TA 知道你的行程」後你自己記的待辦不在 TA 的行事曆，照實說並給「打開設定」；
        週／月切換、點了去真的地方（翻開日記、回到聊天）；動態兩個分頁、每一則標來源；沒接上 AI 時的範本不列出（只說有幾則）、
        ANGEL.NET 只列公開的；「看這則」直接在 ANGEL.NET 打開那一則、「在朋友圈打開」「在 ANGEL.NET 打開」（TA 的個人頁）、
        朋友圈看不到 TA 時照實說原因。
     4. 平板 820×1180：同樣的畫面（含行事曆、動態）。
     每一個畫面都檢查：手機和平板都不能左右捲動，看得到的按鈕都至少 44×44。
   需要 Playwright（Chromium）：本機沒有的話 npm i --no-save playwright && npx playwright install chromium。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.TAPHONE_SHOTS ? resolve(process.env.TAPHONE_SHOTS) : mkdtempSync(join(tmpdir(), 'ta-phone-'));
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 範本的歌、照片說明、聊天：跟後端認範本用的是同一份（yw-taphone.js），不另外抄一份
const TP = createRequire(import.meta.url)(join(ROOT, 'yw-taphone.js'));
const TPL_WORDS = [].concat(TP.TPL.songs.map((s) => s.title), TP.TPL.captions, TP.TPL.npc.filter((x) => x.length >= 4), TP.TPL.aichat.filter((x) => x.length >= 5));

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

/* ---------- 假造的網址：試聽音檔、壞掉的圖片、假的 AI 模型（全部只在這個測試的瀏覽器裡） ---------- */
const AUDIO_HOST = 'audio.taphone.invalid', IMG_HOST = 'img.taphone.invalid', MOCK_HOST = 'llm.taphone.invalid';
const PREVIEW = 'https://' + AUDIO_HOST + '/preview.wav';
function wav(sec) {   // 一段安靜的 PCM 音檔（8kHz、16 位元、單聲道），讓 <audio> 真的播得起來
  const n = Math.round(8000 * sec), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 9) * 40), 44 + i * 2);
  return b;
}
const WAV = wav(6);
// 假的模型：寫「手機裡今天的內容」那一題時，MODEL.day === 'ok' 才回合格的 JSON；其他要 JSON 的一律回 {}（＝AI 沒寫好）
const MODEL = { day: 'fail', calls: [] };
const DAY_JSON = {
  memos: [{ title: '週末要買的', body: '貓砂\n燕麥奶\n三號電池' }, { title: '提案第三頁', body: '數字再對一次，週四前寄出' }, { title: '想送的禮物', body: '那家店的手工馬克杯' }, { title: '回電話', body: '房東說熱水器週五來修' }],
  searches: ['附近營業到很晚的書店', '手沖咖啡 磨豆 粗細', '週末 會下雨嗎', '溫泉 一日遊 推薦'],
  playlist: [{ title: '海邊的錄音帶', artist: '測試樂團', why: '早上通勤聽' }, { title: '慢車站', artist: '測試樂團', why: '下雨天適合' }, { title: '凌晨兩點的便利商店', artist: '假想歌手', why: '加班回家的路上' },
    { title: '紙飛機', artist: '假想歌手', why: '想起以前的事' }, { title: '晚安練習曲', artist: '練習生', why: '睡前聽' }]
};
async function mockModel(ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'taphone-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], all = msgs.map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
    const isDay = /手機裡今天的內容/.test(all), wantsJson = !!body.response_format || /JSON/.test(all);
    MODEL.calls.push(isDay ? 'day' : wantsJson ? 'json' : 'text');
    const text = isDay ? (MODEL.day === 'ok' ? JSON.stringify(DAY_JSON) : '{}') : wantsJson ? '{}' : '嗯，我在。';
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
async function open(w, h, opt) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', timezoneId: 'Asia/Shanghai', colorScheme: 'light', serviceWorkers: 'block', hasTouch: w >= 700 });
  // 不連外：本機以外的網址全部擋掉；下面兩個假造的網址例外（後登記的先比對）
  await ctx.route((u) => !u.href.startsWith(BASE) && !/^(data|blob):/.test(u.href), (r) => r.abort());
  await ctx.route('**/' + AUDIO_HOST + '/**', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'audio/wav', 'access-control-allow-origin': '*' }, body: WAV }));
  if (opt && opt.model) await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.guide.offer.v1': '1', 'warmth.beta.welcome.v1': '1', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  if (process.env.TAPHONE_AT) await p.clock.install({ time: new Date(process.env.TAPHONE_AT) });
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && window.YWVecMemApp && YWVecMemApp.db && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 90000 });
  await sleep(1500);
  return { ctx, p, errs };
}
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
async function mkChar(p, name, data) {
  const r = await api(p, '/api/characters', { body: { name, data: Object.assign({ age: 27, relation: '朋友', persona: '溫和、愛拍照的插畫師', occupation: '插畫師', likes: ['抹茶', '散步'], growth: { enabled: false }, privacyLock: { phone: false, diary: false } }, data || {}) } });
  if (r.status !== 200 || !r.body || !r.body.character) throw new Error('建立角色失敗：' + JSON.stringify(r));
  return { id: r.body.character.id, conv: r.body.conversationId, name };
}
/** 最上面那一層視窗裡的頁面（外殼把關掉的頁面留著，同一頁可能有兩個 frame） */
async function topFrame(p, name) {
  for (let i = 0; i < 150; i++) {
    for (const f of p.frames()) {
      if (f.url().indexOf('/os/' + name) < 0) continue;
      const el = await f.frameElement().catch(() => null);
      if (el && await el.evaluate((n) => !!n.closest('.wos-win.top')).catch(() => false)) return f;
    }
    await sleep(100);
  }
  throw new Error('沒有打開 ' + name);
}
const topPage = (p) => p.evaluate(() => { const w = document.querySelector('.wos-win.top'); return w ? w.getAttribute('data-page') || '' : ''; });
async function openPhone(p, c) {
  // 跟真的一樣從別的畫面打開（TA 的手機已經在最上面時，外殼不會再開一次）
  if (/TaPhone/.test(await topPage(p))) { await p.evaluate(() => WarmthOS.back()); await sleep(900); }
  await p.evaluate((id) => { try { sessionStorage.setItem('warmth.taphone.char', id); } catch (e) { /* 略過 */ } WarmthOS.nav('TaPhone.html?c=' + encodeURIComponent(id), {}); }, c.id);
  const fr = await topFrame(p, 'TaPhone.html');
  await fr.waitForFunction((n) => (document.querySelector('.tp-grid') || document.querySelector('.tp-lock')) && document.getElementById('tptitle').textContent.indexOf(n) >= 0, c.name, { timeout: 40000 });
  await sleep(500);
  return fr;
}
/** 等手機裡的畫面讀完（沒有「讀取中…」「開機中…」「翻到那一頁…」「生成中…」） */
const settle = async (fr) => { await fr.waitForFunction(() => { const b = document.querySelector('#tpbody'); return b && !/讀取中…|開機中…|翻到那一頁…|生成中…/.test(b.innerText); }, null, { timeout: 40000 }); await sleep(300); };
async function app(fr, id) {
  if (!(await fr.$('.tp-grid'))) { await fr.click('.tp-homebar[data-a="home"]'); await fr.waitForSelector('.tp-grid', { timeout: 10000 }); }
  await fr.click('.tp-appic[data-id="' + id + '"]');
  await settle(fr);
}
const bodyText = (fr) => fr.$eval('#tpbody', (b) => b.innerText);
const toastText = async (fr) => { await fr.waitForSelector('#tptoast.on', { timeout: 30000 }); return fr.$eval('#tptoast', (t) => t.textContent); };
const waitToastGone = (fr) => fr.waitForSelector('#tptoast.on', { state: 'detached', timeout: 10000 });
/** 這一塊有沒有標來源：「AI 生成」「依資料整理」的標籤，或說實話的「這次沒有接上 AI」 */
const labels = (fr) => fr.evaluate(() => { const b = document.querySelector('#tpbody'); return { ai: b.querySelectorAll('.tp-chip.ai').length, sys: b.querySelectorAll('.tp-chip.sys').length, noai: b.querySelectorAll('.tp-noai').length }; });
const tplHits = (t) => TPL_WORDS.filter((w) => t.indexOf(w) >= 0);
/** 版面：手機頁不能左右捲動、手機螢幕裡也不能；外殼也不行；看得到的按鈕、輸入框都至少 44×44 */
async function layout(p, fr) {
  const inner = await fr.evaluate(() => {
    const de = document.documentElement, body = document.querySelector('#tpbody'), small = [];
    const over = de.scrollWidth > de.clientWidth + 1 || document.body.scrollWidth > de.clientWidth + 1;
    const bodyOver = body ? body.scrollWidth > body.clientWidth + 1 : false;
    document.querySelectorAll('#tproot button, #tproot input, #tproot [role="tab"], #tproot a[href]').forEach((el) => {
      if (!el.offsetParent || getComputedStyle(el).visibility === 'hidden') return;
      // 行事曆的日期格：手機螢幕 300px 只放得下七格 40px 寬（高照樣至少 44px）
      const minW = el.classList.contains('tp-cday') ? 40 : 44;
      if (el.offsetHeight < 44 || el.offsetWidth < minW) small.push(((el.getAttribute('aria-label') || el.innerText || el.className || el.tagName) + '').replace(/\s+/g, ' ').slice(0, 14) + ' ' + el.offsetWidth + 'x' + el.offsetHeight);
    });
    return { over, bodyOver, small: small.slice(0, 8) };
  });
  const outer = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  return { over: inner.over || outer, bodyOver: inner.bodyOver, small: inner.small };
}
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(300); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
async function check(p, fr, label, name) {
  const lay = await layout(p, fr);
  ok(!lay.over && !lay.bodyOver, label + '：沒有左右捲動', lay);
  eq(lay.small, [], label + '：看得到的按鈕都至少 44×44');
  if (name) await shot(p, name);
}

/* ---------- 種一些真的紀錄（直接寫進頁內的資料庫，跟聊天真的傳過的一樣） ---------- */
async function seed(p, c, opt) {
  // 生圖服務畫的照片：先用頁內的上傳（跟聊天傳圖同一條）放一張圖，相冊要用外殼抓成 blob 才看得到
  const up = await p.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 320;
    const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 320);
    gr.addColorStop(0, '#F7C9A9'); gr.addColorStop(1, '#6C7BD6'); g.fillStyle = gr; g.fillRect(0, 0, 320, 320);
    g.fillStyle = '#FFF4D6'; g.beginPath(); g.arc(220, 110, 46, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2E3550'; g.fillRect(0, 230, 320, 90);
    const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png')), fd = new FormData();
    fd.append('file', new File([blob], 'sunset.png', { type: 'image/png' }));
    const r = await fetch('/api/upload', { method: 'POST', body: fd });
    return r.ok ? (await r.json()).url : '';
  });
  await p.evaluate(([c, up, opt, img]) => {
    const db = YWVecMemApp.db, now = Date.now(), H = 3600e3, D = 864e5;
    const ymd = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const msg = (id, sender, at, meta, deleted) => db.run('INSERT INTO messages (id, conversation_id, turn_id, variant, sender, kind, content, meta, created_at, deleted_at) VALUES (?, ?, NULL, 0, ?, ?, ?, ?, ?, ?)',
      id, c.conv, sender, 'action', '', JSON.stringify(meta), at, deleted || null);
    // 角色是三天前建的（日記才有「該寫了」的那天）
    db.run('UPDATE characters SET created_at = ? WHERE id = ?', now - 3 * D, c.id);
    if (up) db.run('INSERT INTO ai_photos (id, character_id, message_id, url, caption, created_at) VALUES (?, ?, NULL, ?, ?, ?)', 'tpe_cam_' + c.id, c.id, up, '下班路上的夕陽，剛好趕上', now - H);
    db.run('INSERT INTO ai_photos (id, character_id, message_id, url, caption, created_at) VALUES (?, ?, NULL, ?, ?, ?)', 'tpe_gone_' + c.id, c.id, img, '這張的網址已經失效了', now - 2 * D);
    // TA 在聊天裡傳的照片（沒有生圖服務時是文字描述）；刪掉的那則不算
    msg('tpe_ph_' + c.id, c.id, now - 30 * 60e3, { action: { type: 'photo', caption: '剛做好的抹茶戚風，給你看看', gradient: 'peach' } });
    msg('tpe_phdel_' + c.id, c.id, now - 40 * 60e3, { action: { type: 'photo', caption: '這張已經刪掉了', gradient: 'dawn' } }, now - 35 * 60e3);
    // 互相分享的歌：TA 分享的有試聽網址；你分享的沒有（要用搜尋找）；刪掉的那則不算
    msg('tpe_mu1_' + c.id, c.id, now - 5 * H, { action: { type: 'music', title: '夜車', artist: '測試樂團' }, song: { title: '夜車', artist: '測試樂團', previewUrl: opt.preview } });
    msg('tpe_mu2_' + c.id, 'user', now - D - H, { action: { type: 'music', title: '月光下的散步', artist: '假想歌手' } });
    msg('tpe_mu3_' + c.id, 'user', now - D - 2 * H, { action: { type: 'music', title: '刪掉的那首', artist: '某人' } }, now - D);
    // 一起聽過（聊天室的長期紀錄）
    db.run("UPDATE conversations SET settings = json_set(COALESCE(settings, '{}'), '$.listenHist', json(?)) WHERE id = ?", JSON.stringify([{ at: now - 2 * D, songs: ['夜車', '月光下的散步'], minutes: 12, note: '' }]), c.conv);
    // 前兩天 AI 寫的歌單、前一天 AI 寫的手機相冊（最近常聽、相冊的文字照片要用）
    const pl = [{ title: '夜車', artist: '測試樂團', why: '回家的路上' }, { title: '雨停之後', artist: '練習生', why: '下過雨' }, { title: '海邊的錄音帶', artist: '測試樂團', why: '想去海邊' }, { title: '慢車站', artist: '測試樂團', why: '慢慢來' }, { title: '晚安練習曲', artist: '練習生', why: '睡前' }];
    for (const n of [1, 2]) db.run("INSERT OR REPLACE INTO daily (date, kind, ref, data) VALUES (?, 'phone', ?, ?)", ymd(now - n * D), c.id, JSON.stringify({ date: ymd(now - n * D), src: 'ai', memos: [{ title: '待辦', body: '寄提案' }], searches: ['週末 天氣'], playlist: n === 1 ? pl : pl.slice(0, 3) }));
    db.run("INSERT OR REPLACE INTO daily (date, kind, ref, data) VALUES (?, 'phone_extra', ?, ?)", ymd(now - D), c.id, JSON.stringify({ src: { npc: 'ai', ledger: 'ai', photos: 'ai' }, why: '', at: now - D, track: 'romance',
      npc: [], ledger: [], photos: [{ kind: 'food', caption: '巷口新開的麵店，湯頭很濃', gradient: 'sunset' }, { kind: 'scenery', caption: '傍晚的河堤，風很大', gradient: 'sea' }] }));
  }, [c, up, opt || {}, 'https://' + IMG_HOST + '/gone.png']);
  return up;
}

/* ================= 1. 沒有接上 AI：手機 390×844 ================= */
async function offline() {
  console.log('\n手機 390×844，沒有接上 AI：不顯示範本、每一塊標來源、按鈕都是真的');
  const { ctx, p, errs } = await open(390, 844);
  const c = await mkChar(p, '林小夏');
  const up = await seed(p, c, { preview: PREVIEW });
  ok(/^\/uploads\//.test(up), '（準備）放了一張生圖服務的照片', up);

  // ---- 後端：範本不交給畫面 ----
  const ph = (await api(p, '/api/characters/' + c.id + '/phone')).body;
  eq([ph.ai, ph.src && ph.src.day, ph.why && ph.why.day], [false, 'template', 'no-model'], '後端：沒接上 AI，今天的手機內容記成範本、原因是沒有模型');
  eq([ph.day.memos.length, ph.day.searches.length, ph.day.playlist.length, ph.schedule.length], [0, 0, 0, 0], '後端：範本的備忘錄、搜尋、歌單、行程都不交給畫面');
  const mu = (await api(p, '/api/characters/' + c.id + '/phone/music')).body;
  eq([mu.today.src, mu.today.playlist.length], ['template', 0], '後端：音樂的「今天」也是空的，標了範本');
  ok(mu.recent.length >= 5 && mu.recent.every((s) => !TP.isTplSong(s)), '後端：最近常聽只有 AI 寫過的歌單，沒有範本那十首', mu.recent.map((s) => s.title));
  eq(mu.shared.map((s) => [s.title, s.dir, !!s.previewUrl]), [['夜車', 'theirs', true], ['月光下的散步', 'mine', false]], '後端：分享過的歌（刪掉的不算），方向和試聽網址照聊天裡的');
  const al = (await api(p, '/api/characters/' + c.id + '/phone/album')).body;
  ok(al.items.some((x) => x.id === 'tpe_ph_' + c.id) && !al.items.some((x) => x.id === 'tpe_phdel_' + c.id) && al.items.every((x) => !TP.isTplCaption(x.caption)), '後端：相冊有聊天裡的照片、沒有刪掉的、沒有範本照片', al.items.map((x) => x.caption));
  eq([al.canTake, al.conversationId], [false, c.conv], '後端：沒有生圖服務就不能請 TA 拍；帶著和 TA 的聊天室');

  // ---- 打開手機 ----
  const fr = await openPhone(p, c);
  const apps = await fr.$$eval('.tp-appic', (bs) => bs.map((b) => b.getAttribute('data-id') + (b.classList.contains('locked') ? ':locked' : '')));
  eq(apps, ['schedule', 'calendar', 'memo', 'search', 'music', 'feed', 'diary', 'chatlog', 'photos', 'track', 'wallet'], '桌面：十一個 App 都在（多了行事曆、動態；養成模式關掉＝都不用等關係解鎖）');
  ok(!(await fr.$('.tp-now')), '桌面：行程是範本，就不顯示「現在在做什麼」');
  const below = await fr.$eval('.tp-below', (b) => b.innerText);
  ok(/標「AI 生成」的是 AI/.test(below) && /標「依資料整理」的是你們真的聊過/.test(below), '手機下面說清楚兩種標籤的意思', below);
  await check(p, fr, '桌面', 'desk');

  // ---- 每個 App：沒有範本、每一塊都標了來源 ----
  const seenText = [];
  for (const id of ['schedule', 'memo', 'search', 'chatlog', 'track', 'wallet']) {
    await app(fr, id);
    const t = await bodyText(fr), lb = await labels(fr);
    seenText.push(t);
    ok(lb.noai >= 1, id + '：說實話「這次沒有接上 AI」', t.slice(0, 120));
    ok(/這次沒有接上 AI/.test(t) && /現在沒有設定 AI 服務/.test(t) && /今天還可以重試 3 次/.test(t), id + '：寫出原因（沒有設定 AI 服務）和剩下的重試次數', t.slice(0, 200));
    ok(await fr.$('.tp-noai [data-a="regen"]:not([disabled])') && await fr.$('.tp-noai [data-a="setai"]'), id + '：有「重試」和「去設定 AI」兩顆按鈕');
    if (id === 'wallet') ok(lb.sys >= 1 && /為你花的/.test(t), 'wallet：「為你花的」是真的紀錄，標「依資料整理」');
    await check(p, fr, id, id === 'memo' || id === 'wallet' ? 'noai-' + id : '');
  }

  // ---- 「重試」：沒有模型 → 照實說，不扣次數 ----
  await app(fr, 'memo');
  await fr.click('.tp-noai [data-a="regen"]');
  const t1 = await toastText(fr);
  ok(/還沒有接上 AI/.test(t1) && /AI 設定/.test(t1), '按「重試」：沒有模型就照實說要先接上 AI', t1);
  await waitToastGone(fr);
  ok(/今天還可以重試 3 次/.test(await bodyText(fr)), '沒有真的生成，不扣重試次數');
  eq((await api(p, '/api/characters/' + c.id + '/phone')).body.retry.left, 3, '後端：重試次數還是 3');

  // ---- 「去設定 AI」→ 真的打開 AI 設定 ----
  await fr.click('.tp-noai [data-a="setai"]');
  const aif = await topFrame(p, 'AI.html');
  ok(!!aif, '按「去設定 AI」：打開「AI 設定」');
  await sleep(1200);
  await shot(p, 'go-ai-settings');
  await p.evaluate(() => WarmthOS.back()); await sleep(1200);
  ok(/TaPhone/.test(await topPage(p)), '從 AI 設定返回：回到 TA 的手機', await topPage(p));
  const fr2 = await topFrame(p, 'TaPhone.html'); await settle(fr2);

  // ---- 音樂：今天、最近常聽、分享過、一起聽過、試聽 ----
  await app(fr2, 'music');
  let t = await bodyText(fr2); seenText.push(t);
  ok(/今天的歌單沒有生成/.test(t) && (await labels(fr2)).noai === 1, '音樂・今天：沒有接上 AI，照實說，不放範本歌單', t.slice(0, 160));
  await check(p, fr2, '音樂・今天', 'music-today');
  await fr2.click('[data-a="mtab"][data-t="recent"]'); await sleep(300);
  t = await bodyText(fr2); seenText.push(t);
  ok(/夜車/.test(t) && /2 天的歌單裡有它/.test(t) && (await labels(fr2)).ai >= 1, '音樂・最近常聽：AI 寫過的歌單合起來算次數，標「AI 生成」', t.slice(0, 200));
  await check(p, fr2, '音樂・最近常聽', 'music-recent');
  await fr2.click('[data-a="mtab"][data-t="shared"]'); await sleep(300);
  t = await bodyText(fr2); seenText.push(t);
  ok(/林小夏 分享給你/.test(t) && /你分享給 林小夏/.test(t) && !/刪掉的那首/.test(t) && (await labels(fr2)).sys >= 1, '音樂・分享過：兩個方向都有、刪掉的不算、標「依資料整理」', t.slice(0, 200));
  // 試聽：TA 分享的那首有試聽網址 → 點一下就直接播（iPhone 要在點的當下就開始播）
  await fr2.click('.tp-songs [data-a="song"][data-k="s0"]');
  await fr2.waitForFunction(() => { const li = document.querySelector('.tp-songs li'); return li && (li.classList.contains('on') || li.querySelector('.n')); }, null, { timeout: 15000 }).catch(() => {});
  const playing = await fr2.evaluate(() => { const li = document.querySelector('.tp-songs li'); return { on: li.classList.contains('on'), note: li.querySelector('.n') ? li.querySelector('.n').textContent : '', label: li.querySelector('[data-a="song"]').getAttribute('aria-label') }; });
  ok(playing.on && /^暫停 夜車/.test(playing.label) && !playing.note, '試聽：有試聽網址的歌點一下就播（不必先搜尋）', playing);
  await shot(p, 'music-shared-playing');
  await fr2.click('.tp-songs [data-a="song"][data-k="s0"]'); await sleep(300);
  ok(!(await fr2.$('.tp-songs li.on')), '再點一下就停');
  // 你分享的那首沒有試聽網址 → 去搜尋；這裡不連外，所以照實說找不到
  await fr2.click('.tp-songs [data-a="song"][data-k="s1"]');
  await fr2.waitForFunction(() => { const n = document.querySelectorAll('.tp-songs li')[1].querySelector('.n'); return n && n.textContent !== '找試聽中…'; }, null, { timeout: 30000 });
  eq(await fr2.evaluate(() => document.querySelectorAll('.tp-songs li')[1].querySelector('.n').textContent), '找不到試聽', '試聽：找不到試聽網址時照實說「找不到試聽」');
  await check(p, fr2, '音樂・分享過', 'music-shared');
  await fr2.click('[data-a="mtab"][data-t="together"]'); await sleep(300);
  t = await bodyText(fr2); seenText.push(t);
  ok(/一起聽了 12 分鐘/.test(t) && /夜車、月光下的散步/.test(t) && (await labels(fr2)).sys >= 1, '音樂・一起聽過：聊天室一起聽的紀錄，標「依資料整理」', t.slice(0, 200));
  ok(!/和 TA 一起聽/.test(await fr2.$eval('#tproot', (r) => r.innerText)), '沒有做不到的「和 TA 一起聽」按鈕');
  await check(p, fr2, '音樂・一起聽過', 'music-together');

  // ---- 相冊 ----
  await app(fr2, 'photos');
  // 00:30–00:59：甜點在今天，夕陽在昨天，跨日標題會把夕陽推到預載區外。
  // 跟使用者一樣捲到該張，再等瀏覽器成功解碼，不能只看 blob 網址。
  const photo = fr2.locator('.tp-pol').filter({ hasText: '下班路上的夕陽' });
  await photo.scrollIntoViewIfNeeded();
  await fr2.waitForFunction(() => {
    const card = [...document.querySelectorAll('.tp-pol')].find(el => el.textContent.includes('下班路上的夕陽'));
    const img = card?.querySelector('img[src^="blob:"]');
    return img?.complete && img.naturalWidth === 320 && img.naturalHeight === 320;
  }, null, { timeout: 20000 });
  const gone = fr2.locator('.tp-pol').filter({ hasText: '這張的網址已經失效了' });
  await gone.scrollIntoViewIfNeeded();
  await gone.locator('.pic.broken').waitFor({ state: 'visible', timeout: 20000 });
  t = await bodyText(fr2); seenText.push(t);
  const pols = await fr2.$$eval('.tp-pol', (bs) => bs.map((b) => ({ chip: !!b.querySelector('.tp-chip.ai'), img: !!b.querySelector('img[src^="blob:"]'), broken: !!b.querySelector('.pic.broken'), txt: (b.querySelector('.pic .txt') || {}).textContent || '', cap: b.querySelector('.cap').textContent, tag: (b.querySelector('.chips .tag') || {}).textContent || '' })));
  ok(pols.length === 5 && pols.every((x) => x.chip), '相冊：5 張（照片、文字照片），每一張都標「AI 生成」', pols);
  ok(pols.some((x) => x.img && /夕陽/.test(x.cap)), '生圖服務畫的照片：從外殼讀進來，確實解碼成 320×320 像素', pols);
  ok(pols.some((x) => x.broken && x.txt === '這張圖讀不到了'), '網址失效的圖片：說「這張圖讀不到了」，不留破圖示');
  ok(pols.some((x) => x.txt === '文字描述・沒有實際影像' && /抹茶戚風/.test(x.cap)), '聊天裡的文字照片：寫明「文字描述・沒有實際影像」');
  ok(pols.some((x) => x.tag === '食物' && /麵店/.test(x.cap)) && pols.some((x) => x.tag === '風景'), '手機裡 AI 寫的文字照片：標出種類');
  ok(/今天手機相冊裡的照片沒有生成/.test(t) && /還沒有設定生圖服務/.test(t) && !!(await fr2.$('[data-a="setimg"]')), '今天的範本照片不顯示；沒設定生圖服務就說明，給「去設定生圖服務」', t.slice(0, 260));
  ok(!(await fr2.$('[data-a="take"]')), '沒設定生圖服務：不放「請 TA 拍一張」');
  await check(p, fr2, '相冊', 'album');
  await fr2.evaluate(() => { const h = document.querySelector('.tp-album'), b = document.querySelector('#tpbody'); if (h && b) b.scrollTop = h.offsetTop - 12; });
  await shot(p, 'album-photos');
  // 看一張聊天裡的照片 → 「回到聊天看這張」
  const k = await fr2.evaluate(() => [...document.querySelectorAll('.tp-pol')].findIndex((b) => /抹茶戚風/.test(b.innerText)));
  await fr2.click('.tp-album .tp-pol >> nth=' + k);
  await fr2.waitForSelector('.tp-viewer', { timeout: 8000 });
  t = await bodyText(fr2);
  ok(/文字描述・沒有實際影像/.test(t) && /在聊天裡傳給你的/.test(t) && (await labels(fr2)).ai >= 1, '照片大圖：標「AI 生成」、寫明是文字描述、從哪裡來', t.slice(0, 200));
  ok(!!(await fr2.$('.tp-viewer [data-a="tochat"]')), '聊天裡的照片有「回到聊天看這張」');
  await check(p, fr2, '照片大圖', 'album-viewer');
  // 「去設定生圖服務」→ AI 設定的「TA 傳的照片」那一段
  await fr2.click('.tp-aback[data-a="up"]'); await settle(fr2);
  await fr2.click('[data-a="setimg"]');
  const aif2 = await topFrame(p, 'AI.html');
  await aif2.waitForSelector('#photos', { timeout: 15000 }).catch(() => {});
  await sleep(1500);
  const sec = await aif2.evaluate(() => { const s = document.getElementById('photos'); if (!s) return null; const r = s.getBoundingClientRect(); return { top: Math.round(r.top), h: innerHeight, text: s.innerText.slice(0, 20) }; });
  ok(!!sec && sec.top >= 0 && sec.top < sec.h * 0.6 && /TA 傳的照片/.test(sec.text), '按「去設定生圖服務」：打開 AI 設定，捲到「TA 傳的照片」那一段', sec);
  await shot(p, 'go-image-settings');
  await p.evaluate(() => WarmthOS.back()); await sleep(1200);
  const fr3 = await topFrame(p, 'TaPhone.html'); await settle(fr3);

  // ---- 日記：該寫的那天點開才寫；沒接上 AI 就照實說 ----
  await app(fr3, 'diary');
  t = await bodyText(fr3);
  ok(/還沒寫，點開才寫/.test(t), '日記：該寫的那一天列出來（點開才寫）', t.slice(0, 160));
  await fr3.click('.tp-dates [data-a="dday"] >> nth=0');
  await settle(fr3);
  t = await bodyText(fr3); seenText.push(t);
  ok(/這天的日記沒有生成/.test(t) && /現在沒有設定 AI 服務/.test(t) && !(await fr3.$('.tp-entry')), '日記：沒接上 AI 不寫示範日記，照實說', t.slice(0, 200));
  await check(p, fr3, '日記', 'diary');

  // ---- 全部看過：沒有任何範本的字 ----
  eq(tplHits(seenText.join('\n')), [], '整支手機都看不到範本（rv 歌單、範本照片說明、範本聊天）');

  // ---- 「回到聊天看這張」：真的回到和 TA 的聊天 ----
  await app(fr3, 'photos');
  const k2 = await fr3.evaluate(() => [...document.querySelectorAll('.tp-pol')].findIndex((b) => /抹茶戚風/.test(b.innerText)));
  await fr3.click('.tp-album .tp-pol >> nth=' + k2);
  await fr3.waitForSelector('.tp-viewer [data-a="tochat"]', { timeout: 8000 });
  await fr3.click('.tp-viewer [data-a="tochat"]');
  const mf = await topFrame(p, 'Main.dc.html').catch(() => null);
  ok(!!mf, '按「回到聊天看這張」：回到聊天', await topPage(p));
  if (mf) {
    // 聊天室打開了（不是停在聊天列表）：畫面在聊天、輸入框出現、上面是 TA 的名字，訊息裡有這張照片
    const inChat = () => mf.evaluate((n) => { try { const I = WOS.instance(); const h = [...document.querySelectorAll('button[aria-label^="查看 "]')].find((b) => b.offsetParent); return !!(I && I.state.view === 'chat' && document.querySelector('#draft') && h && h.getAttribute('aria-label').indexOf(n) >= 0); } catch (e) { return false; } }, c.name);
    for (let i = 0; i < 60 && !(await inChat()); i++) await sleep(250);
    ok(await inChat(), '打開的是和 ' + c.name + ' 的聊天室（不是停在聊天列表）');
    await sleep(800);
    ok(/抹茶戚風/.test(await mf.evaluate(() => document.body.innerText)), '聊天室裡看得到這張照片');
    await shot(p, 'back-to-chat');
  }
  eq(errs, [], '整段沒有程式錯誤');
  await ctx.close();
}

/* ================= 2. 上鎖的手機：向 TA 申請查看（沒有接上 AI） ================= */
async function privacy() {
  console.log('\n上鎖的手機：「向 TA 申請查看」沒有接上 AI 時只是一行系統通知');
  const { ctx, p, errs } = await open(390, 844);
  const c = await mkChar(p, '周以安', { privacyLock: { phone: true, diary: false } });
  const fr = await openPhone(p, c);
  ok(!!(await fr.$('.tp-lock')) && /要先問過 TA/.test(await bodyText(fr)), '手機上鎖：先看到鎖定畫面');
  await check(p, fr, '鎖定畫面', 'lock');
  const before = await api(p, '/api/conversations/' + c.conv + '/messages');
  const n0 = (Array.isArray(before.body) ? before.body : (before.body && (before.body.messages || before.body.items)) || []).length;
  await fr.click('[data-a="ask"]');
  await fr.waitForSelector('.tp-notice', { timeout: 20000 });
  const notice = await fr.$eval('.tp-notice', (x) => x.innerText.trim());
  ok(/^周以安 (同意讓你看手機|這次沒有答應讓你看手機)$/.test(notice), '問完：一行系統通知，寫 TA 答不答應', notice);
  ok(!(await fr.$('.tp-reply')), '沒有接上 AI：不替 TA 編一句話（沒有加引號的台詞）');
  await check(p, fr, '問完 TA', 'lock-asked');
  const after = await api(p, '/api/conversations/' + c.conv + '/messages');
  const ms = (Array.isArray(after.body) ? after.body : (after.body && (after.body.messages || after.body.items)) || []).slice(n0);
  ok(ms.length === 2 && ms.every((m) => m.sender === 'system') && ms.some((m) => m.content === notice), '聊天裡記兩行系統訊息（你問了、TA 答不答應），沒有 TA 的台詞', ms.map((m) => [m.sender, m.content]));
  const granted = /同意/.test(notice);
  if (granted) { await fr.waitForSelector('.tp-grid', { timeout: 15000 }); ok(true, 'TA 答應了：手機打開到桌面'); }
  else ok(!!(await fr.$('[data-a="ask"][disabled]')), 'TA 沒答應：要等一下才能再問（按鈕先停用）');
  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

/* ================= 3. 接上假的模型：重試真的會重寫，AI 寫好的不會被蓋掉 ================= */
async function withModel() {
  console.log('\n接上假的模型：AI 沒回應 → 重試 → 寫好了；次數照算；AI 寫好的不會被蓋掉');
  const { ctx, p, errs } = await open(390, 844, { model: true });
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'taphone-dummy', model: 'taphone-test', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  const c = await mkChar(p, '沈知遠');
  MODEL.day = 'fail';
  const fr = await openPhone(p, c);
  await app(fr, 'memo');
  let t = await bodyText(fr);
  ok(/這次沒有接上 AI/.test(t) && /AI 這次沒有回應/.test(t) && /今天還可以重試 3 次/.test(t), 'AI 沒有回應：照實說，可以重試', t.slice(0, 200));
  ok(!tplHits(t).length && !(await fr.$('.tp-memos')), '沒有拿範本備忘錄頂替');
  await check(p, fr, '備忘錄・AI 沒回應', 'model-memo-failed');
  // 這次 AI 會寫好 → 按「重試」
  MODEL.day = 'ok';
  await fr.click('.tp-noai [data-a="regen"]');
  const t1 = await toastText(fr);
  eq(t1, '重新生成好了', '按「重試」：這次寫好了');
  await fr.waitForSelector('.tp-memos', { timeout: 15000 });
  t = await bodyText(fr);
  ok(/週末要買的/.test(t) && (await labels(fr)).ai >= 1 && !(await fr.$('.tp-noai')), '備忘錄換成 AI 寫的，標「AI 生成」', t.slice(0, 200));
  await check(p, fr, '備忘錄・重試之後', 'model-memo-ok');
  let ph = (await api(p, '/api/characters/' + c.id + '/phone')).body;
  eq([ph.src.day, ph.retry.left], ['ai', 2], '後端：今天的手機內容是 AI 寫的，重試剩 2 次');
  // AI 寫好的那一塊再重試：不重寫、不扣次數
  MODEL.day = 'fail';
  const again = await api(p, '/api/characters/' + c.id + '/phone/retry', { body: { block: 'day' } });
  eq([again.status, again.body && again.body.already, again.body && again.body.retry && again.body.retry.left], [200, true, 2], 'AI 寫好的那一塊再按重試：不會被蓋掉，也不扣次數');
  eq((await api(p, '/api/characters/' + c.id + '/phone')).body.day.memos[0].title, '週末要買的', '內容還是原本 AI 寫的那份');
  // 音樂的「今天」跟著是 AI 寫的歌單
  await app(fr, 'music');
  t = await bodyText(fr);
  ok(/海邊的錄音帶/.test(t) && /晚安練習曲/.test(t) && (await labels(fr)).ai >= 1, '音樂・今天：AI 寫的歌單，標「AI 生成」', t.slice(0, 200));
  await check(p, fr, '音樂・今天（AI）', 'model-music');
  // 行程：AI 還是沒有回應 → 重試失敗要照實說，次數照扣
  await app(fr, 'schedule');
  t = await bodyText(fr);
  ok(/今天的行程沒有生成/.test(t) && /今天還可以重試 2 次/.test(t), '行程：AI 沒回應，照實說', t.slice(0, 200));
  // 備忘錄的成功提示可能還在。等它消失再重試，避免讀到上一筆結果。
  await waitToastGone(fr);
  await fr.click('.tp-noai [data-a="regen"]');
  const t2 = await toastText(fr);
  ok(/AI 這次還是沒有回應/.test(t2), '重試還是失敗：照實說「AI 這次還是沒有回應」', t2);
  await waitToastGone(fr);
  ok(/今天還可以重試 1 次/.test(await bodyText(fr)), '失敗也算一次（每天 3 次，避免一直打 AI）');
  // 第三次（錢包的「今天的花費」，跟聊天、相冊同一塊）也失敗 → 3 次用完
  await app(fr, 'wallet');
  ok(/今天還可以重試 1 次/.test(await bodyText(fr)), '錢包：剩下的次數是同一個角色共用的（還剩 1 次）');
  await fr.click('.tp-noai [data-a="regen"]');
  ok(/AI 這次還是沒有回應/.test(await toastText(fr)), '第三次也失敗：照實說');
  await waitToastGone(fr);
  t = await bodyText(fr);
  ok(/今天已經重試 3 次了，明天會重新生成。/.test(t) && !!(await fr.$('.tp-noai [data-a="regen"][disabled]')), '用完之後：「重試」停用，寫明明天會重新生成', t.slice(0, 260));
  await check(p, fr, '錢包・重試用完', 'model-retry-used-up');
  const fourth = await api(p, '/api/characters/' + c.id + '/phone/retry', { body: { block: 'extra' } });
  ok(fourth.status === 429 && /今天已經重試 3 次了/.test(fourth.body && fourth.body.error), '第四次（直接打後端）：一樣不給，今天的 3 次用完了', fourth);
  ok(MODEL.calls.filter((x) => x === 'day').length >= 2, '（確認）真的有送去假的模型', MODEL.calls.length);
  eq(errs, [], '沒有程式錯誤');
  await ctx.close();
}

/* ---------- 行事曆、動態要用的真紀錄（今天的生日、你的計畫、TA 送出的提醒、AI 寫的日記和行程；朋友圈、ANGEL.NET 的貼文） ---------- */
async function seedCalFeed(p, c) {
  const plan = await api(p, '/api/life/plans', { body: { characterId: c.id, title: '睡前喝一杯水', repeat: 'daily', time: '22:30' } });
  ok(plan.status === 200, '（準備）你的計畫：每天 22:30 睡前喝一杯水', plan.status);
  await api(p, '/api/an/tick', { body: { sync: true, syncOnly: true } });   // 把角色整理成 ANGEL.NET 帳號（不呼叫模型）
  return p.evaluate((c) => {
    const db = YWVecMemApp.db, now = Date.now(), H = 3600e3, D = 864e5, d = new Date(now);
    const ymd = (t) => { const x = new Date(t); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const today = ymd(now), at = (h, m) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m || 0).getTime();
    // TA 的生日就是今天；TA 今天早上已經傳訊息提醒你帶傘（送出了）
    db.run("UPDATE characters SET data = json_set(data, '$.birthday', ?) WHERE id = ?", today.slice(5), c.id);
    db.run("INSERT INTO jobs (id, type, character_id, run_at, payload, status, created_at) VALUES (?, 'reminder', ?, ?, ?, 'done', ?)", 'tpe_rm_' + c.id, c.id, at(8), JSON.stringify({ kind: 'message', label: '帶傘', reason: '下午會下雨' }), now - D);
    // 待辦（今天）：你自己記的、TA 幫你記的
    db.run("INSERT OR REPLACE INTO todos (id, title, note, due_at, created_by, created_at) VALUES (?, '交水電費', '', ?, 'user', ?)", 'tpe_tdu_' + c.id, at(20), now - D);
    db.run("INSERT OR REPLACE INTO todos (id, title, note, due_at, created_by, created_at) VALUES (?, '把借的書還給圖書館', '', ?, ?, ?)", 'tpe_tdc_' + c.id, at(21), c.id, now - D);
    // AI 寫的日記和行程（今天）；行事曆只讀已經有的，不先編
    db.run("INSERT OR REPLACE INTO daily (date, kind, ref, data) VALUES (?, 'diary', ?, ?)", today, c.id, JSON.stringify({ date: today, mood: '安靜', text: '今天把畫稿交出去了，晚上在陽台吹了一會兒風。', src: 'ai' }));
    db.run("INSERT OR REPLACE INTO daily (date, kind, ref, data) VALUES (?, 'schedule', ?, ?)", today, c.id, JSON.stringify([
      { time: '09:00', activity: '在工作室畫分鏡', place: '工作室', mood: '專心', inner: '', source: 'ai' },
      { time: '19:30', activity: '去河堤散步', place: '河堤', mood: '放鬆', inner: '', source: 'ai' }]));
    // 朋友圈：AI 寫的、沒接上 AI 時的範本、舊的（沒有記來源：模型寫的一則、跟離線示範模型範本句一字不差的一則）；別人的貼文不算
    const post = (id, author, t, gen, text) => db.run("INSERT INTO posts (id, author_type, author_id, content, created_at, gen) VALUES (?, 'character', ?, ?, ?, ?)", id, author, text, t, gen);
    post('tpe_pa_' + c.id, c.id, now - H, 'ai', '今天的雲很低，像是伸手就摸得到。');
    post('tpe_pm_' + c.id, c.id, now - 2 * H, 'mock', '（範本）今天也是普通的一天。');
    post('tpe_po_' + c.id, c.id, now - 3 * D, null, '三天前的舊貼文：新買的鋼筆很好寫。');
    post('tpe_pt_' + c.id, c.id, now - 4 * D, null, '下雨了，記得帶傘。');
    // ANGEL.NET：TA 的帳號發的兩則（AI 寫的、依資料整理的）
    const acc = db.get('SELECT id, handle FROM an_accounts WHERE id = ?', c.id);
    if (acc) {
      db.run("INSERT INTO an_posts (id, author, kind, text, gen, basis, created_at) VALUES (?, ?, 'post', ?, 'ai', '{}', ?)", 'tpe_an1_' + c.id, c.id, '在 ANGEL.NET 也想說：今天的雲很低。', now - 2 * H);
      db.run("INSERT INTO an_posts (id, author, kind, text, gen, basis, created_at) VALUES (?, ?, 'post', ?, 'sys', ?, ?)", 'tpe_an2_' + c.id, c.id, '連續畫圖第 30 天。', JSON.stringify({ facts: ['連續 30 天在聊天裡提到畫圖'] }), now - 5 * H);
      // 不是公開的（熟人、私人）：TA 的手機不列
      db.run("INSERT INTO an_posts (id, author, kind, text, gen, basis, vis, created_at) VALUES (?, ?, 'post', ?, 'ai', '{}', 'friends', ?)", 'tpe_an3_' + c.id, c.id, '只給熟人看的一句。', now - 3 * H);
      db.run("INSERT INTO an_posts (id, author, kind, text, gen, basis, vis, created_at) VALUES (?, ?, 'post', ?, 'ai', '{}', 'private', ?)", 'tpe_an4_' + c.id, c.id, '只有自己看得到的一句。', now - 4 * H);
    }
    return { today, account: acc ? acc.handle : '' };
  }, c);
}

/* ================= 3b. 行事曆、動態（手機 390×844，沒有接上 AI） ================= */
async function calFeed() {
  console.log('\n行事曆與動態：只排真的紀錄、每一筆標來源、點了去真的地方；上鎖和養成門檻跟其他 App 一樣');
  const { ctx, p, errs } = await open(390, 844);
  // 深連結測試使用已取得聊天組合包的帳號。
  await p.evaluate(() => WarmthOS.nav('Market.html', {}));
  const pack = (await topFrame(p, 'Market.html')).locator('#mk-talkpack');
  await pack.locator('[data-bi="get"]').click();
  await pack.locator('[data-bi="del"]').waitFor();
  await p.evaluate(() => WarmthOS.home());
  await topFrame(p, 'Home');
  const c = await mkChar(p, '江予禾');
  const sd = await seedCalFeed(p, c);
  ok(!!sd.account, '（準備）ANGEL.NET 有 TA 的帳號', sd);
  const today = sd.today;

  // ---- 後端：/phone/open 收得下新的 App；上鎖、養成門檻 ----
  for (const a of ['calendar', 'feed']) eq((await api(p, '/api/characters/' + c.id + '/phone/open', { body: { app: a } })).status, 200, '/phone/open {app:"' + a + '"} 回 200');
  eq((await api(p, '/api/characters/' + c.id + '/phone/open', { body: { app: 'nope' } })).status, 400, '/phone/open 不認得的 App 還是回 400');
  const lockC = await mkChar(p, '上鎖的人', { privacyLock: { phone: true, diary: false } });
  const lk1 = (await api(p, '/api/characters/' + lockC.id + '/phone/calendar')).body, lk2 = (await api(p, '/api/characters/' + lockC.id + '/phone/feed?src=angel')).body;
  ok(lk1.locked === true && !lk1.items && lk2.locked === true && !lk2.posts, '手機上鎖：行事曆和動態都只回 locked，不給內容', [lk1, lk2]);
  const gateC = await mkChar(p, '剛認識的人', { relation: '陌生人', growth: { enabled: true, startRelation: 'stranger' } });
  const g1 = (await api(p, '/api/characters/' + gateC.id + '/phone/calendar')).body, g2 = (await api(p, '/api/characters/' + gateC.id + '/phone/feed')).body;
  ok(g1.gate && g1.gate.feature === 'schedule' && !g1.items && g2.gate && g2.gate.feature === 'feed' && !g2.posts, '養成模式：行事曆跟日程同一個門檻、動態照「動態」門檻，還沒到就不給內容', [g1, g2]);
  const ph = (await api(p, '/api/characters/' + gateC.id + '/phone')).body;
  eq(ph.apps.filter((x) => x.id === 'calendar' || x.id === 'feed').map((x) => [x.id, x.state]), [['calendar', 'locked'], ['feed', 'locked']], '養成模式剛開始：桌面上的行事曆、動態是鎖著的');

  // ---- 後端：行事曆、動態的內容 ----
  const cal = (await api(p, '/api/characters/' + c.id + '/phone/calendar?month=' + today.slice(0, 7))).body;
  const td = cal.items.filter((x) => x.date === today);
  ok(['bday', 'plan', 'remind', 'diary', 'todo'].every((k) => td.some((x) => x.kind === k)), '後端：今天有生日、你的計畫、TA 送出的提醒、TA 寫的日記、待辦', td.map((x) => [x.kind, x.title]));
  ok(td.filter((x) => x.kind === 'plan').every((x) => x.sub === '你的計畫（江予禾 幫你記著）' && x.gen === 'data'), '後端：你的計畫標「你的計畫（TA 幫你記著）」，來源是真的紀錄');
  eq(td.filter((x) => x.kind === 'todo').map((x) => [x.title, x.sub, x.label]), [['交水電費', '你自己記的待辦', '依資料整理'], ['把借的書還給圖書館', '江予禾 幫你記的待辦', '依資料整理']], '後端：待辦（你自己記的、TA 幫你記的），標「依資料整理」');
  eq(cal.share, { todos: true, saved: false }, '後端：「讓 TA 知道你的行程」沒存過＝開著');
  ok(td.filter((x) => x.kind === 'bday').every((x) => x.label === '作者設定'), '後端：TA 的生日（角色設定裡寫的）標「作者設定」', td.filter((x) => x.kind === 'bday'));
  // 每一筆共用的行事曆有的，出處跟 GET /api/life/calendar?char=TA 那一筆一樣（你自己記的待辦另外列，不在 char=TA 裡）
  const lc = (await api(p, '/api/life/calendar?char=' + encodeURIComponent(c.id) + '&from=' + today + '&to=' + today)).body, lmap = {};
  (lc.items || []).forEach((x) => { lmap[x.id] = x; });
  const fl = td.filter((x) => x.from && x.id !== 'todo:tpe_tdu_' + c.id);
  ok(fl.length >= 4 && fl.every((x) => lmap[x.id] && lmap[x.id].label === x.label && lmap[x.id].gen === x.gen), '後端：每一筆的標示跟共用的行事曆（char=TA）一樣', fl.map((x) => [x.id, x.label]));
  ok(cal.days[today] && cal.days[today].sched === 'ai' && cal.days[today].rows.length === 2, '後端：今天 AI 排的行程照實給', cal.days[today]);
  ok(!Object.keys(cal.days).some((k) => k > today), '後端：還沒到的日子沒有行程（不先編）', Object.keys(cal.days));
  eq(cal.items.filter((x) => x.kind === 'plan' && x.date < today).length, 0, '後端：計畫從建立那天才開始算');
  const fm = (await api(p, '/api/characters/' + c.id + '/phone/feed?src=moments')).body;
  eq(fm.posts.map((x) => [x.id.split('_')[1], x.gen, x.genLabel]), [['pa', 'ai', 'AI 生成'], ['po', 'ai', 'AI 生成']], '後端・朋友圈：只有 TA 自己寫的（AI 寫的、舊的不是範本句的），都標「AI 生成」');
  eq(fm.hidden, 2, '後端・朋友圈：沒接上 AI 時的範本（mock 一則、舊的範本句一則）不給，只說有 2 則');
  const fa = (await api(p, '/api/characters/' + c.id + '/phone/feed?src=angel')).body;
  eq(fa.posts.map((x) => x.genLabel), ['AI 生成', '依資料整理'], '後端・ANGEL.NET：只有公開的兩則（熟人、私人的不給），每一則都帶 genLabel');

  // ---- 打開手機：行事曆 ----
  const fr = await openPhone(p, c);
  await app(fr, 'calendar');
  eq(await fr.$$eval('.tp-cweek .tp-cday', (bs) => bs.length), 7, '行事曆：週條七天');
  ok(!!(await fr.$('.tp-cweek .tp-cday.td.on[aria-current="date"]')), '行事曆：一打開就選在今天');
  let rows = await fr.$$eval('.tp-cag li', (ls) => ls.map((l) => ({ t: l.innerText.replace(/\s+/g, ' '), chip: !!l.querySelector('.tp-chip'), h: l.firstElementChild.offsetHeight })));
  ok(rows.length >= 4 && rows.every((r) => r.chip && r.h >= 44), '行事曆・今天：每一筆都標了來源、每一列至少 44px 高', rows);
  ok(rows.some((r) => /江予禾 的生日/.test(r.t) && /作者設定/.test(r.t)) && rows.some((r) => /睡前喝一杯水/.test(r.t) && /江予禾 幫你記著/.test(r.t)) && rows.some((r) => /江予禾傳訊息提醒了你/.test(r.t) && /帶傘/.test(r.t)) && rows.some((r) => /寫了日記/.test(r.t) && /AI 生成/.test(r.t)), '行事曆・今天：生日（作者設定）、你的計畫、TA 的提醒、TA 寫的日記都在', rows.map((r) => r.t));
  ok(rows.some((r) => /交水電費/.test(r.t) && /你自己記的待辦/.test(r.t) && /依資料整理/.test(r.t)) && rows.some((r) => /把借的書還給圖書館/.test(r.t) && /江予禾 幫你記的待辦/.test(r.t)), '行事曆・今天：待辦（你允許分享時，你自己記的也在）', rows.map((r) => r.t));
  ok(/你自己記的待辦也在，因為你開著「讓 TA 知道你的行程」/.test(await bodyText(fr)) && !(await fr.$('.tp-cshare')), '行事曆：開著分享時照實說你的待辦為什麼在這裡');
  let t = await bodyText(fr);
  ok(/在工作室畫分鏡/.test(t) && /去河堤散步/.test(t), '行事曆・今天：AI 排的行程照實列出', t.slice(-300));
  ok(tplHits(t).length === 0, '行事曆：看不到範本');
  await check(p, fr, '行事曆・週', 'calendar-week');
  await fr.evaluate(() => { const h = document.querySelector('.tp-cdh'), b = document.querySelector('#tpbody'); if (h && b) b.scrollTop = h.offsetTop - 8; });
  await shot(p, 'calendar-agenda');
  await fr.evaluate(() => { const b = document.querySelector('#tpbody'); if (b) b.scrollTop = b.scrollHeight; });
  await shot(p, 'calendar-agenda-end');
  await fr.evaluate(() => { const b = document.querySelector('#tpbody'); if (b) b.scrollTop = 0; });
  // 月曆：格子、切換月份、回到今天
  await fr.click('[data-a="cview"][data-v="month"]'); await settle(fr);
  const dim = new Date(+today.slice(0, 4), +today.slice(5, 7), 0).getDate();
  eq(await fr.$$eval('.tp-cmon .tp-cday', (bs) => bs.length), dim, '行事曆・月：這個月的每一天一格');
  ok((await fr.$$eval('.tp-cmon .tp-cday', (bs) => bs.every((b) => b.offsetWidth >= 40 && b.offsetHeight >= 44))), '行事曆・月：每一格至少 40×44');
  ok(await fr.$eval('.tp-cday.td .dots', (d) => d.children.length >= 1), '行事曆・月：今天有事，格子下面有小圓點');
  await check(p, fr, '行事曆・月', 'calendar-month');
  const t0 = await fr.$eval('.tp-cnav .tt', (x) => x.innerText);
  await fr.click('[data-a="cmove"][data-n="1"]'); await settle(fr);
  const t1 = await fr.$eval('.tp-cnav .tt', (x) => x.innerText);
  ok(t1 !== t0 && /年 \d+ 月/.test(t1), '行事曆・月：可以切到下個月', [t0, t1]);
  ok(/TA 的行程到了那天才會排/.test(await bodyText(fr)) || /這天沒有/.test(await bodyText(fr)), '下個月：不替還沒到的日子編行程，照實說');
  await shot(p, 'calendar-next-month');
  await fr.click('[data-a="ctoday"]'); await settle(fr);
  eq(await fr.$eval('.tp-cnav .tt', (x) => x.innerText), t0, '按「今天」回到這個月');
  await fr.click('[data-a="cview"][data-v="week"]'); await settle(fr);
  // 點 TA 寫日記的那天 → 翻開那一頁；「返回」回到行事曆
  await fr.click('.tp-cag [data-a="cdiary"]'); await settle(fr);
  t = await bodyText(fr);
  ok(/今天把畫稿交出去了/.test(t), '點「江予禾 寫了日記」：翻開那一頁日記', t.slice(0, 160));
  await fr.click('.tp-aback[data-a="up"]'); await settle(fr);
  ok(!!(await fr.$('.tp-cweek')), '日記按返回：回到行事曆');
  // 點 TA 的提醒 → 回到聊天
  await fr.click('.tp-cag [data-a="tochat"]');
  const mf = await topFrame(p, 'Main.dc.html').catch(() => null);
  ok(!!mf, '點 TA 的提醒：回到和 TA 的聊天', await topPage(p));
  await p.evaluate(() => WarmthOS.back()); await sleep(1200);
  let fr2 = await topFrame(p, 'TaPhone.html'); await settle(fr2);

  // ---- 關掉「讓 TA 知道你的行程」：你自己記的待辦不在 TA 的行事曆；TA 幫你記的照列；照實說，給「打開設定」 ----
  eq((await api(p, '/api/life/share', { method: 'PUT', body: { todos: false } })).body.todos, false, '（準備）關掉「讓 TA 知道你的行程」');
  const off0 = (await api(p, '/api/characters/' + c.id + '/phone/calendar?month=' + today.slice(0, 7))).body;
  ok(!JSON.stringify(off0).includes('交水電費') && off0.items.some((x) => x.title === '把借的書還給圖書館') && off0.share.todos === false, '後端・關掉分享：回傳裡沒有你自己記的待辦，TA 幫你記的照列', off0.items.filter((x) => x.kind === 'todo'));
  await app(fr2, 'calendar');
  rows = await fr2.$$eval('.tp-cag li', (ls) => ls.map((l) => l.innerText.replace(/\s+/g, ' ')));
  ok(!rows.some((x) => /交水電費/.test(x)) && rows.some((x) => /把借的書還給圖書館/.test(x)), '行事曆・關掉分享：你自己記的待辦不見了，TA 幫你記的還在', rows);
  t = await bodyText(fr2);
  ok(/你自己記的待辦不在這裡/.test(t) && /關掉了「讓 TA 知道你的行程」/.test(t) && !!(await fr2.$('.tp-cshare [data-a="cshare"]')), '行事曆・關掉分享：照實說為什麼，給「打開設定」', t.slice(-300));
  ok(!/他|她/.test(t), '行事曆：沒有「他／她」');
  await fr2.evaluate(() => { const b = document.querySelector('#tpbody'); if (b) b.scrollTop = b.scrollHeight; });
  await check(p, fr2, '行事曆・關掉分享', 'calendar-share-off');
  await fr2.click('.tp-cshare [data-a="cshare"]');
  ok(!!(await topFrame(p, 'Settings.dc.html').catch(() => null)), '按「打開設定」：打開設定');
  await api(p, '/api/life/share', { method: 'PUT', body: { todos: true } });
  for (let i = 0; i < 4 && !/TaPhone/.test(await topPage(p)); i++) { await p.evaluate(() => WarmthOS.back()); await sleep(1200); }
  fr2 = await topFrame(p, 'TaPhone.html'); await settle(fr2);
  await fr2.waitForFunction(() => /交水電費/.test((document.querySelector('#tpbody') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
  ok(/交水電費/.test(await bodyText(fr2)), '從設定打開分享再回來：行事曆重新讀，你的待辦又出現了');

  // ---- 動態：朋友圈 ----
  await app(fr2, 'feed');
  const tabs = await fr2.$$eval('[data-a="ftab"]', (bs) => bs.map((b) => b.textContent + ':' + b.getAttribute('aria-selected')));
  eq(tabs, ['朋友圈:true', 'ANGEL.NET:false'], '動態：兩個分頁，先看朋友圈');
  let cards = await fr2.$$eval('.tp-post', (ls) => ls.map((l) => ({ chip: (l.querySelector('.tp-chip') || {}).textContent || '', t: l.querySelector('.tx').textContent })));
  eq(cards.map((x) => x.chip), ['AI 生成', 'AI 生成'], '朋友圈：TA 自己寫的兩則，每一則都標「AI 生成」');
  t = await bodyText(fr2);
  ok(!/（範本）今天也是普通的一天|下雨了，記得帶傘/.test(t), '沒接上 AI 時的範本：一句都不列出', t.slice(0, 300));
  ok(/另外有 2 則是沒接上 AI 時自動留下的範本句，不是 TA 寫的/.test(t) && !!(await fr2.$('.tp-tplnote')), '照實說有 2 則範本沒有列出、為什麼', t.slice(0, 300));
  ok(!!(await fr2.$('.tp-tplnote [data-a="setai"]')), '沒有設定 AI：範本說明旁邊有「去設定 AI」');
  await check(p, fr2, '動態・朋友圈', 'feed-moments');
  await fr2.click('[data-a="fmoments"]');
  ok(!!(await topFrame(p, 'Moments.dc.html').catch(() => null)), '按「在朋友圈打開」：打開朋友圈');
  await p.evaluate(() => WarmthOS.back()); await sleep(1200);
  const fr3 = await topFrame(p, 'TaPhone.html'); await settle(fr3);
  // ---- 動態：ANGEL.NET ----
  if (!(await fr3.$('[data-a="ftab"]'))) await app(fr3, 'feed');
  await fr3.click('[data-a="ftab"][data-t="angel"]'); await settle(fr3);
  cards = await fr3.$$eval('.tp-post', (ls) => ls.map((l) => ({ chip: (l.querySelector('.tp-chip') || {}).textContent || '', bs: (l.querySelector('.bs') || {}).textContent || '', go: !!l.querySelector('[data-a="fpost"][data-p]') })));
  eq(cards.map((x) => x.chip), ['AI 生成', '依資料整理'], 'ANGEL.NET：只列公開的兩則，每一則都直接標 genLabel');
  ok(/根據：連續 30 天/.test(cards[1] && cards[1].bs), '依資料整理的那則寫出根據', cards);
  ok(cards.every((x) => x.go), 'ANGEL.NET：每一則都有「看這則」', cards);
  t = await bodyText(fr3);
  ok(!/只給熟人看的一句|只有自己看得到的一句/.test(t), 'ANGEL.NET：熟人、私人的貼文不出現在 TA 的手機');
  ok(t.indexOf(sd.account) >= 0, 'ANGEL.NET：寫出 TA 的帳號');
  await check(p, fr3, '動態・ANGEL.NET', 'feed-angel');
  // 「看這則」：用 N3 的深連結（an:open 帶 post）直接在 ANGEL.NET 打開那一則
  await fr3.click('.tp-post [data-a="fpost"]');
  const pf = await topFrame(p, 'Angel.html').catch(() => null);
  ok(!!pf, '按「看這則」：打開 ANGEL.NET');
  if (pf) {
    const opened = await pf.waitForFunction((id) => !!document.querySelector('#anaside .an-post[data-post="' + id + '"], #ansheet .an-post[data-post="' + id + '"]'), 'tpe_an1_' + c.id, { timeout: 30000 }).then(() => true).catch(() => false);
    ok(opened, 'ANGEL.NET 直接打開那一則貼文（an:open { post } → AN.openPost）');
    ok(await pf.evaluate(() => sessionStorage.getItem('an:open') === null), 'an:open 用過就清掉');
    await shot(p, 'feed-angel-post');
  }
  for (let i = 0; i < 4 && !/TaPhone/.test(await topPage(p)); i++) { await p.evaluate(() => WarmthOS.back()); await sleep(1200); }
  const fr5 = await topFrame(p, 'TaPhone.html'); await settle(fr5);
  if (!(await fr5.$('[data-a="ftab"]'))) await app(fr5, 'feed');
  if (!(await fr5.$('[data-a="ftab"][data-t="angel"][aria-selected="true"]'))) { await fr5.click('[data-a="ftab"][data-t="angel"]'); await settle(fr5); }
  await fr5.click('[data-a="fangel"][data-id]');
  const af = await topFrame(p, 'Angel.html').catch(() => null);
  ok(!!af, '按「在 ANGEL.NET 打開」：打開 ANGEL.NET');
  if (af) {
    const prof = await af.waitForFunction((n) => { const x = document.querySelector('.an-prof h3'); return x && x.textContent.indexOf(n) >= 0; }, c.name, { timeout: 30000 }).then(() => true).catch(() => false);
    ok(prof, 'ANGEL.NET 直接打開 TA 的個人頁（an:open → AN.openProfile）');
    ok(await af.evaluate(() => sessionStorage.getItem('an:open') === null), 'an:open 用過就清掉（下次打開 ANGEL.NET 不會又跳到 TA 的個人頁）');
    await shot(p, 'feed-angel-profile');
  }
  // ---- 朋友圈看不到 TA（你在別的地方隱藏了 TA 的動態，再回到手機）：照實說原因，不是錯誤 ----
  await p.evaluate((id) => YWVecMemApp.db.run("UPDATE characters SET data = json_set(data, '$.rel.hidden', json('true')) WHERE id = ?", id), c.id);
  // 返回：先關掉個人頁，再回到 TA 的手機
  for (let i = 0; i < 4 && !/TaPhone/.test(await topPage(p)); i++) { await p.evaluate(() => WarmthOS.back()); await sleep(1200); }
  const off = (await api(p, '/api/characters/' + c.id + '/phone/feed?src=moments')).body;
  ok(off.off && off.off.why === 'hidden' && off.posts.length === 0, '後端：隱藏了 TA 的動態，朋友圈分頁回原因、不回貼文', off);
  // 回到手機：動態會重新讀（封鎖、隱藏隨時會變），切回朋友圈分頁
  const fr4 = await topFrame(p, 'TaPhone.html'); await settle(fr4);
  if (!(await fr4.$('[data-a="ftab"]'))) await app(fr4, 'feed');
  await fr4.click('[data-a="ftab"][data-t="moments"]'); await settle(fr4);
  await fr4.waitForSelector('[data-a="fblock"]', { timeout: 15000 }).catch(() => {});   // 回到前景時重新讀的那一次回來了
  t = await bodyText(fr4);
  ok(/你隱藏了 江予禾 的動態/.test(t) && !/今天的雲很低/.test(t) && !!(await fr4.$('[data-a="fblock"]')), '朋友圈看不到 TA：說清楚原因，給「打開黑名單」', t.slice(0, 200));
  await check(p, fr4, '動態・看不到 TA', 'feed-hidden');
  await fr4.click('[data-a="fblock"]');
  ok(!!(await topFrame(p, 'Blocklist.html').catch(() => null)), '按「打開黑名單」：打開黑名單');
  eq(errs, [], '行事曆與動態：沒有程式錯誤');
  await ctx.close();
}

/* ================= 4. 平板 820×1180 ================= */
async function tablet() {
  console.log('\n平板 820×1180：手機畫面、相冊、音樂、鎖定畫面都不溢出');
  const { ctx, p, errs } = await open(820, 1180);
  const c = await mkChar(p, '程雨晴');
  await seed(p, c, { preview: PREVIEW });
  const fr = await openPhone(p, c);
  await check(p, fr, '平板・桌面', 'tablet-desk');
  await app(fr, 'photos');
  await fr.waitForFunction(() => document.querySelector('.tp-album img[src^="blob:"]'), null, { timeout: 20000 }).catch(() => {});
  ok((await fr.$$eval('.tp-pol', (bs) => bs.filter((b) => b.querySelector('.tp-chip.ai')).length)) === 5, '平板・相冊：每一張都標「AI 生成」');
  await check(p, fr, '平板・相冊', 'tablet-album');
  await app(fr, 'music');
  await fr.click('[data-a="mtab"][data-t="shared"]'); await sleep(300);
  ok((await labels(fr)).sys >= 1, '平板・音樂・分享過：標「依資料整理」');
  await check(p, fr, '平板・音樂', 'tablet-music');
  await app(fr, 'memo');
  ok((await labels(fr)).noai === 1, '平板・備忘錄：沒接上 AI 照實說');
  await check(p, fr, '平板・備忘錄', 'tablet-memo');
  await seedCalFeed(p, c);
  await app(fr, 'calendar');
  ok(await fr.$$eval('.tp-cag li', (ls) => ls.length >= 4 && ls.every((l) => !!l.querySelector('.tp-chip'))), '平板・行事曆：每一筆都標來源');
  await check(p, fr, '平板・行事曆・週', 'tablet-calendar-week');
  await fr.click('[data-a="cview"][data-v="month"]'); await settle(fr);
  await check(p, fr, '平板・行事曆・月', 'tablet-calendar-month');
  await app(fr, 'feed');
  ok((await fr.$$eval('.tp-post', (ls) => ls.length)) === 2 && !!(await fr.$('.tp-tplnote')), '平板・動態：朋友圈兩則，範本只說有幾則');
  await check(p, fr, '平板・動態', 'tablet-feed');
  const c2 = await mkChar(p, '何星河', { privacyLock: { phone: true, diary: false } });
  const fr2 = await openPhone(p, c2);
  await check(p, fr2, '平板・鎖定畫面', 'tablet-lock');
  eq(errs, [], '平板：沒有程式錯誤');
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const ONLY = process.env.TAPHONE_ONLY || '';
for (const [n, f] of [['offline', offline], ['privacy', privacy], ['model', withModel], ['calfeed', calFeed], ['tablet', tablet]]) {
  if (ONLY && ONLY.split(',').indexOf(n) < 0) continue;
  try { await f(); } catch (e) { fail++; failed.push(n + ' 中斷：' + (e && e.message)); console.log('  ✗ ' + n + ' 中斷：' + (e && e.stack || e)); }
}
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
