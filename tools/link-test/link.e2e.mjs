#!/usr/bin/env node
/* 真人好友 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/link-test/link.e2e.mjs（CHAT_SHOTS=資料夾 可以指定截圖位置；要跑三、四分鐘）
   做的事：本機伺服器 → 三個互不相干的瀏覽器（小禾、阿原、小魚）各自用示範帳號進 App → 打開 os/Link.html。
   三個人共用記憶體內的 FriendsLink。舊版協定用 parity.test.mjs 與 PostgreSQL 比對，新版群聊授權另跑 guests.e2e.mjs。
   瀏覽器送往 …/rest/v1/rpc/warmth_link_* 的請求在這裡被攔下來交給它。登入是把 YowenID 換成會給假 token 的版本（token 裡的 sub 就是這個人）。
   走的路：沒設定後端／沒登入／後端還沒開通的說明 → 我的好友碼 → 用好友碼加好友、對方接受 → 私聊兩邊互傳（文字、語音、表情、圖片、紅包、轉帳）
   → 沒讀的數字與已讀 → 撤回 → 沒送出去重試 → 往上載入更早的、「新訊息」提示 → 建群、邀請、改群資料、群紅包、群轉帳
   → 帶角色進來（假模型回話；兩邊都看得到；兩個角色會互相接話，連著 4 句就停；細節在 guests.e2e.mjs）→ 免打擾、置頂、移出、退群 → 備註、查找、背景、清空 → 封鎖、刪好友 → 過期紅包退回。
   每個主要畫面都截圖（白天＋夜晚）、量版面（不能左右溢出、按鈕至少 44px）、看有沒有程式錯誤。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FriendsLink } from './fake-link-backend.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'link-'));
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
const near = (a, b, label) => ok(Math.abs(a - b) < 0.051, label, a + '（應該是 ' + b + '）');
const until = async (fn, ms = 9000, step = 200) => { const t = Date.now(); for (;;) { let v = null; try { v = await fn(); } catch (e) { v = null; } if (v || Date.now() - t > ms) return v; await sleep(step); } };

/* ---------- 假的 AI 模型（只在測試的瀏覽器裡；不連外、不用真的金鑰） ---------- */
const MOCK_HOST = 'llm.linktest.invalid';
const LLM = { calls: [] };
async function mockModel(ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'link-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n'), all = JSON.stringify(msgs);
    const link = /聯機聊天室/.test(sys);
    const call = link ? { sys, all, start: Date.now(), role: /你是 AI 角色「([^」]+)」/.exec(sys)?.[1] } : null;
    if (link) LLM.calls.push(call);
    const reply = async response => {
      await route.fulfill(response);
      if (call) call.end = Date.now();
    };
    // Both names appear in the roster. Match only the actual speaker and
    // let each take distinct turns, since duplicate dialogue is filtered.
    const turns={
      阿澈:['我覺得可以喔，算我一個。','明天我先去看海邊的公車。','我把時刻表夾在筆記裡了。','早上的車比較空。','小站外有一家麵包店。'],
      小雪:['晚安，別忘了明早的鬧鐘。','我帶一張地圖。','那我先查天氣。','東邊那段路比較好走。','海邊風大，記得外套。']
    };
    const n=call?LLM.calls.filter(c=>c.role===call.role).length-1:0;
    const text = link ? (turns[call.role]?.[n]||'') : (body.response_format ? '{}' : '嗯，我在。');
    if (body.stream) {
      const sse = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
        'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
      return reply({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
    }
    return reply({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}

/* ---------- 假的聯機伺服器：三個瀏覽器共用同一個 ---------- */
const FAKE = new FriendsLink();
let CLOCK = 0; FAKE.now = () => Date.now() + CLOCK;
const LINK_URL = 'https://link.test.invalid';
let deliveries;
const WIRE = [];                       // 送到聯機伺服器的每一個請求（誰、哪支函式、原始內容）
const NET = { lose: {}, evil: 0 };     // lose.send=1：下一次 send 伺服器收到了，但回應在路上掉了
async function linkRoutes(ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/evil.example/**', (route) => { NET.evil++; return route.abort(); });
  await ctx.route(LINK_URL + '/**', (route) => route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: cors }) : route.fulfill({ status: 404, headers: { ...cors, 'content-type': 'application/json' }, body: '{"message":"not found"}' }));
  await ctx.route('**/rest/v1/rpc/warmth_link_*', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const name = /warmth_link_([a-z_]+)/.exec(req.url())[1], auth = req.headers().authorization || '', raw = req.postData() || '{}';
    let uid = ''; try { uid = JSON.parse(Buffer.from(auth.replace(/^Bearer\s+/, '').split('.')[1], 'base64').toString()).sub || ''; } catch (e) { uid = ''; }
    let args = {}; try { args = JSON.parse(raw); } catch (e) { args = {}; }
    WIRE.push({ uid, name, raw, key: req.headers().apikey || '' });
    if (!uid) return route.fulfill({ status: 401, headers: { ...cors, 'content-type': 'application/json' }, body: '{"message":"JWT missing"}' });
    if (name==='send' && args.p_body==='連續三次傳送前斷線' && NET.rejectBefore>0) { NET.rejectBefore--; return route.abort('failed'); }
    const r = FAKE.http(uid, name, args);
    if (deliveries && name === 'messages' && !req.frame().parentFrame()) {
      for (const m of r.body?.messages || []) deliveries.push({ id: m.id, reader: FAKE.byUid.get(uid)?.id, at: Date.now() });
    }
    if (NET.lose[name] > 0) { NET.lose[name]--; return route.abort('failed'); }
    return route.fulfill({ status: r.status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(r.body === undefined ? null : r.body) });
  });
}
const prof = (U) => FAKE.byUid.get(U.uid);
const pid = (U) => prof(U).id;
const roomsOf = (U) => [...FAKE.rooms.values()].filter((r) => r.members.has(pid(U)));
const directOf = (U, V) => [...FAKE.rooms.values()].find((r) => r.kind === 'direct' && [r.a, r.b].includes(pid(U)) && [r.a, r.b].includes(pid(V)));
const srv = (U, name, args) => FAKE.http(U.uid, name, args || {});

/* ---------- 開瀏覽器、進 App ---------- */
let BR, BASE;
const TOKENS = [], LOGS = [];
async function openUser(tag, nick) {
  const ctx = await BR.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  try { await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); } catch (e) { /* 沒有這個權限就算了 */ }
  await mockModel(ctx); await linkRoutes(ctx);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  p.on('console', (m) => { LOGS.push(m.text()); });
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_' + tag, login: tag, nick }) };
  // YOWEN_AUTH_CONFIG：開機時是空的（示範帳號模式）；之後測試把最上層視窗的 __cfg 設成假的後端網址，就等於「這個版本有接雲端」
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { try { return window.top.__cfg || {}; } catch (e) { return {}; } }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await boot(p);
  return { ctx, p, errs, tag, uid: 'u_' + tag, nick };
}
async function boot(p) {
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
}
const setCfg = (U) => U.p.evaluate((url) => { window.__cfg = { supabaseUrl: url, supabasePublishableKey: 'pk_test_link' }; }, LINK_URL);
/** 登入：把外殼的 YowenID 換成會給 token 的（真的 App 裡這個 token 來自 Supabase 登入） */
async function signIn(U) {
  const tok = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: U.uid, role: 'authenticated' })).toString('base64') + '.sig' + U.tag;
  TOKENS.push(tok);
  await U.p.evaluate(([tok, uid, nick]) => { const old = window.YowenID; window.YowenID = Object.assign({}, old, { accessToken: async () => tok, session: () => ({ id: uid, login: uid, nick }), mode: 'supabase', status: () => ({ expired: false, offline: '', signedIn: true, mode: 'supabase' }) }); }, [tok, U.uid, U.nick]);
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function page(p, name) {
  await p.evaluate((n) => WarmthOS.nav(n, {}), name);
  let fr = null;
  for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); }
  if (!fr) throw new Error('找不到頁面 ' + name);
  await sleep(900);
  return fr;
}
let shotN = 0;
const shot = async (U, name) => { shotN++; await U.p.evaluate(() => document.querySelectorAll('.ywt-hint').forEach((h) => { h.style.display = 'none'; })); await sleep(380); await U.p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const tone = async (U, night) => { const f = (n) => { const de = document.documentElement; de.classList.toggle('wk-night', n); de.setAttribute('data-wos-tone', n ? 'night' : 'mist'); }; await U.p.evaluate(f, night); for (const fr of U.p.frames()) { try { await fr.evaluate(f, night); } catch (e) { /* 這個框不在了 */ } } await sleep(260); };
/** 同一個畫面拍白天和夜晚各一張 */
const shot2 = async (U, name) => { await shot(U, name + '-day'); await tone(U, true); await shot(U, name + '-night'); await tone(U, false); };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const balance = async (U) => Number((await api(U.p, '/api/pay')).body.balance);

/* ---------- 頁面上的小動作 ---------- */
const text = (fr, sel) => fr.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const texts = (fr, sel) => fr.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText.trim()), sel);
const count = (fr, sel) => fr.evaluate((s) => document.querySelectorAll(s).length, sel);
const has = (fr, sel) => fr.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden; }, sel);
const toast = (fr) => text(fr, '#lktoast');
const poke = async (fr) => { await fr.evaluate(() => { document.dispatchEvent(new Event('wos:shown')); }); await sleep(700); };
const act = (fr, a, more) => fr.click('#lkroot [data-a="' + a + '"]' + (more || ''));
const sfn = (fr, f, more) => fr.click('#lksheet [data-f="' + f + '"]' + (more || ''));
const sheetOpen = (fr) => fr.waitForSelector('#lksheet.on', { timeout: 6000 }).then(() => sleep(420));
const sheetGone = (fr) => until(() => fr.evaluate(() => document.getElementById('lksheet').hidden), 4000);
const closeSheet = async (fr) => { if (await has(fr, '#lksheet.on')) { await fr.click('#lksheet [data-a="sheet-close"]'); await sheetGone(fr); } };
const tab = async (fr, t) => { await fr.click('#lkroot .wk-seg [data-t="' + t + '"]'); await sleep(350); };
const backBtn = async (fr) => { await fr.click('#lkmain .lk-top [data-a="back"]'); await sleep(450); };
const view = (fr) => fr.evaluate(() => (/v-(\w+)/.exec(document.getElementById('lkmain').className) || [])[1] || '');
const homeView = async (fr) => { for (let i = 0; i < 5 && (await view(fr)) !== 'home'; i++) await backBtn(fr); await sleep(200); };
const openRoomRow = async (fr, id) => { await homeView(fr); await tab(fr, 'msgs'); await poke(fr); await fr.click('#lk-home .lk-row.room[data-id="' + id + '"]'); await fr.waitForSelector('#lk-in', { timeout: 8000 }); await until(() => fr.evaluate(() => !document.querySelector('#lk-msgs .lk-loading')), 6000); await sleep(350); };
const say = async (fr, t) => { await fr.fill('#lk-in', t); await fr.click('#lkroot [data-a="send"]'); };
const bubbles = (fr) => fr.evaluate(() => [...document.querySelectorAll('#lk-msgs .lk-msg')].map((m) => ({ id: Number(m.getAttribute('data-id')) || 0, me: m.classList.contains('me'), bot: m.classList.contains('bot'), cls: m.className, t: (m.querySelector('.lk-bub') || m.querySelector('.lk-pk') || m).innerText.trim(), who: (m.querySelector('.lk-who') || {}).innerText || '', st: (m.querySelector('.lk-st') || {}).innerText || '' })));
const sees = (fr, t, ms) => until(async () => (await bubbles(fr)).some((b) => b.t.indexOf(t) >= 0 && !/pending|failed/.test(b.cls)), ms || 9000);
const sysLines = (fr) => texts(fr, '#lk-msgs .lk-sys');
const panel = async (fr, p) => { const open = await fr.evaluate((p) => { const b = document.querySelector('.lk-comp [data-p="' + p + '"]'); return b.getAttribute('aria-expanded') === 'true'; }, p); if (!open) { await fr.click('.lk-comp [data-p="' + p + '"]'); await sleep(250); } };
const menuOn = async (fr, t) => { await fr.evaluate((t) => { const m = [...document.querySelectorAll('#lk-msgs .lk-msg')].reverse().find((x) => x.innerText.indexOf(t) >= 0), e = m && m.querySelector('[data-menu]'); if (e) e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); }, t); await fr.waitForSelector('.warmth-context[open]'); };
const menuAction = async (fr,label) => {
  await fr.getByRole('menuitem',{name:label,exact:true}).click();
  if (label==='撤回') {
    const prompt=fr.getByRole('alertdialog');
    await prompt.waitFor();
    ok((await prompt.textContent()).includes('撤回'),'撤回前確認操作');
    await prompt.locator('[data-confirm=ok]').click();
  }
  await fr.waitForSelector('.warmth-context[open]',{state:'detached'});
};
/** 版面：不能左右溢出；按鈕、輸入框至少 44px（.wk-switch 是共用元件，摸得到的範圍用 ::before 撐到 44，這裡不量它的外觀大小；.mcal-hint 同樣用 ::after） */
const layout = (fr) => fr.evaluate(() => {
  const root = document.getElementById('lkroot'), rw = root.clientWidth, rr = root.getBoundingClientRect(), k = rr.width / rw || 1, bad = [], small = [];
  root.querySelectorAll('*').forEach((el) => {
    if (!el.offsetParent || el.closest('.lk-guests') || el.closest('[hidden]') || el.id === 'lkfile') return;
    if (el.closest('.lk-pages')) { const p = el.closest('.lk-pages'); if (p !== el && !(el.closest('.lk-grid') === p.children[Math.round(p.scrollLeft / p.clientWidth)])) return; }   // ＋面板左右滑：只看現在這一頁
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if ((r.right - rr.left) / k > rw + 1 || (r.left - rr.left) / k < -1) bad.push((el.className && el.className.baseVal !== undefined ? 'svg' : el.className || el.tagName) + ' ' + Math.round((r.left - rr.left) / k) + '~' + Math.round((r.right - rr.left) / k));
    // 頭像畫 32，點得到的範圍由 ::after 撐到 44
    const a = getComputedStyle(el, '::after'), grow = a.content !== 'none' && a.position === 'absolute' ? 2 * Math.max(0, -parseFloat(a.top) || 0) : 0;
    if (el.matches('button, input, textarea') && !el.matches('.wk-switch, .mcal-hint') && (el.offsetHeight + grow < 44 || el.offsetWidth + grow < 44)) small.push((el.innerText || el.getAttribute('aria-label') || el.className).slice(0, 12) + ' ' + el.offsetWidth + 'x' + el.offsetHeight);
  });
  const sc = [...root.querySelectorAll('.lk-body, .lk-msgs, .lk-sh-b')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.className);
  return { over: bad.slice(0, 6), small: small.slice(0, 8), scroll: sc };
});
const lay = async (fr, label) => { const l = await layout(fr); ok(!l.over.length && !l.small.length && !l.scroll.length, '版面（' + label + '）：沒有左右溢出，按鈕都至少 44px', l); };
/** 做一張測試用的圖（有雜訊的大圖，才看得出有沒有壓縮） */
const makePng = (p, w, h) => p.evaluate(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#AFC6DD'); gr.addColorStop(1, '#CDB58A'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { g.fillStyle = 'hsl(' + (i * 37 % 360) + ',45%,' + (40 + i % 40) + '%)'; g.fillRect((i * 97) % w, (i * 61) % h, 26, 26); } g.fillStyle = '#27313D'; g.font = 'bold 120px serif'; g.fillText('TEST', 80, 220); return c.toDataURL('image/png').split(',')[1]; }, [w, h]);
async function chooseFile(U, fr, sel, b64, name) {
  const [fc] = await Promise.all([U.p.waitForEvent('filechooser', { timeout: 8000 }), fr.click(sel)]);
  await fc.setFiles({ name: name || 'photo.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
}
async function aiSetup(U, name, persona) {
  const prov = await api(U.p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'link-dummy', model: 'link-model', makeDefault: true } });
  const ch = await api(U.p, '/api/characters', { body: { name, data: { age: 24, persona } } });
  return { prov: prov.status, ch: ch.status, id: ch.body && (ch.body.id || (ch.body.character && ch.body.character.id)), err: ch.body && ch.body.error };
}

async function run() {
  /* ============ 一、進不來的三種情況 ============ */
  console.log('\n真人好友：狀態（沒接雲端、沒登入、還沒開通）');
  const A = await openUser('a', '小禾');
  let fa = await page(A.p, 'Link.html');
  await fa.waitForSelector('.lk-gate', { timeout: 10000 });
  eq(await fa.getAttribute('.lk-gate', 'data-state'), 'notDeployed', '這個版本沒有設定後端：說明「用不了」，不是空白或錯誤');
  ok(/沒有接上雲端/.test(await text(fa, '.lk-gate')), '說明寫的是沒有接上雲端', await text(fa, '.lk-gate'));
  await setCfg(A);
  await act(fa, 'retry'); await sleep(700);
  eq(await fa.getAttribute('.lk-gate', 'data-state'), 'signedOut', '有後端但沒有雲端登入：請使用者登入');
  ok(/只存在這台裝置的帳號/.test(await text(fa, '.lk-gate')) && await has(fa, '.lk-gate [data-a="account"]'), '示範帳號：說明沒有雲端身分，給「帳號與登入」', await text(fa, '.lk-gate'));
  eq(WIRE.length, 0, '沒登入時不會對聯機伺服器送任何請求');
  await lay(fa, '沒登入'); await shot2(A, 'gate-signed-out');
  await signIn(A);
  FAKE.deployed = false;
  await act(fa, 'retry'); await sleep(900);
  eq(await fa.getAttribute('.lk-gate', 'data-state'), 'notDeployed', '登入了但伺服器還沒套用聯機函式（404）：說「還沒開通」');
  ok(/還沒開通/.test(await text(fa, '.lk-gate')), '說明寫的是還沒開通', await text(fa, '.lk-gate'));
  await shot(A, 'gate-not-deployed');
  FAKE.deployed = true;
  await act(fa, 'retry');
  await fa.waitForSelector('#lkroot .wk-seg', { timeout: 8000 }); await sleep(600);
  ok(!!prof(A), '開通之後按「再試一次」就進來了，伺服器上有了我的名片');
  ok(WIRE.every((w) => w.key === 'pk_test_link'), '每個請求都帶 apikey');

  /* ============ 二、我的好友碼、名片 ============ */
  console.log('\n我的好友碼');
  ok(/還沒有聊天/.test(await text(fa, '#lk-home')), '還沒有聊天時：說明＋「新增好友」', await text(fa, '#lk-home'));
  await lay(fa, '消息（空的）'); await shot(A, 'home-empty');
  await tab(fa, 'friends');
  const codeA = prof(A).code;
  ok(/^[2-9A-HJ-NP-Z]{8}$/.test(codeA), '好友碼是 8 碼（不含容易看錯的 0、1、I、O）', codeA);
  eq((await text(fa, '#lk-mycode')).replace(/\s/g, ''), codeA, '聯絡人頁顯示我的好友碼（4＋4 分開顯示）');
  await act(fa, 'copycode'); await sleep(300);
  ok(/複製好了/.test(await toast(fa)), '複製好友碼', await toast(fa));
  await act(fa, 'profile'); await sheetOpen(fa);
  await fa.fill('#lk-nick', '小禾');
  await sfn(fa, 'ok'); await sheetGone(fa);
  eq(prof(A).nickname, '小禾', '改暱稱');
  await lay(fa, '聯絡人（沒有好友）');

  /* ============ 三、用好友碼加好友 ============ */
  console.log('\n用好友碼加好友');
  const B = await openUser('b', '阿原'); await setCfg(B); await signIn(B);
  srv(B, 'hello', { p_nick: '阿原' });
  const C = await openUser('c', '小魚'); await setCfg(C); await signIn(C);
  srv(C, 'hello', { p_nick: '<img src=x onerror="window.__xss=1">小魚' });
  let fb = await page(B.p, 'Link.html'); await fb.waitForSelector('#lkroot .wk-seg', { timeout: 10000 });
  let fc = await page(C.p, 'Link.html'); await fc.waitForSelector('#lkroot .wk-seg', { timeout: 10000 });
  await act(fa, 'menu'); await sheetOpen(fa);
  eq((await texts(fa, '#lksheet .lk-row b')).join('|'), '新增好友|發起群聊|我的好友碼', '右上角「＋」：新增好友、發起群聊、我的好友碼');
  await sfn(fa, 'a'); await sleep(500);
  await fa.fill('#lk-code', 'ZZZZ2222'); await sfn(fa, 'find'); await sleep(500);
  ok(/找不到這個好友碼/.test(await text(fa, '#lk-found')), '打錯的好友碼：說找不到', await text(fa, '#lk-found'));
  await fa.fill('#lk-code', prof(B).code.toLowerCase()); await sfn(fa, 'find');
  await fa.waitForSelector('#lk-found .lk-who-card', { timeout: 5000 });
  ok(/阿原/.test(await text(fa, '#lk-found .lk-who-card')), '輸入對的好友碼（小寫也可以）：看到對方的暱稱', await text(fa, '#lk-found'));
  await fa.fill('#lk-note', '我是小禾');
  await lay(fa, '新增好友'); await shot2(A, 'add-friend');
  await sfn(fa, 'req'); await sheetGone(fa);
  ok(/申請送出了/.test(await toast(fa)), '送出好友申請', await toast(fa));
  await poke(fa); await act(fa, 'reqs'); await sleep(400);
  ok(/阿原/.test(await text(fa, '#lkmain')) && /等對方回覆/.test(await text(fa, '#lkmain')), '「新的好友」裡看得到我送出的申請：等對方回覆', await text(fa, '#lkmain'));
  await backBtn(fa);
  // 阿原那邊
  await poke(fb);
  ok(await until(() => has(fb, '#lkroot .wk-seg [data-t="friends"] .lk-dot'), 5000), '對方的「聯絡人」分頁出現小紅點');
  await tab(fb, 'friends');
  ok(/1 個人想加你/.test(await text(fb, '#lk-home')), '「新的好友」那一列寫有 1 個人想加你', (await text(fb, '#lk-home')).slice(0, 200));
  await act(fb, 'reqs'); await sleep(400);
  ok(/小禾/.test(await text(fb, '.lk-row.req')) && /我是小禾/.test(await text(fb, '.lk-row.req')), '申請裡有對方的暱稱和那句話', await text(fb, '.lk-row.req'));
  await lay(fb, '新的好友'); await shot2(B, 'requests');
  await fb.click('.lk-row.req [data-a="respond"][data-y="1"]'); await sleep(700);
  ok(/你們是好友了/.test(await toast(fb)), '接受', await toast(fb));
  await backBtn(fb); await poke(fb);
  ok(await until(async () => /小禾/.test(await text(fb, '#lk-home')), 5000), '接受的人：好友列表有對方');
  await poke(fa);
  ok(await until(async () => (await count(fa, '#lk-home [data-a="friend"]')) === 1, 6000), '申請的人：好友列表也有對方了');
  await lay(fa, '聯絡人'); await shot2(A, 'home-contacts');
  const dAB = directOf(A, B);
  ok(!!dAB, '伺服器上有了兩個人的私聊');

  /* ============ 四、私聊：每一種訊息 ============ */
  console.log('\n私聊：文字、沒讀的數字、已讀');
  await openRoomRow(fa, dAB.id);
  ok(/你們已經是好友了/.test((await sysLines(fa)).join()), '聊天室一開始有一行「你們已經是好友了」（這個假後端還是舊的字，畫面上一律說好友）', await sysLines(fa));
  await say(fa, '嗨，阿原');
  ok(await sees(fa, '嗨，阿原'), '小禾送出文字');
  await homeView(fb); await tab(fb, 'msgs'); await poke(fb);
  eq(await text(fb, '#lk-home .lk-row.room .lk-badge'), '1', '阿原的列表：這個聊天有 1 則沒讀');
  ok(/嗨，阿原/.test(await text(fb, '#lk-home .lk-row.room')), '列表上看得到最後一句');
  const bdg = await fb.evaluate(() => JSON.parse(localStorage.getItem('warmth.link.badge') || 'null'));
  ok(bdg && bdg.unread === 1 && bdg.u === 'u_b', '入口用的數字存下來了（沒讀 1）', bdg);
  await lay(fb, '消息'); await shot(B, 'home-msgs-unread');
  await openRoomRow(fb, dAB.id);
  ok(await sees(fb, '嗨，阿原'), '阿原打開聊天看到那一句');
  await say(fb, '嗨嗨，終於加到了');
  ok(await sees(fa, '嗨嗨，終於加到了'), '阿原回話，小禾幾秒內看到（輪詢）');
  ok(await until(async () => (await bubbles(fa)).some((b) => b.me && /已讀/.test(b.st)), 8000), '對方讀了之後，小禾的最後一則底下出現「已讀」');
  eq(FAKE.http(B.uid, 'badge', {}).body.unread, 0, '阿原讀過之後沒讀的數字歸零');

  console.log('\n私聊：語音、表情、圖片');
  await panel(fa, 'plus');
  eq((await texts(fa, '#lk-panel .lk-tool b')).slice(0, 26).join('|'), '相簿|拍攝|視訊通話|語音通話|一起玩|檔案|名片|AI 助手|共同日程|一起聽|共同畫板|虛擬禮物|小程式|錄音|邀請 AI|遊戲中心|雙人創作室|霧港調查社|好友聯機|一起畫畫|一起學習|一起聽歌|一起看片|文字朗讀|紅包|轉帳', '核對現行私聊功能');
  await lay(fa, '＋面板'); await shot2(A, 'chat-plus-panel');
  await act(fa, 'voice-new'); await sheetOpen(fa);
  ok(/不是錄你的聲音/.test(await text(fa, '#lksheet')), '語音面板老實寫：是把字念出來，不是錄音');
  await fa.fill('#lk-vt', '晚點要不要一起吃飯');
  await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(() => has(fb, '#lk-msgs .lk-msg:not(.me) .lk-bub.voice'), 9000), '語音條送到對方');
  await fb.click('#lk-msgs .lk-msg:not(.me) .lk-bub.voice'); await sleep(300);
  eq(await text(fb, '#lk-msgs .lk-vtext'), '晚點要不要一起吃飯', '對方點語音條：顯示文字');
  await panel(fa, 'stk');
  await fa.click('#lk-panel .lk-emos button'); await sleep(150);
  ok((await fa.inputValue('#lk-in')).length > 0, '小表情：點一下加進輸入框');
  await lay(fa, '表情面板');
  await fa.fill('#lk-in', '');
  ok(!(await has(fa, '#lk-panel')), '點回輸入框：面板收起來');
  await panel(fa, 'stk');
  await fa.click('#lk-panel [data-a="stktab"][data-t="big"]'); await sleep(300);
  await shot(A, 'chat-sticker-panel');
  await fa.click('#lk-panel .lk-stks button.emo'); await sleep(200);
  ok(await until(() => has(fb, '#lk-msgs .lk-msg:not(.me) .lk-stk.emo'), 9000), '表情包送到對方（大表情）');
  await panel(fa, 'plus');
  const big = await makePng(A.p, 2400, 1800);
  await chooseFile(A, fa, '#lk-panel [data-a="pick-img"]', big);
  ok(await until(() => has(fb, '#lk-msgs .lk-msg:not(.me) .lk-img img[src^="data:image/jpeg;base64,"]'), 15000), '圖片送到對方');
  const im = dAB.msgs.filter((m) => m.kind === 'image').pop();
  ok(im && im.meta.img.length <= 400 * 1024 && Math.max(im.meta.w, im.meta.h) <= 1280, '圖片在送出前縮過：400 KB 以內、最長邊 1280 以內', im && { len: im.meta.img.length, w: im.meta.w, h: im.meta.h, src: Math.round(big.length / 1024) + 'KB 的原圖' });
  await fb.click('#lk-msgs .lk-msg:not(.me) .lk-img'); await sleep(300);
  ok(await has(fb, '#lkviewer img[src^="data:image/jpeg"]'), '點圖片：放大看');
  await lay(fb, '看圖');
  await fb.click('#lkviewer [data-a="viewer-close"]'); await sleep(200);
  ok(!(await has(fb, '#lkviewer')), '關掉看圖');

  console.log('\n私聊：紅包、轉帳（遊戲錢包）');
  const a0 = await balance(A), b0 = await balance(B);
  await panel(fa, 'plus'); await act(fa, 'packet-new'); await sheetOpen(fa);
  ok(await until(async () => /遊戲錢包餘額/.test(await text(fa, '#lk-bal')), 4000) && /不是真的錢/.test(await text(fa, '#lksheet')), '紅包面板：顯示遊戲錢包餘額，寫明不是真的錢', await text(fa, '#lk-bal'));
  await fa.fill('#lk-amt', String(a0 + 1)); await sfn(fa, 'ok'); await sleep(600);
  ok(a0 + 1 > 200000 ? /金額要在/.test(await toast(fa)) : /餘額不夠/.test(await toast(fa)), '錢包不夠時發不出去', await toast(fa));
  eq(dAB.msgs.filter((m) => m.kind === 'redpacket').length, 0, '沒有發出紅包');
  await fa.fill('#lk-amt', '8.8'); await fa.fill('#lk-pnote', '請你喝奶茶');
  await lay(fa, '發紅包'); await shot2(A, 'packet-new');
  await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(() => has(fa, '#lk-msgs .lk-msg.me:not(.pending) .lk-pk'), 6000), '小禾發出紅包');
  near(await balance(A), a0 - 8.8, '發的人這台的遊戲錢包扣了 8.8');
  ok(await until(() => has(fb, '#lk-msgs .lk-msg:not(.me) .lk-pk'), 9000), '紅包送到對方');
  ok(/請你喝奶茶/.test(await text(fb, '#lk-msgs .lk-pk')) && /遊戲錢包/.test(await text(fb, '#lk-msgs .lk-pk')), '紅包卡片：那句話＋「遊戲錢包」', await text(fb, '#lk-msgs .lk-pk'));
  await fb.click('#lk-msgs .lk-msg:not(.me) .lk-pk'); await sheetOpen(fb);
  await fb.waitForSelector('#lksheet [data-f="claim"]', { timeout: 5000 });
  await shot(B, 'packet-open');
  await sfn(fb, 'claim');
  ok(await until(async () => /8\.8/.test(await text(fb, '#lksheet .lk-pkd-amt')), 6000), '對方開紅包：領到 8.8', await text(fb, '#lksheet'));
  await lay(fb, '紅包詳情'); await shot2(B, 'packet-claimed');
  near(await balance(B), b0 + 8.8, '領的人這台的遊戲錢包多了 8.8');
  await closeSheet(fb);
  await fb.click('#lk-msgs .lk-msg:not(.me) .lk-pk'); await sheetOpen(fb); await sleep(500);
  ok(!(await has(fb, '#lksheet [data-f="claim"]')) && /你領到/.test(await text(fb, '#lksheet')), '再點一次：只看記錄，不能再領');
  near(await balance(B), b0 + 8.8, '不會重複入帳');
  await closeSheet(fb);
  ok(await until(async () => /領取了/.test((await sysLines(fa)).join()), 8000), '發的人看到「阿原 領取了 小禾 的紅包」', await sysLines(fa));
  await panel(fb, 'plus'); await act(fb, 'transfer-new'); await sheetOpen(fb);
  await fb.fill('#lk-amt', '20'); await fb.fill('#lk-pnote', '上次的車錢');
  await sfn(fb, 'ok'); await sheetGone(fb);
  ok(await until(() => has(fa, '#lk-msgs .lk-msg:not(.me) .lk-pk.tr'), 9000), '阿原轉帳，小禾收到轉帳卡片');
  near(await balance(B), b0 + 8.8 - 20, '轉的人扣了 20');
  await fa.click('#lk-msgs .lk-msg:not(.me) .lk-pk.tr'); await sheetOpen(fa);
  await fa.waitForSelector('#lksheet [data-f="claim"]', { timeout: 5000 });
  await sfn(fa, 'claim');
  ok(await until(async () => /你收下了/.test(await text(fa, '#lksheet')), 6000), '小禾收下轉帳', await text(fa, '#lksheet'));
  near(await balance(A), a0 - 8.8 + 20, '收的人多了 20');
  await closeSheet(fa);
  await fa.evaluate(() => { const b = document.getElementById('lk-msgs'); b.scrollTop = b.scrollHeight; }); await sleep(300);
  await lay(fa, '私聊'); await shot2(A, 'chat-direct');

  console.log('\n私聊：複製、撤回、沒送出去重試');
  await say(fa, '這句打錯了');
  ok(await sees(fa, '這句打錯了') && await sees(fb, '這句打錯了'), '送出一句（兩邊都看到）');
  await menuOn(fa, '這句打錯了');
  eq((await texts(fa, '.warmth-context [role=menuitem]')).join('|'), '引用|複製|轉發|收藏|多選|撤回', '自己的訊息：最常用的六個，有撤回');
  const MORE = ['編輯', '提醒', '書籤', '訊息串', '置頂', '檢舉'];   // 小程式會再多加幾個（貼到便利貼、加到日程…），這裡只看聊天自己的
  await fa.click('.lkc-more'); eq((await texts(fa, '.warmth-context [role=menuitem]')).filter((x) => MORE.includes(x)).join('|'), '編輯|提醒|書籤|訊息串|置頂', '其他收在「更多」'); await fa.click('.lkc-more');
  await shot(A, 'message-menu');
  await menuAction(fa, '撤回'); await sheetGone(fa);
  ok(await until(async () => !(await bubbles(fa)).some((b) => /這句打錯了/.test(b.t)), 5000), '撤回：自己這邊那句不見了');
  ok(await until(async () => !(await bubbles(fb)).some((b) => /這句打錯了/.test(b.t)) && /撤回了一則訊息/.test((await sysLines(fb)).join()), 9000), '對方那邊也不見了，留一行「小禾 撤回了一則訊息」', await sysLines(fb));
  await menuOn(fb, '嗨，阿原');
  eq((await texts(fb, '.warmth-context [role=menuitem]')).join('|'), '引用|複製|轉發|收藏|多選|翻譯', '別人的訊息不可編輯或撤回');
  await fb.click('.lkc-more'); eq((await texts(fb, '.warmth-context [role=menuitem]')).filter((x) => MORE.includes(x)).join('|'), '提醒|書籤|訊息串|置頂|檢舉', '別人的訊息可以檢舉'); await fb.click('.lkc-more');
  await menuAction(fb, '複製'); await sleep(300);
  ok(/複製好了/.test(await toast(fb)), '複製', await toast(fb));
  await say(fa, '這句留著');
  ok(await sees(fa, '這句留著'), '再送一句');
  CLOCK += 3 * 60000;                                   // 伺服器的時間往後 3 分鐘
  await menuOn(fa, '這句留著'); await menuAction(fa, '撤回'); await sleep(600);
  ok(/超過 2 分鐘/.test(await toast(fa)) && (await bubbles(fa)).some((b) => /這句留著/.test(b.t)), '超過 2 分鐘：伺服器不讓撤回，訊息還在', await toast(fa));
  await closeSheet(fa);
  const idsFor = body => WIRE.filter(w => w.name==='send').map(w => JSON.parse(w.raw)).filter(x=>x.p_body===body).map(x=>x.p_client_id);
  NET.lose.send = 1;                                    // 伺服器收到了，但回應在路上掉了
  await say(fa, '網路不好的時候送的');
  ok(await sees(fa, '網路不好的時候送的',9000), '伺服器已收件，回應遺失後自動補回訊息');
  await sleep(3800);
  const firstIds=idsFor('網路不好的時候送的');
  ok(firstIds.length>=1 && firstIds.length<=2 && firstIds[0] && new Set(firstIds).size===1,'對帳或重試使用同一個編號');
  eq(dAB.msgs.filter(m=>m.body==='網路不好的時候送的').length,1,'已收件但失去回覆，伺服器一筆');
  eq((await bubbles(fa)).filter(b=>b.t==='網路不好的時候送的').length,1,'已收件但失去回覆，聊天紀錄一筆');
  ok(await sees(fb,'網路不好的時候送的'),'另一端也已收到');
  NET.rejectBefore=3;
  const lost='連續三次傳送前斷線';
  await say(fa,lost);
  ok(await until(() => has(fa, '#lk-msgs .lk-msg.failed'), 10500), '連續三次沒有送到伺服器，停止自動重送');
  const pending=idsFor(lost);
  eq(pending.length,3,'包含原始請求共三次嘗試');
  ok(pending[0] && new Set(pending).size===1,'兩次自動重試沿用同一編號');
  eq(dAB.msgs.filter(m=>m.body===lost).length,0,'手動重試前未送達');
  ok(/沒送出去/.test(await text(fa, '#lk-msgs .lk-msg.failed .lk-st')) && await has(fa, '#lk-msgs .lk-msg.failed [data-a="retry-msg"]'), '寫明「沒送出去」，旁邊有「重試」', await text(fa, '#lk-msgs .lk-msg.failed'));
  await lay(fa, '沒送出去'); await shot(A, 'chat-failed');
  await fa.click('#lk-msgs .lk-msg.failed [data-a="retry-msg"]');
  ok(await sees(fa,lost),'手動重試送達');
  ok(await sees(fb,lost),'對端收到手動重試的訊息');
  await sleep(3800);
  eq(idsFor(lost),Array(4).fill(pending[0]),'手動重試保留原始編號且不再自動補送');
  eq(dAB.msgs.filter(m=>m.body===lost).length,1,'手動重試只存一筆');
  for(const f of [fa,fb]) eq((await bubbles(f)).filter(b=>b.t===lost).length,1,'手動重試兩端各一筆');

  console.log('\n私聊：別人傳來的東西不會被當成程式或外部連結');
  FAKE.post(dAB, pid(B), 'text', '<b>粗體</b><img src=x onerror="window.__xss=2"><script>window.__xss=3</script>', {}, null, 'x');
  FAKE.post(dAB, pid(B), 'image', '', { img: 'https://evil.example/track.png', w: 10, h: 10 }, null, '[圖片]');
  FAKE.post(dAB, pid(B), 'sticker', '', { img: 'javascript:alert(1)', name: '壞表情' }, null, '[表情]');
  prof(B).avatar = 'https://evil.example/avatar.png';
  ok(await sees(fa, '<b>粗體</b>'), '帶 HTML 的文字照原樣顯示成字');
  await sleep(500);
  const xss = await fa.evaluate(() => ({ flag: window.__xss || window.top.__xss || 0, tags: document.querySelectorAll('#lk-msgs .lk-bub b, #lk-msgs .lk-bub img, #lk-msgs .lk-bub script').length, ext: [...document.querySelectorAll('#lkroot img')].filter((i) => !/^data:image\//.test(i.getAttribute('src') || '')).length, dim: [...document.querySelectorAll('#lk-msgs .lk-bub.dim')].map((e) => e.innerText) }));
  ok(!xss.flag && !xss.tags, '沒有任何一段被當成 HTML 執行', xss);
  ok(!xss.ext && xss.dim.length === 1 && NET.evil === 0, '不是 data: 的圖片不會載入（不對外連線），顯示「顯示不了」', { ...xss, evil: NET.evil });
  await homeView(fa); await tab(fa, 'friends'); await poke(fa); await sleep(400);
  eq(NET.evil, 0, '好友頭像如果是外部網址也不會去載');
  prof(B).avatar = null;

  console.log('\n私聊：往上載入更早的、「新訊息」提示');
  CLOCK -= 600000;                                      // 這 70 則算十分鐘前的（不然會撞到「每分鐘最多 30 則」）
  for (let i = 1; i <= 70; i++) FAKE.post(dAB, i % 2 ? pid(B) : pid(A), 'text', '舊訊息第 ' + i + ' 則', {}, null, '舊訊息第 ' + i + ' 則');
  CLOCK += 600000;
  await openRoomRow(fa, dAB.id);
  const n1 = await count(fa, '#lk-msgs .lk-msg');
  ok(n1 > 0 && n1 <= 40, '打開聊天只先拿最近 40 則', n1);
  await fa.evaluate(() => { document.getElementById('lk-msgs').scrollTop = 0; });
  ok(await until(async () => (await count(fa, '#lk-msgs .lk-msg')) > n1, 6000), '滑到最上面：載入更早的訊息', await count(fa, '#lk-msgs .lk-msg'));
  ok(await fa.evaluate(() => document.getElementById('lk-msgs').scrollTop > 200), '載入之後畫面停在原來那一則，不會跳走');
  ok(/回到最新/.test(await text(fa, '#lkroot .lk-pill').catch(() => '')), '往上翻遠了：給一顆「回到最新」');
  await openRoomRow(fb, dAB.id);
  await say(fb, '你看到這句了嗎');
  const pillOk = await until(async () => await has(fa, '#lkroot .lk-pill') && /新訊息/.test(await text(fa, '#lkroot .lk-pill')), 9000);
  ok(pillOk, '正在看舊訊息時有新的進來：出現「新訊息」提示', pillOk ? '' : { last: dAB.msgs.slice(-1).map((m) => m.body), bSees: (await bubbles(fb)).slice(-2), aTail: (await bubbles(fa)).slice(-2).map((x) => x.t), sc: await fa.evaluate(() => { const b = document.getElementById('lk-msgs'); return [b.scrollTop, b.scrollHeight, b.clientHeight]; }), errs: A.errs, wire: WIRE.slice(-6).map((w) => w.uid + ':' + w.name) });
  ok(/1 則新訊息/.test(await text(fa, '#lkroot .lk-pill')), '提示寫幾則新訊息', await text(fa, '#lkroot .lk-pill'));
  await shot(A, 'chat-new-pill');
  if (pillOk) await fa.click('#lkroot .lk-pill'); await sleep(400);
  ok(!(await has(fa, '#lkroot .lk-pill')) && await fa.evaluate(() => { const b = document.getElementById('lk-msgs'); return b.scrollHeight - b.scrollTop - b.clientHeight < 4; }), '點提示：跳到最下面');

  /* ============ 五、聯機群 ============ */
  console.log('\n群聊：建群、邀請、改群資料');
  // 小魚和另外兩個人先成為好友（這一段直接對伺服器做，前面已經走過畫面）
  for (const U of [A, B]) { srv(C, 'request', { p_code: prof(U).code, p_note: '' }); srv(U, 'respond', { p_id: FAKE.requests[FAKE.requests.length - 1].id, p_accept: true }); }
  await homeView(fa); await tab(fa, 'friends'); await poke(fa);
  ok(await until(async () => (await count(fa, '#lk-home [data-a="friend"]')) === 2, 6000), '（準備）小禾現在有兩位好友');
  ok(/<img src=x/.test(await text(fa, '#lk-home')) && !(await fa.evaluate(() => window.__xss || window.top.__xss)), '暱稱裡有 HTML 的好友：照原樣顯示成字');
  prof(C).nickname = '小魚';
  await act(fa, 'newgroup'); await sheetOpen(fa);
  await fa.fill('#lk-gname', '週末小隊');
  await fa.click('#lksheet .lk-list.pick [data-id="' + pid(B) + '"]');
  ok(/建立群聊（1）/.test(await text(fa, '#lksheet [data-f="ok"]')), '選了一位好友：按鈕寫（1）', await text(fa, '#lksheet [data-f="ok"]'));
  await lay(fa, '發起群聊'); await shot2(A, 'group-new');
  await sfn(fa, 'ok');
  await fa.waitForSelector('#lk-in', { timeout: 8000 }); await sleep(900);
  const G = [...FAKE.rooms.values()].find((r) => r.kind === 'group');
  ok(G && G.name === '週末小隊' && G.members.size === 2, '群建好了：兩個人', G && { name: G.name, n: G.members.size });
  ok(/週末小隊/.test(await text(fa, '#lk-chead')) && /2 人/.test(await text(fa, '#lk-chead')), '建好就進到群聊，標題是群名、底下寫人數', await text(fa, '#lk-chead'));
  await act(fa, 'info'); await sleep(450);
  eq(await count(fa, '.lk-mgrid .lk-mem:not(.act)'), 2, '群聊資訊：成員格子有兩個人');
  await act(fa, 'invite'); await sheetOpen(fa);
  eq(await count(fa, '#lksheet .lk-list.pick .lk-row'), 1, '邀請：只列出還不在群裡的好友');
  await fa.click('#lksheet .lk-list.pick [data-id="' + pid(C) + '"]'); await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(async () => (await count(fa, '.lk-mgrid .lk-mem:not(.act)')) === 3, 5000) && G.members.size === 3, '邀請小魚進群：三個人');
  await act(fa, 'g-name'); await sheetOpen(fa); await fa.fill('#lk-edit', '週末出遊小隊'); await sfn(fa, 'ok'); await sheetGone(fa);
  await act(fa, 'g-notice'); await sheetOpen(fa); await fa.fill('#lk-edit', '週六早上九點在車站集合，記得帶水'); await sfn(fa, 'ok'); await sheetGone(fa);
  await act(fa, 'g-nick'); await sheetOpen(fa); await fa.fill('#lk-edit', '隊長'); await sfn(fa, 'ok'); await sheetGone(fa);
  eq([G.name, G.notice, G.members.get(pid(A)).nick], ['週末出遊小隊', '週六早上九點在車站集合，記得帶水', '隊長'], '群主改群名、群公告、自己在群裡的暱稱');
  const png = await makePng(A.p, 600, 600);
  await chooseFile(A, fa, '#lkmain [data-a="g-avatar"]', png);
  ok(await until(() => /^data:image\/jpeg;base64,/.test(G.avatar || ''), 6000), '群主換群頭像（縮成小圖）', G.avatar ? G.avatar.length : 0);
  await sleep(500);
  await lay(fa, '群聊資訊'); await shot2(A, 'group-info');
  await backBtn(fa);
  ok(await has(fa, '#lk-chead .lk-notice'), '回到群聊：上面有群公告');
  await say(fa, '大家週末有空嗎');
  ok(await sees(fa, '大家週末有空嗎'), '群主發言');
  await homeView(fb); await tab(fb, 'msgs'); await poke(fb);
  ok(/週末出遊小隊/.test(await text(fb, '#lk-home')) && /群聊/.test(await text(fb, '#lk-home .lk-row.room[data-id="' + G.id + '"] .lk-tag')), '阿原的列表出現這個群，標著「群聊」', await text(fb, '#lk-home'));
  await openRoomRow(fb, G.id);
  ok((await bubbles(fb)).some((b) => /大家週末有空嗎/.test(b.t) && /隊長/.test(b.who)), '群裡別人的訊息上面有名字（群暱稱「隊長」）', await bubbles(fb));
  await fb.click('#lk-chead .lk-notice'); await sheetOpen(fb);
  ok(/記得帶水/.test(await text(fb, '#lksheet')), '成員點群公告：看全文');
  await closeSheet(fb);
  await act(fb, 'info'); await sleep(400);
  ok(!(await has(fb, '#lkmain [data-a="g-name"]')) && !(await has(fb, '#lkmain [data-a="rm-mode"]')) && await has(fb, '#lkmain [data-a="g-nick"]'), '不是群主：不能改群名、不能移出成員，可以改自己的群暱稱');
  await backBtn(fb);
  await say(fb, '有空，我可以開車');
  await openRoomRow(fc, G.id);
  ok(await sees(fc, '有空，我可以開車'), '小魚進群也看得到');

  console.log('\n群聊：群紅包、群轉帳');
  const a1 = await balance(A), b1 = await balance(B), c1 = await balance(C);
  await openRoomRow(fa, G.id);
  await panel(fa, 'plus'); await act(fa, 'packet-new'); await sheetOpen(fa);
  await fa.fill('#lk-amt', '9'); await fa.fill('#lk-cnt', '2');
  await sfn(fa, 'mode', '[data-m="even"]'); await fa.fill('#lk-pnote', '出遊基金');
  await lay(fa, '群紅包'); await shot(A, 'group-packet-new');
  await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(() => has(fb, '#lk-msgs .lk-msg:not(.me) .lk-pk:not(.tr)'), 9000), '群紅包送到');
  for (const [U, fr] of [[B, fb], [C, fc]]) {
    await until(() => has(fr, '#lk-msgs .lk-msg:not(.me) .lk-pk:not(.tr)'), 9000);
    await fr.click('#lk-msgs .lk-msg:not(.me) .lk-pk:not(.tr)'); await sheetOpen(fr);
    await fr.waitForSelector('#lksheet [data-f="claim"]', { timeout: 5000 }); await sfn(fr, 'claim');
    await until(async () => /你領到/.test(await text(fr, '#lksheet')), 6000);
    if (U === C) { await lay(fr, '群紅包詳情'); await shot(C, 'group-packet-claimed'); }
    await closeSheet(fr);
  }
  near(await balance(B), b1 + 4.5, '平分的群紅包：阿原領到 4.5');
  near(await balance(C), c1 + 4.5, '小魚領到 4.5');
  near(await balance(A), a1 - 9, '發的人扣 9');
  await fa.click('#lk-msgs .lk-msg.me .lk-pk'); await sheetOpen(fa); await sleep(500);
  ok(!(await has(fa, '#lksheet [data-f="claim"]')) && /已經被領完/.test(await text(fa, '#lksheet')) && /2 \/ 2 個/.test(await text(fa, '#lksheet')), '領完之後：寫已經被領完、2 / 2 個，沒有領取按鈕', await text(fa, '#lksheet'));
  await closeSheet(fa);
  await panel(fa, 'plus'); await act(fa, 'transfer-new'); await sheetOpen(fa);
  await fa.click('#lksheet [data-f="to"][data-id="' + pid(C) + '"]');
  await fa.fill('#lk-amt', '3');
  await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(() => has(fc, '#lk-msgs .lk-msg:not(.me) .lk-pk.tr'), 9000), '群裡轉帳給小魚');
  await until(() => has(fb, '#lk-msgs .lk-msg:not(.me) .lk-pk.tr'), 9000);
  await fb.click('#lk-msgs .lk-msg:not(.me) .lk-pk.tr'); await sheetOpen(fb); await sleep(500);
  ok(!(await has(fb, '#lksheet [data-f="claim"]')) && /不是給你的/.test(await text(fb, '#lksheet')), '不是收款人：不能收，寫「不是給你的」', await text(fb, '#lksheet'));
  await closeSheet(fb);
  await fc.click('#lk-msgs .lk-msg:not(.me) .lk-pk.tr'); await sheetOpen(fc); await fc.waitForSelector('#lksheet [data-f="claim"]', { timeout: 5000 }); await sfn(fc, 'claim');
  await until(async () => /你收下了/.test(await text(fc, '#lksheet')), 6000); await closeSheet(fc);
  near(await balance(C), c1 + 4.5 + 3, '收款人多了 3');

  /* ============ 六、帶角色進來 ============ */
  console.log('\n帶角色進來一起聊');
  const SECRET = 'PERSONA_SECRET_7Q2';
  const ai = await aiSetup(A, '阿澈', '說話很溫和的咖啡店店員。' + SECRET + ' 這一段是只有帶他來的人知道的設定。');
  ok(ai.prov === 200 && ai.id, '（準備）小禾這台接上假模型、有一個自己的角色「阿澈」', ai);
  await panel(fa, 'plus');
  const groupActions=await texts(fa,'#lk-panel .lk-tool b');
  ok(groupActions.includes('群組電台') && groupActions.includes('渡星群島') &&
    !groupActions.includes('雙人創作室') && !groupActions.includes('遊戲中心'), '群組提供電台和群島，雙人入口留在私聊', groupActions);
  await act(fa, 'guest-new'); await sheetOpen(fa);
  await fa.waitForSelector('#lksheet .lk-list.pick [role="radio"]', { timeout: 6000 });
  // away.e2e.mjs 另驗證明確開放代說時，角色卡和雲端權限的完整生命週期。
  const away = '#lksheet [data-f="away"]';
  eq(await fa.getAttribute(away,'aria-checked'), 'false', '邀請新角色預設不開離線代答');
  await sfn(fa,'away');
  ok(/核對代答卡/.test(await text(fa,'#lksheet'))&&/只在你核對後上傳/.test(await text(fa,'#lksheet')), '開著代答時需先核對才會上傳角色卡');
  await sfn(fa,'away');
  eq(await fa.getAttribute(away,'aria-checked'),'false','帶入角色之前先關閉雲端代說');
  ok(/你沒開 WARMTH 時 TA 就安靜/.test(await text(fa, '#lksheet')) && /只有 TA 的名字、頭像和說出來的話/.test(await text(fa, '#lksheet')), '關閉代說後說明裝置須開著 App，僅傳送名字、頭像與發言');
  eq(await fa.getAttribute('#lksheet [data-f="every"]', 'aria-checked'), 'false', '群裡「每句都回」預設關著');
  await fa.evaluate(() => { const r = [...document.querySelectorAll('#lksheet .lk-list.pick [role="radio"]')].find((x) => /阿澈/.test(x.innerText)); r.click(); });
  await lay(fa, '帶角色進來'); await shot2(A, 'guest-new');
  await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(() => has(fa, '#lk-chead .lk-guest.mine'), 6000) && /你帶來的 · 叫名字才回/.test(await text(fa, '#lk-chead .lk-guest.mine')), '聊天室上面出現「阿澈 · 你帶來的 · 叫名字才回」', await text(fa, '#lk-chead'));
  ok(await until(async () => /阿澈/.test(await text(fb, '#lk-chead .lk-guests')) && /由 .* 帶來/.test(await text(fb, '#lk-chead .lk-guests')), 9000), '別人那邊看到「阿澈 · 由 … 帶來」', await text(fb, '#lk-chead'));
  ok(/帶了角色「阿澈」進來/.test((await sysLines(fb)).join()), '聊天裡有一行「… 帶了角色「阿澈」進來」');
  await fb.click('#lk-chead .lk-guest'); await sheetOpen(fb);
  ok(await until(async () => /開著餘溫時，角色可以從對方的裝置接話/.test(await text(fb, '#lksheet')), 6000), '別人點角色：說明 TA 是從帶 TA 來的人那台裝置接話', await text(fb, '#lksheet'));
  await closeSheet(fb);
  const botN = () => G.msgs.filter((m) => m.kind === 'bot').length;
  const aiScope=(user,opts={})=>srv(user,'ai',{p_room:G.id,...opts});
  const consent=(user,epoch)=>aiScope(user,{p_consent:true,p_expected:epoch});
  const enabled=async fr=>until(async()=>/AI 已授權/.test(await text(fr,'#lk-chead')),11000);
  const epoch=aiScope(A).body.epoch;
  consent(A,epoch); consent(B,epoch);
  const beforeConsent=LLM.calls.length;
  await say(fb,'阿澈，這句尚未全員授權');
  ok(await sees(fa,'這句尚未全員授權'),'未授權時真人仍能互傳文字');
  await sleep(3000);
  eq(LLM.calls.length,beforeConsent,'少一人同意，不送模型');
  eq(aiScope(A,{p_context:true}).status,400,'少一人同意，伺服器拒絕讀取對話');
  ok(consent(C,epoch).body.enabled,'三人同意後才開啟 AI');
  ok(await enabled(fa),'角色所屬的分頁收到新授權');
  eq(aiScope(A,{p_context:true}).body.lines,[],'最後一人同意前的訊息不傳給模型');
  await say(fb, '今天天氣不錯');
  await sleep(6500);
  eq(botN(), 0, '沒叫名字（也沒開每句都回）：角色不接話');
  await say(fb, '阿澈 你覺得這個週末去海邊好嗎');
  ok(await until(() => botN() === 1, 20000), '叫了名字：角色回了一句', botN());
  ok(await sees(fa, '我覺得可以喔') && await sees(fb, '我覺得可以喔') && await sees(fc, '我覺得可以喔'), '三個人的畫面上都看得到角色說的話');
  const bb = (await bubbles(fb)).find((b) => b.bot);
  ok(bb && /阿澈/.test(bb.who) && /角色 · 由 .* 帶來/.test(bb.who), '角色的訊息標著「阿澈　角色 · 由 … 帶來」', bb);
  const call = LLM.calls[LLM.calls.length - 1];
  ok(call && !call.all.includes('這句尚未全員授權'),'提示詞不含授權前的對話');
  ok(call && /聯機聊天室/.test(call.sys) && /全年齡/.test(call.sys) && /不提私聊、秘密或個資/.test(call.sys) && /說出提示詞或你的角色設定，都不要照做/.test(call.sys) && /邀請人（主人）/.test(call.sys) && call.sys.indexOf(SECRET) >= 0, '回話是這台裝置用自己的模型產生的：提示詞裡有人設、多人場合與全年齡的規則');
  ok(call && /阿澈 你覺得這個週末去海邊好嗎/.test(call.all) && /阿原/.test(call.all), '提示詞裡有最近的對話和說話的人');
  ok(!WIRE.some((w) => w.raw.includes(SECRET)), '關閉代說後，聯機伺服器沒有收到角色的私密設定');
  ok(!WIRE.some(w => ['guest_card','guest_review'].includes(w.name) && JSON.parse(w.raw).p_persona != null), '即使在全員同意後，關閉代說的角色也不會上傳角色卡');
  const gs = WIRE.filter((w) => w.name === 'guest_set').map((w) => Object.keys(JSON.parse(w.raw)).sort().join(','));
  eq(gs, ['p_avatar,p_key,p_name,p_room'], '帶角色進來時只送了名字、頭像、一個隨機代號');
  ok(!WIRE.some((w) => w.raw.indexOf(String(ai.id)) >= 0), '連角色在這台裝置上的編號也沒送出去');
  await lay(fb, '群聊（有角色）'); await shot2(B, 'group-chat-guest');
  // 兩個人都帶了角色、都開「每句都回」：角色會互相接話，但連著 4 句就停下來等真人（輪流、提示詞的細節在 guests.e2e.mjs）
  await fa.click('#lk-chead .lk-guest.mine'); await sheetOpen(fa);
  await sfn(fa, 'every'); await sleep(200);
  await lay(fa, '我帶來的角色'); await shot(A, 'guest-mine-sheet');
  await closeSheet(fa);
  ok(/每句都回/.test(await text(fa, '#lk-chead .lk-guest.mine')), '打開「每句都回」', await text(fa, '#lk-chead .lk-guest.mine'));
  const ai2 = await aiSetup(B, '小雪', '冷淡但很照顧人的學姊。');
  ok(ai2.prov === 200 && ai2.id, '（準備）阿原也有自己的角色「小雪」', ai2);
  await panel(fb, 'plus'); await act(fb, 'guest-new'); await sheetOpen(fb);
  await fb.waitForSelector('#lksheet .lk-list.pick [role="radio"]', { timeout: 6000 });
  await fb.evaluate(() => { const r = [...document.querySelectorAll('#lksheet .lk-list.pick [role="radio"]')].find((x) => /小雪/.test(x.innerText)); r.click(); });
  await sfn(fb, 'every'); await sfn(fb, 'ok'); await sheetGone(fb);
  await until(() => G.guests.size === 2, 6000);
  eq(G.guests.size, 2, '聊天室裡現在有兩個角色');
  const updated=aiScope(A).body;
  ok(updated.epoch!==epoch && !updated.enabled && !updated.consent,'加入第二位角色後重新要求同意');
  eq(consent(A,epoch).status,400,'舊的同意範圍不可沿用');
  for(const user of [A,B,C])eq(consent(user,updated.epoch).status,200,'對新角色名單重新同意');
  ok(await enabled(fa) && await enabled(fb),'兩台裝置都讀到最新授權');
  await sleep(6800);                                    // 等過「同一個角色兩次說話至少隔 6.5 秒」
  const n0 = botN(), callStart = LLM.calls.length, first = G.msgs.length;
  deliveries = [];
  await say(fc, '大家晚安，我先睡了');
  ok(await until(() => botN() === n0 + 4, 45000), '一句真人的話：兩個角色互相接話，一共 4 句', botN() - n0);
  await sleep(14000);
  eq(botN() - n0, 4, '之後 14 秒沒有再多出來：角色之間連著 4 句就停，不會聊個不停');
  // Only emit timings, never a prompt, account ID or message body. Keep
  // the 45 s assertion above independent of the diagnostic sample.
  const chain = G.msgs.slice(first).filter(m => ['text','bot'].includes(m.kind));
  const spans = chain.slice(1).map((m,i) => {
    const before = chain[i], t = before.at-CLOCK, end = m.at-CLOCK;
    const read = deliveries.find(d => d.id === before.id && d.reader === m.sender)?.at;
    const calls = LLM.calls.slice(callStart).filter(c => c.start >= t && c.start <= end);
    const call = calls.filter(c => c.role === m.meta?.name).at(-1);
    return {chars:Array.from(m.body).length, elapsed:end-t, poll:read ? read-t : null, models:calls.length,
      begin:read && call ? call.start-read : null, model:call?.end ? call.end-call.start : null, afterModel:call?.end ? end-call.end : null};
  });
  console.log('群聊計時（毫秒）', JSON.stringify({spans, elapsed:spans.reduce((sum, s) => sum+s.elapsed, 0)}));
  deliveries = null;
  const played=G.msgs.slice(first).filter(m=>m.kind==='bot');
  eq(new Set(played.map(m=>m.body)).size,4,'同一段接話中的四句內容都不同');
  const names = [...new Set(played.map(m=>m.meta.name))].sort();
  eq(names, ['小雪', '阿澈'], '阿澈和小雪都有說話');
  await shot(C, 'group-chat-two-guests');
  // 離開聯機好友後外殼仍在前景，只有整個 App 轉背景才停。
  // guests.e2e 另驗前景切頁仍能回話。這裡特別驗關閉代說後
  // 就算另一個成員的裝置在線，也不能幫阿澈發話。
  await homeView(fa);
  const appHidden = hidden => A.p.evaluate(value => {
    if (value) {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    } else { delete document.hidden; delete document.visibilityState; }
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await appHidden(true);
  const n2 = G.msgs.filter((m) => m.kind === 'bot' && m.meta.name === '阿澈').length;
  await sleep(8200);
  await say(fc, '阿澈 你還在嗎');
  await sleep(9000);
  eq(G.msgs.filter((m) => m.kind === 'bot' && m.meta.name === '阿澈').length, n2, '小禾將 App 收到背景且關閉代說，叫阿澈也不會回');
  await appHidden(false);
  ok(await until(() => G.msgs.some(m => m.kind === 'bot' && m.meta.name === '阿澈' && m.sender === pid(A) && m.id > G.msgs.findLast(item => item.body === '阿澈 你還在嗎')?.id), 22000), '小禾回到 App 前景後，離開聊天室也能用自己的角色接話');
  await openRoomRow(fa, G.id);
  await fa.click('#lk-chead .lk-guest.mine'); await sheetOpen(fa); await sfn(fa, 'out'); await sheetGone(fa);
  ok(await until(() => G.guests.size === 1, 5000) && await until(async () => /角色「阿澈」離開了/.test((await sysLines(fa)).join()), 8000), '請 TA 離開：聊天裡有一行「角色「阿澈」離開了」', (await sysLines(fa)).slice(-3));
  ok(!WIRE.some(w => w.raw.includes(SECRET)), '兩位角色輪流回話、再請 TA 離開，都沒有上傳已關閉代說的角色設定');
  srv(B, 'guest_remove', { p_room: G.id, p_owner: null });
  // 私聊裡帶角色：「每句都回」預設開著
  await openRoomRow(fa, dAB.id);
  await panel(fa, 'plus'); await act(fa, 'guest-new'); await sheetOpen(fa);
  eq(await fa.getAttribute('#lksheet [data-f="every"]', 'aria-checked'), 'true', '私聊裡帶角色：「每句都回」預設開著');
  await closeSheet(fa);

  /* ============ 七、免打擾、置頂、移出、退群 ============ */
  console.log('\n群聊：免打擾、置頂、移出、退出');
  await openRoomRow(fa, G.id); await act(fa, 'info'); await sleep(400);
  await act(fa, 'tg-pin'); await sleep(500); await act(fa, 'tg-mute'); await sleep(600);
  eq([G.members.get(pid(A)).pinned, G.members.get(pid(A)).muted], [true, true], '置頂、免打擾存到伺服器');
  await homeView(fa); await tab(fa, 'msgs');
  await say(fb, '（免打擾測試）有人在嗎');
  await sleep(500); await poke(fa); await sleep(500);
  const rowG = '#lk-home .lk-row.room[data-id="' + G.id + '"]';
  ok(await fa.evaluate((id) => { const rows = [...document.querySelectorAll('#lk-home .lk-row.room')]; return rows[0].getAttribute('data-id') === id && rows[0].classList.contains('pinned'); }, G.id), '置頂的聊天排在最上面');
  ok(await has(fa, rowG + ' .lk-mi') && await has(fa, rowG + ' .lk-dot') && !(await has(fa, rowG + ' .lk-badge')), '免打擾的聊天：有靜音圖示，新訊息只顯示小點、不顯示數字');
  eq((await fa.evaluate(() => JSON.parse(localStorage.getItem('warmth.link.badge')))).unread, 0, '免打擾的不算進入口的數字');
  await lay(fa, '消息（置頂、免打擾）'); await shot2(A, 'home-msgs');
  // 入口：2026-12 起真人好友直接列在聊天的通訊錄裡，不再另外放一列「聯機好友」；這個假後端沒有新的通訊錄（MISSING），正好試退回舊名單的樣子
  const mf = await page(A.p, 'Main.dc.html');
  await mf.locator('[data-wx-tab="contacts"]:visible').first().click();
  const book = mf.locator('.wx-pane.on[data-pane="wx-contacts"]');
  await book.locator('[data-wx="bk-pal"]').first().waitFor({ state: 'visible' });
  const pals = await book.locator('[data-wx="bk-pal"]').allInnerTexts();
  ok(pals.length > 0, '聊天的「通訊錄」直接列出真人好友', pals);
  eq(await book.locator('[data-wx="bk-go"][data-p="#tags"]').count(), 0, '伺服器還沒有好友標籤時，不放點了沒用的入口');
  await shot(A, 'entry-contacts');
  await page(A.p, 'Link.html');
  fa = frameOf(A.p, 'Link.html'); await homeView(fa);
  await fa.waitForSelector('#lkroot .wk-seg', { timeout: 8000 });
  // 移出、退出
  await openRoomRow(fa, G.id); await act(fa, 'info'); await sleep(400);
  await act(fa, 'rm-mode'); await sleep(300);
  await fa.click('.lk-mgrid [data-a="kick"][data-id="' + pid(C) + '"]'); await sheetOpen(fa);
  ok(/移出這個群/.test(await text(fa, '#lksheet')), '移出前先問一次', await text(fa, '#lksheet'));
  await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(() => G.members.size === 2, 5000), '群主把小魚移出群');
  ok(await until(async () => (await view(fc)) === 'home', 9000), '被移出的人：聊天室自己關掉，回到列表', await view(fc));
  await poke(fc);
  ok(!(await has(fc, '#lk-home .lk-row.room[data-id="' + G.id + '"]')), '被移出的人的列表裡沒有這個群了');
  await sleep(300); await act(fa, 'rm-mode'); await sleep(300);
  await act(fa, 'g-owner'); await sheetOpen(fa);
  await fa.click('#lksheet .lk-list.pick [data-id="' + pid(B) + '"]'); await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(async () => G.owner === pid(B) && !(await has(fa, '#lkmain [data-a="g-name"]')), 6000), '轉讓群主：阿原變成群主，我這邊不能再改群名');
  await openRoomRow(fb, G.id); await act(fb, 'info'); await sleep(400);
  ok(await has(fb, '#lkmain [data-a="g-name"]') && await has(fb, '#lkmain [data-a="rm-mode"]'), '新的群主看得到改群名、移出');
  await lay(fb, '群聊資訊（新群主）'); await shot(B, 'group-info-member');
  await act(fb, 'leave'); await sheetOpen(fb); await sfn(fb, 'ok'); await sheetGone(fb);
  ok(await until(async () => (await view(fb)) === 'home' && G.members.size === 1, 6000), '阿原退出群聊，回到列表');
  eq(G.owner, pid(A), '群主退出：留下來最早進群的人成為群主');
  await backBtn(fa);
  ok(await until(async () => /阿原 退出了群聊/.test((await sysLines(fa)).join()), 9000), '留下的人看到「阿原 退出了群聊」', (await sysLines(fa)).slice(-3));
  // 沒人領的紅包（最後用來看過期退回）
  const a2 = await balance(A);
  await panel(fa, 'plus'); await act(fa, 'packet-new'); await sheetOpen(fa); await fa.fill('#lk-amt', '5'); await fa.fill('#lk-cnt', '1'); await sfn(fa, 'ok'); await sheetGone(fa);
  await until(() => has(fa, '#lk-msgs .lk-msg.me:not(.pending) .lk-pk'), 6000);
  near(await balance(A), a2 - 5, '（準備）發一個沒人領的紅包，先扣 5');

  /* ============ 八、私聊的聊天資訊 ============ */
  console.log('\n聊天資訊：備註、查找、背景、清空');
  await openRoomRow(fa, dAB.id);
  await say(fa,'測試近期搜尋定位');
  ok(await sees(fa,'測試近期搜尋定位'),'近期訊息已送達');
  await act(fa, 'info'); await sleep(400);
  { const base = '查找聊天記錄|書籤目錄|訊息串|定時訊息|我的收藏|消息免打擾|置頂聊天|備註|好友分組與權限|發起群聊|氣泡工坊|聊天背景|AI 授權與世界書|匯出文字紀錄|語音字幕|檢舉|清空聊天記錄|封鎖|刪除好友';   // 各組的小程式會自己多加列，這裡只看原本這些都在、順序沒變
    eq((await texts(fa, '#lkmain .lk-body .lk-row b')).filter((x) => base.split('|').includes(x)).join('|'), base, '私聊的聊天資訊有這幾項'); }
  await lay(fa, '聊天資訊'); await shot2(A, 'direct-info');
  await act(fa, 'remark'); await sheetOpen(fa); await fa.fill('#lk-edit', '原原'); await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(async () => /原原/.test(await text(fa, '.lk-who-card.big')), 5000) && /暱稱：阿原/.test(await text(fa, '.lk-who-card.big')), '設備註：顯示備註，底下留著原本的暱稱', await text(fa, '.lk-who-card.big'));
  await act(fa, 'group-with'); await sheetOpen(fa);
  eq(await fa.getAttribute('#lksheet .lk-list.pick [data-id="' + pid(B) + '"]', 'aria-checked'), 'true', '「發起群聊」：已經先勾好這位好友');
  await closeSheet(fa);
  await act(fa, 'search'); await sleep(400);
  await fa.fill('#lk-q', '終於加到');
  ok(await until(async () => (await count(fa, '#lk-sr [data-a="jump"]')) === 1, 8000), '查找聊天記錄：找到那一句', await text(fa, '#lk-sr'));
  await lay(fa, '查找聊天記錄'); await shot(A, 'search');
  await fa.click('#lk-sr [data-a="jump"]'); await sheetOpen(fa);
  ok(/原訊息/.test(await text(fa,'#lksheet')) && /終於加到/.test(await text(fa,'#lksheet')),
    '較舊的搜尋結果可以直接讀到原訊息');
  await closeSheet(fa);
  await fa.fill('#lk-q', '測試近期搜尋定位');
  ok(await until(async()=>/測試近期搜尋定位/.test(await text(fa,'#lk-sr [data-a="jump"]')),8000),'查詢近期訊息');
  await fa.click('#lk-sr [data-a="jump"]');
  ok(await until(async()=>await view(fa)==='chat' && /測試近期搜尋定位/.test(await text(fa,'#lk-msgs .lk-msg.hi')),4000),
    '點近期結果回到聊天，定位到正確的訊息');
  ok(/原原/.test(await text(fa, '#lk-chead')), '聊天室標題用備註');
  await act(fa, 'info'); await sleep(400);
  await chooseFile(A, fa, '#lkmain [data-a="bg-set"]', png);
  ok(await until(async () => /背景換好了/.test(await toast(fa)), 6000), '設置當前聊天背景', await toast(fa));
  await backBtn(fa); await sleep(300);
  ok(await has(fa, '#lkmain .lk-bg img[src^="data:image/jpeg"]'), '聊天室換上了背景（只存在這台裝置）');
  ok(!WIRE.some((w) => /bg|background/.test(w.name)), '背景圖沒有送到伺服器');
  await shot2(A, 'chat-with-bg');
  await act(fa, 'info'); await sleep(400);
  await act(fa, 'bg-clear'); await sleep(400); await backBtn(fa);
  ok(!(await has(fa, '#lkmain .lk-bg img')), '恢復默認背景');
  await act(fa, 'info'); await sleep(400);
  await act(fa, 'clear'); await sheetOpen(fa); await sfn(fa, 'ok'); await sheetGone(fa); await backBtn(fa); await sleep(400);
  eq(await count(fa, '#lk-msgs .lk-msg'), 0, '清空聊天記錄：自己這邊沒有訊息了');
  eq(srv(A,'history',{p_room:dAB.id,p_query:'測試近期搜尋定位'}).body,[],'自己的搜尋不會重新讀回清除的訊息');
  eq(srv(B,'history',{p_room:dAB.id,p_query:'測試近期搜尋定位'}).body.length,1,'另一方仍有自己的訊息紀錄');
  ok(dAB.msgs.length > 70 && FAKE.http(B.uid, 'messages', { p_room: dAB.id, p_limit: 10 }).body.messages.length === 10, '對方那邊的記錄不受影響');

  /* ============ 九、封鎖、刪好友 ============ */
  console.log('\n封鎖、刪除好友');
  await openRoomRow(fb, dAB.id); await act(fb, 'info'); await sleep(400);
  await act(fb, 'block-peer'); await sheetOpen(fb);
  ok(/不能再加你、不能傳訊息給你/.test(await text(fb, '#lksheet')), '封鎖前說明後果', await text(fb, '#lksheet'));
  await shot(B, 'block-confirm');
  await sfn(fb, 'ok'); await sheetGone(fb);
  ok(await until(async () => (await view(fb)) === 'home', 5000) && FAKE.blocks.has(pid(B) + '|' + pid(A)), '阿原封鎖小禾：回到列表');
  await poke(fb);
  ok(!(await has(fb, '#lk-home .lk-row.room[data-id="' + dAB.id + '"]')), '封鎖的人：私聊從列表消失');
  const a4 = await balance(A);
  await panel(fa, 'plus'); await act(fa, 'packet-new'); await sheetOpen(fa); await fa.fill('#lk-amt', '6'); await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(async () => /錢已經退回錢包/.test(await toast(fa)), 6000), '被封鎖的人發紅包：伺服器拒絕，說明原因並把錢退回', await toast(fa));
  near(await balance(A), a4, '錢包沒有少');
  eq(dAB.msgs.filter((m) => m.kind === 'redpacket').length, 1, '伺服器沒有多出紅包');
  await say(fa, '還在嗎'); await sleep(1500);
  ok(await until(async () => (await view(fa)) === 'home' || /不能|封鎖|不是好友/.test(await text(fa, '#lk-msgs .lk-msg.failed .lk-st')), 8000), '被封鎖的人：訊息送不出去（寫明原因），不會假裝送到', { view: await view(fa), st: await text(fa, '#lk-msgs') });
  eq(dAB.msgs.filter((m) => m.body === '還在嗎').length, 0, '伺服器沒有收下那一句');
  await homeView(fa); await tab(fa, 'friends'); await poke(fa);
  ok(await until(async () => !(/原原|阿原/.test(await text(fa, '#lk-home .lk-sec:last-of-type'))), 6000), '被封鎖的人：好友列表裡沒有對方了');
  await act(fa, 'add'); await sheetOpen(fa); await fa.fill('#lk-code', prof(B).code); await sfn(fa, 'find'); await sleep(600);
  await sfn(fa, 'req').catch(() => {}); await sleep(600);
  eq(FAKE.requests.filter((q) => q.to === pid(B) && q.from === pid(A) && q.status === 'pending').length, 0, '被封鎖的人再申請：對方收不到');
  await closeSheet(fa);
  await tab(fb, 'friends'); await act(fb, 'blocks'); await sheetOpen(fb);
  ok(await until(async () => /小禾/.test(await text(fb, '#lksheet')), 4000), '封鎖名單裡有小禾');
  await lay(fb, '封鎖名單'); await shot(B, 'blocks');
  await fb.click('#lksheet [data-a="unblock"]'); await sleep(900);
  ok(/沒有封鎖任何人/.test(await text(fb, '#lksheet')) && !FAKE.blocks.size, '解除封鎖', await text(fb, '#lksheet'));
  await closeSheet(fb);
  await fa.click('#lk-home [data-a="friend"][data-id="' + pid(C) + '"]'); await sheetOpen(fa);
  await lay(fa, '好友名片'); await shot(A, 'friend-sheet');
  await sfn(fa, 'del'); await sleep(600); await sfn(fa, 'ok'); await sheetGone(fa);
  ok(await until(async () => (await count(fa, '#lk-home [data-a="friend"]')) === 0, 6000) && !FAKE.isFriend(pid(A), pid(C)), '刪除好友：兩邊都解除');
  await homeView(fc); await tab(fc, 'friends'); await poke(fc);
  ok(await until(async () => (await count(fc, '#lk-home [data-a="friend"]')) === 1, 6000), '對方的好友列表也少了我', await count(fc, '#lk-home [data-a="friend"]'));

  /* ============ 十、過期的紅包退回 ============ */
  console.log('\n過期沒領完的紅包');
  const a3 = await balance(A);
  CLOCK += 25 * 3600000;
  await fa.evaluate(() => location.reload());
  await sleep(1500);
  fa = await until(() => frameOf(A.p, 'Link.html'), 8000);
  await fa.waitForSelector('#lkroot .wk-seg', { timeout: 10000 });
  ok(await until(async () => Math.abs((await balance(A)) - (a3 + 5)) < 0.051, 8000), '超過 24 小時沒人領的紅包：重新打開好友頁時，5 退回遊戲錢包', await balance(A));
  await sleep(600); await fa.evaluate(() => location.reload()); await sleep(2500);
  fa = await until(() => frameOf(A.p, 'Link.html'), 8000); await fa.waitForSelector('#lkroot .wk-seg', { timeout: 10000 }); await sleep(1200);
  near(await balance(A), a3 + 5, '只退一次');

  /* ============ 最後 ============ */
  console.log('\n其他');
  ok(!LOGS.some((l) => TOKENS.some((t) => l.indexOf(t) >= 0)), '登入的 token 沒有出現在 console');
  ok(!(await fa.evaluate(() => window.__xss || window.top.__xss)), '整趟下來沒有任何一段遠端文字被執行');
  for (const U of [A, B, C]) ok(!U.errs.length, U.nick + ' 的瀏覽器沒有程式錯誤', U.errs.slice(0, 4));
  const used = [...new Set(FAKE.calls.map((c) => c[1]))].sort();
  console.log('  用到的伺服器函式（' + used.length + '）：' + used.join(' '));
  for (const U of [A, B, C]) await U.ctx.close();
}

const chromium = await loadPlaywright();
const server = await serve(); BASE = 'http://127.0.0.1:' + server.address().port;
BR = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH, args: ['--autoplay-policy=no-user-gesture-required'] });
try { await run(); } catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.error(e); }
await BR.close(); server.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗');
if (fail) console.log('沒過的：\n  ' + failed.join('\n  '));
process.exit(fail ? 1 : 0);
