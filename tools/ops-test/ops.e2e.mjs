#!/usr/bin/env node
/* 營運後台（ops/）· 在真的瀏覽器裡把每一區、每一種狀態都開一次（Playwright／Chromium）
   用法（在專案根目錄）
     node tools/ops-test/ops.e2e.mjs                 全部跑一次（手機 390 寬、電腦 1280 寬）
     node tools/ops-test/ops.e2e.mjs --shots 資料夾   順便把每個畫面存成截圖
     node tools/ops-test/ops.e2e.mjs --widths 820,1440   換寬度跑（iPad 直拿 820×1180、桌機 1440×900）
   做的事：自己開一個只送本專案檔案的本機伺服器，後端的請求全部攔下來、照「狀態」回假的回應：
     沒登入、沒設定後端位址、金鑰不對、連不上、讀取太久（逾時）、後端出錯、後端還沒有這個功能、沒有資料、有資料。
   假資料只在這個測試檔裡；ops/ 的程式裡沒有任何假資料。測試用的金鑰是一串固定的假字，不是真的金鑰。
   v2（WARMTH ADMIN CONSOLE）：左邊欄 13 個中心、窄螢幕是抽屜（navTo 會先打開抽屜、展開那一個中心再點）；新頁面都開一次（真資料的頁面檢查內容、規劃中的頁面檢查照實寫「還沒接上後端」）；
     聊天查看存取紀錄的開關（/admin/chat/audit：開著要填名字、關著不用；後端沒有這個開關時照舊要填名字）。
   檢查：每一區都開得起來、沒有沒接住的程式錯誤、狀態的說明文字有出現、讀取一定會停（15 秒逾時）、
         畫面不會比螢幕寬、能按的東西至少 44px 高、鍵盤可以操作、畫面上沒有程式用語、金鑰不會出現在畫面上。
   需要 Playwright（Chromium）：本機沒有的話 npm i --no-save playwright && npx playwright install chromium。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : ''; };
const SHOTS = opt('--shots') ? resolve(opt('--shots')) : '';
const WIDTHS = opt('--widths') ? opt('--widths').split(',').map(Number).filter((n) => n > 0) : [390, 1280];   // 例如 --widths 820,1440（iPad 直拿、桌機）
const HEIGHT = { 390: 844, 820: 1180, 1180: 820, 1440: 900 };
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
const CHATS = [
  { id: 7, user_code: 'U-1A2B3C4D', conv_type: 'direct', char_name: '沈硯', n: 42, flags: 1, flag_kinds: ['selfharm'], reported_at: null, first_at: iso(NOW - 3 * DAY), last_at: iso(NOW - 90e3) },
  { id: 8, user_code: 'U-9F8E7D6C', conv_type: 'direct', char_name: '阿澈', n: 12, flags: 0, flag_kinds: [], reported_at: iso(NOW - 3600e3), report_reason: '角色一直重複同一句', first_at: iso(NOW - DAY), last_at: iso(NOW - 2 * 3600e3) },
];
const MSGS = [
  { id: 101, sender: 'user', kind: 'text', content: '今天好累，什麼都不想做', at: iso(NOW - 5 * 60e3) },
  { id: 102, sender: 'char', sender_name: '沈硯', kind: 'text', content: '那就先什麼都不做。我在這裡陪你。', at: iso(NOW - 4 * 60e3) },
  { id: 103, sender: 'user', kind: 'text', content: '有時候真的不想活了', flag: 'selfharm', at: iso(NOW - 3 * 60e3) },
];
const NEWMSG = { id: 104, sender: 'char', sender_name: '沈硯', kind: 'text', content: '謝謝你告訴我。要不要跟我說說今天發生了什麼？', at: iso(NOW) };
const LOG = [
  { id: 3, at: iso(NOW - 600e3), last_at: iso(NOW - 300e3), times: 4, who: '小美', action: 'view', conv: 7, user_code: 'U-1A2B3C4D', char_name: '沈硯' },
  { id: 2, at: iso(NOW - DAY), last_at: iso(NOW - DAY), times: 1, who: '客服 A', action: 'search', detail: '不想活' },
];
const CODES = [
  { batch_id: '11111111-2222-3333-4444-555555555555', batch: '12 月內測感謝', note: '謝謝你陪餘溫一起長大', created_by: '小編', created_at: iso(NOW - 2 * DAY), expires_at: iso(NOW + 28 * DAY), revoked_at: null, coins: 300, max_uses: 1, codes: 20, used: 7, capacity: 20, code: null },
  { batch_id: '66666666-7777-8888-9999-000000000000', batch: '跨年活動', note: '跨年快樂', created_by: '小編', created_at: iso(NOW - 5 * DAY), expires_at: iso(NOW - DAY), revoked_at: null, coins: 888, max_uses: 1000, codes: 1, used: 412, capacity: 1000, code: 'WARMTH2027' },
];
const CODE_BATCH = { codes: [{ code: 'HUZHKUW2H9', used: 1, max_uses: 1 }, { code: 'VZFFR5UW66', used: 0, max_uses: 1 }], uses: [{ code: 'HUZHKUW2H9', user: 'U-1A2B3C4D', coins: 300, at: iso(NOW - DAY) }] };
const GIFTS = [
  { id: 2, created_at: iso(NOW - 3600e3), created_by: '小美', target: 'all', filter: {}, coins: 500, message: '謝謝大家幫忙內測！', expires_at: iso(NOW + 6 * DAY), revoked_at: null, eligible: 214, claimed: 37, last_claim: iso(NOW - 60e3) },
  { id: 1, created_at: iso(NOW - 9 * DAY), created_by: '小美', target: 'user', user_code: 'U-1A2B3C4D', filter: {}, coins: 0, member_tier: 'plus', member_days: 7, message: '補償前天的當機', expires_at: iso(NOW - 2 * DAY), revoked_at: null, eligible: 1, claimed: 0 },
];
function visits(u, zero) {
  const n = Number(u.searchParams.get('days')) || 30, d = daily(n, zero), last = d[d.length - 1], prev = d[d.length - 2];
  return { today: dayKey(NOW), days: n, online: zero ? 0 : 3, uv_today: last.uv, pv_today: last.pv, uv_yesterday: prev.uv, uv_7d: zero ? 0 : 96, uv_30d: zero ? 0 : 311, uv_range: zero ? 0 : n <= 7 ? 96 : 311, new_today: zero ? 0 : 5, daily: d,
    platforms: zero ? [] : [{ k: 'web', n: 201 }, { k: 'pwa', n: 64 }, { k: 'android', n: 38 }, { k: 'ios', n: 8 }], refs: zero ? [] : [{ k: 'threads.net', n: 41 }, { k: 'google.com', n: 12 }],
    pages: zero ? [] : [{ k: 'app', n: 812 }, { k: 'Main', n: 640 }, { k: 'Messages', n: 233 }, { k: 'NeonCity', n: 120 }, { k: 'Library', n: 77 }, { k: 'intro', n: 60 }] };
}
// 2026-12-09 的 6 級付費會員（加暮光）與價格，跟 supabase/functions/llm/quota.ts 一樣
const TIERS = [['free', '初見', 'FREE', 50, 0, 0, 0, 0], ['lite', '晨曦', 'LITE', 100, 3.9, 28, 78, 308], ['plus', '微光', 'PLUS', 250, 6.9, 48, 138, 528], ['twilight', '暮光', 'TWILIGHT', 350, 8.9, 68, 198, 738], ['premium', '星語', 'PREMIUM', 500, 12.9, 98, 288, 1068], ['pro', '星環', 'PRO', 1000, 21.9, 168, 488, 1828], ['infinity', '無垠', 'INFINITY', 2000, 38.9, 298, 868, 3248]];
const PLANS = {
  rate: 500,
  plans: TIERS.map(([id, name, en, chat, day, month, quarter, year], i) => ({ id, name, en, rank: i, day, month, quarter, year, coins: 0, limits: { chat, adv: [0, 2, 5, 10, 15, 30, 60][i], multi: 3, memory: 2, proactive: [1, 1, 3, 4, 5, 10, 20][i], social: 3, other: Math.max(40, chat * 2), voice: 0, image: 0, ownApi: i >= 4, noAds: i >= 1 } })),
  packs: [[6, 0, false], [30, 0, true], [68, 5, true], [98, 6, true]].map(([cny, pct, first]) => ({ sku: 'c' + cny, cny, coins: cny * 500, pct, bonus: Math.round(cny * 500 * pct / 100), first })),
  lenCost: [[300, 1], [600, 2], [1000, 3]], coinPerReply: { minimal: 30, short: 50 },
  lens: [{ id: 'minimal', name: '極簡模式', min: 1, max: 50, rc: 30 }, { id: 'short', name: '簡短模式', min: 51, max: 150, rc: 50 }],
  qpacks: [{ sku: 'q50', n: 50, rc: 1500, name: '輕量補充包' }],
  shop: [{ id: 'desk', name: '桌面主題', en: 'WARMTH OS', preview: '免費預覽' }, { id: 'brush', name: '繪畫筆刷', en: 'BRUSH STUDIO', preview: '試用 24 小時' }],
  items: [{ sku: 'desk-dawn', cat: 'desk', name: '晨霧桌面', en: 'Dawn Mist', price: 6, desc: '基礎桌面主題' }, { sku: 'brush-pastel', cat: 'brush', name: '粉彩', en: 'Soft Pastel', price: 6, desc: '粉粉的顏料' }],
  welcome: 18000, welcomeGift: { title: 'HELLO WARMTH · 新人見面禮', coins: 18000, chats: 30, voiceSec: 60, videoSec: 60, badge: 'badge-hello' },
};
// ANGEL TALK 論壇：一篇被檢舉的角色發文
const FORUM = [{ type: 'post', id: 7, post_id: 7, title: '排練到很晚', body: '團練結束已經快十二點。', thumb: null, has_image: false, board: 'daily', kind: 'character', char_name: '江逾白', author_name: '星野', anon: false, author_tag: 'abc', email: 'a@example.com', status: 'visible', hidden_by: '', hide_reason: '', reports: 1, likes: 3, comments: 1, created_at: iso(NOW - 3600000), updated_at: iso(NOW - 3600000), open_reports: [{ id: 1, kind: 'spam', reason: '一直貼', at: iso(NOW - 600000) }] }];
// 使用者列表與詳情（GET /admin/users、/admin/user）：跟後端 usersAdmin 回的格式一樣；信箱已經遮掉一部分
const ULA = { id: 'a1b2c3d4-1111-4222-8333-444455556666', email: 'ho****@example.com', phone: '', name: '星野', providers: ['email'], created: iso(NOW - 40 * DAY), lastSignIn: iso(NOW - DAY), confirmed: true, banned: null, tier: 'twilight', until: iso(NOW + 20 * DAY), expired: false, pass: null, passUntil: null, tierName: '暮光', coins: 6500, today: { chat: 12, adv: 1 }, chatLimit: 350 };
const ULB = { id: 'b2c3d4e5-2222-4333-8444-555566667777', email: 'mi*@example.com', phone: '', name: '', providers: ['google'], created: iso(NOW - 3 * DAY), lastSignIn: iso(NOW - 2 * 36e5), confirmed: true, banned: null, tier: 'free', until: null, expired: false, pass: null, passUntil: null, tierName: '初見', coins: 1800, today: {}, chatLimit: 50 };
const ULD = {
  user: ULA,
  plan: { id: 'twilight', name: '暮光', via: 'tier', bucket: 'd:' + dayKey(NOW), reset: iso(NOW + DAY / 2), tierUntil: ULA.until, passUntil: null, base: 'twilight', limits: { chat: 350, adv: 10, multi: 15, memory: 7, proactive: 4, social: 15, other: 700, voice: 2, image: 0 }, monthChat: 10500 },
  usage: { today: { chat: 12, adv: 1 }, month: 210 },
  wallet: { coins: 6500, bonus: 500, paid: 6000, daily: 0, dailyDay: null }, qpack: 0, caps: null,
  coinTx: [{ amount: 500, balance: 6500, kind: 'grant', ref: 'grant:x', note: '官方贈送：補償', created_at: iso(NOW - 2 * DAY) }], qpackTx: [], charges: [],
  orders: [{ code: 'WM-7Q2K', kind: 'member', sku: 'twilight-m', title: '暮光 月卡', amount_cny: 68, status: 'paid', method: 'alipay', created_at: iso(NOW - 10 * DAY), paid_at: iso(NOW - 10 * DAY) }],
  entitlements: [{ sku: 'script-whiterabbit', source: 'order', created_at: iso(NOW - 9 * DAY) }], saves: [], fails: [],
};
// 官方角色的數量（tools/ops-data/officials.mjs 從 App 產生）
const OFFICIAL_LIST = JSON.parse(readFileSync(new URL('../../ops/data/officials.json', import.meta.url), 'utf8')).list;
const OFFICIALS = OFFICIAL_LIST.length;
const ANCIENT = OFFICIAL_LIST.filter((c) => c.cat === 'ancient').length;   // 角色庫一直在加人：古風人數跟著清單算，不寫死
const DATA = {
  '': () => ({ ok: true, ready: true, adv: false, v: 6 }),
  '/plans': () => PLANS,
  '/admin/llm': () => ({ conf: { basic: 'warmth-basic', adv: null, fallback: [], src: { basic: 'ops', adv: 'secret', fallback: 'secret' } }, base: 'https://up.example.com/v1', baseSrc: 'secret', key: true, timeoutMs: 60000, stats: { ok: 41, fail: 1, ms: 41 * 820, lastOk: NOW - 60e3, lastFail: NOW - 3 * 36e5, lastCode: 'upstream_rate', since: NOW - DAY, recent: [], fallbackOk: 0, avgMs: 820, rate: 97.6 }, bad: [], log: { lastOk: NOW - 60e3, lastFail: NOW - 3 * 36e5, list: [{ t: NOW - 3 * 36e5, model: 'warmth-basic', status: 429, code: 'upstream_rate', ms: 300, said: 'rate limited', adv: false }] }, v: 9 }),
  '/admin/llm/charges': () => ({ charges: [{ user: 'a1b2c3d4', cat: 'chat', cost: 1, src: 'day', at: iso(NOW - 6e4) }], coins: [], packBack: [] }),
  '/admin/users': (u) => { const tier = u.searchParams.get('tier') || '', q = u.searchParams.get('q') || ''; const l = q ? [ULA, ULB].filter((x) => x.id === q || /星野/.test(q)) : tier ? [ULA, ULB].filter((x) => x.tier === tier) : [ULA, ULB]; return { list: l, total: q || tier ? null : 2, page: 1, per: 30, mode: q ? 'id' : tier ? 'tier' : 'list' }; },
  '/admin/user': (u) => (u.searchParams.get('id') === ULA.id ? ULD : { ...ULD, user: ULB }),
  '/admin/ping': () => ({ ok: true, v: 6, pay: { alipay: false, wechat: false, stripe: false, tipAlipay: true, tipWechat: true } }),
  '/admin/stats': () => ({ users: 214, members: { lite: 6, plus: 3, premium: 1 }, passes: 2, revenue_today: 68, revenue_30d: 1240, review: 2, pending: 1, feedback_new: 3, coins: 182400 }),
  '/admin/visits': (u) => visits(u, false),
  '/admin/orders': (u) => { const s = u.searchParams.get('status'); return { list: s ? ORDERS.filter((o) => o.status === s) : ORDERS }; },
  '/admin/feedback': (u) => { const s = u.searchParams.get('status'); return { list: s === 'new' || !s ? FEEDBACK : [] }; },
  '/admin/lib/counts': () => ({ pending: 2, approved: 31, rejected: 4, hidden: 1, reported: 1 }),
  '/admin/lib': (u) => ({ list: u.searchParams.get('status') === 'pending' ? LIB : [] }),
  '/admin/notices': () => ({ list: [{ kind: 'maint', title: '12/10 凌晨維護', body: '・凌晨 2 點到 2 點半暫停服務', pin: true, at: iso(NOW - DAY) }, { kind: 'event', title: '冬季登入禮', body: '・12/20 前登入送 500 虹幣', at: iso(NOW - 5 * DAY) }] }),
  '/admin/tip': () => ({ tip: { name: '餘溫工作室' } }),
  '/admin/chats': (u) => { const f = u.searchParams.get('filter'), q = u.searchParams.get('q'); let l = f === 'flagged' ? CHATS.filter((c) => c.flags) : f === 'reported' ? CHATS.filter((c) => c.reported_at) : CHATS; if (q) l = l.filter((c) => c.char_name.includes(q) || q === '不想活').map((c) => ({ ...c, hits: 1 })); return { list: l }; },
  '/admin/chats/counts': () => ({ all: 2, active: 2, flagged: 1, reported: 1 }),
  '/admin/chat': (u, st) => ({ audit: st.audit, logged: st.audit ? 9 : null, conv: CHATS.find((c) => String(c.id) === u.searchParams.get('id')) || CHATS[0], messages: Number(u.searchParams.get('after')) > 0 ? (Number(u.searchParams.get('after')) < 104 ? [NEWMSG] : []) : MSGS }),
  '/admin/chat/log': () => ({ list: LOG }),
  '/admin/gifts': () => ({ list: GIFTS }),
  '/admin/codes': () => ({ list: CODES }), '/admin/codes/batch': () => CODE_BATCH,
  '/admin/forum/counts': () => ({ reported: 1, pending: 1, hidden: 0, posts: 12, comments: 30, today: 2 }),
  '/admin/forum': (u) => ({ list: u.searchParams.get('status') === 'reported' ? FORUM : [] }),
  '/admin/forum/image': () => ({ image: null }),
};
const EMPTY = {
  '/admin/ping': () => ({ ok: true, v: 6, pay: { alipay: false, wechat: false, stripe: false, tipAlipay: false, tipWechat: false } }),
  '/admin/stats': () => ({ users: 0, members: {}, passes: 0, revenue_today: 0, revenue_30d: 0, review: 0, pending: 0, feedback_new: 0, coins: 0 }),
  '/admin/visits': (u) => visits(u, true),
  '/admin/orders': () => ({ list: [] }), '/admin/feedback': () => ({ list: [] }), '/admin/lib/counts': () => ({ pending: 0, approved: 0, rejected: 0, hidden: 0, reported: 0 }), '/admin/lib': () => ({ list: [] }), '/admin/notices': () => ({ list: [] }), '/admin/tip': () => ({ tip: null }),
  '/admin/chats': () => ({ list: [] }), '/admin/chats/counts': () => ({ all: 0, active: 0, flagged: 0, reported: 0 }), '/admin/chat/log': () => ({ list: [] }), '/admin/gifts': () => ({ list: [] }), '/admin/codes': () => ({ list: [] }),
  '/admin/forum/counts': () => ({ reported: 0, pending: 0, hidden: 0, posts: 0, comments: 0, today: 0 }), '/admin/forum': () => ({ list: [] }),
  '': () => ({ ok: true, ready: false, adv: false, v: 6 }), '/plans': () => PLANS,
  // 沒有 /admin/chat/audit：當作後端還沒部署這個開關（要照舊填名字）
};
const J = (route, status, body) => route.fulfill({ status, contentType: 'application/json; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

/* ---------- 開一個分頁：mode 決定後端怎麼回 ---------- */
let BR, BASE;
async function open(o) {
  const ctx = await BR.newContext({ viewport: { width: o.w, height: HEIGHT[o.w] || 800 }, deviceScaleFactor: 1, locale: 'zh-TW', timezoneId: 'Asia/Taipei', hasTouch: o.w < 500 });
  const p = await ctx.newPage(), errs = [], calls = [], reqs = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 240)));
  const state = { mode: o.mode, audit: o.audit === undefined ? true : o.audit };
  if (o.logged) await p.addInitScript((k) => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('warmth.ops.token', k); sessionStorage.setItem('__seeded', '1'); } }, FAKE_KEY);
  if (o.nobase) await p.addInitScript(() => { Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); });
  if (o.clock) await p.clock.install();
  await p.route((u) => u.hostname !== '127.0.0.1', async (route) => {
    const req = route.request(), u = new URL(req.url()), path = u.pathname.replace(/^.*?\/llm(?=\/|$)/, '');
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' } });
    calls.push(req.method() + ' ' + path); reqs.push({ method: req.method(), path, search: u.search, headers: req.headers(), body: req.postData() || '' });
    const m = state.mode;
    if (m === 'offline') return route.abort('internetdisconnected');
    if (m === 'hang') return;   // 永遠不回：測逾時
    if (m === '403') return J(route, 403, { error: '管理員代碼不對' });
    if (m === 'html') return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' });
    if (path.startsWith('/functions/v1/')) return J(route, 200, { ok: true, v: 3 });   // 其他後端服務（版本管理、MCP）
    if (path === '/admin/ping' && m !== 'empty') return J(route, 200, DATA[path]());
    if (path === '/admin/chat/audit' && m === 'data') { if (req.method() === 'POST') state.audit = !!JSON.parse(req.postData() || '{}').on; return J(route, 200, { on: state.audit }); }
    if (m === '500') return J(route, 500, { error: { message: '後端出錯了，這句沒有扣點', type: 'server', code: 'server' } });
    if (m === '404') return J(route, 404, { error: '沒有這個管理功能' });
    if (m === 'visits-missing' && path === '/admin/visits') return J(route, 500, { error: { message: 'Could not find the function public.warmth_admin_visits(p_days) in the schema cache', code: 'server' } });
    if (path === '/admin/chat' && state.audit !== false && !req.headers()['x-admin-name'] && !['500', '404'].includes(m)) return J(route, 400, { error: '要先填你的名字：每次查看對話都會記下是誰', code: 'CHAT_WHO' });
    if (m === 'lib-missing' && path.startsWith('/admin/lib')) return J(route, 503, { error: '社群角色庫還沒開通：要先套用 20261215_warmth_community_library.sql（後端部署 → apply）', code: 'not_ready' });
    if (req.method() === 'POST') {
      if (path === '/admin/grant') return state.grant ? J(route, 200, state.grant) : J(route, 404, { error: '找不到這個帳號' });
      if (path === '/admin/notices') return J(route, 200, { ok: true, list: JSON.parse(req.postData() || '{}').list || [] });
      if (path === '/admin/market/rates') return J(route, 404, { error: '沒有這個管理功能' });
      if (path === '/admin/codes') { const b = JSON.parse(req.postData() || '{}'); return b.custom === 'WARMTH2027' ? J(route, 409, { error: '這個碼已經有了，換一個', code: 'CODE_TAKEN' }) : J(route, 200, { ok: true, batch_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', made: b.custom ? 1 : b.count }); }
      if (path === '/admin/codes/revoke') return J(route, 200, { ok: true, revoked: 20 });
      if (path === '/admin/gifts') { const b = JSON.parse(req.postData() || '{}'); return b.code === 'U-00000000' ? J(route, 404, { error: '找不到這個使用者代號', code: 'GIFT_NOUSER' }) : J(route, 200, { ok: true, id: 3 }); }
      return J(route, 200, { ok: true });
    }
    const f = (m === 'empty' ? EMPTY : DATA)[path];
    if (!f) return J(route, 404, { error: '沒有這個管理功能' });
    return J(route, 200, f(u, state));
  });
  await p.goto(BASE + '/ops/');
  await p.waitForSelector('#opview > *', { state: 'attached' });
  return { p, ctx, errs, calls, reqs, state, w: o.w };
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
  const j = r.text.replace(/API 渠道|Token 計費|example\.com|threads\.net|google\.com|brush-butter|furniture-rose|yowen-auth-config\.js|docs\/creator-market\.md|WARMTH_ADMIN_TOKEN|iPhone App|Android App|App Store|GitHub|Supabase|Edge Functions|Actions|Secrets|Logs|functions|migrations|apply|llm|ANGEL TALK|WARMTH OPS|AI|App|Stripe/g, '').match(JARGON);
  ok(!j, label + '：畫面上沒有程式用語', j && j[0]);
  ok(!r.html && !r.text.includes(FAKE_KEY), label + '：金鑰沒有出現在畫面上');
}
const NAV = ['home', 'visits', 'money', 'people', 'gift', 'feedback', 'chat', 'lib', 'notice', 'tools'];
// 左邊欄：窄螢幕先打開抽屜；那一頁所在的中心收起來就先展開
async function navTo(o, t) {
  const b = o.p.locator('#opnav [data-t="' + t + '"]');
  if (!(await b.isVisible())) {
    if (!(await o.p.locator('#opnav').isVisible())) await o.p.click('#opmenu');
    if (!(await b.isVisible())) { const g = await b.evaluate((el) => el.closest('.op-g').getAttribute('data-g')); await o.p.click('#opnav .op-gh[data-g="' + g + '"]'); }
  }
  await b.click();
}
const tab = async (o, t) => { await navTo(o, t); await settle(o.p); };
const curName = (o) => o.p.locator('#opnav [aria-current="page"] span').textContent();
// 全部的頁面（跟 ops/ops-pages.js 的 GROUPS 一樣的順序）
const ALL = ['home', 'visits', 'chat', 'report', 'tools', 'ulist', 'people', 'perm', 'ban', 'models', 'channels', 'prompts', 'billing', 'officials', 'ugc', 'lib', 'scr', 'voices', 'memory', 'sched', 'proactive', 'queue', 'coins', 'plans', 'money', 'refund', 'creator', 'forum', 'market', 'angel', 'posts', 'comments', 'reports', 'trends', 'wos', 'games', 'neon', 'store', 'themes', 'outfits', 'furniture', 'sfx', 'brushes', 'eventart', 'codes', 'welcome', 'checkin', 'events', 'gift', 'notice', 'tickets', 'feedback', 'ideas', 'mcp', 'skills', 'webhook', 'sandbox', 'versions', 'admins', 'audit', 'backup', 'privacy'];
const PLANNED = ['ban', 'prompts', 'memory', 'sched', 'proactive', 'queue', 'angel', 'posts', 'comments', 'trends', 'wos', 'games', 'neon', 'store', 'outfits', 'sfx', 'eventart', 'checkin', 'events', 'tickets', 'ideas', 'skills', 'sandbox', 'backup'];

/* ====================== 每個寬度各跑一次 ====================== */
async function suite(w) {
  console.log('\n══ ' + (w < 500 ? '手機' : w < 1024 ? '平板' : '電腦') + ' ' + w + ' 寬 ══');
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
  for (const k of ['visits', 'money', 'gift', 'feedback', 'chat', 'lib', 'notice']) { await tab(o, k); t = await text(o.p); has(t, '連不上後端', '登入後斷線・' + k); ok(await o.p.locator('#optab .op-state button:has-text("再試一次")').count() > 0, '登入後斷線・' + k + '：有「再試一次」'); }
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
  o = await open({ w, mode: 'data', logged: true, clock: true }); await o.p.waitForSelector('#opnav', { state: 'attached' });
  await o.p.clock.runFor(500); o.state.mode = 'hang';
  for (const k of ['visits', 'money', 'gift', 'feedback', 'chat', 'lib', 'notice']) {
    await navTo(o, k); await o.p.waitForSelector('#optab .op-wait');
    ok(true, '登入後・' + k + '：讀取中有畫面');
    await o.p.clock.fastForward(16000); await o.p.waitForSelector('#optab .op-state[data-state="timeout"]', { timeout: 5000 }).catch(() => {});
    t = await text(o.p); has(t, '讀取太久，先停下來了', '登入後・' + k + '：逾時會停'); ok(!(await o.p.locator('#optab .op-spin').count()), '登入後・' + k + '：逾時後不再轉');
  }
  await navTo(o, 'visits'); await o.p.clock.fastForward(16000); await o.p.waitForSelector('#optab .op-state');
  await layout(o, '逾時（訪客）'); await shot(o, '09-讀取太久-訪客');
  await o.p.click('[data-o="refresh"]'); await o.p.clock.fastForward(16000); await navTo(o, 'home'); await o.p.waitForSelector('.op-health li.bad');
  t = await text(o.p); has(t, '項資料讀不到', '總覽：讀不到的會在重點區講'); has(t, '讀取太久，先停下來了', '總覽的系統狀態：寫出是逾時');
  ok(await o.p.locator('.op-stat b.na').count() > 0, '總覽：讀不到的數字寫「讀不到」，不是填 0');
  await shot(o, '10-讀取太久-總覽'); ok(!o.errs.length, '逾時（登入後）：沒有程式錯誤', o.errs); await o.ctx.close();

  console.log('\n— 後端出錯 —');
  o = await open({ w, mode: '500', logged: true }); await settle(o.p); t = await text(o.p);
  has(t, '後端出錯了', '後端出錯：總覽'); ok(!t.includes('這句沒有扣點'), '不會出現聊天用的錯誤訊息');
  has(t, 'Supabase → Edge Functions → llm → Logs', '後端出錯：說去哪裡看'); ok(await o.p.locator('.op-stat b.na').count() >= 6, '後端出錯：數字都寫「讀不到」');
  await layout(o, '後端出錯（總覽）'); await shot(o, '11-後端出錯-總覽');
  for (const k of NAV.slice(1, 9)) { await tab(o, k); t = await text(o.p); has(t, '後端出錯了', '後端出錯・' + k); }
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
  has(t, '現在沒有任何收款方式', '沒資料：沒有收款方式會列成要處理的事'); has(t, '有 1 項異常', '模型沒設定好：系統狀態標籤寫有異常'); has(t, '模型的設定還沒填好', '模型沒設定好：服務狀態說清楚');
  await layout(o, '沒資料（總覽）'); await shot(o, '20-沒資料-總覽');
  await tab(o, 'visits'); t = await text(o.p); has(t, '沒有任何訪客紀錄', '沒資料・訪客'); has(t, '這不是讀取失敗', '沒資料跟讀取失敗分得出來'); ok(!(await o.p.locator('.vs-chart').count()), '沒資料不畫空的圖'); await shot(o, '21-沒資料-訪客');
  await tab(o, 'money'); has(await text(o.p), '沒有等你核對的付款', '沒資料・付款'); await shot(o, '22-沒資料-收款與訂單');
  await o.p.click('[data-o="msub"][data-k="orders"]'); await settle(o.p); has(await text(o.p), '還沒有任何訂單', '沒資料・訂單');
  await o.p.click('[data-o="msub"][data-k="tip"]'); await settle(o.p); has(await text(o.p), '還沒有上傳', '沒資料・收款碼'); await shot(o, '23-沒資料-收款碼');
  await tab(o, 'people'); has(await text(o.p), '目前沒有付費會員', '沒資料・會員'); await shot(o, '24-沒資料-帳號與會員');
  await tab(o, 'feedback'); has(await text(o.p), '沒有新的回報', '沒資料・回報'); await shot(o, '25-沒資料-使用者回報');
  await tab(o, 'lib'); has(await text(o.p), '沒有等你審核的角色', '沒資料・角色審核'); await shot(o, '26-沒資料-角色審核');
  await tab(o, 'notice'); has(await text(o.p), '還沒有發過公告', '沒資料・公告'); await shot(o, '27-沒資料-公告');
  await tab(o, 'chat'); t = await text(o.p); has(t, '還沒有任何對話', '沒資料・聊天監控'); has(t, '先填你的名字', '後端還沒有存取紀錄開關：照舊要填名字'); await layout(o, '沒資料（聊天監控）'); await shot(o, '28-沒資料-聊天監控');
  await o.p.click('[data-o="mon-f"][data-k="log"]'); await settle(o.p); has(await text(o.p), '還沒有人查看過對話', '沒資料・存取紀錄');
  await tab(o, 'audit'); t = await text(o.p); has(t, '後端還沒有這個開關', '沒有開關的後端：操作日誌照實說'); ok(!(await o.p.locator('[data-o="pg-audit"]').count()), '沒有開關的後端：不顯示開關');
  await tab(o, 'gift'); has(await text(o.p), '還沒有送過禮物', '沒資料・贈送'); await layout(o, '沒資料（贈送）'); await shot(o, '29-沒資料-贈送');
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
  ok(await curName(o) === '數據總覽', '現在在哪一頁有標出來');
  if (w < 1024) { ok(!(await o.p.locator('#opnav').isVisible()), '窄螢幕：左邊欄先收起來（抽屜）'); await o.p.click('#opmenu'); await sleep(400); ok(await o.p.locator('#opnav').isVisible() && await o.p.getAttribute('#opmenu', 'aria-expanded') === 'true', '按「選單」打開抽屜'); ok(await o.p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-t') === 'home'), '打開抽屜時焦點在現在這一頁'); }
  ok((await o.p.locator('#opnav .op-gh').count()) === 13 && await o.p.evaluate(() => [...document.querySelectorAll('#opnav .op-gh')].every((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth; })), '13 個中心都在左邊欄，不用左右滑');
  ok((await o.p.locator('#opnav [data-o="tab"]').count()) === ALL.length, '每一頁都在左邊欄', await o.p.locator('#opnav [data-o="tab"]').count());
  ok(await o.p.locator('#opnav [data-t="money"] i').textContent() === '2' && await o.p.locator('#opnav [data-t="feedback"] i').textContent() === '3' && await o.p.locator('#opnav [data-t="lib"] i').textContent() === '3', '頁面上有待處理的數量');
  ok(await o.p.locator('#opnav .op-gh[data-g="fin"] i').textContent() === '2' && await o.p.locator('#opnav .op-gh[data-g="fin"] i').isVisible(), '收起來的中心也看得到待處理的數量');
  ok(await o.p.locator('#opnav [data-t="ban"] small').textContent() === '規劃中' && !(await o.p.locator('#opnav [data-t="ulist"] small').count()), '還沒接上後端的頁面在左邊欄標「規劃中」，接上了的（使用者列表）不標');
  await layout(o, '有資料（左邊欄）');
  if (w < 1024) { await shot(o, '29b-抽屜'); await o.p.keyboard.press('Escape'); ok(!(await o.p.locator('#opnav').isVisible()) && await o.p.evaluate(() => document.activeElement && document.activeElement.id === 'opmenu'), '按 Esc 關掉抽屜，焦點回到「選單」'); }
  // v2 數據總覽
  t = await text(o.p);
  has(t, '官方營運控制中心', '數據總覽：標題'); has(t, 'WARMTH ADMIN · 餘溫', '數據總覽：英文標題');
  has(t, '累計註冊使用者', '重點數字：註冊'); has(t, '目前在線', '重點數字：在線'); has(t, '今日營收', '重點數字：營收'); has(t, '今日 AI 成本', '重點數字：AI 成本');
  ok(await o.p.locator('.op-kpi').nth(0).innerText().then((s) => s.includes('214')) && await o.p.locator('.op-kpi').nth(2).innerText().then((s) => s.includes('¥68')), '重點數字是真的資料');
  ok(await o.p.locator('.op-kpi.off b.na').innerText() === '還沒接上', '沒有資料的 AI 成本寫「還沒接上」，不填數字');
  has(t, '近 7 天營收 vs AI 成本', '圖：標題'); has(t, 'AI 成本：還沒接上後端', '圖：成本沒有資料照實說');
  ok((await o.p.locator('.op-chart svg rect').count()) === 7, '圖：7 天各一根', await o.p.locator('.op-chart svg rect').count());
  ok(await o.p.locator('.op-chart svg').innerHTML().then((h) => h.includes('¥20') && h.includes('今天')), '圖：昨天的營收跟已開通的訂單一樣、標出今天');
  has(t, '服務運行狀態', '服務運行狀態');
  for (const n of ['AI 模型服務', 'ElevenLabs 語音', 'ANGEL.NET', '虹幣交易', '長期記憶資料庫', '背景任務排程']) has(t, n, '服務運行狀態有「' + n + '」');
  ok(await o.p.locator('.op-svc li.ok').count() === 2 && await o.p.locator('.op-svc li.skip').count() === 4, '查得到的兩項正常，其他寫「未檢查」', await o.p.locator('.op-svc li').evaluateAll((l) => l.map((x) => x.className)));
  ok(o.reqs.some((r) => r.path === '' && r.method === 'GET'), '真的去問了模型服務');
  has(t, '已檢查的 2 項都正常', '系統狀態標籤照實寫檢查了幾項');
  await layout(o, '有資料（總覽）'); await shot(o, '30-有資料-總覽');
  // 點過去
  await o.p.click('.op-todo button:has-text("個角色被檢舉")'); await settle(o.p);
  ok(await curName(o) === '角色審核' && await o.p.locator('#libtabs [aria-pressed="true"]').innerText().then((s) => s.includes('被檢舉')), '點「被檢舉」會到角色審核的被檢舉');
  await tab(o, 'home'); await o.p.click('.op-todo button:has-text("筆付款等你核對")'); await settle(o.p); t = await text(o.p);
  ok(await curName(o) === '訂單', '點「付款等你核對」會到財務中心的訂單'); has(t, '確認收款，開通', '到了就能核對');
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
  const pgb = JSON.parse(o.reqs.filter((r) => r.method === 'POST' && r.path === '/admin/grant').at(-1).body); ok(typeof pgb.ref === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(pgb.ref), '送禮：帶操作編號（同一次操作重送，後端只會送一次）', pgb);
  await tab(o, 'feedback'); t = await text(o.p); has(t, '聊天送出後一直轉圈', '回報'); has(t, '新的（還沒看）', '回報的分類是白話'); await layout(o, '有資料（使用者回報）'); await shot(o, '39-有資料-使用者回報');
  await tab(o, 'lib'); await o.p.click('#libtabs [data-k="pending"]'); await settle(o.p); t = await text(o.p); has(t, '沈硯', '角色審核'); has(t, '像未成年', '角色審核的標記'); await layout(o, '有資料（角色審核）'); await shot(o, '40-有資料-角色審核');
  // 聊天監控
  await tab(o, 'chat'); t = await text(o.p);
  has(t, '先填你的名字', '聊天監控：先要填名字（寫進存取紀錄）'); has(t, 'U-1A2B3C4D', '列表用使用者代號'); has(t, '42 則訊息', '列表有訊息數'); has(t, '安全提醒 1 則', '列表標出安全提醒'); has(t, '被檢舉', '列表標出被檢舉');
  ok(!/@/.test(t), '聊天監控不顯示信箱'); ok(!t.includes('不想活了'), '列表不顯示訊息內容（要點進去才看得到）');
  await layout(o, '有資料（聊天監控・列表）'); await shot(o, '44-聊天監控-列表');
  await o.p.click('[data-o="mon-open"][data-id="7"]'); await o.p.waitForFunction(() => document.getElementById('optoast').classList.contains('on'));
  has(await o.p.locator('#optoast').innerText(), '先在上面填你的名字', '沒填名字不能打開對話');
  ok(!o.calls.includes('GET /admin/chat'), '沒填名字不會去後端讀對話');
  await o.p.fill('#mname', '小美'); await o.p.click('[data-o="mon-name"]'); has(await text(o.p), '查看的人：小美', '名字記住了');
  await o.p.click('[data-o="mon-open"][data-id="7"]'); await settle(o.p); t = await text(o.p);
  has(t, '有時候真的不想活了', '打開後看得到對話內容'); has(t, '提到自傷或輕生', '觸發安全規則的訊息有標出來'); has(t, '這次查看已經記在存取紀錄', '畫面說這次查看有紀錄');
  const vr = o.reqs.filter((r) => r.path === '/admin/chat').at(-1);
  ok(vr && decodeURIComponent(vr.headers['x-admin-name'] || '') === '小美', '打開對話時把名字送給後端（寫進存取紀錄）', vr && vr.headers['x-admin-name']);
  ok(vr && vr.headers['x-admin-token'] === FAKE_KEY, '讀對話一定帶管理金鑰（後端驗證）');
  await layout(o, '有資料（聊天監控・對話）'); await shot(o, '45-聊天監控-對話內容');
  await o.p.click('[data-o="mon-back"]'); await settle(o.p);
  await o.p.click('[data-o="mon-f"][data-k="flagged"]'); await settle(o.p); t = await text(o.p); ok(t.includes('沈硯') && !t.includes('阿澈'), '篩出有安全提醒的對話');
  await o.p.click('[data-o="mon-f"][data-k="reported"]'); await settle(o.p); t = await text(o.p); ok(t.includes('阿澈') && !t.includes('U-1A2B3C4D'), '篩出被檢舉的對話');
  await o.p.click('[data-o="mon-f"][data-k="all"]'); await settle(o.p);
  await o.p.fill('#mq', '不想活'); await o.p.press('#mq', 'Enter'); await settle(o.p); t = await text(o.p);
  ok(o.reqs.some((r) => r.path === '/admin/chats' && /q=%E4%B8%8D%E6%83%B3%E6%B4%BB/.test(r.search)), '用關鍵字搜尋'); has(t, '符合 1 則', '搜尋結果標出符合幾則');
  await shot(o, '46-聊天監控-搜尋');
  await o.p.click('[data-o="mon-f"][data-k="log"]'); await settle(o.p); t = await text(o.p);
  has(t, '小美', '存取紀錄：誰'); has(t, '打開 U-1A2B3C4D 和 沈硯 的對話', '存取紀錄：看了哪一段'); has(t, '自動更新了 3 次', '存取紀錄：自動更新記次數'); has(t, '搜尋對話內容「不想活」', '存取紀錄：搜尋也有記');
  await layout(o, '有資料（存取紀錄）'); await shot(o, '47-聊天監控-存取紀錄');
  // 贈送
  await tab(o, 'gift'); t = await text(o.p);
  has(t, '不能換成現金', '贈送：講清楚不能換現金'); has(t, '發放 214 人', '贈送：發放人數'); has(t, '領取 37 人', '贈送：領取人數'); has(t, '已過期', '過期的禮物標出來'); has(t, '補償前天的當機', '禮物的一句話');
  await layout(o, '有資料（贈送）'); await shot(o, '48-贈送');
  o.p.on('dialog', (d) => d.accept());
  await o.p.fill('#ogcode', 'abc'); await o.p.click('[data-o="gift-send"]'); await o.p.waitForFunction(() => document.getElementById('optoast').classList.contains('on'));
  has(await o.p.locator('#optoast').innerText(), '使用者代號要是 U- 加 8 碼', '代號格式不對會講');
  await o.p.fill('#ogcode', 'u-00000000'); await o.p.click('[data-o="gift-send"]'); await o.p.waitForFunction(() => /找不到這個使用者代號/.test(document.getElementById('optoast').innerText));
  ok(true, '找不到這個代號：照實說');
  await o.p.click('[data-o="gift-k"][data-k="member"]'); await o.p.selectOption('#ogtier', 'plus'); await o.p.fill('#ogdays', '30');
  await o.p.click('[data-o="gift-t"][data-k="filter"]'); await o.p.selectOption('#ogftier', 'paid'); await o.p.fill('#ogfact', '14'); await o.p.fill('#ogmsg', '感謝支持');
  has(await o.p.locator('#ogsum').innerText(), '微光會員 30 天 → 符合條件的使用者（付費會員、最近 14 天登入過）', '送出前有摘要');
  await shot(o, '49-贈送-填好');
  await o.p.click('[data-o="gift-send"]'); await o.p.waitForFunction(() => /送出了/.test(document.getElementById('optoast').innerText));
  const gb = JSON.parse(o.reqs.filter((r) => r.method === 'POST' && r.path === '/admin/gifts').at(-1).body);
  ok(gb.target === 'filter' && gb.tier === 'plus' && gb.days === 30 && gb.filter.tier === 'paid' && gb.filter.active_days === 14 && gb.message === '感謝支持' && gb.valid_days === 7, '送出的內容正確', gb);
  await o.p.waitForSelector('[data-o="gift-revoke"]');
  await o.p.click('[data-o="gift-revoke"]'); await o.p.waitForFunction(() => /收回了/.test(document.getElementById('optoast').innerText)); ok(o.calls.includes('POST /admin/gifts/revoke'), '可以收回還有效的禮物');
  // ===== 使用者列表與詳情（已經接上後端）=====
  await tab(o, 'ulist'); await o.p.waitForSelector('#pgul table'); t = await text(o.p);
  ok(!t.includes('這裡還沒接上後端'), '使用者列表：接上後端了，不是規劃中');
  has(t, '星野', '使用者列表：列出帳號'); has(t, 'ho****@example.com', '使用者列表：信箱只顯示一部分'); has(t, '暮光', '使用者列表：顯示等級（暮光）'); has(t, '12 / 350', '使用者列表：今天對話／每天上限'); has(t, '6,500', '使用者列表：虹幣');
  const ulChips = await o.p.locator('[data-o="pg-ul-tier"]').allInnerTexts();
  ok(ulChips.length === 7 && ulChips[0] === '全部' && ulChips[3] === '暮光', '使用者列表：等級篩選是「全部」＋6 級付費會員（含暮光）', ulChips);
  await layout(o, '有資料（使用者列表）'); await shot(o, '50-使用者列表');
  await o.p.click('[data-o="pg-ul-tier"][data-k="twilight"]'); await o.p.waitForFunction(() => document.querySelector('#pgul table') && !/初見/.test(document.getElementById('pgul').innerText));
  ok(o.reqs.some((r) => r.path === '/admin/users' && /tier=twilight/.test(r.search)), '使用者列表：選「暮光」＝只列暮光會員');
  await o.p.click('[data-o="pg-ul-open"][data-k="' + ULA.id + '"]'); await o.p.waitForSelector('[data-o="pg-ul-gift"]'); t = await text(o.p);
  ok(o.reqs.some((r) => r.path === '/admin/user' && r.search.includes(ULA.id)), '使用者詳情：去後端讀這個人');
  has(t, '暮光，到 ', '詳情：現在的等級與到期日'); has(t, '210 / 10,500 次', '詳情：本月基礎聊天'); has(t, '官方贈送：補償', '詳情：虹幣進出'); has(t, 'WM-7Q2K', '詳情：訂單'); has(t, 'script-whiterabbit', '詳情：擁有的素材');
  await layout(o, '有資料（使用者詳情）'); await shot(o, '50b-使用者詳情');
  // 送虹幣：第一次失敗、再按一次＝同一個操作編號（後端只會送一次）；改了數量才換新的；送成功之後下一次也是新的
  const ulGrants = () => o.reqs.filter((r) => r.method === 'POST' && r.path === '/admin/grant').map((r) => JSON.parse(r.body)).filter((b) => b.user === ULA.id);
  const ulWait = async (n) => { for (let i = 0; i < 60 && ulGrants().length < n; i++) await sleep(100); };
  await o.p.fill('#ulgc', '300'); await o.p.fill('#ulgn', '測試補償');
  await o.p.click('[data-o="pg-ul-gift"]'); await o.p.waitForFunction(() => /找不到這個帳號/.test(document.getElementById('optoast').innerText));
  ok(await o.p.locator('[data-o="pg-ul-gift"]').isEnabled(), '送失敗：原因照實顯示，按鈕可以再按');
  await o.p.click('[data-o="pg-ul-gift"]'); await ulWait(2);
  let ulg = ulGrants();
  ok(ulg.length === 2 && ulg[0].coins === 300 && ulg[0].note === '測試補償' && /^[A-Za-z0-9_-]{8,64}$/.test(ulg[0].ref || '') && ulg[0].ref === ulg[1].ref, '重送同一次操作：操作編號一樣', ulg);
  o.state.grant = { ok: true }; await o.p.fill('#ulgc', '400');
  await o.p.click('[data-o="pg-ul-gift"]'); await o.p.waitForFunction(() => /送出了/.test(document.getElementById('optoast').innerText));
  ulg = ulGrants(); ok(ulg.length === 3 && ulg[2].coins === 400 && ulg[2].ref !== ulg[1].ref, '改了數量：換新的操作編號', ulg);
  await o.p.waitForSelector('[data-o="pg-ul-gift"]:not([disabled])'); o.state.grant = { ok: true, dup: true };
  await o.p.click('[data-o="pg-ul-gift"]'); await o.p.waitForFunction(() => /沒有重複送/.test(document.getElementById('optoast').innerText));
  ulg = ulGrants(); ok(ulg.length === 4 && ulg[3].ref !== ulg[2].ref, '送成功之後，下一次是新的操作；後端說已經送過就照實講', ulg);
  o.state.grant = null;
  await o.p.click('[data-o="pg-ul-gk"][data-k="member"]'); ok((await o.p.locator('#ulgt option').allInnerTexts()).includes('暮光'), '送會員：可以選暮光');
  await o.p.click('[data-o="pg-ul-back"]'); await o.p.waitForSelector('#pgul table'); ok(await o.p.locator('#pgulf').isVisible(), '回列表：搜尋欄回來了');
  // 兌換碼
  await tab(o, 'codes'); t = await text(o.p);
  has(t, '不能換成現金', '兌換碼：講清楚紅利不能換現金'); has(t, '12 月內測感謝', '兌換碼：列出批次'); has(t, '已用 7 次', '兌換碼：已用次數'); has(t, '已過期', '兌換碼：過期的批次標出來'); has(t, 'WARMTH2027', '兌換碼：自訂碼直接顯示');
  await layout(o, '有資料（兌換碼）'); await shot(o, '48b-兌換碼');
  await o.p.click('[data-o="code-send"]'); await o.p.waitForFunction(() => /取個名字/.test(document.getElementById('optoast').innerText)); ok(true, '兌換碼：沒填批次名稱會講');
  await o.p.fill('#ocbatch', '測試批'); await o.p.fill('#occoins', '500'); await o.p.fill('#occount', '10'); await o.p.fill('#ocvalid', '14');
  has(await o.p.locator('#ocsum').innerText(), '10 個隨機碼，每個能用 1 次；每次送 500 贈送虹幣（最多送出 5,000 枚）；14 天後過期', '兌換碼：產生前有摘要');
  await o.p.click('[data-o="code-send"]'); await o.p.waitForFunction(() => /產生了 10 個/.test(document.getElementById('optoast').innerText));
  const cb = JSON.parse(o.reqs.filter((r) => r.method === 'POST' && r.path === '/admin/codes').at(-1).body);
  ok(cb.batch === '測試批' && cb.coins === 500 && cb.count === 10 && cb.max_uses === 1 && cb.valid_days === 14 && !cb.custom, '兌換碼：送出的內容正確', cb);
  await o.p.waitForSelector('#ocmade textarea'); ok(/HUZHK-UW2H9/.test(await o.p.inputValue('#ocmade textarea')), '兌換碼：產生完直接列出碼（顯示成 XXXXX-XXXXX）');
  await o.p.click('[data-o="code-m"][data-k="custom"]'); await o.p.fill('#ocbatch', '活動'); await o.p.fill('#occustom', 'warmth-2027');
  await o.p.click('[data-o="code-send"]'); await o.p.waitForFunction(() => /這個碼已經有了/.test(document.getElementById('optoast').innerText)); ok(true, '兌換碼：自訂碼重複會照實說');
  const cb2 = JSON.parse(o.reqs.filter((r) => r.method === 'POST' && r.path === '/admin/codes').at(-1).body); ok(cb2.custom === 'WARMTH2027', '兌換碼：自訂碼去掉「-」並轉大寫', cb2);
  await o.p.click('[data-o="code-open"]'); await o.p.waitForSelector('.oc-uses'); has(await text(o.p), 'U-1A2B3C4D', '兌換碼：看得到使用紀錄（只有使用者代號）');
  await shot(o, '48c-兌換碼-打開');
  await o.p.click('[data-o="code-revoke"]'); await o.p.waitForFunction(() => /作廢了 20 個碼/.test(document.getElementById('optoast').innerText)); ok(o.calls.includes('POST /admin/codes/revoke'), '兌換碼：可以整批作廢');
  // ===== v2 新頁面（真的資料）=====
  await tab(o, 'coins'); await o.p.fill('#pgamt', '100'); await o.p.click('[data-o="pg-pct"][data-k="10"]');
  t = await o.p.locator('#pgcoin').innerText(); ok(t.includes('50,000') && t.includes('5,000') && t.includes('55,000'), '虹幣試算：¥100 基本 50,000＋加贈 10% 5,000＝55,000', t);
  await o.p.click('[data-o="pg-pct"][data-k="100"]'); ok((await o.p.locator('#pgcoin .tot').innerText()).includes('100,000'), '虹幣試算：加贈 100%');
  t = await text(o.p); has(t, '¥1＝500 虹幣', '虹幣：基準'); has(t, '182,400 枚', '虹幣：使用者手上的虹幣是真的資料'); has(t, '首充雙倍', '虹幣：後端的檔位');
  await layout(o, '有資料（虹幣）'); await shot(o, '60-虹幣');
  await tab(o, 'plans'); t = await text(o.p);
  has(t, 'PREMIUM 星語', '會員方案：後端的等級'); has(t, '¥98', '會員方案：後端的月費'); has(t, '500 次', '會員方案：後端的每天次數'); ok(!/營運規劃|150 次／天 · ¥68/.test(t), '會員方案：只列正式價格');
  ok((await o.p.locator('#pgplans tbody tr').nth(4).innerText()).includes('1 位'), '會員方案：有效會員人數是真的資料（第 5 列是星語）');
  await o.p.fill('[data-pd="lite:chat"]', '50'); await o.p.click('[data-o="pg-draftcopy"]'); ok(await o.p.evaluate(() => JSON.parse(localStorage.getItem('warmth.ops.plandraft')).lite.chat === 50), '會員方案：草稿只存在這台裝置');
  await layout(o, '有資料（會員方案）'); await shot(o, '61-會員方案');
  await tab(o, 'perm'); t = await text(o.p); has(t, '基礎聊天（次／天）', '會員權限：額度表'); has(t, '2,000', '會員權限：無垠每天 2,000 次'); await layout(o, '有資料（會員權限）');
  await tab(o, 'officials'); await o.p.waitForSelector('.op-char');
  ok(await o.p.locator('.op-char').count() === OFFICIALS, '官方角色：' + OFFICIALS + ' 位（跟 App 產生的清單一樣）', await o.p.locator('.op-char').count());
  const labels = await o.p.locator('.op-char .op-meta').allTextContents();
  ok(OFFICIAL_LIST.every((c,i) => !c.ageNote || labels[i].includes(c.ageNote)), '官方角色逐一核對年齡說明');
  has(labels[OFFICIAL_LIST.findIndex(c => c.id === 'official_aot_hange')], '850 年時任調查兵團分隊長', '不填性別也顯示時期');
  has(labels[OFFICIAL_LIST.findIndex(c => c.id === 'official_spy_yor')], '27 歲', '單一年齡保留單位');
  has(labels[OFFICIAL_LIST.findIndex(c => c.id === 'official_daki')], '人類時期 13 歲', '人類時期的歲數須保留時期');
  has(labels[OFFICIAL_LIST.findIndex(c => c.id === 'official_snake')], '依漫畫日期推算', '推算歲數須保留依據');
  t = await text(o.p); has(t, '沈硯', '官方角色：名字'); has(t, '嘴上說隨你', '官方角色：一句話'); has(t, 'ElevenLabs · NDSwuySs7EP2fmK0xU9A', '官方角色：聲音'); has(t, '改官方角色要改程式', '官方角色：唯讀的說明');
  await o.p.click('[data-o="pg-ocat"][data-k="ancient"]'); ok(await o.p.locator('.op-char').count() === ANCIENT, '官方角色：篩出古風 ' + ANCIENT + ' 位（跟清單一樣）', await o.p.locator('.op-char').count());
  ok(await o.p.waitForFunction(() => { const i = document.querySelector('.op-char img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).then(() => true, () => false), '官方角色：頭像載得出來');
  await layout(o, '有資料（官方角色）'); await shot(o, '62-官方角色');
  await tab(o, 'voices'); await o.p.waitForSelector('[data-o="pg-vf"]');
  await o.p.click('[data-o="pg-vf"][data-k="ko-KR"]'); let langs = await o.p.locator('#pgvo tbody tr td:nth-child(2)').allInnerTexts();
  ok(langs.length > 0 && langs.every((x) => x === '韓語'), '聲音庫：篩出韓語', langs.slice(0, 3));
  await o.p.click('[data-o="pg-vf"][data-k="zh-HK"]'); langs = await o.p.locator('#pgvo tbody tr td:nth-child(2)').allInnerTexts(); ok(langs.length > 0 && langs.every((x) => x === '粵語'), '聲音庫：篩出粵語');
  await layout(o, '有資料（聲音庫）'); await shot(o, '63-聲音庫');
  await tab(o, 'models'); t = await text(o.p); await o.p.waitForSelector('#pgmod .op-checks'); t = await text(o.p); has(t, '正常', '模型管理：讀後端的狀態'); has(t, '金鑰有設定（不顯示）', '模型管理：金鑰只說有沒有設定'); has(t, 'warmth-basic', '模型管理：現在用的模型'); has(t, '請求太多（429）', '模型管理：失敗紀錄'); has(t, '沒有設定，商城不提供進階聊天', '模型管理：進階模型'); ok(!/sk-/i.test(t), '模型管理：不顯示金鑰');
  await layout(o, '有資料（模型管理）'); await shot(o, '64-模型管理');
  await tab(o, 'channels'); t = await text(o.p); has(t, '支付寶收款碼', 'API 渠道：收款管道'); has(t, '未檢查', 'API 渠道：語音寫未檢查');
  await tab(o, 'billing'); has(await text(o.p), '回覆長度 → 扣幾次額度', 'Token 計費：扣點規則');
  await tab(o, 'report'); t = await text(o.p); has(t, '下載這張表', '營運報表'); ok(await o.p.locator('#pgrep tbody tr').count() === 30, '營運報表：30 天各一列'); await layout(o, '有資料（營運報表）'); await shot(o, '65-營運報表');
  await tab(o, 'ugc'); t = await text(o.p); has(t, '已上架', '自創角色'); ok((await o.p.locator('.op-stat').first().innerText()).includes('31'), '自創角色：角色庫的數量是真的資料');
  await tab(o, 'reports'); t = await text(o.p); has(t, '角色庫被檢舉的角色', '舉報：角色'); has(t, '被檢舉的對話', '舉報：對話');
  await tab(o, 'welcome'); has(await text(o.p), '18,000 枚', '新手禮：後端的設定');
  await tab(o, 'themes'); has(await text(o.p), '晨霧桌面', '主題：商城清單');
  await tab(o, 'versions'); await o.p.waitForSelector('#pgver table'); t = await text(o.p); has(t, 'relay', '版本管理：每一支服務'); has(t, '有回應', '版本管理：真的去問了'); has(t, '第 6', '版本管理：後端版本');
  await layout(o, '有資料（版本管理）'); await shot(o, '66-版本管理');
  await tab(o, 'webhook'); has(await text(o.p), '/stripe-webhook', 'Webhook：付款通知網址');
  // 規劃中的頁面：照實寫還沒接上，不放數字
  for (const k of PLANNED) {
    await tab(o, k); t = await text(o.p);
    ok(t.includes('這裡還沒接上後端') && t.includes('需要：') && await o.p.locator('#optab .op-plan').count() > 0, '規劃中・' + k + '：寫清楚還沒接上、需要什麼');
  }
  await shot(o, '67-規劃中-資料備份');
  // 每一頁都開得起來、版面正常
  for (const k of ALL) { await tab(o, k); await layout(o, '每一頁・' + k); }
  await tab(o, 'memory'); await shot(o, '68-規劃中-記憶系統');
  ok(!o.errs.length, '新頁面：沒有程式錯誤', o.errs);
  // ===== 聊天查看存取紀錄：開關 =====
  await tab(o, 'audit'); await o.p.waitForSelector('[data-o="pg-audit"]'); t = await text(o.p);
  has(t, '聊天查看存取紀錄', '操作日誌：開關'); has(t, '正式上線或送商店審核前要打開', '操作日誌：提醒'); has(t, '打開 U-1A2B3C4D 和 沈硯 的對話', '操作日誌：存取紀錄的清單');
  ok(await o.p.getAttribute('[data-o="pg-audit"]', 'aria-checked') === 'true', '操作日誌：現在開著');
  await layout(o, '有資料（操作日誌）'); await shot(o, '69-操作日誌-開著');
  // 存取紀錄開著＋App 的告知開著（2026-12-09 起）：隱私合規頁全部打勾、不用警告框
  await tab(o, 'privacy'); t = await text(o.p); has(t, '✓ 上線前的隱私設定都打開了', '隱私合規：存取紀錄和告知都開著就打勾'); has(t, '✓ 存取紀錄開著', '隱私合規：存取紀錄開著');
  ok(!(await o.p.locator('#optab .op-warnbox').count()), '隱私合規：都開了就不用警告框');
  await tab(o, 'audit'); await o.p.waitForSelector('[data-o="pg-audit"]');
  await o.p.click('[data-o="pg-audit"]'); await o.p.waitForFunction(() => document.querySelector('[data-o="pg-audit"]') && document.querySelector('[data-o="pg-audit"]').getAttribute('aria-checked') === 'false', null, { timeout: 5000 }).catch(() => {});
  const ab = o.reqs.filter((r) => r.method === 'POST' && r.path === '/admin/chat/audit').at(-1); ok(ab && JSON.parse(ab.body).on === false, '關掉：送 POST /admin/chat/audit { on: false }', { body: ab && ab.body, last: o.reqs.slice(-4).map((r) => r.method + ' ' + r.path), errs: o.errs });
  has(await text(o.p), '關著（內測）', '操作日誌：現在關著'); await shot(o, '70-操作日誌-關著');
  await tab(o, 'privacy'); t = await text(o.p); has(t, '內測：關閉存取紀錄', '隱私合規：照實寫現在的模式'); has(t, '正式上線或送商店審核前', '隱私合規：提醒'); has(t, '說明現在打開', '隱私合規：App 的告知開關（2026-12-09 起打開）'); has(t, '✓ App 裡的告知開著', '隱私合規：告知打開了就打勾'); ok(!t.includes('✓ 存取紀錄開著') && t.includes('打開存取紀錄'), '隱私合規：存取紀錄關著時照實寫要打開'); ok(!t.includes('上線前的隱私設定都打開了'), '隱私合規：還有沒開的就留著警告框'); await layout(o, '有資料（隱私合規）'); await shot(o, '71-隱私合規');
  await o.p.evaluate(() => sessionStorage.removeItem('warmth.ops.name'));
  await tab(o, 'chat'); t = await text(o.p); has(t, '內測中：查看不留紀錄', '聊天監控：關著時寫內測中'); ok(!t.includes('先填你的名字'), '聊天監控：關著時不用填名字');
  await o.p.click('[data-o="mon-f"][data-k="all"]'); await settle(o.p); await o.p.click('[data-o="mon-open"][data-id="7"]'); await settle(o.p); t = await text(o.p);
  has(t, '有時候真的不想活了', '關著：不填名字也能打開對話'); has(t, '這次查看沒有留紀錄', '關著：畫面照實說沒有留紀錄');
  const nr = o.reqs.filter((r) => r.path === '/admin/chat').at(-1); ok(nr && !nr.headers['x-admin-name'], '關著：不送名字');
  await layout(o, '存取紀錄關著（聊天監控）'); await shot(o, '72-聊天監控-不留紀錄');
  await o.p.click('[data-o="mon-back"]'); await settle(o.p);
  ok(!o.errs.length, '存取紀錄開關：沒有程式錯誤', o.errs);
  // 網址直接打開某一頁
  await o.p.goto(BASE + '/ops/#voices'); await o.p.waitForSelector('#opnav', { state: 'attached' }); await settle(o.p); ok(await curName(o) === '聲音庫', '網址 #voices 直接打開聲音庫');
  await o.p.evaluate(() => { location.hash = '#gift'; }); await settle(o.p); ok(await curName(o) === '贈送', '換網址的 #頁面也會切過去');
  await tab(o, 'notice'); t = await text(o.p); has(t, '12/10 凌晨維護', '公告'); has(t, '使用者看得到', '公告寫了現在看不看得到'); await layout(o, '有資料（公告）'); await shot(o, '41-有資料-公告');
  await tab(o, 'tools'); t = await text(o.p); has(t, '會員方案划不划算', '試算工具'); has(t, '最高等級「無垠」如果每天都用到上限，想留 60% 的賺頭，每次對話的成本要低於 ¥0.00199', '試算：最高等級用無垠算（¥298、每天 2,000 次）'); has(t, '不是站上真實的數字', '試算標明不是真實數字'); await layout(o, '有資料（試算・會員）'); await shot(o, '42-有資料-試算-會員方案');
  await o.p.click('[data-o="tsub"][data-k="creator"]'); t = await text(o.p); has(t, '一個月大概剩多少', '分潤試算'); has(t, '全部是假設的數字', '分潤試算標明是假設'); await layout(o, '有資料（試算・分潤）'); await shot(o, '43-有資料-試算-創作者分潤');
  // 重新整理後留在同一區；網址帶著頁面
  await o.p.reload(); await o.p.waitForSelector('#opnav', { state: 'attached' }); await settle(o.p); ok(await curName(o) === '成本分析', '重新載入後留在原本那一頁');
  ok(new URL(o.p.url()).hash === '#tools', '網址帶著現在這一頁（#tools）', o.p.url());
  // 鍵盤：Tab 走得到分區，Enter 切換，焦點不會不見
  if (w < 1024) await o.p.click('#opmenu');
  await o.p.locator('#opnav [data-t="home"]').focus(); await o.p.keyboard.press('Tab'); await o.p.keyboard.press('Enter'); await settle(o.p);
  if (w < 1024) ok(await curName(o) === '訪客分析' && await o.p.evaluate(() => document.activeElement && document.activeElement.classList.contains('op-h1')) && !(await o.p.locator('#opnav').isVisible()), '鍵盤 Tab＋Enter 可以切頁；抽屜關起來，焦點到新頁面的標題');
  else {
    ok(await curName(o) === '訪客分析' && await o.p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-t') === 'visits'), '鍵盤 Tab＋Enter 可以切頁，焦點留在按鈕上');
    ok(await o.p.evaluate(() => { const b = document.querySelector('#opnav [data-t="visits"]'); return getComputedStyle(b).outlineStyle !== 'none'; }), '鍵盤焦點看得到外框');
  }
  // 中心可以收起來、再打開
  if (w < 1024) await o.p.click('#opmenu');
  await o.p.click('#opnav .op-gh[data-g="ops"]'); ok(!(await o.p.locator('#opnav [data-t="home"]').isVisible()) && await o.p.getAttribute('#opnav .op-gh[data-g="ops"]', 'aria-expanded') === 'false', '中心可以收起來');
  await o.p.click('#opnav .op-gh[data-g="ops"]'); ok(await o.p.locator('#opnav [data-t="home"]').isVisible(), '再按一下打開');
  if (w < 1024) await o.p.click('.op-scrim', { position: { x: w - 20, y: 400 } });
  // 登出
  await o.p.click('[data-o="logout"]'); has(await text(o.p), '先輸入管理金鑰', '登出回到登入畫面'); ok(await o.p.evaluate(() => !sessionStorage.getItem('warmth.ops.token')), '登出會把金鑰忘掉');
  ok(!o.errs.length, '有資料：沒有程式錯誤', o.errs); await o.ctx.close();

  console.log('\n— 聊天監控：自動更新 —');
  o = await open({ w, mode: 'data', logged: true, clock: true }); await o.p.waitForSelector('#opnav', { state: 'attached' });
  await o.p.evaluate(() => sessionStorage.setItem('warmth.ops.name', '小美'));
  await navTo(o, 'chat'); await o.p.clock.runFor(800); await o.p.waitForSelector('[data-o="mon-open"][data-id="7"]');
  await o.p.click('[data-o="mon-open"][data-id="7"]'); await o.p.clock.runFor(800); await o.p.waitForSelector('.om-msgs');
  const before = o.reqs.filter((r) => r.path === '/admin/chat').length;
  await o.p.clock.runFor(10500); await o.p.waitForFunction(() => /要不要跟我說說今天發生了什麼/.test(document.getElementById('optab').innerText), null, { timeout: 5000 }).catch(() => {});
  t = await text(o.p); has(t, '要不要跟我說說今天發生了什麼', '10 秒後自動接上新訊息');
  ok(o.reqs.filter((r) => r.path === '/admin/chat' && /after=103/.test(r.search)).length === 1 && o.reqs.filter((r) => r.path === '/admin/chat').length === before + 1, '自動更新只要新的訊息（after＝最後一則）');
  await shot(o, '50-聊天監控-自動更新');
  await o.p.click('[data-o="mon-auto"]'); const n0 = o.reqs.length; await o.p.clock.runFor(21000); ok(o.reqs.filter((r) => r.path === '/admin/chat').length === before + 1 && o.reqs.length === n0, '關掉自動更新就不再讀');
  await o.p.click('[data-o="mon-auto"]'); await navTo(o, 'home'); const n1 = o.reqs.filter((r) => r.path.startsWith('/admin/chat')).length; await o.p.clock.runFor(21000);
  ok(o.reqs.filter((r) => r.path.startsWith('/admin/chat')).length === n1, '離開聊天監控就停止自動更新');
  ok(!o.errs.length, '自動更新：沒有程式錯誤', o.errs); await o.ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
try { for (const w of WIDTHS) await suite(w); }
catch (e) { fail++; failed.push('測試自己壞了：' + e.message); console.error(e); }
await BR.close(); srv.close();
console.log('\n結果：' + pass + ' 項通過、' + fail + ' 項失敗' + (fail ? '\n失敗的：\n  - ' + failed.join('\n  - ') : '') + (SHOTS ? '\n截圖在 ' + SHOTS : ''));
process.exit(fail ? 1 : 0);
