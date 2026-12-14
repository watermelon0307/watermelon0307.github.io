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
//   七、十種小遊戲都由測試機器人真的玩到結束；每一個帶小遊戲的動作都實際開一次，並用過關／沒過關／中途離開三種結果各結算一次
//   八、一間接一間的房間（門、上鎖、鍵盤走動與互動）
//   九、NPC 作息（上班、午餐、下班）、照身分穿著、聊天與送禮、熟客九折
//   十、打工資歷升級與加成、手機通訊錄與履歷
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
const QUICK = process.env.NEON_QUICK === '1';      // 快速模式：跳過「每個動作都按一次」與「每個小遊戲動作都開一次」這兩段最久的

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
    /* 測試共用：把一個動作需要的條件都備齊（時間、物品、旗標、技能、數值、物件狀態），並清掉每日次數 */
    window.__prep = (ven, ob, a) => {
      const l = window.NNC.life(), vs = l.vs, o = ven.open || [0, 24], key = ven.did + '/' + ven.id + '/' + ob.id; l.money = 50000; l.skill = l.skill || {};
      l.min = Math.round(((o[0] + Math.min(1, (o[1] - o[0]) / 3)) % 24) * 60); vs.a = {}; if (vs.o[key]) vs.o[key].sd = 0;
      const nd = a.need; if (nd) { if (nd.hour) l.min = Math.round(((nd.hour[0] + 0.25) % 24) * 60); if (nd.item) for (const k of Object.keys(nd.item)) l.inv[k] = Math.max(l.inv[k] || 0, nd.item[k]); if (nd.flag) vs.f[nd.flag] = 1; if (nd.noflag) delete vs.f[nd.noflag]; if (nd.skill) for (const k of Object.keys(nd.skill)) l.skill[k] = Math.max(l.skill[k] || 0, nd.skill[k]); if (nd.st) for (const k of Object.keys(nd.st)) l.st[k] = Math.max(l.st[k], nd.st[k]); if (nd.state != null) vs.o[key] = Object.assign(vs.o[key] || { s: 0, d: 0, u: 0 }, { s: nd.state, sd: 0 }); }
      if (a.take) for (const k of Object.keys(a.take)) l.inv[k] = Math.max(l.inv[k] || 0, a.take[k]);
      for (const k of ['energy', 'hunger', 'mood', 'hygiene']) l.st[k] = Math.max(l.st[k], 60); if (a.fx) for (const k of Object.keys(a.fx)) if (a.fx[k] < 0) l.st[k] = Math.max(l.st[k], -a.fx[k] + 5);
      if (!window.NEON_VENUES.isOpen(ven)) l.min = Math.round((o[0] % 24) * 60) + 10;
    };
    window.__snap = () => { const l = window.NNC.life(); return JSON.stringify({ m: l.money, t: l.min, d: l.day, st: l.st, inv: l.inv, vs: l.vs, sk: l.skill }); };
  }, [did, min]);
  await page.waitForTimeout(600);
}

/* ---------- 一、列表與室內 ---------- */
section('一、六個區的場所列表與室內');
const { ctx, page, errs } = await newPage();
await boot(page, 'harbor', 14 * 60);
const all = await page.evaluate(() => { const A = window.NEON_VENUES.all(); return Object.fromEntries(Object.entries(A).map(([d, vs]) => [d, vs.map((v) => ({ id: v.id, n: v.n, open: v.open, fee: v.fee || 0, objs: v.all.length, rooms: v.rooms.length, npc: v.rooms.reduce((s, r) => s + r.npc.length, 0) }))])); });
const DIDS = ['center', 'alley', 'academy', 'harbor', 'green', 'seawall'];
for (const d of DIDS) ok((all[d] || []).length >= 4, d + ' 有 ' + (all[d] || []).length + ' 個可以走進去的場所');
const cards = await page.evaluate(() => [...document.querySelectorAll('#cvDistrict .pl-v')].length);
ok(cards === (all.harbor || []).length, '星港區列表顯示 ' + cards + ' 張場所卡片（含室內縮圖）');
await page.screenshot({ path: OUT + 'district-harbor.png' });

const junkTxt = []; let firstShot = true, objTotal = 0, actTotal = 0, actRun = 0, actNoop = [], actErr = [];
for (const d of DIDS) {
  for (const v of all[d] || []) {
    const r = await page.evaluate(async ([d, id, quick]) => {
      const N = window.NNC, V = window.NEON_VENUES, l = N.life();
      const ven = V.list(d).find((x) => x.id === id);
      /* 時間撥到營業時間內 */
      const o = ven.open || [0, 24]; l.min = Math.round(((o[0] + Math.min(1, (o[1] - o[0]) / 3)) % 24) * 60); l.money = 50000;
      l.st = { energy: 95, hunger: 60, mood: 60, hygiene: 60 };
      document.querySelectorAll('.nv').forEach((e) => e.remove());
      const opened = V.open(d, id); await new Promise((r) => setTimeout(r, 120));
      const ui = document.querySelector('.nv'); if (!ui) return { opened, ui: false };
      const hot = ui.querySelectorAll('.nv-h').length; let junk = '';
      for (let i = 0; i < ven.rooms.length; i++) { if (i) { if (V._roomLock(ven, i)) break; V._goRoom(i); } const t = ui.querySelector('.nv-card').textContent + ui.querySelector('.nv-top').textContent; if (/null|undefined|NaN|\[object/.test(t)) junk = ven.rooms[i].n + '：' + t.slice(0, 80); }
      if (ven.rooms.length > 1) V._goRoom(0);
      const res = { opened, ui: true, hot, junk, main: ven.objs.length, objs: ven.all.length, acts: 0, ran: 0, noop: [], err: [] };
      for (const ob of ven.all) for (let i = 0; i < ob.acts.length; i++) {
        const a = ob.acts[i]; res.acts++; if (a.game || a.go || quick) continue;
        window.__prep(ven, ob, a);
        const before = window.__snap();
        const why = V._blocked(ven, ob, a, i); if (why) { res.err.push(ven.n + '/' + ob.n + '/' + a.t + '：' + why); continue; }
        try { const out = await V._run(ven, ob, a, i); if (out.err) res.err.push(ob.n + '/' + a.t + '：' + out.err); else res.ran++; } catch (e) { res.err.push(ob.n + '/' + a.t + '：丟錯 ' + e.message); continue; }
        if (before === window.__snap()) res.noop.push(ob.n + '/' + a.t);
      }
      return res;
    }, [d, v.id, QUICK]);
    objTotal += r.objs || 0; actTotal += r.acts || 0; actRun += r.ran || 0; actNoop.push(...(r.noop || [])); actErr.push(...(r.err || []));
    if (r.junk) junkTxt.push(r.junk);
    if (!r.ui || r.hot < (r.main || 0) + 1) ok(false, v.n + ' 打得開、每個物件都有熱點', r);
    if (firstShot || SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: OUT + 'venue-' + d + '-' + v.id + '.png' }); }
  }
  firstShot = false;
  await page.evaluate(() => document.querySelectorAll('.nv').forEach((e) => e.remove()));
}
ok(actErr.length === 0, '每個場所都打得開，所有不用小遊戲的動作都按得下去（' + actRun + ' 個）', actErr.slice(0, 12));
ok(actNoop.length === 0, '沒有「按了什麼都沒變」的動作', actNoop.slice(0, 12));
ok(junkTxt.length === 0, '每個進得去的房間，卡片與頂欄都沒有 null／undefined 這類漏出來的字', junkTxt.slice(0, 6));
const roomTotal = Object.values(all).flat().reduce((n, v) => n + v.rooms, 0), npcTotal = Object.values(all).flat().reduce((n, v) => n + v.npc, 0);
console.log('    共 ' + Object.values(all).flat().length + ' 個場所、' + roomTotal + ' 個房間、' + objTotal + ' 個物件、' + actTotal + ' 個動作、' + npcTotal + ' 位 NPC');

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
if (pickable) await page.waitForSelector('.nv-res', { timeout: 6000 }).catch(() => {}); await page.waitForTimeout(200);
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
/* 實際玩完：分類、問答、收銀、照單製作（其餘六種在下一段） */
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

/* ---------- 三之二、剩下六種也由機器人玩到結束 ---------- */
section('三之二、節奏、時機、夾娃娃、記憶順序、翻牌、拼圖：玩到結束拿分數');
const botLoop = (fn) => page.evaluate(`new Promise((res) => { const kd = (k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k })), ku = (k) => document.dispatchEvent(new KeyboardEvent('keyup', { key: k })); const st = {}; const tick = () => { if (document.querySelector('.nm-result')) return res(); const s = window.NEON_MINI._peek(); try { (${fn})(s, kd, ku, st); } catch (e) { console.error(e); return res(); } requestAnimationFrame(tick); }; tick(); })`);
r = await finish(GAMES[0], async () => { await page.click('.nm-start .btn'); await botLoop(`(s, kd) => { if (s && s.on) for (const [t, l] of s.notes) if (Math.abs(t - s.t) < 0.035) kd('dfjk'[l]); }`); });
ok(r && r.score >= 85, '節奏：整首打完，幾乎全中 → ' + (r && r.score) + ' 分', r);
r = await finish(GAMES[1], async () => { await botLoop(`(s) => { if (s && !s.wait && Math.abs(s.pos - s.zc) < s.zone * 0.22) document.querySelector('.nm-big').click(); }`); });
ok(r && r.score >= 80, '時機：三次都停在亮區 → ' + (r && r.score) + ' 分', r);
r = await finish(GAMES[2], async () => { await botLoop(`(s, kd, ku, st) => { if (!s || s.mode !== 'move' || s.left <= 0) return; if (!s.prizes.length) { kd(' '); return; } const tgt = s.prizes.reduce((a, b) => (Math.abs(b - s.cx) < Math.abs(a - s.cx) ? b : a)), d = tgt - s.cx; if (Math.abs(d) <= 1.2) { if (st.h) { ku(st.h); st.h = ''; } kd(' '); } else { const k = d > 0 ? 'ArrowRight' : 'ArrowLeft'; if (st.h !== k) { if (st.h) ku(st.h); kd(k); st.h = k; } } }`); });
ok(r && typeof r.score === 'number' && Array.isArray(r.got) && (r.got.length > 0) === (r.score > 0), '夾娃娃：兩次都對準放下，結算 ' + (r && r.score) + ' 分、夾到 ' + (r && r.got ? r.got.length : '?') + ' 個（有夾到才有分）', r);
r = await finish(GAMES[5], async () => { await page.click('.nm-start .btn'); await page.evaluate(() => new Promise((res) => { const tick = () => { if (document.querySelector('.nm-result')) return res(); const s = window.NEON_MINI._peek(); if (s && !s.lock && s.inp < s.seq.length) document.dispatchEvent(new KeyboardEvent('keydown', { key: String(s.seq[s.inp] + 1) })); setTimeout(tick, 110); }; tick(); })); });
ok(r && r.score === 100, '記憶順序：三回合全對 → 100 分', r);
r = await finish(GAMES[6], async () => { await page.evaluate(async () => { const cs = [...document.querySelectorAll('.nm-mc')], by = {}; cs.forEach((c, i) => { const g = c.textContent; (by[g] = by[g] || []).push(i); }); for (const g of Object.keys(by)) { cs[by[g][0]].click(); await new Promise((r) => setTimeout(r, 60)); cs[by[g][1]].click(); await new Promise((r) => setTimeout(r, 120)); } }); });
ok(r && r.score === 100, '翻牌：四對全部一次配成 → 100 分', r);
r = await finish(GAMES[9], async () => { const moves = await page.evaluate(async () => {
  const read = () => [...document.querySelector('.nm-pz').children].map((el) => (el.tagName === 'I' ? 8 : +el.textContent - 1));
  const nb = (i) => [i - 3, i + 3, i % 3 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1].filter((j) => j >= 0 && j < 9);
  const start = read().join(''), goal = '012345678', prev = new Map([[start, null]]), q = [start];
  while (q.length) { const cur = q.shift(); if (cur === goal) break; const e = cur.indexOf('8'); for (const j of nb(e)) { const a = cur.split(''); [a[e], a[j]] = [a[j], a[e]]; const nx = a.join(''); if (!prev.has(nx)) { prev.set(nx, [cur, j]); q.push(nx); } } }
  const path = []; for (let c = goal; prev.get(c); c = prev.get(c)[0]) path.unshift(prev.get(c)[1]);
  for (const i of path) { document.querySelector('.nm-pz button[data-i="' + i + '"]').click(); await new Promise((r) => setTimeout(r, 25)); }
  return path.length; }); console.log('    （拼圖用了 ' + moves + ' 步）'); });
ok(r && r.score >= 60, '拼圖：解到 1～8 排好 → ' + (r && r.score) + ' 分', r);

/* ---------- 三之三、每一個帶小遊戲的動作 ---------- */
section('三之三、每一個帶小遊戲的動作：實際開一次＋三種結果各結算一次');
const launch = QUICK ? { n: 0, bad: [], ids: Object.fromEntries(GAMES.map((g) => [g.id, 0])) } : await page.evaluate(async () => {
  const V = window.NEON_VENUES, M = window.NEON_MINI, host = document.getElementById('s-city'), out = { n: 0, bad: [], ids: {} };
  for (const d of Object.keys(V.all())) for (const v of V.list(d)) for (const ob of v.all) for (const a of ob.acts) { if (!a.game) continue; out.n++; out.ids[a.game.id] = (out.ids[a.game.id] || 0) + 1; const tag = v.n + '/' + ob.n + '/' + a.t;
    let p; try { p = M.play(a.game, { host, title: a.t }); } catch (e) { out.bad.push(tag + '：丟錯 ' + e.message); continue; }
    await new Promise((r) => setTimeout(r, 8)); const el = document.querySelector('.nm-game'), body = el && el.querySelector('.nm-body');
    if (!el || !body || !body.children.length) out.bad.push(tag + '：開不出畫面（' + a.game.id + '）');
    else if (a.game.id === 'quiz' && body.querySelectorAll('.nm-opts .btn').length < 2) out.bad.push(tag + '：問答沒有選項');
    else if (a.game.id === 'sort' && body.querySelectorAll('.nm-bins .btn').length < 2) out.bad.push(tag + '：分類沒有桶子');
    else if (a.game.id === 'craft' && !body.querySelector('.nm-ticket')) out.bad.push(tag + '：照單製作沒有單子');
    else if (a.game.id === 'cashier' && !body.querySelector('.nm-keys')) out.bad.push(tag + '：收銀沒有按鍵');
    const x = el && el.querySelector('.nm-x'); if (x) x.click(); const r = p ? await p : null; if (r !== null) out.bad.push(tag + '：中途離開沒有回 null'); }
  return out; });
ok(launch.bad.length === 0, launch.n + ' 個小遊戲動作都照自己的設定開得起來、也能中途離開（' + Object.entries(launch.ids).map(([k, n]) => k + ' ' + n).join('、') + '）', launch.bad.slice(0, 10));
ok(Object.keys(launch.ids).length === 10, '十種小遊戲在場所裡都有用到', Object.keys(launch.ids));
const settle = QUICK ? { n: 0, bad: [] } : await page.evaluate(async () => {
  const V = window.NEON_VENUES, M = window.NEON_MINI, l = window.NNC.life(), real = M.play, out = { n: 0, bad: [] };
  try { for (const d of Object.keys(V.all())) for (const v of V.list(d)) for (const ob of v.all) for (let i = 0; i < ob.acts.length; i++) { const a = ob.acts[i]; if (!a.game) continue; out.n++; const tag = v.n + '/' + ob.n + '/' + a.t, key = d + '/' + v.id + '/' + ob.id + '/' + i;
    /* 中途離開：什麼都不變 */
    window.__prep(v, ob, a); M.play = async () => null; let s0 = window.__snap(), r = await V._run(v, ob, a, i); if (!r.err || window.__snap() !== s0) { out.bad.push(tag + '：中途離開卻有東西變了'); continue; }
    /* 沒過關（20 分）：不給物品、不設旗標 */
    window.__prep(v, ob, a); if (a.flag) for (const k of Object.keys(a.flag)) if (!(a.need && a.need.flag === k)) delete l.vs.f[k]; M.play = async () => ({ score: 20, got: [] }); const inv0 = JSON.stringify(l.inv), m0 = l.money, t0 = l.min + l.day * 1440; s0 = window.__snap(); r = await V._run(v, ob, a, i);
    if (r.err) { out.bad.push(tag + '：沒過關時結算失敗 ' + r.err); continue; }
    if (a.give) { const b = JSON.parse(inv0); if (Object.keys(a.give).some((k) => (l.inv[k] || 0) > (b[k] || 0))) out.bad.push(tag + '：沒過關還是拿到物品'); }
    if (a.flag && Object.keys(a.flag).some((k) => !(a.need && a.need.flag === k) && l.vs.f[k])) out.bad.push(tag + '：沒過關還是設了旗標');
    if (a.m > 0 && l.min + l.day * 1440 === t0) out.bad.push(tag + '：沒過關但時間沒有走');
    if (a.earn && l.money - m0 + (a.cost || 0) > Math.round(a.earn * 0.4 * 1.5 * (window.NeonWorld.pixel.bulletin(Math.floor(t0/1440)).bonus === v.did ? 1.15 : 1)) + 1) out.bad.push(tag + '：沒過關卻領到太多錢');
    /* 過關（100 分） */
    window.__prep(v, ob, a); M.play = async () => ({ score: 100, got: ['測試'] }); const inv1 = JSON.parse(JSON.stringify(l.inv)); s0 = window.__snap(); r = await V._run(v, ob, a, i);
    if (r.err) { out.bad.push(tag + '：過關時結算失敗 ' + r.err); continue; } if (window.__snap() === s0) out.bad.push(tag + '：過關了卻什麼都沒變');
    if (a.give && Object.keys(a.give).some((k) => (l.inv[k] || 0) < (inv1[k] || 0) - ((a.take || {})[k] || 0) + a.give[k])) out.bad.push(tag + '：過關沒拿到物品');
    if (a.flag && Object.keys(a.flag).some((k) => !l.vs.f[k])) out.bad.push(tag + '：過關沒設旗標');
    if (l.vs.b[key] !== 100) out.bad.push(tag + '：最佳分數沒有記到');
  } } finally { M.play = real; }
  return out; });
ok(settle.bad.length === 0, settle.n + ' 個小遊戲動作：中途離開不扣、沒過關不給獎勵、過關給獎勵並記最佳分數', settle.bad.slice(0, 10));

/* ---------- 六、房間與操作 ---------- */
section('六、一間接一間的房間、鍵盤操作');
await boot(page, 'harbor', 11 * 60);
const multi = Object.values(all).flat().filter((v) => v.rooms > 1).length;
ok(multi === Object.values(all).flat().length, multi + '／' + Object.values(all).flat().length + ' 個場所都有往裡走的房間（共 ' + roomTotal + ' 間）');
const rv = await page.evaluate(() => { const V = window.NEON_VENUES; const v = V.list('harbor').find((x) => x.rooms.length > 2 && !V._roomLock(x, 1) && V.isOpen(x)); V.open('harbor', v.id); return { id: v.id, n: v.n, rooms: v.rooms.map((r, i) => ({ n: r.n, cw: r.cw, lock: i ? V._roomLock(v, i) : '' })) }; });
await page.waitForSelector('.nv'); await page.waitForTimeout(300);
ok(await page.evaluate(() => document.querySelectorAll('.nv-rm').length) === rv.rooms.length, rv.n + '：卡片上列出 ' + rv.rooms.length + ' 個房間');
await page.evaluate(() => document.querySelectorAll('.nv-h.door')[1].click()); await page.waitForFunction(() => window.NEON_VENUES._ui().ri === 1, null, { timeout: 15000 });
let ui = await page.evaluate(() => Object.assign(window.NEON_VENUES._ui(), { title: document.querySelector('.nv-title b').textContent, cw: document.querySelector('.nv canvas').width }));
ok(ui.ri === 1 && ui.title.includes(rv.rooms[1].n) && ui.cw === rv.rooms[1].cw, '點右邊的門：走過去之後換到「' + rv.rooms[1].n + '」', ui);
await page.waitForTimeout(500); await page.screenshot({ path: OUT + 'room-2.png' });
await page.click('.nv-h.door'); await page.waitForFunction(() => window.NEON_VENUES._ui().ri === 0, null, { timeout: 15000 });
ui = await page.evaluate(() => window.NEON_VENUES._ui()); ok(ui.ri === 0 && ui.px > 300, '點左邊的門回到上一間，人站在右邊門口', ui);
const lockT = await page.evaluate(async () => { const V = window.NEON_VENUES, l = window.NNC.life();
  for (const d of Object.keys(V.all())) for (const v of V.list(d)) for (let i = 1; i < v.rooms.length; i++) { const nd = v.rooms[i].need; if (!nd || !nd.flag) continue; if ([...Array(i).keys()].slice(1).some((k) => V._roomLock(v, k))) continue;
    l.min = Math.round(((v.open || [0, 24])[0] % 24) * 60) + 30; V.close(); V.open(d, v.id); await new Promise((r) => setTimeout(r, 150));
    const had = l.vs.f[nd.flag]; delete l.vs.f[nd.flag]; /* 前面把所有動作都跑過，旗標可能已經有了：先拿掉再試 */
    const a = V._goRoom(i), ri1 = V._ui().ri, msg = (document.querySelector('.nv-res.err') || {}).textContent || ''; l.vs.f[nd.flag] = 1; const b = V._goRoom(i), ri2 = V._ui().ri; if (had == null) delete l.vs.f[nd.flag]; else l.vs.f[nd.flag] = had;
    return { t: v.n + '・' + v.rooms[i].n, a, ri1, msg, b, ri2, i, hint: nd.hint || '' }; }
  return null; });
ok(lockT && lockT.a === false && lockT.ri1 < lockT.i && lockT.msg.length > 4 && lockT.b === true && lockT.ri2 === lockT.i, '上鎖的房間進不去、會說原因；條件達成就進得去（' + (lockT && lockT.t) + '：' + (lockT && lockT.msg.slice(0, 40)) + '）', lockT);
/* 鍵盤 */
await page.evaluate(() => { const V = window.NEON_VENUES, l = window.NNC.life(); l.min = 11 * 60; V.close(); V.open('harbor', V.list('harbor').find((x) => V.isOpen(x)).id); });
await page.waitForSelector('.nv'); await page.waitForTimeout(300);
const px0 = (await page.evaluate(() => window.NEON_VENUES._ui())).px;
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(700); await page.keyboard.up('ArrowRight'); await page.waitForTimeout(150);
ui = await page.evaluate(() => window.NEON_VENUES._ui()); ok(ui.px > px0 + 60, '按住 → 會一直走（' + Math.round(px0) + ' → ' + Math.round(ui.px) + '）');
for (let k = 0; k < 12 && !ui.near; k++) { await page.keyboard.down('ArrowRight'); await page.waitForTimeout(120); await page.keyboard.up('ArrowRight'); await page.waitForTimeout(80); ui = await page.evaluate(() => window.NEON_VENUES._ui()); }
const pr = await page.evaluate(() => { const e = document.querySelector('.nv-prompt'); return e && !e.hidden ? e.textContent : ''; });
ok(ui.near && pr.includes(ui.near.replace(/^往|^離開/, '').slice(0, 2)), '走到東西旁邊，頭上冒出互動提示「' + pr + '」', ui);
await page.screenshot({ path: OUT + 'prompt.png' });
await page.keyboard.press('e'); await page.waitForTimeout(300);
const afterE = await page.evaluate(() => document.querySelector('.nv-card .nv-code').textContent);
ok(/OBJECT|PERSON/.test(afterE), '按 E 打開它的卡片（' + afterE.trim() + '）');
await page.keyboard.press('1'); await page.waitForSelector('.nv-busy, .nv-res, .nm-game', { timeout: 4000 }).catch(() => {});
ok(await page.evaluate(() => !!document.querySelector('.nv-busy, .nv-res, .nm-game')), '按數字鍵 1 執行第一個動作（出現過場、結果或小遊戲）');
await page.waitForTimeout(300); await page.screenshot({ path: OUT + 'busy.png' });
await page.evaluate(() => { const x = document.querySelector('.nm-x'); if (x) x.click(); }); await page.waitForFunction(() => !window.NEON_VENUES._ui().busy, null, { timeout: 6000 });
await page.keyboard.press('Escape'); await page.waitForTimeout(100); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
ok(!(await page.$('.nv')), 'Esc：先關卡片，再按一次離開場所');

/* ---------- 七、NPC ---------- */
section('七、NPC：作息、穿著、聊天與送禮、熟客價');
const sched = await page.evaluate(() => { const V = window.NEON_VENUES, out = [];
  for (const n of V.npcNames()) { const seq = []; for (let hr = 0; hr < 24; hr += 0.5) { const w = V.npcWhere(n, hr + 0.01); seq.push(w ? w.kind + '@' + w.did + '/' + w.vid : '-'); }
    const home = seq.find((x) => x.startsWith('work')); out.push({ n, home, kinds: [...new Set(seq.map((x) => x.split('@')[0]))], lunchAt: seq.findIndex((x) => x.startsWith('lunch')) / 2, lunch: (seq.find((x) => x.startsWith('lunch')) || '').split('@')[1], hangAt: seq.findIndex((x) => x.startsWith('hang')) / 2, hang: (seq.find((x) => x.startsWith('hang')) || '').split('@')[1] }); }
  return out; });
const nW = sched.filter((x) => x.kinds.includes('work')).length, nL = sched.filter((x) => x.kinds.includes('lunch')).length, nH = sched.filter((x) => x.kinds.includes('hang')).length, nR = sched.filter((x) => x.kinds.includes('-')).length;
ok(nW === sched.length, '全城 ' + sched.length + ' 位 NPC 都有上班的地方與時段');
ok(nL >= 20 && nH >= 20 && nR >= sched.length * 0.6, nL + ' 位中午會去別的店吃飯、' + nH + ' 位下班後會去別處、' + nR + ' 位有不在外面的時段');
const lun = sched.find((x) => x.lunch && x.home && x.lunch.split('/')[0] === x.home.split('@')[1].split('/')[0]);
const seen = await page.evaluate(async (q) => { const V = window.NEON_VENUES, l = window.NNC.life(), [d, vid] = q.lunch.split('/'), [hd, hvid] = q.home.split('@')[1].split('/');
  l.min = Math.round(q.lunchAt * 60) + 5; V.close(); V.open(d, vid); await new Promise((r) => setTimeout(r, 200)); const a = V._ui().people; V.close();
  V.open(hd, hvid); await new Promise((r) => setTimeout(r, 200)); const hv = V.list(hd).find((x) => x.id === hvid); let b = []; for (let i = 0; i < hv.rooms.length; i++) { if (i) { if (V._roomLock(hv, i)) break; V._goRoom(i); } b = b.concat(V._ui().people); } V.close();
  l.min = Math.round(q.lunchAt * 60) - 90; V.open(hd, hvid); await new Promise((r) => setTimeout(r, 200)); let c = []; for (let i = 0; i < hv.rooms.length; i++) { if (i) { if (V._roomLock(hv, i)) break; V._goRoom(i); } c = c.concat(V._ui().people); } V.close();
  return { atLunch: a.some((x) => x.n === q.n && x.kind === 'lunch'), goneFromWork: !b.some((x) => x.n === q.n), backBefore: c.some((x) => x.n === q.n && x.kind === 'work') }; }, lun);
ok(seen.atLunch && seen.goneFromWork && seen.backBefore, lun.n + '：' + lun.lunchAt + ' 點出現在午餐的店、這時不在上班的地方；午餐前在上班的地方', seen);
const looks = await page.evaluate(() => { const V = window.NEON_VENUES, N = window.NNC, out = { n: 0, bare: [], elder: [], elderBad: [], samples: {} };
  for (const n of V.npcNames()) { const sp = V.npcSpec(n), a = N.mkLook(sp); out.n++; if ((a.top === 'none' && a.dress === 'none') || (a.bottom === 'none' && a.dress === 'none') || a.shoes === 'none') out.bare.push(n);
    if (/奶奶|阿嬤|阿公|爺爺|伯(・|$)|婆/.test(n)) { out.elder.push(n); if (!sp.elder || a.hair !== '#D6D2DC' || !(a.outer === 'cardigan' || a.top === 'knit' || a.top === 'tangtop')) out.elderBad.push(n + JSON.stringify([a.hair, a.top, a.outer])); }
    for (const [k, re] of [['站務', /站務/], ['咖啡師', /咖啡師/], ['研究員', /研究員/], ['教練', /教練/], ['經理', /經理/], ['學生', /學姊|社長/]]) if (re.test(n) && !out.samples[k]) out.samples[k] = [n, a.top, a.outer, a.bottom, a.dress, a.hat, a.neck].join(' '); }
  return out; });
ok(looks.bare.length === 0, looks.n + ' 位 NPC 都穿了上衣、下身、鞋子', looks.bare.slice(0, 8));
ok(looks.elder.length >= 5 && looks.elderBad.length === 0, looks.elder.length + ' 位長輩都是白髮＋開襟毛衣／唐裝／針織衫（' + looks.elder.slice(0, 4).join('、') + '…）', looks.elderBad);
ok(/cap/.test(looks.samples['站務'] || '') && /lab/.test(looks.samples['研究員'] || '') && /track/.test(looks.samples['教練'] || '') && /blazer/.test(looks.samples['經理'] || ''), '照職稱穿：站務員戴帽打領帶、研究員白袍、教練運動褲、經理西裝外套', looks.samples);
/* 聊天、送禮、熟客價 */
const who = sched.find((x) => x.home && !x.lunch) || sched[0];
await page.evaluate((q) => { const V = window.NEON_VENUES, l = window.NNC.life(), [d, vid] = q.home.split('@')[1].split('/'); const v = V.list(d).find((x) => x.id === vid); l.day = 3; l.min = Math.round((((v.open || [8])[0] + 1) % 24) * 60); l.inv.snack = 3; l.vs.fr = {}; l.vs.ft = {}; l.vs.gt = {}; l.vs.met = {}; V.close();
  for (let m = l.min; m < l.min + 600; m += 30) { const w = V.npcWhere(q.n, m / 60); if (w && w.kind === 'work') { l.min = m + 2; break; } } V.open(d, vid); const w = V.npcWhere(q.n); if (w.ri) V._goRoom(w.ri); }, who);
await page.waitForSelector('.nv'); await page.waitForTimeout(300);
await page.evaluate((n) => { [...document.querySelectorAll('.nv-h.npc')].find((b) => b.getAttribute('aria-label') === n).click(); }, who.n); await page.waitForTimeout(250);
ok(/PERSON/.test(await page.evaluate(() => document.querySelector('.nv-card').textContent)), '點 NPC 出現人物卡：' + who.n);
await page.evaluate(() => document.querySelectorAll('.nv-card .nv-act')[0].click()); await page.waitForTimeout(200);
let fr = await page.evaluate((n) => { const l = window.NNC.life(); return { fr: l.vs.fr[n], ft: l.vs.ft[n], day: l.day, txt: document.querySelector('.nv-card').textContent }; }, who.n);
ok(fr.fr === 1 && fr.ft === fr.day && /點頭之交/.test(fr.txt), '聊天：熟悉度 +1，變成「點頭之交」');
await page.evaluate(() => document.querySelectorAll('.nv-card .nv-act')[0].click()); await page.waitForTimeout(150);
ok((await page.evaluate((n) => window.NNC.life().vs.fr[n], who.n)) === 1, '同一天再聊不會再加熟悉度');
await page.evaluate(() => document.querySelectorAll('.nv-card .nv-act')[1].click()); await page.waitForTimeout(200);
await page.screenshot({ path: OUT + 'npc-gift.png' });
await page.evaluate(() => { [...document.querySelectorAll('.nv-card .nv-act')].find((b) => /零食/.test(b.textContent)).click(); }); await page.waitForTimeout(200);
fr = await page.evaluate((n) => { const l = window.NNC.life(); return { fr: l.vs.fr[n], snack: l.inv.snack, txt: document.querySelector('.nv-card').textContent }; }, who.n);
ok(fr.fr === 3 && fr.snack === 2 && /認識/.test(fr.txt), '送禮：用掉一包零食，熟悉度 +2，變成「認識」', fr);
await page.screenshot({ path: OUT + 'npc-card.png' });
await page.evaluate(() => document.querySelectorAll('.nv-card .nv-act')[1].click()); await page.waitForTimeout(150);
ok(/今天已經送過/.test(await page.evaluate(() => document.querySelector('.nv-card').textContent)), '每人每天只能送一次');
const disc = await page.evaluate(async () => { const V = window.NEON_VENUES, l = window.NNC.life(); V.close();
  for (const d of Object.keys(V.all())) for (const v of V.list(d)) { const p = v.rooms.flatMap((r) => r.npc)[0]; if (!p) continue; for (const ob of v.all) for (let i = 0; i < ob.acts.length; i++) { const a = ob.acts[i]; if (!a.cost || a.cost < 30 || a.game || a.go || a.earn) continue;
    l.vs.fr[p.n] = 5; window.__prep(v, ob, a); let m = l.money; let r = await V._run(v, ob, a, i); if (r.err) continue; const full = m - l.money;
    l.vs.fr[p.n] = 6; window.__prep(v, ob, a); m = l.money; r = await V._run(v, ob, a, i); if (r.err) continue; return { t: v.n + '/' + a.t, cost: a.cost, full, cheap: m - l.money, who: p.n }; } }
  return null; });
ok(disc && disc.full === disc.cost && disc.cheap === Math.round(disc.cost * 0.9), '和店裡的人成為「熟人」後，那間店打九折（' + (disc && disc.t + '：' + disc.full + ' → ' + disc.cheap) + '）', disc);

/* ---------- 八、打工資歷、手機 ---------- */
section('八、打工資歷升級、手機通訊錄與履歷');
const job = await page.evaluate(async () => { const V = window.NEON_VENUES, l = window.NNC.life(), R = V._ranks; l.vs.job = {};
  for (const d of Object.keys(V.all())) for (const v of V.list(d)) for (const ob of v.all) for (let i = 0; i < ob.acts.length; i++) { const a = ob.acts[i]; if (!a.earn || !a.daily || a.game || a.need || a.cost) continue;
    const pays = [], bonuses = [], msgs0 = l.msgs.length;
    for (let k = 0; k < R[1][0] + 1; k++) {
      l.day++;
      window.__prep(v, ob, a);
      const m = l.money;
      bonuses.push(window.NeonWorld.pixel.bulletin().bonus === d);
      const r = await V._run(v, ob, a, i);
      if (r.err) return { err: r.err };
      pays.push(l.money - m);
    }
    return { t: v.n + '/' + a.t, earn: a.earn, pays, bonuses, j: l.vs.job[d + '/' + v.id], need: R[1][0], mul: R[1][2], rank: R[1][1], msg: l.msgs.slice(msgs0).map((m) => m.t).join('｜'), title: V.careerTitle(), resume: V.resumeEl().textContent, vn: v.n }; }
  return null; });
ok(job && !job.err && job.pays.length === job.need + 1 &&
  job.pays.every((x,k) => x === Math.round(job.earn * (k < job.need ? 1 : job.mul) * (job.bonuses[k] ? 1.15 : 1))), '同一個地方做滿 ' + (job && job.need) + ' 次升「' + (job && job.rank) + '」，之後收入 ×' + (job && job.mul) + '，招募日再加 15%（' + (job && job.t + '：' + job.pays.join('、')) + '）', job);
ok(job && job.j.n === job.need + 1 && job.msg.includes(job.rank) && job.resume.includes(job.vn) && job.resume.includes(job.rank), '升級會收到訊息，履歷上有這份資歷（' + (job && job.title) + '）', job && { j: job.j, msg: job.msg });
await page.evaluate(() => { window.NEON_VENUES.close(); [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '手機').click(); }); await page.waitForTimeout(300);
const apps = await page.evaluate(() => [...document.querySelectorAll('.pn-app')].map((b) => b.textContent.trim()));
ok(apps.includes('通訊錄') && apps.includes('履歷'), '手機多了「通訊錄」與「履歷」');
await page.evaluate(() => [...document.querySelectorAll('.pn-app')].find((b) => b.textContent.trim() === '通訊錄').click()); await page.waitForTimeout(400);
const ct = await page.evaluate(() => ({ rows: document.querySelectorAll('.nvp-row').length, txt: document.querySelector('.nvp').textContent }));
ok(ct.rows >= 1 && ct.txt.includes(who.n.split('・')[0]) && /現在：/.test(ct.txt), '通訊錄列出認識的人、熟悉度、現在在哪裡（' + ct.rows + ' 人）');
await page.screenshot({ path: OUT + 'phone-contacts.png' });
await page.evaluate(() => { document.querySelector('.pn-back').click(); [...document.querySelectorAll('.pn-app')].find((b) => b.textContent.trim() === '履歷').click(); }); await page.waitForTimeout(300);
ok(/打工資歷/.test(await page.evaluate(() => document.querySelector('.nvp').textContent)), '履歷列出打工資歷與技能');
await page.screenshot({ path: OUT + 'phone-resume.png' });
await page.evaluate(() => { const b = document.querySelector('#phone [aria-label="關閉手機"]'); if (b) b.click(); });

/* ---------- 四、存檔與背包 ---------- */
section('九、存檔、背包');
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
section('十、直式畫面');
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
// ---------- 行政區的像素街景 ----------
{
  const goDist = (min) => page.evaluate(async (min) => {
    const V = window.NEON_VENUES; if (V.active()) V.close(); const l = window.NNC.life(); Object.assign(l, { loc: 'district:alley', district: 'alley', min }); window.__go('city');
    await new Promise((r) => setTimeout(r, 1600));
    const el = document.querySelector('#cvDistrict .nv-street'), cv = el && el.querySelector('canvas'), btns = el ? [...el.querySelectorAll('.nv-st-b')] : [];
    const g = cv && cv.getContext('2d'), d = g && g.getImageData(0, 0, cv.width, cv.height).data; const seen = new Set(); if (d) for (let i = 0; i < d.length; i += 4 * 53) seen.add((d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3));
    return { has: !!el, n: btns.length, want: V.list('alley').length, colors: seen.size, w: cv ? cv.width : 0, open: btns.filter((b) => !b.classList.contains('shut')).map((b) => b.dataset.vid), shut: btns.filter((b) => b.classList.contains('shut')).map((b) => b.dataset.vid) };
  }, min);
  const st = await goDist(20 * 60 + 30);
  ok(st.has && st.w > 100 && st.colors > 40, '行政區背景是像素街景，畫得出內容（' + st.colors + ' 種顏色）', st);
  ok(st.n === st.want && st.n > 0, '每個場所在街上都有一間店面（' + st.n + ' 間）', st);
  await page.screenshot({ path: OUT + 'street-night.png' });
  const opened = await page.evaluate(async (vid) => { document.querySelector('.nv-st-b[data-vid="' + vid + '"]').click(); await new Promise((r) => setTimeout(r, 500)); const on = !!document.querySelector('.nv'); if (window.NEON_VENUES.active()) window.NEON_VENUES.close(); return on; }, st.open[0]);
  ok(opened, '點街上的店面會走進那間店（' + st.open[0] + '）');
  const st2 = await goDist(4 * 60);
  const shut = st2.shut.length ? await page.evaluate(async (vid) => { document.querySelector('.nv-st-b[data-vid="' + vid + '"]').click(); await new Promise((r) => setTimeout(r, 300)); const t = document.querySelector('#toast'); return { in: !!document.querySelector('.nv'), toast: t && !t.hidden ? t.textContent : '' }; }, st2.shut[0]) : { in: true, toast: '' };
  ok(st2.shut.length > 0 && !shut.in && /休息中/.test(shut.toast), '休息中的店面拉下鐵門，點了只會提示幾點開門（' + st2.shut[0] + '）', shut);
  const moved = await page.evaluate(async () => { const el = document.querySelector('.nv-street'), s = el._st, c0 = s.cam, r = el.getBoundingClientRect(), ev = (t, x) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: r.top + r.height / 2 })); ev('pointerdown', r.right - 40); ev('pointermove', r.right - 240); await new Promise((q) => setTimeout(q, 120)); const c1 = s.cam; ev('pointerup', r.right - 240); return { c0, c1 }; });
  ok(Math.abs(moved.c1 - moved.c0) > 20, '街景可以拖曳左右看', moved);
  await page.screenshot({ path: OUT + 'street-dawn.png' });
}
ok(errs.length === 0, '整段測試沒有頁面錯誤', errs.slice(0, 8));

await ctx.close(); await browser.close(); srv.close();
console.log(`\n結果：${pass} 通過、${fail} 失敗　截圖：${OUT}`);
process.exit(fail ? 1 : 0);
