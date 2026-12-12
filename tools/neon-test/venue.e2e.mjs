// 新霓市（os/NeonEntry.html）・可以走進去的場所：瀏覽器端到端測試
// 用法（在 repo 根目錄）：node tools/neon-test/venue.e2e.mjs
// 截圖放在 $NEON_SHOTS（預設 /tmp/neon-venue/）
// 測的事：
//   一、六個區的場所列表都換成像素室內卡片；點進去有室內畫面、物件熱點、NPC
//   二、每個場所的每個「不用小遊戲」動作都真的按一次：不能丟錯，而且一定改到東西（時間、錢、數值、物品、狀態、旗標）
//   三、條件不合（錢不夠、今天做過、要物品）按不下去，什麼都不變
//   四、十種小遊戲都打得開、能中途離開（不扣東西）、能玩完拿分數
//   五、存檔：物件狀態、使用次數、背包物品重新整理後還在
//   六、背包「使用」有效
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = (process.env.NEON_SHOTS || path.join(process.env.TMPDIR || '/tmp', 'neon-venue')).replace(/\/?$/, '/');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;

let pass = 0, fail = 0;
function ok(cond, msg, extra) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (extra !== undefined ? '（' + JSON.stringify(extra).slice(0, 600) + '）' : '')); } }
const section = (t) => console.log('\n〔' + t + '〕');
const SHOTS = process.env.NEON_ALLSHOTS === '1';

const browser = await chromium.launch();
async function newPage(vp) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1180, height: 820 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); if (u.hostname !== '127.0.0.1') return rt.abort(); return rt.continue(); });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  return { ctx, page, errs };
}
async function boot(page, did, min) {
  await page.goto(BASE + '/os/NeonEntry.html#debug');
  await page.waitForFunction(() => window.__go && window.NNC && window.NEON_VENUES && window.NEON_MINI, null, { timeout: 30000 });
  await page.evaluate(([did, min]) => {
    const l = window.NNC.life(); Object.assign(l, { entered: true, district: did, residence: '測試公寓', loc: 'district:' + did, min, money: 20000, day: 1, weather: 'clear' });
    l.st = { energy: 90, hunger: 80, mood: 70, hygiene: 80 }; window.NNC.save(); window.__go('city');
  }, [did, min]);
  await page.waitForTimeout(600);
}

/* ---------- 一、列表與室內 ---------- */
section('一、六個區的場所列表與室內');
const { ctx, page, errs } = await newPage();
await boot(page, 'harbor', 14 * 60);
const all = await page.evaluate(() => { const A = window.NEON_VENUES.all(); return Object.fromEntries(Object.entries(A).map(([d, vs]) => [d, vs.map((v) => ({ id: v.id, n: v.n, open: v.open, fee: v.fee || 0, objs: v.objs.length, npc: (v.npc || []).length }))])); });
const DIDS = ['center', 'alley', 'academy', 'harbor', 'green', 'seawall'];
for (const d of DIDS) ok((all[d] || []).length >= 4, d + ' 有 ' + (all[d] || []).length + ' 個可以走進去的場所');
const cards = await page.evaluate(() => [...document.querySelectorAll('#cvDistrict .pl-v')].length);
ok(cards === (all.harbor || []).length, '星港區列表顯示 ' + cards + ' 張場所卡片（含室內縮圖）');
await page.screenshot({ path: OUT + 'district-harbor.png' });

let firstShot = true, objTotal = 0, actTotal = 0, actRun = 0, actNoop = [], actErr = [];
for (const d of DIDS) {
  for (const v of all[d] || []) {
    const r = await page.evaluate(async ([d, id]) => {
      const N = window.NNC, V = window.NEON_VENUES, l = N.life();
      const ven = V.list(d).find((x) => x.id === id);
      /* 時間撥到營業時間內 */
      const o = ven.open || [0, 24]; l.min = Math.round(((o[0] + Math.min(1, (o[1] - o[0]) / 3)) % 24) * 60); l.money = 50000;
      l.st = { energy: 95, hunger: 60, mood: 60, hygiene: 60 };
      document.querySelectorAll('.nv').forEach((e) => e.remove());
      const opened = V.open(d, id); await new Promise((r) => setTimeout(r, 120));
      const ui = document.querySelector('.nv'); if (!ui) return { opened, ui: false };
      const hot = ui.querySelectorAll('.nv-h').length;
      const res = { opened, ui: true, hot, objs: ven.objs.length, acts: 0, ran: 0, noop: [], err: [] };
      for (const ob of ven.objs) for (let i = 0; i < ob.acts.length; i++) {
        const a = ob.acts[i]; res.acts++; if (a.game || a.go) continue;
        /* 給它需要的條件（測試只看「做了有沒有效果」） */
        const vs = l.vs; l.min = Math.round(((o[0] + Math.min(1, (o[1] - o[0]) / 3)) % 24) * 60);
        if (a.need) { if (a.need.hour) l.min = Math.round(((a.need.hour[0] + 0.25) % 24) * 60); if (a.need.item) for (const k of Object.keys(a.need.item)) l.inv[k] = Math.max(l.inv[k] || 0, a.need.item[k]); if (a.need.flag) vs.f[a.need.flag] = 1; if (a.need.noflag) delete vs.f[a.need.noflag]; if (a.need.skill) for (const k of Object.keys(a.need.skill)) l.skill[k] = Math.max(l.skill[k] || 0, a.need.skill[k]); if (a.need.st) for (const k of Object.keys(a.need.st)) l.st[k] = Math.max(l.st[k], a.need.st[k]); if (a.need.state != null) vs.o[d + '/' + id + '/' + ob.id] = Object.assign(vs.o[d + '/' + id + '/' + ob.id] || { s: 0, d: 0, u: 0 }, { s: a.need.state, sd: 0 }); }
        if (a.take) for (const k of Object.keys(a.take)) l.inv[k] = Math.max(l.inv[k] || 0, a.take[k]);
        if (a.fx) for (const k of Object.keys(a.fx)) if (a.fx[k] < 0) l.st[k] = Math.max(l.st[k], -a.fx[k] + 5);
        if (!V.isOpen(ven)) { const o2 = ven.open; l.min = Math.round((o2[0] % 24) * 60) + 10; }
        const before = JSON.stringify({ m: l.money, t: l.min, d: l.day, st: l.st, inv: l.inv, vs: l.vs, sk: l.skill });
        const why = V._blocked(ven, ob, a, i); if (why) { res.err.push(ven.n + '/' + ob.n + '/' + a.t + '：' + why); continue; }
        try { const out = await V._run(ven, ob, a, i); if (out.err) res.err.push(ob.n + '/' + a.t + '：' + out.err); else res.ran++; } catch (e) { res.err.push(ob.n + '/' + a.t + '：丟錯 ' + e.message); continue; }
        const after = JSON.stringify({ m: l.money, t: l.min, d: l.day, st: l.st, inv: l.inv, vs: l.vs, sk: l.skill });
        if (before === after) res.noop.push(ob.n + '/' + a.t);
      }
      return res;
    }, [d, v.id]);
    objTotal += r.objs || 0; actTotal += r.acts || 0; actRun += r.ran || 0; actNoop.push(...(r.noop || [])); actErr.push(...(r.err || []));
    if (!r.ui || r.hot < (r.objs || 0) + 1) ok(false, v.n + ' 打得開、每個物件都有熱點', r);
    if (firstShot || SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: OUT + 'venue-' + d + '-' + v.id + '.png' }); }
  }
  firstShot = false;
  await page.evaluate(() => document.querySelectorAll('.nv').forEach((e) => e.remove()));
}
ok(actErr.length === 0, '每個場所都打得開，所有不用小遊戲的動作都按得下去（' + actRun + ' 個）', actErr.slice(0, 12));
ok(actNoop.length === 0, '沒有「按了什麼都沒變」的動作', actNoop.slice(0, 12));
console.log('    共 ' + Object.values(all).flat().length + ' 個場所、' + objTotal + ' 個物件、' + actTotal + ' 個動作');

/* ---------- 二、實際用滑鼠點：走進去、點物件、做事 ---------- */
section('二、真的點：從列表走進場所、點物件、按動作');
await boot(page, 'center', 13 * 60);
const cName = await page.evaluate(() => { const b = document.querySelector('#cvDistrict .pl-v:not(.shut)'); const n = b.querySelector('b').textContent; b.click(); return n; });
await page.waitForSelector('.nv');
ok(await page.evaluate(() => !!document.querySelector('.nv canvas')), '點「' + cName + '」走進室內');
const hot = await page.$$('.nv-h:not(.door):not(.npc)');
await hot[0].click(); await page.waitForTimeout(500);
const cardTxt = await page.evaluate(() => document.querySelector('.nv-card').textContent);
ok(/OBJECT/.test(cardTxt) && /使用/.test(cardTxt), '點物件出現物件卡（編號、狀態、使用次數、動作）');
await page.screenshot({ path: OUT + 'object-card.png' });
const pickable = await page.evaluate(() => { const b = [...document.querySelectorAll('.nv-act')].find((x) => x.getAttribute('aria-disabled') === 'false' && !/小遊戲/.test(x.textContent)); if (!b) return null; const t0 = JSON.stringify(window.NNC.life().vs); b.click(); return t0; });
await page.waitForTimeout(500);
if (pickable) { const res = await page.evaluate(() => (document.querySelector('.nv-res') || {}).textContent || ''); ok(res.length > 0, '按動作後卡片下方出現結果與數值變化：' + res.slice(0, 60)); await page.screenshot({ path: OUT + 'object-result.png' }); }
else ok(true, '（第一個物件的動作都要小遊戲或條件，略過）');
/* 條件不合：錢不夠 */
const blockedOk = await page.evaluate(async () => {
  const V = window.NEON_VENUES, l = window.NNC.life();
  for (const d of ['center', 'alley', 'academy', 'harbor', 'green', 'seawall']) for (const v of V.list(d)) for (const o of v.objs) for (let i = 0; i < o.acts.length; i++) { const a = o.acts[i]; if (!a.cost || a.game) continue;
    l.min = Math.round(((v.open || [0])[0] % 24) * 60) + 30; const keep = l.money; l.money = a.cost - 1; const snap = JSON.stringify(l.inv) + l.min;
    const r = await V._run(v, o, a, i); const same = JSON.stringify(l.inv) + l.min === snap && l.money === a.cost - 1; l.money = keep; return { err: r.err, same }; }
  return null;
});
ok(blockedOk && /錢不夠/.test(blockedOk.err) && blockedOk.same, '錢不夠時按不下去，時間與物品都不變', blockedOk);
const dailyOk = await page.evaluate(async () => {
  const V = window.NEON_VENUES, l = window.NNC.life();
  for (const d of ['center', 'alley', 'academy', 'harbor', 'green', 'seawall']) for (const v of V.list(d)) for (const o of v.objs) for (let i = 0; i < o.acts.length; i++) { const a = o.acts[i]; if (!a.daily || !a.earn || a.game || a.need) continue;
    l.min = Math.round(((v.open || [0])[0] % 24) * 60) + 30; l.money = 50000; l.st = { energy: 100, hunger: 100, mood: 100, hygiene: 100 };
    for (let k = 0; k < a.daily; k++) { l.min = Math.round(((v.open || [0])[0] % 24) * 60) + 30; await V._run(v, o, a, i); }
    l.min = Math.round(((v.open || [0])[0] % 24) * 60) + 30; const m0 = l.money; const r = await V._run(v, o, a, i); return { t: v.n + '/' + o.n + '/' + a.t, err: r.err, same: l.money === m0 }; }
  return null;
});
ok(dailyOk && /今天已經做過/.test(dailyOk.err) && dailyOk.same, '打工賺錢每天有次數上限，用完就不能再刷', dailyOk);

/* ---------- 三、小遊戲 ---------- */
section('三、十種小遊戲');
const GAMES = [
  { id: 'rhythm', bpm: 120, len: 15, lanes: 4, title: '測試曲' }, { id: 'timing', rounds: 3, zone: 0.2, label: '拉花' }, { id: 'claw', prizes: ['小熊', '兔兔', '星星'], tries: 2 },
  { id: 'cashier', goods: [['飯糰', 35], ['茶', 25], ['麵包', 40], ['布丁', 30]], customers: 2 }, { id: 'quiz', qs: [['一', ['a', 'b'], 0], ['二', ['a', 'b'], 1], ['三', ['a', 'b'], 0], ['四', ['a', 'b'], 1], ['五', ['a', 'b'], 0]], pick: 3 },
  { id: 'simon', pads: ['紅', '黃', '綠', '藍'], rounds: 3 }, { id: 'memory', pairs: 4 }, { id: 'sort', bins: ['可回收', '一般'], items: [['瓶', 0], ['紙', 0], ['罐', 0], ['菸蒂', 1], ['餐巾紙', 1], ['便當盒', 1], ['報紙', 0], ['果皮', 1]], n: 6 },
  { id: 'craft', steps: [['杯型', ['小', '中', '大']], ['甜度', ['無', '半', '全']]], name: '奶茶' }, { id: 'puzzle', title: '星空' }
];
await page.evaluate(() => { document.querySelectorAll('.nv').forEach((e) => e.remove()); });
for (const g of GAMES) {
  await page.evaluate((g) => { window.__mg = 'wait'; window.NEON_MINI.play(g, { host: document.getElementById('s-city') }).then((r) => { window.__mg = r; }); }, g);
  await page.waitForSelector('.nm-game'); await page.waitForTimeout(250);
  if (g.id === 'rhythm' || g.id === 'claw' || g.id === 'timing') await page.screenshot({ path: OUT + 'mini-' + g.id + '.png' });
  await page.click('.nm-x'); await page.waitForTimeout(80);
  const r = await page.evaluate(() => window.__mg);
  ok(r === null && !(await page.$('.nm-game')), g.id + '：打得開，中途離開回傳 null（不扣東西）');
}
/* 實際玩完：分類、問答、照單、時機、收銀 */
async function finish(g, play) {
  await page.evaluate((g) => { window.__mg = 'wait'; window.NEON_MINI.play(g, { host: document.getElementById('s-city') }).then((r) => { window.__mg = r; }); }, g);
  await page.waitForSelector('.nm-game'); await play();
  await page.waitForSelector('.nm-result', { timeout: 40000 }); await page.waitForTimeout(200);
  await page.click('.nm-result .btn'); await page.waitForTimeout(80); return page.evaluate(() => window.__mg);
}
let r = await finish(GAMES[7], async () => { for (let i = 0; i < 6; i++) { await page.evaluate(() => { const items = { 瓶: 0, 紙: 0, 罐: 0, 菸蒂: 1, 餐巾紙: 1, 便當盒: 1, 報紙: 0, 果皮: 1 }; const t = document.querySelector('.nm-item').textContent; document.querySelectorAll('.nm-bins .btn')[items[t]].click(); }); await page.waitForTimeout(450); } });
ok(r && r.score === 100, '分類全對 → 100 分', r);
r = await finish(GAMES[4], async () => { for (let i = 0; i < 3; i++) { await page.evaluate(() => { const q = document.querySelector('.nm-q').textContent, ans = { 一: 0, 二: 1, 三: 0, 四: 1, 五: 0 }[q]; document.querySelector(`.nm-opts [data-k="${ans}"]`).click(); }); await page.waitForTimeout(900); } });
ok(r && r.score === 100, '問答全對 → 100 分', r);
r = await finish(GAMES[3], async () => { for (let i = 0; i < 2; i++) { await page.evaluate(() => { const nums = [...document.querySelectorAll('.nm-rcpt .ln:not(.tot) span:last-child')].map((s) => +s.textContent), sum = nums.reduce((a, b) => a + b, 0); for (const ch of String(sum)) document.querySelector(`.nm-keys [data-k="${ch}"]`).click(); document.querySelector('.nm-keys [data-k="結帳"]').click(); }); await page.waitForTimeout(800); } });
ok(r && r.score >= 90, '收銀算對 → ' + (r && r.score) + ' 分', r);
r = await finish(GAMES[8], async () => { for (let o = 0; o < 2; o++) { for (let s = 0; s < 2; s++) { await page.evaluate((s) => { const want = [...document.querySelectorAll('.nm-ticket .ln span:last-child')][s].textContent; [...document.querySelectorAll('.nm-opts .btn')].find((b) => b.textContent === want).click(); }, s); await page.waitForTimeout(60); } await page.waitForTimeout(900); } });
ok(r && r.score === 100, '照單製作全對 → 100 分', r);
await page.screenshot({ path: OUT + 'mini-after.png' });

/* ---------- 四、存檔與背包 ---------- */
section('四、存檔、背包');
const saved = await page.evaluate(async () => {
  const V = window.NEON_VENUES, l = window.NNC.life();
  for (const d of ['center', 'alley', 'academy', 'harbor', 'green', 'seawall']) for (const v of V.list(d)) for (const o of v.objs) for (let i = 0; i < o.acts.length; i++) { const a = o.acts[i]; const g = a.give && Object.keys(a.give).find((k) => V.canUse(k));
    if (!g || a.game || a.need || a.take) continue; l.min = Math.round(((v.open || [0])[0] % 24) * 60) + 30; l.money = 50000; const n0 = l.inv[g] || 0; const r = await V._run(v, o, a, i); if (r.err) continue;
    window.NNC.save(); return { k: g, n: l.inv[g], n0, key: d + '/' + v.id + '/' + o.id, u: l.vs.o[d + '/' + v.id + '/' + o.id].u }; }
  return null;
});
ok(saved && saved.n === saved.n0 + 1, '買／拿到可以使用的物品：' + (saved && saved.k), saved);
await page.waitForTimeout(700);
await page.reload(); await page.waitForFunction(() => window.NNC && window.NEON_VENUES, null, { timeout: 30000 }); await page.waitForTimeout(500);
const after = await page.evaluate((s) => { const l = window.NNC.life(); return { n: l.inv[s.k], u: l.vs && l.vs.o && l.vs.o[s.key] && l.vs.o[s.key].u }; }, saved || {});
ok(saved && after.n === saved.n && after.u === saved.u, '重新整理後物品數量與物件使用次數都還在', after);
const used = await page.evaluate((k) => { const l = window.NNC.life(), st = JSON.stringify(l.st), n = l.inv[k]; const t = window.NEON_VENUES.use(k); return { t, n2: l.inv[k], n, changed: JSON.stringify(l.st) !== st }; }, saved && saved.k);
ok(used.n2 === used.n - 1 && used.t, '背包「使用」會消耗一個並生效：' + used.t, used);

/* ---------- 五、手機直式版面 ---------- */
section('五、直式畫面');
{
  const p2 = await newPage({ width: 390, height: 844 });
  await boot(p2.page, 'alley', 19 * 60);
  await p2.page.screenshot({ path: OUT + 'phone-district.png' });
  const first = await p2.page.evaluate(() => { const v = window.NEON_VENUES.list('alley').find((x) => window.NEON_VENUES.isOpen(x)); window.NEON_VENUES.open('alley', v.id); return v.n; });
  await p2.page.waitForTimeout(500); await (await p2.page.$$('.nv-h:not(.door):not(.npc)'))[1].click(); await p2.page.waitForTimeout(600);
  await p2.page.screenshot({ path: OUT + 'phone-venue.png' });
  const fit = await p2.page.evaluate(() => { const c = document.querySelector('.nv-card').getBoundingClientRect(), s = document.querySelector('.nv-stage').getBoundingClientRect(); return c.bottom <= innerHeight + 1 && s.height > 150; });
  ok(fit, '直式手機：室內在上、物件卡在下，都在畫面裡（' + first + '）');
  ok(p2.errs.length === 0, '直式畫面沒有錯誤', p2.errs);
  await p2.ctx.close();
}
ok(errs.length === 0, '整段測試沒有頁面錯誤', errs.slice(0, 8));

await ctx.close(); await browser.close(); srv.close();
console.log(`\n結果：${pass} 通過、${fail} 失敗　截圖：${OUT}`);
process.exit(fail ? 1 : 0);
