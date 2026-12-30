#!/usr/bin/env node
/* 使用者那一邊：禮物卡、聊天告知、建立角色時「公開到角色庫」（Playwright／Chromium，假的後端，不連外）
   用法
     node tools/ops-test/app-side.e2e.mjs                       全部跑一次（390 寬手機＋1280 寬桌機）
     node tools/ops-test/app-side.e2e.mjs --shots 資料夾         截圖存到指定資料夾
   做的事：自己開一個只送本專案檔案的本機伺服器，把 Supabase 換成一個假的網址（https://app-side.supabase.invalid，請求全部在瀏覽器裡攔下來回假的）。
     禮物卡（yw-gift.js）：打開 App 跳出來、按「收下」才入帳、連按兩下也只送一次、收下後重新打開不會再出現、「等一下再說」下次還在、過期的照實說。
     聊天告知（yw-chat-sync.js）：chatMonitorNotice 關著（內測）→ 不跳告知、「關於與安全」沒有那一段、聊天照樣送到後端；
       打開 → 第一次傳訊息跳一次、按「我知道了」之前不送、之後不再跳（重新整理也一樣）、「關於與安全」有那一段。
     公開到角色庫（os/create.js、os/create-edit.js）：開關預設開、畫面寫「會公開到角色庫」、建立後送上傳（三項聲明、來源、署名沒有信箱）、
       關掉就不送、舊草稿不會被自動打開、二創要寫原作、「角色設定」可以下架和重新公開。
     角色庫的資料庫那一段用替身（WarmthCharLib.submit／mine／setVisibility 換成記錄用的函式）：這裡測的是建立畫面送出什麼，資料庫規則在 SQL 那邊。
   需要 Playwright（Chromium）：本機沒有的話 npm i --no-save playwright && npx playwright install chromium。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const ai = process.argv.indexOf('--shots');
const SHOTS = ai > 0 && process.argv[ai + 1] ? resolve(process.argv[ai + 1]) : mkdtempSync(join(tmpdir(), 'app-side-'));
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FAKE = 'app-side.supabase.invalid';
// 版本更新公告（yw-notice.js）當作看過了：不然會先跳公告，禮物卡照規則要等公告關掉
const NOTICE_SEEN = [...readFileSync(join(ROOT, 'yw-notice.js'), 'utf8').matchAll(/\bid: '([^']+)', kind: '/g)].map((m) => m[1]);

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
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); } };
const has = (t, s, label) => ok(String(t).includes(s), label, String(t).slice(0, 300));

/* ---------- 假的後端（llm 函式的 /gifts、/gifts/claim、/chat/sync） ---------- */
function backend() {
  const B = { gifts: [], claimed: new Set(), claimPosts: 0, getGifts: 0, syncs: [], expired: new Set(), auth: [] };
  B.handle = async (route) => {
    const req = route.request(), u = new URL(req.url()), path = u.pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const J = (s, b, delay) => (delay ? sleep(delay) : Promise.resolve()).then(() => route.fulfill({ status: s, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify(b) }));
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (path.startsWith('/functions/v1/llm/')) B.auth.push(req.headers().authorization || '');
    if (path === '/functions/v1/llm/gifts' && req.method() === 'GET') { B.getGifts++; return J(200, { list: B.gifts.filter((g) => !B.claimed.has(g.id)) }); }
    if (path === '/functions/v1/llm/gifts/claim') {
      B.claimPosts++;
      const id = JSON.parse(req.postData() || '{}').id;
      if (B.expired.has(id)) return J(410, { error: '這份禮物已經過期了', code: 'GIFT_EXPIRED' }, 300);
      if (B.claimed.has(id)) return J(200, { ok: true, already: true }, 300);
      B.claimed.add(id); return J(200, { ok: true, coins: 500 }, 600);
    }
    if (path === '/functions/v1/llm/chat/sync') { const b = JSON.parse(req.postData() || '{}'); B.syncs.push(...(b.items || [])); return J(200, { ok: true, n: (b.items || []).length }); }
    return J(404, { error: 'not here' });
  };
  return B;
}

let BR, BASE;
async function open(o) {
  const ctx = await BR.newContext({ viewport: { width: o.w, height: o.h || 844 }, locale: 'zh-TW', serviceWorkers: 'block' });
  const B = o.B || backend();
  await ctx.route('**/' + FAKE + '/**', B.handle);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = Object.assign({
    'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.notice.seen': JSON.stringify(NOTICE_SEEN),
    yowen_session: JSON.stringify({ id: 'u_test', login: 'tester@example.com', nick: '測試' }),
    yowen_supabase_auth_v1: JSON.stringify({ user: { id: 'u_test' }, access_token: 'tok-app-side-test' })
  }, o.ls || {});
  const cfg = { supabaseUrl: 'https://' + FAKE, chatMonitorNotice: !!o.notice };
  // Exercise the signed-in provider path. A token left on disk after sign-out
  // no longer authorizes sending queued messages.
  if (typeof o.notice === 'boolean') {
    cfg.provider = 'supabase';
    await ctx.route('**/yowen-supabase.js*', route => route.fulfill({
      contentType: 'application/javascript',
      body: `window.YowenSupabaseAuth = { create: () => ({
        restore: async () => JSON.parse(localStorage.getItem('yowen_session')),
        subscribe: async listener => { window.authListener = listener; },
        accessToken: async () => 'tok-app-side-test'
      }) };`
    }));
  }
  await p.addInitScript(([ls, cfg]) => {
    try {
      if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); }
      Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return cfg; }, set() {}, configurable: false });
    } catch (e) { /* 略過 */ }
  }, [ls, cfg]);
  await boot(p);
  return { ctx, p, errs, B, w: o.w };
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
const shot = async (o, name) => { shotN++; await sleep(300); await o.p.screenshot({ path: join(SHOTS, o.w + '-' + String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
const topApi = (p, path, body) => p.evaluate(async ([path, body]) => { const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, body || null]);
/** 版面：不能左右溢出；看得到的按鈕都至少 44px 高 */
const fits = (ctx, sel) => ctx.evaluate((sel) => {
  const vw = document.documentElement.clientWidth, over = [], small = [];
  document.querySelectorAll(sel).forEach((el) => {
    if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') return;
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 || r.left < -1) over.push((el.className || el.tagName) + ' ' + Math.round(r.left) + '→' + Math.round(r.right));
    if (el.matches('button') && (r.height < 44 || r.width < 44)) small.push((el.innerText || el.className).slice(0, 14) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  });
  return { over: over.slice(0, 5), small: small.slice(0, 5), vw };
}, sel);

/* ================= 禮物卡 ================= */
async function gifts(w) {
  console.log('\n— 禮物卡（' + w + ' 寬）—');
  const B = backend();
  B.gifts.push({ id: 11, coins: 500, message: '謝謝你幫忙內測！', expires_at: new Date(Date.now() + 6 * 864e5).toISOString() });
  const o = await open({ w, B, notice:false });
  await o.p.waitForSelector('#ywgift', { timeout: 30000 }).catch(async (e) => {
    const st = await o.p.evaluate(() => ({ cls: document.documentElement.className, splash: !!document.getElementById('wos-splash'), lock: !!document.getElementById('ywlock'), sel: [...document.querySelectorAll('.wos-opening.front, .yid-gate, .wos-beta, #ywn, #ywcn')].map((x) => x.id || x.className), gift: !!window.YWGift, home: window.WarmthOS && window.WarmthOS.homeReady }));
    console.log('    （診斷）問了 ' + B.getGifts + ' 次', JSON.stringify(st), o.errs.slice(0, 3)); throw e;
  });
  let t = await o.p.locator('#ywgift').innerText();
  has(t, '500 贈送虹幣', '打開 App 跳出禮物卡：寫著送什麼'); has(t, '謝謝你幫忙內測！', '禮物卡有營運寫的一句話'); has(t, '不能換成現金', '禮物卡寫明不能換成現金');
  ok(B.auth.every((a) => a === 'Bearer tok-app-side-test'), '問禮物的時候帶登入憑證');
  ok(B.claimPosts === 0, '還沒按「收下」不會入帳');
  let f = await fits(o.p, '#ywgift .cd, #ywgift button');
  ok(!f.over.length && !f.small.length, '禮物卡：不溢出、按鈕至少 44px', f);
  await shot(o, '禮物卡');
  // 連按兩下「收下」：只送一次
  await o.p.evaluate(() => { const b = document.querySelector('#ywgift [data-g="claim"]'); b.click(); const b2 = document.querySelector('#ywgift [data-g="claim"]'); if (b2) b2.click(); });
  await o.p.waitForSelector('#ywgift .done', { timeout: 8000 });
  ok(B.claimPosts === 1, '連按兩下「收下」也只送出一次', B.claimPosts);
  has(await o.p.locator('#ywgift').innerText(), '虹幣已經放進錢包', '收下後說已經入帳');
  ok(!(await o.p.$('#ywgift [data-g="claim"]')), '收下之後沒有「收下」可以再按');
  await shot(o, '禮物卡-收下了');
  await o.p.click('#ywgift [data-g="next"]'); ok(!(await o.p.$('#ywgift')), '按「好」關掉');
  const again = await o.p.evaluate(() => YWGift.check(true));
  ok(Array.isArray(again) && again.length === 0 && !(await o.p.$('#ywgift')), '再問一次：已經領過的不會再出現');
  // 重新打開 App：不會再跳
  const n0 = B.getGifts;
  await boot(o.p).catch(async (e) => { console.log("    （診斷）", await o.p.evaluate(() => ({ u: location.href, os: !!window.WarmthOS, loc: !!window.__yuwenLocal, g: !!window.YWGift, root: document.getElementById("root") && document.getElementById("root").children.length }))); throw e; }); await sleep(7000);
  ok(B.getGifts > n0 && !(await o.p.$('#ywgift')), '重新打開 App：有去問，但領過的不會再跳', { n0, now: B.getGifts });
  // 後端也只給領一次（直接再送一次 claim）：回「已經領過」，前端不會重複入帳
  B.gifts.push({ id: 12, member_tier: 'plus', member_days: 7, message: '補償前天的當機', expires_at: new Date(Date.now() + 3 * 864e5).toISOString() });
  // 重新打開之後會跳「歡迎來到餘溫」的新手引導邀請；禮物卡照設計等它關掉才出來（不疊兩層），所以先按「先逛逛」
  await o.p.evaluate(() => { const b = document.querySelector('.wos-beta [data-b="close"]'); if (b) b.click(); });
  await o.p.evaluate(() => YWGift.check(true)); await o.p.waitForSelector('#ywgift', { timeout: 30000 });
  has(await o.p.locator('#ywgift').innerText(), '微光會員 7 天', '會員天數的禮物');
  await o.p.click('#ywgift [data-g="later"]'); ok(!(await o.p.$('#ywgift')) && B.claimPosts === 1, '「等一下再說」：關掉、沒有入帳');
  await o.p.evaluate(() => YWGift.check(true)); await o.p.waitForSelector('#ywgift', { timeout: 30000 });
  ok(true, '「等一下再說」的禮物下次還會出現');
  B.expired.add(12);
  await o.p.click('#ywgift [data-g="claim"]'); await o.p.waitForSelector('#ywgift .err', { timeout: 8000 });
  has(await o.p.locator('#ywgift .err').innerText(), '這份禮物已經過期了', '過期的禮物：照實說領不到');
  await shot(o, '禮物卡-過期');
  await o.p.waitForFunction(() => !document.getElementById('ywgift'), null, { timeout: 8000 });
  ok(true, '過期的禮物說完就收起來');
  ok(!o.errs.length, '禮物卡：沒有程式錯誤', o.errs);
  await o.ctx.close();
}

/* ================= 聊天告知 ================= */
async function convId(p) {
  const r = await topApi(p, '/api/conversations');
  const list = Array.isArray(r.body) ? r.body : [];
  const c = list.find((x) => x.type === 'direct') || list[0];
  if (c) return c.id;
  // 新帳號一開始沒有角色、也沒有聊天室：到角色庫認識一位（沈硯）才有
  const m = await topApi(p, '/api/officials/official_shenyan/add', {});
  return (m.body && m.body.conversationId) || '';
}
async function say(p, conv, text) { return topApi(p, '/api/conversations/' + encodeURIComponent(conv) + '/messages', { text }); }
async function aboutText(o) {
  const fr = await page(o.p, 'Settings.dc.html');
  await fr.evaluate(() => { const b = document.querySelector('button.row[data-wos="about"]'); if (b) b.click(); });
  await sleep(1800);
  return { fr, t: await fr.evaluate(() => document.body.innerText), mon: await fr.evaluate(() => !!document.querySelector('.sh-mon')) };
}
async function notice(w) {
  console.log('\n— 聊天告知：內測（chatMonitorNotice 關著，' + w + ' 寬）—');
  let o = await open({ w, notice: false });
  let conv = await convId(o.p); ok(!!conv, '（準備）找到一段對話', conv);
  ok(await o.p.evaluate(() => YWChatSync.noticeOn() === false), '內測設定：告知關著');
  await say(o.p, conv, '內測的第一句話');
  await sleep(2500);
  ok(!(await o.p.$('#ywcn')), '內測：傳訊息不會跳「營運人員可能查看對話」的告知');
  await o.p.evaluate(() => YWChatSync.flush()); await sleep(800);
  ok(o.B.syncs.some((x) => x.text === '內測的第一句話' && x.sender === 'user'), '內測：聊天照樣送到後端（登入的帳號）', o.B.syncs.slice(0, 3));
  ok(o.B.syncs.every((x) => !/@/.test(JSON.stringify(x))), '送到後端的聊天沒有信箱');
  let ab = await aboutText(o);
  ok(!ab.mon && !ab.t.includes('營運人員可能查看'), '內測：「關於與安全」沒有「營運人員可能查看對話」那一段');
  has(ab.t, '登入之後，聊天訊息也會另外存一份在餘溫的伺服器', '隱私說明照實寫：登入後聊天會另外存一份');
  ok(!ab.t.includes('不會上傳到我們的伺服器'), '隱私說明不再寫「不會上傳到我們的伺服器」（已經不是真的）');
  await shot(o, '關於與安全-內測');
  ok(!o.errs.length, '內測告知：沒有程式錯誤', o.errs);
  await o.ctx.close();

  console.log('\n— 聊天告知：正式（chatMonitorNotice 打開，' + w + ' 寬）—');
  o = await open({ w, notice: true });
  conv = await convId(o.p);
  ok(!(await o.p.$('#ywcn')), '還沒聊天之前不會跳');
  await say(o.p, conv, '正式版的第一句話');
  await o.p.waitForSelector('#ywcn', { timeout: 8000 });
  let t = await o.p.locator('#ywcn').innerText();
  has(t, '營運人員可能查看對話內容', '第一次傳訊息：跳出告知'); has(t, '每一次查看都會留下紀錄', '告知寫明查看會留紀錄'); has(t, '看不到完整的信箱或手機號碼', '告知寫明只看得到代號');
  const f = await fits(o.p, '#ywcn .cd, #ywcn button');
  ok(!f.over.length && !f.small.length, '告知：不溢出、按鈕至少 44px', f);
  await shot(o, '聊天告知');
  await o.p.evaluate(() => YWChatSync.flush()); await sleep(800);
  ok(o.B.syncs.length === 0, '按「我知道了」之前，聊天先不送到後端', o.B.syncs.length);
  await o.p.click('#ywcn [data-cn="ok"]'); await sleep(1200);
  ok(!(await o.p.$('#ywcn')), '按「我知道了」關掉');
  await o.p.evaluate(() => YWChatSync.flush()); await sleep(800);
  ok(o.B.syncs.some((x) => x.text === '正式版的第一句話'), '按了之後才送到後端');
  await say(o.p, conv, '第二句'); await sleep(2500);
  ok(!(await o.p.$('#ywcn')), '第二次傳訊息不會再跳');
  await boot(o.p); await sleep(1500);
  await say(o.p, conv, '重新整理之後'); await sleep(2500);
  ok(!(await o.p.$('#ywcn')), '重新整理之後也不會再跳（只出現一次）');
  ab = await aboutText(o);
  ok(ab.mon && ab.t.includes('營運人員可能查看對話內容'), '打開後：「關於與安全」也有同一段說明');
  const sm = await ab.fr.evaluate(() => { const e = document.querySelector('.sh-mon'); if (!e) return null; e.scrollIntoView(); const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, vw: document.documentElement.clientWidth }; });
  ok(sm && sm.l >= -1 && sm.r <= sm.vw + 1, '「關於與安全」那一段不溢出', sm);
  await shot(o, '關於與安全-正式');
  ok(!o.errs.length, '正式告知：沒有程式錯誤', o.errs);
  await o.ctx.close();
}

/* ================= 公開到角色庫 ================= */
async function stubLib(fr, mineRows) {
  await fr.evaluate((rows) => {
    const L = window.WarmthCharLib;
    window.__sub = []; window.__vis = [];
    L.signedIn = () => Promise.resolve(true);
    L.account = () => ({ id: 'u_test', login: 'tester@example.com', nick: '' });
    L.submit = (row, id) => { window.__sub.push({ row, id }); return Promise.resolve({ id: 'L1', status: row.romance || row.fan || (row.rating && row.rating.minorLike) ? 'pending' : 'approved', version: 1 }); };
    L.mine = () => Promise.resolve(window.__mine || rows || []);
    L.setVisibility = (id, v) => { window.__vis.push([id, v]); return Promise.resolve(null); };
  }, mineRows || []);
}
async function toEntry(fr) { await fr.evaluate(() => { const C = window.YWCreate; C.S.edit = null; C.S.d = null; C.S.view = 'entry'; C.render(); }); await sleep(250); }
async function quickTo(fr, name) {
  await toEntry(fr);
  await fr.click('[data-act="quick"]'); await sleep(300);
  await fr.fill('[data-f="name"]', name); await fr.fill('[data-f="age"]', '25');
  for (let i = 0; i < 3; i++) { await fr.click('[data-act="next"]'); await sleep(250); }
}
async function publish(w) {
  console.log('\n— 公開到角色庫（' + w + ' 寬）—');
  const o = await open({ w });
  const fr = await page(o.p, 'Create.html');
  await stubLib(fr);
  await quickTo(fr, '林晚');
  let card = await fr.evaluate(() => { const c = document.querySelector('[data-pubcard]'); return c ? { t: c.innerText, on: c.querySelector('[data-f="pub"]').getAttribute('aria-checked') } : null; });
  ok(card && card.on === 'true', '建立畫面：「公開到角色庫」開關預設是開的', card);
  has(card && card.t, '會公開到角色庫', '建立畫面清楚寫「會公開到角色庫」');
  has(card && card.t, '在「角色設定」從角色庫下架', '寫明之後可以在角色設定下架');
  has(card && card.t, '戀愛向、看起來像未成年、二創的角色要等營運看過', '寫明哪些要等營運看過');
  await fr.evaluate(() => document.querySelector('[data-pubcard]').scrollIntoView());
  let f = await fits(fr, '[data-pubcard], [data-pubcard] *');
  ok(!f.over.length && !f.small.length, '公開卡片：不溢出、開關至少 44px', f);
  await shot(o, '建立-公開到角色庫');
  await fr.click('[data-act="create"]'); await fr.waitForSelector('.cr-done', { timeout: 15000 });
  await fr.waitForSelector('[data-pubst="ok"]', { timeout: 10000 }).catch(() => {});
  const sub = await fr.evaluate(() => window.__sub);
  const chs = (await topApi(o.p, '/api/characters')).body || [], me = chs.find((c) => c.name === '林晚');
  ok(sub.length === 1, '建立後送到角色庫（走上傳流程）', sub.length);
  const row = sub[0] && sub[0].row || {};
  ok(row.decl_own === true && row.decl_avatar === true && row.decl_real === true, '送出帶三項聲明');
  ok(me && row.source_id === me.id && sub[0].id === null, '送出的是這位新角色（source_id）、是新上傳', { src: row.source_id, id: me && me.id });
  ok(!/@/.test(row.author_name || '') && !/tester@example\.com/.test(JSON.stringify(row)), '署名、內容都沒有信箱', row.author_name);
  ok(row.card && row.card.name === '林晚' && !(row.card.data && row.card.data.speech && row.card.data.speech.callUser), '公開的是白名單版本（沒有「TA 怎麼叫你」）');
  ok(row.fan === false && row.romance === false, '一般角色：不是二創、不是戀愛向（會直接上架）');
  has(await fr.evaluate(() => document.querySelector('.cr-done').innerText), '已經公開到角色庫', '完成畫面說已經公開');
  await shot(o, '建立完成-已公開');

  // 角色設定：看得到狀態，可以下架、重新公開
  await fr.evaluate((id) => { window.__mine = [{ id: 'L1', source_id: id, status: 'approved', visibility: 'public', name: '林晚' }]; }, me && me.id);
  await fr.click('.cr-done [data-act="cset"]'); await fr.waitForSelector('.ce-set .ce-head', { timeout: 15000 });
  await fr.waitForSelector('[data-act="cs-unpub"]', { timeout: 8000 }).catch(() => {});
  let lib = await fr.evaluate(() => document.querySelector('.ce-lib') ? document.querySelector('.ce-lib').innerText : '');
  has(lib, '公開中', '角色設定：看得到「公開中」'); has(lib, '從角色庫下架', '角色設定：有「從角色庫下架」'); has(lib, '只會存在你這台裝置上的這一份', '角色設定：原本的說明還在');
  await fr.evaluate(() => document.querySelector('.ce-lib').scrollIntoView());
  f = await fits(fr, '.ce-lib, .ce-lib button');
  ok(!f.over.length && !f.small.length, '和角色庫的關係：不溢出、按鈕至少 44px', f);
  await shot(o, '角色設定-公開中');
  await fr.click('[data-act="cs-unpub"]'); await fr.waitForSelector('[data-act="cs-repub"]', { timeout: 8000 }).catch(() => {});
  let vis = await fr.evaluate(() => window.__vis);
  ok(vis.length === 1 && vis[0][0] === 'L1' && vis[0][1] === 'private', '按「從角色庫下架」：把那一筆設成不公開', vis);
  lib = await fr.evaluate(() => document.querySelector('.ce-lib').innerText);
  has(lib, '已經從角色庫下架', '下架後畫面說已經下架'); has(lib, '重新公開到角色庫', '下架後可以重新公開');
  await fr.evaluate(() => document.querySelector('.ce-lib').scrollIntoView());
  await shot(o, '角色設定-已下架');
  await fr.click('[data-act="cs-repub"]'); await sleep(500);
  vis = await fr.evaluate(() => window.__vis);
  ok(vis.length === 2 && vis[1][1] === 'public', '按「重新公開到角色庫」：設回公開', vis);

  // 關掉開關：不送
  await quickTo(fr, '不公開的人');
  await fr.click('[data-act="sw"][data-f="pub"]'); await sleep(250);
  card = await fr.evaluate(() => document.querySelector('[data-pubcard]').innerText);
  has(card, '不會公開，只有你看得到', '關掉開關：畫面寫不會公開');
  await fr.click('[data-act="create"]'); await fr.waitForSelector('.cr-done', { timeout: 15000 }); await sleep(800);
  ok((await fr.evaluate(() => window.__sub.length)) === 1 && !(await fr.$('[data-pubst]')), '關掉開關建立：不會送到角色庫');

  // 二創：要寫原作；寫了就送審（不會直接上架）
  await quickTo(fr, '借來的角色');
  await fr.click('[data-act="sw"][data-f="fan"]'); await sleep(250);
  await fr.click('[data-act="create"]'); await sleep(400);
  has(await fr.evaluate(() => (document.querySelector('#toast') || document.body).innerText), '二創角色要寫原作與角色', '二創沒寫原作：不能建立，照實說要寫什麼');
  await fr.fill('[data-f="fanNote"]', '《雨巷咖啡》的店長');
  await fr.click('[data-act="create"]'); await fr.waitForSelector('[data-pubst="review"]', { timeout: 15000 }).catch(() => {});
  const last = await fr.evaluate(() => window.__sub[window.__sub.length - 1].row);
  ok(last.fan === true && last.fan_note === '《雨巷咖啡》的店長', '二創：送出時標二創、帶原作');
  has(await fr.evaluate(() => document.querySelector('.cr-done').innerText), '要等營運看過才會上架', '二創：完成畫面說要等營運看過');
  await shot(o, '建立完成-二創送審');

  // 改版前的草稿（沒有新開關、當時選「私人」）：不會被自動公開
  await fr.evaluate(() => { const C = window.YWCreate; C.lsSet('warmth.create.drafts', [{ v: 1, id: 'dold1', mode: 'quick', step: 3, sec: 'basic', at: Date.now(), share: 'private', name: '舊草稿的角色', age: '30', tags: [], intro: '' }]); C.S.edit = null; C.S.d = null; C.S.view = 'drafts'; C.render(); });
  await sleep(300);
  const rs = await fr.$('[data-act="resume"][data-id="dold1"]');
  ok(!!rs, '（準備）入口看得到舊草稿');
  if (rs) {
    await rs.click(); await sleep(400);
    for (let i = 0; i < 3 && !(await fr.$('[data-pubcard]')); i++) { await fr.click('[data-act="next"]').catch(() => {}); await sleep(250); }
    const on = await fr.evaluate(() => { const b = document.querySelector('[data-pubcard] [data-f="pub"]'); return b ? b.getAttribute('aria-checked') : null; });
    ok(on === 'false', '改版前選「私人」的草稿：開關是關的，不會自動公開', on);
  }

  // 匯入的角色：一樣預設公開、可以關
  await toEntry(fr);
  await fr.evaluate(() => { const C = window.YWCreate; C.S.imp = { text: '', note: '測試', parsed: C.fromCard({ name: '匯入的角色', description: '從別的 App 帶過來的角色' }) }; C.S.view = 'import'; C.render(); });
  await sleep(300);
  const imp = await fr.evaluate(() => { const c = document.querySelector('[data-pubcard]'); return c ? { t: c.innerText, on: c.querySelector('[data-f="pub"]').getAttribute('aria-checked') } : null; });
  ok(imp && imp.on === 'true' && imp.t.includes('會公開到角色庫'), '匯入畫面：「直接建立」旁邊也有公開開關，預設開', imp);
  await fr.click('[data-act="impsw"][data-f="pub"]'); await sleep(200);
  ok((await fr.evaluate(() => window.YWCreate.S.imp.parsed.pub)) === false, '匯入畫面的開關可以關掉');
  ok(!o.errs.length, '公開到角色庫：沒有程式錯誤', o.errs);
  await o.ctx.close();
}

(async () => {
  const chromium = await loadPlaywright();
  const srv = await serve();
  BASE = 'http://127.0.0.1:' + srv.address().port;
  BR = await chromium.launch();
  try {
    for (const w of [390, 1280]) {
      await gifts(w);
      await notice(w);
      await publish(w);
    }
  } catch (e) { fail++; failed.push('執行中斷：' + e.message); console.log('  ✗ 執行中斷：' + (e.stack || e.message)); }
  await BR.close(); srv.close();
  console.log('\n截圖：' + SHOTS);
  console.log('結果：' + pass + ' 項通過、' + fail + ' 項失敗');
  if (fail) { console.log('沒通過的：\n  - ' + failed.join('\n  - ')); process.exit(1); }
})();
