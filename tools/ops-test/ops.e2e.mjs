#!/usr/bin/env node
/* 營運後台（ops/）· 在真的瀏覽器裡把每一區、每一種狀態都開一次（Playwright／Chromium）
   用法（在專案根目錄）
     node tools/ops-test/ops.e2e.mjs                 全部跑一次（手機 390 寬、電腦 1280 寬）
     node tools/ops-test/ops.e2e.mjs --shots 資料夾   順便把每個畫面存成截圖
   做的事：自己開一個只送本專案檔案的本機伺服器，後端的請求全部攔下來、照「狀態」回假的回應：
     沒登入、沒設定後端位址、金鑰不對、連不上、讀取太久（逾時）、後端出錯、後端還沒有這個功能、沒有資料、有資料。
   假資料只在這個測試檔裡；ops/ 的程式裡沒有任何假資料。測試用的金鑰是一串固定的假字，不是真的金鑰。
   檢查：每一區都開得起來、沒有沒接住的程式錯誤、狀態的說明文字有出現、讀取一定會停（15 秒逾時）、
         畫面不會比螢幕寬、能按的東西至少 44px 高、鍵盤可以操作、畫面上沒有程式用語、金鑰不會出現在畫面上。
   需要 Playwright（Chromium）：本機沒有的話 npm i --no-save playwright && npx playwright install chromium。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : ''; };
const SHOTS = opt('--shots') ? resolve(opt('--shots')) : '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FAKE_KEY = 'test-only-not-a-real-key-0000000000';   // 假的，只用來讓畫面以為登入過

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) { /* 試下一個 */ }
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
function serve() {
  const srv = createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) { /* 下面會回 404 */ }
    let st; try { st = statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    if (!st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store' });
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

/* ---------- 結果 ---------- */
let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); } };
const has = (text, want, label) => ok(text.includes(want), label + '（有「' + want + '」）', text.replace(/\s+/g, ' ').slice(0, 300));

/* ---------- 假的後端回應（只在測試裡） ---------- */
const NOW = Date.now(), DAY = 864e5;
const dayKey = (t) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);   // 跟後端一樣用北京／台北時間切日子
const iso = (t) => new Date(t).toISOString();
function daily(n, zero) { const out = []; for (let i = n - 1; i >= 0; i--) { const uv = zero ? 0 : Math.round(18 + 10 * Math.sin(i / 3) + (i % 7 === 0 ? 14 : 0)); out.push({ day: dayKey(NOW - i * DAY), uv, pv: uv * 4 + (zero ? 0 : i % 5) }); } return out; }
const ORDERS = [
  { code: 'W7K2QD', kind: 'member', sku: 'plus:month', title: '微光會員 · 一個月', amount_cny: 48, status: 'review', method: 'tip', channel: 'tip_wechat', payer_note: '小魚', created_at: iso(NOW - 3 * 3600e3), claimed_at: iso(NOW - 2.9 * 3600e3), email: 'fish@example.com' },
  { code: 'W9M4XA', kind: 'coins', sku: 'c30', title: '虹幣 3,000', amount_cny: 30, status: 'review', method: 'tip', channel: 'tip_alipay', created_at: iso(NOW - 20 * 3600e3), claimed_at: iso(NOW - 19.9 * 3600e3), email: 'moon@example.com' },
  { code: 'W1B8PP', kind: 'member', sku: 'lite:month', title: '晨曦會員 · 一個月', amount_cny: 20, status: 'paid', method: 'tip', channel: 'tip_wechat', created_at: iso(NOW - DAY - 3600e3), claimed_at: iso(NOW - DAY), paid_at: iso(NOW - DAY + 600e3), email: 'sun@example.com', note: '營運方確認收款' },
  { code: 'W5H3LL', kind: 'member', sku: 'premium:month', title: '星語會員 · 一個月', amount_cny: 98, status: 'paid', method: 'tip', channel: 'tip_alipay', created_at: iso(NOW - 40 * DAY), claimed_at: iso(NOW - 40 * DAY), paid_at: iso(NOW - 40 * DAY + 3600e3), email: 'sea@example.com' },
  { code: 'W3C5TT', kind: 'member', sku: 'lite:month', title: '晨曦會員 · 一個月', amount_cny: 20, status: 'pending', method: 'tip', channel: 'tip_alipay', created_at: iso(NOW - 3600e3), email: 'star@example.com' },
  { code: 'W0Z1NN', kind: 'coins', sku: 'c6', title: '虹幣 600', amount_cny: 6, status: 'cancelled', method: 'tip', channel: 'tip_alipay', created_at: iso(NOW - 3 * DAY), email: null, note: '沒有收到這筆款項' },
];
const FEEDBACK = [
  { id: 41, kind: 'bug', title: '聊天送出後一直轉圈', body: '在聊天打完字按送出，轉了一分鐘都沒有回覆，重開才好。', contact: '', page: 'Main', diag: { build: '2026-12-06i', channel: 'stable' }, has_shot: true, status: 'new', reply: null, created_at: iso(NOW - 2 * 3600e3), email: 'fish@example.com' },
  { id: 40, kind: 'pay', title: '付了款沒有開通', body: '微信付了 48 元，還沒看到會員。', contact: 'wx: fishfish', page: 'Wallet', diag: { build: '2026-12-06h' }, has_shot: false, status: 'new', reply: null, created_at: iso(NOW - 20 * 3600e3), email: 'moon@example.com' },
  { id: 39, kind: 'idea', title: '希望可以換鬧鐘鈴聲', body: '時鐘的鬧鐘只有一種聲音，想要可以選。', page: 'Clock', diag: null, has_shot: false, status: 'new', reply: null, created_at: iso(NOW - 30 * 3600e3), email: null },
];
const LIB = [
  { id: '11111111-1111-1111-1111-111111111111', name: '沈硯', status: 'pending', version: 1, category: 'urban', updated_at: iso(NOW - 5 * 3600e3), author_name: '小魚', email: 'fish@example.com', likes: 0, adds: 0, romance: true, age: 27, rating: {}, intro: '在舊書店打工的研究生，話不多，但記得你說過的每一句話。', tags: ['溫柔', '書店'], card: { data: { gender: '男', age: 27, occupation: '研究生', persona: '安靜、細心' } }, open_reports: [] },
  { id: '22222222-2222-2222-2222-222222222222', name: '阿澈', status: 'pending', version: 2, category: 'fantasy', updated_at: iso(NOW - 4 * 3600e3), author_name: '月', email: 'moon@example.com', likes: 0, adds: 0, fan: true, fan_note: '某某動畫', rating: { minorLike: true }, intro: '森林裡的見習巫師。', tags: [], card: { data: { gender: '男', age: 16 } }, open_reports: [] },
];
function visits(u, zero) {
  const n = Number(u.searchParams.get('days')) || 30, d = daily(n, zero), last = d[d.length - 1], prev = d[d.length - 2];
  return { today: dayKey(NOW), days: n, online: zero ? 0 : 3, uv_today: last.uv, pv_today: last.pv, uv_yesterday: prev.uv, uv_7d: zero ? 0 : 96, uv_30d: zero ? 0 : 311, uv_range: zero ? 0 : n <= 7 ? 96 : 311, new_today: zero ? 0 : 5, daily: d,
    platforms: zero ? [] : [{ k: 'web', n: 201 }, { k: 'pwa', n: 64 }, { k: 'android', n: 38 }, { k: 'ios', n: 8 }], refs: zero ? [] : [{ k: 'threads.net', n: 41 }, { k: 'google.com', n: 12 }],
    pages: zero ? [] : [{ k: 'app', n: 812 }, { k: 'Main', n: 640 }, { k: 'Messages', n: 233 }, { k: 'NeonCity', n: 120 }, { k: 'Library', n: 77 }, { k: 'intro', n: 60 }] };
}
const DATA = {
  '/admin/ping': () => ({ ok: true, v: 6, pay: { alipay: false, wechat: false, stripe: false, tipAlipay: true, tipWechat: true } }),
  '/admin/stats': () => ({ users: 214, members: { lite: 6, plus: 3, premium: 1 }, passes: 2, revenue_today: 68, revenue_30d: 1240, review: 2, pending: 1, feedback_new: 3, coins: 182400 }),
  '/admin/visits': (u) => visits(u, false),
  '/admin/orders': (u) => { const s = u.searchParams.get('status'); return { list: s ? ORDERS.filter((o) => o.status === s) : ORDERS }; },
  '/admin/feedback': (u) => { const s = u.searchParams.get('status'); return { list: s === 'new' || !s ? FEEDBACK : [] }; },
  '/admin/lib/counts': () => ({ pending: 2, approved: 31, rejected: 4, hidden: 1, reported: 1 }),
  '/admin/lib': (u) => ({ list: u.searchParams.get('status') === 'pending' ? LIB : [] }),
  '/admin/notices': () => ({ list: [{ kind: 'maint', title: '12/10 凌晨維護', body: '・凌晨 2 點到 2 點半暫停服務', pin: true, at: iso(NOW - DAY) }, { kind: 'event', title: '冬季登入禮', body: '・12/20 前登入送 500 虹幣', at: iso(NOW - 5 * DAY) }] }),
  '/admin/tip': () => ({ tip: { name: '餘溫工作室' } }),
};
const EMPTY = {
  '/admin/ping': () => ({ ok: true, v: 6, pay: { alipay: false, wechat: false, stripe: false, tipAlipay: false, tipWechat: false } }),
  '/admin/stats': () => ({ users: 0, members: {}, passes: 0, revenue_today: 0, revenue_30d: 0, review: 0, pending: 0, feedback_new: 0, coins: 0 }),
  '/admin/visits': (u) => visits(u, true),
  '/admin/orders': () => ({ list: [] }), '/admin/feedback': () => ({ list: [] }), '/admin/lib/counts': () => ({ pending: 0, approved: 0, rejected: 0, hidden: 0, reported: 0 }), '/admin/lib': () => ({ list: [] }), '/admin/notices': () => ({ list: [] }), '/admin/tip': () => ({ tip: null }),
};
const J = (route, status, body) => route.fulfill({ status, contentType: 'application/json; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

/* ---------- 開一個分頁：mode 決定後端怎麼回 ---------- */
let BR, BASE;
async function open(o) {
  const ctx = await BR.newContext({ viewport: { width: o.w, height: o.w < 500 ? 844 : 800 }, deviceScaleFactor: 1, locale: 'zh-TW', timezoneId: 'Asia/Taipei', hasTouch: o.w < 500 });
  const p = await ctx.newPage(), errs = [], calls = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 240)));
  const state = { mode: o.mode };
  if (o.logged) await p.addInitScript((k) => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('warmth.ops.token', k); sessionStorage.setItem('__seeded', '1'); } }, FAKE_KEY);
  if (o.nobase) await p.addInitScript(() => { Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); });
  if (o.clock) await p.clock.install();
  await p.route((u) => u.hostname !== '127.0.0.1', async (route) => {
    const req = route.request(), u = new URL(req.url()), path = u.pathname.replace(/^.*\/llm/, '');
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' } });
    calls.push(req.method() + ' ' + path);
    const m = state.mode;
    if (m === 'offline') return route.abort('internetdisconnected');
    if (m === 'hang') return;   // 永遠不回：測逾時
    if (m === '403') return J(route, 403, { error: '管理員代碼不對' });
    if (m === 'html') return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' });
    if (path === '/admin/ping' && m !== 'empty') return J(route, 200, DATA[path]());
    if (m === '500') return J(route, 500, { error: { message: '後端出錯了，這句沒有扣點', type: 'server', code: 'server' } });
    if (m === '404') return J(route, 404, { error: '沒有這個管理功能' });
    if (m === 'visits-missing' && path === '/admin/visits') return J(route, 500, { error: { message: 'Could not find the function public.warmth_admin_visits(p_days) in the schema cache', code: 'server' } });
    if (m === 'lib-missing' && path.startsWith('/admin/lib')) return J(route, 503, { error: '社群角色庫還沒開通：要先套用 20261215_warmth_community_library.sql（後端部署 → apply）', code: 'not_ready' });
    if (req.method() === 'POST') {
      if (path === '/admin/grant') return J(route, 404, { error: '找不到這個帳號' });
      if (path === '/admin/notices') return J(route, 200, { ok: true, list: JSON.parse(req.postData() || '{}').list || [] });
      if (path === '/admin/market/rates') return J(route, 404, { error: '沒有這個管理功能' });
      return J(route, 200, { ok: true });
    }
    const f = (m === 'empty' ? EMPTY : DATA)[path];
    if (!f) return J(route, 404, { error: '沒有這個管理功能' });
    return J(route, 200, f(u));
  });
  await p.goto(BASE + '/ops/');
  await p.waitForSelector('#opview > *');
  return { p, ctx, errs, calls, state, w: o.w };
}
const text = (p) => p.evaluate(() => document.getElementById('op').innerText);
async function settle(p) { await p.waitForFunction(() => !document.querySelector('#opview .op-wait, #opview .op-inwait') && !/讀取中…|更新中…/.test(document.getElementById('opview').innerText), null, { timeout: 8000 }).catch(() => {}); await sleep(120); }
async function shot(o, name) { if (!SHOTS) return; await o.p.evaluate(() => window.scrollTo(0, 0)); await o.p.screenshot({ path: join(SHOTS, o.w + '-' + name + '.png'), fullPage: true }); }
const JARGON = /\bAPI\b|\btoken\b|endpoint|\bnull\b|undefined|\bNaN\b|\bDAU\b|\bGMV\b|Edge Function|\bPV\b|\bUV\b|Failed to fetch|\[object/i;
// 版面：不會比螢幕寬、能按的東西至少 44px 高、沒有程式用語、金鑰不在畫面上
async function layout(o, label) {
  const r = await o.p.evaluate((key) => {
    const de = document.documentElement, wide = de.scrollWidth - window.innerWidth, small = [], clip = [];
    for (const el of document.querySelectorAll('#op button, #op select, #op input:not([type=checkbox]):not([type=file]):not([type=range]), #op textarea, #op summary, #op .op-qrbox label')) {
      const b = el.getBoundingClientRect(); if (!b.width || !b.height || el.closest('[hidden]')) continue;
      if (b.height < 43.5 || b.width < 43.5) small.push((el.innerText || el.id || el.tagName).trim().slice(0, 16) + ' ' + Math.round(b.width) + '×' + Math.round(b.height));
      if (b.right > window.innerWidth + 1 && !el.closest('.op-calc')) clip.push((el.innerText || el.id || el.tagName).trim().slice(0, 16));
    }
    // 文字被自己的框切掉（單行按鈕、數字格）
    for (const el of document.querySelectorAll('#op .op-nav button span, #op .op-stat b, #op .op-chips button')) { if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth) clip.push('切字：' + el.innerText.slice(0, 12)); }
    return { wide, small, clip, text: document.getElementById('op').innerText, html: document.getElementById('op').innerHTML.includes(key) };
  }, FAKE_KEY);
  ok(r.wide <= 0, label + '：畫面沒有比螢幕寬', '多出 ' + r.wide + 'px');
  ok(!r.small.length, label + '：能按的東西都至少 44px', r.small.slice(0, 6));
  ok(!r.clip.length, label + '：沒有東西跑出畫面或被切掉', r.clip.slice(0, 6));
  const j = r.text.replace(/example\.com|threads\.net|google\.com|brush-butter|furniture-rose|yowen-auth-config\.js|docs\/creator-market\.md|WARMTH_ADMIN_TOKEN|iPhone App|Android App|App Store|GitHub|Supabase|Edge Functions|Actions|Secrets|Logs|functions|migrations|apply|llm|ANGEL TALK|WARMTH OPS|AI|App|Stripe/g, '').match(JARGON);
  ok(!j, label + '：畫面上沒有程式用語', j && j[0]);
  ok(!r.html && !r.text.includes(FAKE_KEY), label + '：金鑰沒有出現在畫面上');
}
const NAV = ['home', 'visits', 'money', 'people', 'feedback', 'lib', 'notice', 'tools'];
const tab = async (o, t) => { await o.p.click('#opnav [data-t="' + t + '"]'); await settle(o.p); };

/* ====================== 每個寬度各跑一次 ====================== */
async function suite(w) {
  console.log('\n══ ' + (w < 500 ? '手機' : '電腦') + ' ' + w + ' 寬 ══');
  let o, t;

  console.log('\n— 沒登入 —');
  o = await open({ w, mode: 'data' });
  t = await text(o.p);
  has(t, '先輸入管理金鑰', '登入畫面');
  has(t, '進階：後端位址', '登入畫面有地方改後端位址');
  ok(!(await o.p.locator('#opnav').count()), '沒登入看不到分區');
  ok(o.calls.length === 0, '沒登入不會去跟後端要資料', o.calls);
  await layout(o, '登入畫面'); await shot(o, '01-沒登入');
  await o.p.click('[data-o="login"]'); has(await text(o.p), '還沒有輸入金鑰', '沒填金鑰就按進入');
  // 不登入只用試算
  await o.p.click('[data-o="calcOnly"]'); t = await text(o.p);
  has(t, '會員方案划不划算', '不登入也能用試算工具'); has(t, '回登入畫面', '試算工具有路回登入');
  await layout(o, '不登入的試算工具'); await shot(o, '02-不登入只用試算');
  await o.p.click('[data-o="tsub"][data-k="creator"]'); has(await text(o.p), '一個月大概剩多少', '不登入的分潤試算');
  await o.p.click('[data-o="relogin"]'); has(await text(o.p), '先輸入管理金鑰', '回得了登入畫面');
  ok(!o.errs.length, '沒登入：沒有程式錯誤', o.errs); await o.ctx.close();

  console.log('\n— 沒設定後端位址 —');
  o = await open({ w, mode: 'data', nobase: true }); t = await text(o.p);
  has(t, '還沒設定後端位址', '沒有後端位址');
  ok(await o.p.locator('.op-adv[open] #opbase').isVisible(), '直接打開讓你填後端位址的那一格');
  await o.p.fill('#optok', FAKE_KEY); await o.p.click('[data-o="login"]'); await settle(o.p);
  has(await text(o.p), '這個網站還沒設定後端位址', '沒填位址就登入：說是哪一種');
  await layout(o, '沒設定後端位址'); await shot(o, '03-沒設定後端位址');
  ok(!o.errs.length, '沒設定後端位址：沒有程式錯誤', o.errs); await o.ctx.close();

  console.log('\n— 金鑰不對 —');
  o = await open({ w, mode: '403' });
  await o.p.fill('#optok', 'wrong-key'); await o.p.press('#optok', 'Enter'); await settle(o.p); t = await text(o.p);
  has(t, '管理金鑰不對', '金鑰不對'); has(t, 'Supabase → Edge Functions → Secrets', '金鑰不對：說去哪裡找');
  ok(await o.p.evaluate(() => document.activeElement && document.activeElement.id === 'optok'), '金鑰不對：游標回到金鑰那一格');
  ok(await o.p.evaluate(() => !sessionStorage.getItem('warmth.ops.token')), '金鑰不對：不會把錯的金鑰記起來');
  await layout(o, '金鑰不對'); await shot(o, '04-金鑰不對'); await o.ctx.close();
  // 之前登入過、金鑰後來失效
  o = await open({ w, mode: '403', logged: true }); await settle(o.p);
  has(await text(o.p), '管理金鑰不對', '存著的金鑰失效：回登入畫面並說原因'); ok(!o.errs.length, '金鑰不對：沒有程式錯誤', o.errs); await o.ctx.close();

  console.log('\n— 連不上後端 —');
  o = await open({ w, mode: 'offline' });
  await o.p.fill('#optok', FAKE_KEY); await o.p.click('[data-o="login"]'); await settle(o.p); t = await text(o.p);
  has(t, '連不上後端', '連不上'); has(t, '先確認網路', '連不上：說接下來做什麼');
  await layout(o, '連不上後端'); await shot(o, '05-連不上後端'); ok(!o.errs.length, '連不上：沒有程式錯誤', o.errs); await o.ctx.close();
  // 登入後才斷線：每一區都說連不上，有「再試一次」，恢復後按了就好
  o = await open({ w, mode: 'data', logged: true }); await settle(o.p);
  o.state.mode = 'offline';
  for (const k of ['visits', 'money', 'feedback', 'lib', 'notice']) { await tab(o, k); t = await text(o.p); has(t, '連不上後端', '登入後斷線・' + k); ok(await o.p.locator('#optab .op-state button:has-text("再試一次")').count() > 0, '登入後斷線・' + k + '：有「再試一次」'); }
  await shot(o, '06-登入後斷線-公告');
  o.state.mode = 'data'; await o.p.click('#optab .op-state button:has-text("再試一次")'); await settle(o.p);
  has(await text(o.p), '12/10 凌晨維護', '網路恢復後按「再試一次」就讀到了');
  ok(!o.errs.length, '登入後斷線：沒有程式錯誤', o.errs); await o.ctx.close();

  console.log('\n— 讀取太久（逾時）—');
  o = await open({ w, mode: 'hang', logged: true, clock: true });
  t = await text(o.p); has(t, '正在跟後端確認金鑰', '一打開：有讀取中的畫面，不是空白'); has(t, '最多等 15 秒', '讀取中：說最多等多久');
  await shot(o, '07-讀取中');
  await o.p.clock.fastForward(16000); await o.p.waitForSelector('#oplogmsg b'); t = await text(o.p);
  has(t, '讀取太久，先停下來了', '15 秒後自己停下來'); has(t, '等了 15 秒', '逾時：說等了多久');
  ok(!(await o.p.locator('.op-spin').count()), '逾時後沒有東西還在轉');
  await layout(o, '逾時'); await shot(o, '08-讀取太久-登入'); ok(!o.errs.length, '逾時（登入）：沒有程式錯誤', o.errs); await o.ctx.close();
  // 登入後某一區讀太久
  o = await open({ w, mode: 'data', logged: true, clock: true }); await o.p.waitForSelector('#opnav');
  await o.p.clock.runFor(500); o.state.mode = 'hang';
  for (const k of ['visits', 'money', 'feedback', 'lib', 'notice']) {
    await o.p.click('#opnav [data-t="' + k + '"]'); await o.p.waitForSelector('#optab .op-wait');
    ok(true, '登入後・' + k + '：讀取中有畫面');
    await o.p.clock.fastForward(16000); await o.p.waitForSelector('#optab .op-state[data-state="timeout"]', { timeout: 5000 }).catch(() => {});
    t = await text(o.p); has(t, '讀取太久，先停下來了', '登入後・' + k + '：逾時會停'); ok(!(await o.p.locator('#optab .op-spin').count()), '登入後・' + k + '：逾時後不再轉');
  }
  await o.p.click('#opnav [data-t="visits"]'); await o.p.clock.fastForward(16000); await o.p.waitForSelector('#optab .op-state');
  await layout(o, '逾時（訪客）'); await shot(o, '09-讀取太久-訪客');
  await o.p.click('[data-o="refresh"]'); await o.p.clock.fastForward(16000); await o.p.click('#opnav [data-t="home"]'); await o.p.waitForSelector('.op-health li.bad');
  t = await text(o.p); has(t, '項資料讀不到', '總覽：讀不到的會在重點區講'); has(t, '讀取太久，先停下來了', '總覽的系統狀態：寫出是逾時');
  ok(await o.p.locator('.op-stat b.na').count() > 0, '總覽：讀不到的數字寫「讀不到」，不是填 0');
  await shot(o, '10-讀取太久-總覽'); ok(!o.errs.length, '逾時（登入後）：沒有程式錯誤', o.errs); await o.ctx.close();

  console.log('\n— 後端出錯 —');
  o = await open({ w, mode: '500', logged: true }); await settle(o.p); t = await text(o.p);
  has(t, '後端出錯了', '後端出錯：總覽'); ok(!t.includes('這句沒有扣點'), '不會出現聊天用的錯誤訊息');
  has(t, 'Supabase → Edge Functions → llm → Logs', '後端出錯：說去哪裡看'); ok(await o.p.locator('.op-stat b.na').count() >= 6, '後端出錯：數字都寫「讀不到」');
  await layout(o, '後端出錯（總覽）'); await shot(o, '11-後端出錯-總覽');
  for (const k of NAV.slice(1, 7)) { await tab(o, k); t = await text(o.p); has(t, '後端出錯了', '後端出錯・' + k); }
  await tab(o, 'visits'); await shot(o, '12-後端出錯-訪客'); ok(!o.errs.length, '後端出錯：沒有程式錯誤', o.errs); await o.ctx.close();

  console.log('\n— 後端還沒有這個功能 —');
  o = await open({ w, mode: 'visits-missing', logged: true }); await settle(o.p); await tab(o, 'visits'); t = await text(o.p);
  has(t, '後端還沒有這個功能', '訪客統計還沒開通'); has(t, 'GitHub → Actions →「後端部署（Supabase）」', '還沒開通：說去哪裡跑');
  await layout(o, '後端還沒有這個功能'); await shot(o, '13-後端還沒有這個功能-訪客'); await o.ctx.close();
  o = await open({ w, mode: 'lib-missing', logged: true }); await settle(o.p); await tab(o, 'lib');
  has(await text(o.p), '後端還沒有這個功能', '角色庫還沒開通'); await shot(o, '14-後端還沒有這個功能-角色審核'); ok(!o.errs.length, '還沒開通：沒有程式錯誤', o.errs); await o.ctx.close();
  o = await open({ w, mode: 'html' }); await o.p.fill('#optok', FAKE_KEY); await o.p.click('[data-o="login"]'); await settle(o.p);
  has(await text(o.p), '回來的不是後端的資料', '後端位址填錯（回來的是網頁）'); await o.ctx.close();

  console.log('\n— 沒有資料 —');
  o = await open({ w, mode: 'empty', logged: true }); await settle(o.p); t = await text(o.p);
  has(t, '今天的重點', '沒資料・總覽'); has(t, '今天到現在還沒有訪客', '沒資料：用句子講沒有訪客');
  has(t, '現在沒有任何收款方式', '沒資料：沒有收款方式會列成要處理的事');
  await layout(o, '沒資料（總覽）'); await shot(o, '20-沒資料-總覽');
  await tab(o, 'visits'); t = await text(o.p); has(t, '沒有任何訪客紀錄', '沒資料・訪客'); has(t, '這不是讀取失敗', '沒資料跟讀取失敗分得出來'); ok(!(await o.p.locator('.vs-chart').count()), '沒資料不畫空的圖'); await shot(o, '21-沒資料-訪客');
  await tab(o, 'money'); has(await text(o.p), '沒有等你核對的付款', '沒資料・付款'); await shot(o, '22-沒資料-收款與訂單');
  await o.p.click('[data-o="msub"][data-k="orders"]'); await settle(o.p); has(await text(o.p), '還沒有任何訂單', '沒資料・訂單');
  await o.p.click('[data-o="msub"][data-k="tip"]'); await settle(o.p); has(await text(o.p), '還沒有上傳', '沒資料・收款碼'); await shot(o, '23-沒資料-收款碼');
  await tab(o, 'people'); has(await text(o.p), '目前沒有付費會員', '沒資料・會員'); await shot(o, '24-沒資料-帳號與會員');
  await tab(o, 'feedback'); has(await text(o.p), '沒有新的回報', '沒資料・回報'); await shot(o, '25-沒資料-使用者回報');
  await tab(o, 'lib'); has(await text(o.p), '沒有等你審核的角色', '沒資料・角色審核'); await shot(o, '26-沒資料-角色審核');
  await tab(o, 'notice'); has(await text(o.p), '還沒有發過公告', '沒資料・公告'); await shot(o, '27-沒資料-公告');
  ok(!o.errs.length, '沒資料：沒有程式錯誤', o.errs); await o.ctx.close();

  console.log('\n— 有資料 —');
  o = await open({ w, mode: 'data', logged: true }); await settle(o.p); t = await text(o.p);
  has(t, '今天的重點', '總覽在最上面'); has(t, '等你處理的事', '重點區有「等你處理的事」');
  has(t, '2 筆付款等你核對', '待核對的付款'); has(t, '3 則新的使用者回報還沒看', '新回報'); has(t, '2 個角色等你審核', '待審角色'); has(t, '1 個角色被檢舉', '被檢舉');
  ok(/今天到現在有 \d+ 位訪客/.test(t), '訪客用完整的句子講', t.slice(0, 200)); ok(/昨天整天是 \d+ 位/.test(t), '句子裡有跟昨天比');
  has(t, '今天確認收到 ¥68，昨天整天是 ¥20', '收入用句子講、跟昨天比'); has(t, '比再前 30 天的 ¥98 多', '近 30 天收入跟再前 30 天比');
  has(t, '各項資料都讀得到，沒有發現東西壞掉', '有沒有東西壞掉');
  ok((await o.p.locator('.op-grp .op-stat').count()) === 10 && (await o.p.locator('.op-grp .op-stat .op-per').count()) === 10, '總覽每個數字都寫了算的是哪段時間');
  ok((await o.p.locator('.op-grp .op-stat b u').count()) === 10, '總覽每個數字都有單位');
  ok((await o.p.locator('.op-grp .op-cmp').count()) >= 4, '總覽有「比前一段多／少」', await o.p.locator('.op-grp .op-cmp').count());
  ok(/[▲▼＝] (比|跟)/.test(await o.p.locator('.op-grp .op-cmp').first().innerText()), '多／少有箭頭和字，不只靠顏色');
  has(t, '資料更新於', '寫了什麼時候更新的'); has(t, '不會自己更新', '寫了多久更新一次');
  has(t, '開著的：支付寶收款碼、微信收款碼', '系統狀態：收款方式');
  ok(await o.p.locator('#opnav [aria-current="page"] span').innerText() === '總覽', '現在在哪一區有標出來');
  ok((await o.p.locator('#opnav button').count()) === 8 && await o.p.evaluate(() => [...document.querySelectorAll('#opnav button')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth; })), '8 個分區都在畫面裡，不用左右滑');
  ok(await o.p.locator('#opnav [data-t="money"] i').innerText() === '2' && await o.p.locator('#opnav [data-t="feedback"] i').innerText() === '3' && await o.p.locator('#opnav [data-t="lib"] i').innerText() === '3', '分區上有待處理的數量');
  await layout(o, '有資料（總覽）'); await shot(o, '30-有資料-總覽');
  // 點過去
  await o.p.click('.op-todo button:has-text("個角色被檢舉")'); await settle(o.p);
  ok(await o.p.locator('#opnav [aria-current="page"] span').innerText() === '角色審核' && await o.p.locator('#libtabs [aria-pressed="true"]').innerText().then((s) => s.includes('被檢舉')), '點「被檢舉」會到角色審核的被檢舉');
  await tab(o, 'home'); await o.p.click('.op-todo button:has-text("筆付款等你核對")'); await settle(o.p); t = await text(o.p);
  ok(await o.p.locator('#opnav [aria-current="page"] span').innerText() === '收款與訂單', '點「付款等你核對」會到收款與訂單'); has(t, '確認收款，開通', '到了就能核對');
  await layout(o, '有資料（等你核對的付款）'); await shot(o, '31-有資料-收款與訂單-等你核對');
  await o.p.click('[data-o="msub"][data-k="orders"]'); await settle(o.p); t = await text(o.p); has(t, '已開通', '全部訂單'); has(t, '（帳號已刪除）', '沒有信箱的訂單寫清楚'); await layout(o, '有資料（全部訂單）'); await shot(o, '32-有資料-全部訂單');
  ok(await o.p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-k') === 'orders'), '切小分頁後鍵盤焦點還在那顆按鈕上');
  await o.p.click('[data-o="msub"][data-k="tip"]'); await settle(o.p); has(await text(o.p), '你的收款碼', '收款碼'); await layout(o, '有資料（收款碼）'); await shot(o, '33-有資料-收款碼');
  await o.p.click('[data-o="msub"][data-k="market"]'); await settle(o.p); t = await text(o.p); has(t, '創作者商城還沒開始收錢', '創作者商城：講清楚還沒接'); has(t, '這不是壞掉', '創作者商城：不是壞掉'); await layout(o, '有資料（創作者商城）'); await shot(o, '34-有資料-創作者商城');
  await o.p.click('[data-f="sub"][data-k="rates"]'); t = await text(o.p); has(t, '各付款管道抽多少手續費', '手續費率'); await layout(o, '有資料（手續費率）'); await shot(o, '35-有資料-手續費率');
  await o.p.fill('#fnbp', '0.55'); await o.p.fill('#fnfrom', '2027-01-01'); await o.p.click('[data-f="rate"]'); await o.p.waitForSelector('#fnmsg b'); has(await o.p.locator('#fnmsg').innerText(), '沒有存進去', '手續費率存不進去會講');
  // 訪客
  await tab(o, 'visits'); await o.p.waitForSelector('.op-cmp'); await sleep(200); t = await text(o.p);
  has(t, '每天有幾位訪客', '圖有標題'); ok(await o.p.locator('.vs-chart svg').innerHTML().then((h) => h.includes('訪客（位）') && h.includes('日期（月/日，台北時間）')), '圖的兩個軸都有名稱和單位');
  ok((await o.p.locator('.vs-chart svg .vs-axt').count()) === 2, '只有一條直軸（沒有雙 Y 軸）');
  ok((await o.p.locator('.vs-b.now').count()) === 1 && t.includes('今天（斜線）'), '今天那一根用斜線＋文字標出來');
  has(t, '比前 30 天', '訪客：平均每天跟前 30 天比'); has(t, '聊天', '頁面用中文名'); ok(!/\bMain\b|\bNeonCity\b/.test(t), '頁面不顯示程式裡的名字');
  ok((await o.p.locator('.vs-tiles .op-stat').count()) === 6 && (await o.p.locator('.vs-tiles .op-per').count()) === 6, '訪客每個數字都寫了算的是哪段時間');
  const bar = o.p.locator('.vs-b').nth(10); await bar.hover(); ok(/位訪客/.test(await o.p.locator('.vs-tip').innerText()), '滑過長條看得到數值');
  await o.p.locator('.vs-chart').focus(); await o.p.keyboard.press('ArrowLeft'); ok(/位訪客/.test(await o.p.locator('.vs-tip').innerText()) && /位訪客/.test(await o.p.locator('.vs-live').innerText()), '鍵盤左右鍵也能看數值');
  await o.p.locator('.vs-chart').blur(); await layout(o, '有資料（訪客）'); await shot(o, '36-有資料-訪客');
  await o.p.click('[data-vd="7"]'); await o.p.waitForFunction(() => /近 7 天，一根長條/.test(document.getElementById('optab').innerText)); has(await text(o.p), '近 7 天的訪客', '切到近 7 天'); await shot(o, '37-有資料-訪客-近7天');
  await o.p.click('[data-vd="30"]'); await settle(o.p);
  // 其他區
  await tab(o, 'people'); t = await text(o.p); has(t, '晨曦 6 位、微光 3 位、星語 1 位', '會員各等級'); has(t, '虹幣＝站內的點數', '看不懂的詞有解釋'); await layout(o, '有資料（帳號與會員）'); await shot(o, '38-有資料-帳號與會員');
  await o.p.fill('#gmail', 'nobody@example.com'); await o.p.click('[data-o="grant"]'); await o.p.waitForFunction(() => document.getElementById('optoast').classList.contains('on')); has(await o.p.locator('#optoast').innerText(), '找不到這個帳號', '送禮：後端拒絕的原因照實顯示');
  ok(await o.p.inputValue('#gmail') === 'nobody@example.com', '數字更新時不會清掉填到一半的表單');
  await tab(o, 'feedback'); t = await text(o.p); has(t, '聊天送出後一直轉圈', '回報'); has(t, '新的（還沒看）', '回報的分類是白話'); await layout(o, '有資料（使用者回報）'); await shot(o, '39-有資料-使用者回報');
  await tab(o, 'lib'); await o.p.click('#libtabs [data-k="pending"]'); await settle(o.p); t = await text(o.p); has(t, '沈硯', '角色審核'); has(t, '像未成年', '角色審核的標記'); await layout(o, '有資料（角色審核）'); await shot(o, '40-有資料-角色審核');
  await tab(o, 'notice'); t = await text(o.p); has(t, '12/10 凌晨維護', '公告'); has(t, '使用者看得到', '公告寫了現在看不看得到'); await layout(o, '有資料（公告）'); await shot(o, '41-有資料-公告');
  await tab(o, 'tools'); t = await text(o.p); has(t, '會員方案划不划算', '試算工具'); has(t, '不是站上真實的數字', '試算標明不是真實數字'); await layout(o, '有資料（試算・會員）'); await shot(o, '42-有資料-試算-會員方案');
  await o.p.click('[data-o="tsub"][data-k="creator"]'); t = await text(o.p); has(t, '一個月大概剩多少', '分潤試算'); has(t, '全部是假設的數字', '分潤試算標明是假設'); await layout(o, '有資料（試算・分潤）'); await shot(o, '43-有資料-試算-創作者分潤');
  // 重新整理後留在同一區
  await o.p.reload(); await o.p.waitForSelector('#opnav'); await settle(o.p); ok(await o.p.locator('#opnav [aria-current="page"] span').innerText() === '試算工具', '重新載入後留在原本那一區');
  // 鍵盤：Tab 走得到分區，Enter 切換，焦點不會不見
  await o.p.locator('#opnav [data-t="home"]').focus(); await o.p.keyboard.press('Tab'); await o.p.keyboard.press('Enter'); await settle(o.p);
  ok(await o.p.locator('#opnav [aria-current="page"] span').innerText() === '訪客' && await o.p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-t') === 'visits'), '鍵盤 Tab＋Enter 可以切分區，焦點留在按鈕上');
  ok(await o.p.evaluate(() => { const b = document.querySelector('#opnav [data-t="visits"]'); return getComputedStyle(b).outlineStyle !== 'none'; }), '鍵盤焦點看得到外框');
  // 登出
  await o.p.click('[data-o="logout"]'); has(await text(o.p), '先輸入管理金鑰', '登出回到登入畫面'); ok(await o.p.evaluate(() => !sessionStorage.getItem('warmth.ops.token')), '登出會把金鑰忘掉');
  ok(!o.errs.length, '有資料：沒有程式錯誤', o.errs); await o.ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch();
try { for (const w of [390, 1280]) await suite(w); }
catch (e) { fail++; failed.push('測試自己壞了：' + e.message); console.error(e); }
await BR.close(); srv.close();
console.log('\n結果：' + pass + ' 項通過、' + fail + ' 項失敗' + (fail ? '\n失敗的：\n  - ' + failed.join('\n  - ') : '') + (SHOTS ? '\n截圖在 ' + SHOTS : ''));
process.exit(fail ? 1 : 0);
