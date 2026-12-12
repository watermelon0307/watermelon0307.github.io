// 新霓市・交互引擎（os/neon/place.js）瀏覽器端到端測試
// 用法（在 repo 根目錄）：node tools/neon-test/place.e2e.mjs
// 真的點：我的家各房間、管理處（打烊）、便利商店買便當→結帳→背包→吃掉、面試→打卡→五項工作→下班領薪、
//         停電與故障（暫停營業、需要維護、叫維修）、霓幣不夠、重新整理後背包／庫存／冷卻／打工都還在。
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.NEON_SHOTS || path.join(process.env.TMPDIR || '/tmp', 'neon-place') + '/';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;

let pass = 0, fail = 0;
const errors = [];
function ok(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); ok(A === B, msg + (A === B ? '' : `（實際 ${A}，應該 ${B}）`)); }
const section = (t) => console.log('\n〔' + t + '〕');

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); return u.hostname === '127.0.0.1' ? rt.continue() : rt.abort(); });
// 只有第一次載入時寫入市民資料（重新整理不再覆蓋）
await ctx.addInitScript(() => {
  if (!sessionStorage.getItem('npl-e2e')) {
    sessionStorage.setItem('npl-e2e', '1');
    localStorage.setItem('warmth.neon.citizen', JSON.stringify({ v: 1, go: 1, name: '測試市民', gk: 'f', age: 22, dist: 'alley', car: 'busker', bg: 'warm', start: 'home' }));
  }
  // 測試用：模擬「過了好幾天」——在新霓市載入前改存檔的天數與時間（只有測試腳本會這樣做，模組本身不碰存檔）
  const pt = sessionStorage.getItem('npl-e2e-patch');
  if (pt) {
    sessionStorage.removeItem('npl-e2e-patch');
    try { const sv = JSON.parse(localStorage.getItem('warmth.neon.save')); Object.assign(sv, JSON.parse(pt)); localStorage.setItem('warmth.neon.save', JSON.stringify(sv)); } catch (e) {}
  }
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));

const wait = (ms) => page.waitForTimeout(ms);
const snap = () => page.evaluate(() => NeonHost.snap());
const ext = () => page.evaluate(() => NeonPlace.ext());
const shot = async (n) => { await wait(350); await page.screenshot({ path: OUT + n + '.png' }); };
const top = () => page.locator('.nui-ov').last();
async function ready() {
  await page.waitForFunction(() => window.NeonHost && window.NeonPlace && NeonHost.snap().scr === 'city', null, { timeout: 30000 });
  await wait(1800);
}
async function closeAll() { for (let i = 0; i < 12 && (await page.locator('.nui-ov').count()); i++) { await top().locator('.nui-x').first().click(); await wait(260); } }
// 故事面板上的行動按鈕（模組入口）
async function act(name) {
  // 行動列可以左右捲：先用 scrollLeft 把按鈕捲到中間、等它停好，再量位置（模組多了以後，後面的按鈕一開始在畫面外）
  await page.evaluate((n) => {
    [...document.querySelectorAll('span')].filter((e) => !e.children.length && e.textContent.trim() === n).forEach((e) => {
      const btn = e.closest('button') || e, sc = btn.parentElement; if (!sc) return;
      const ox = getComputedStyle(sc).overflowX;
      if (!((ox === 'auto' || ox === 'scroll') && sc.scrollWidth > sc.clientWidth + 1)) return;
      const rs = sc.getBoundingClientRect(), t = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(2, rs.x + 24)), rs.y + rs.height / 2);
      if (!t || !sc.contains(t)) return;   // 被別的東西蓋住的那一列（藏在底下的面板）不要動
      sc.scrollLeft = Math.max(0, btn.offsetLeft - (sc.clientWidth - btn.offsetWidth) / 2);
    });
  }, name);
  await wait(200);
  const box = await page.evaluate((n) => {
    const L = [...document.querySelectorAll('span')].filter((e) => !e.children.length && e.textContent.trim() === n).map((e) => {
      let a = e, p = false; while (a && a !== document.body) { if (getComputedStyle(a).cursor === 'pointer') { p = true; break; } a = a.parentElement; }
      const r = e.getBoundingClientRect(); return p && r.y > 0 && r.y < 844 && r.x >= 0 && r.x < 390 ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }).filter(Boolean).sort((a, b) => b.y - a.y);
    return L[0] || null;
  }, name);
  if (!box) throw new Error('找不到行動：' + name);
  await page.mouse.click(box.x, box.y); await wait(450);
}
const card = (code) => top().locator(`[data-obj="${code}"]`);
const stateOf = (code) => card(code).getAttribute('data-state');
async function cardAct(code, text) { await card(code).locator('button.nui-row', { hasText: text }).first().click(); await wait(300); }
async function chip(text) { await top().locator('.nui-chip', { hasText: text }).first().click(); await wait(250); }
async function foot(text) { await top().locator('.nui-foot button', { hasText: text }).first().click(); await wait(300); }
async function row(text) { await top().locator('button.nui-row', { hasText: text }).first().click(); await wait(300); }
async function tileK(k) { await top().locator(`[data-k="${k}"]`).first().click(); await wait(200); }
async function topId() { return page.evaluate(() => { const o = [...document.querySelectorAll('.nui-ov')].pop(); if (!o) return null; const e = o.matches('[data-npl]') ? o : o.querySelector('[data-npl]'); return e ? e.getAttribute('data-npl') : null; }); }
async function noOverflow() { return page.evaluate(() => { const o = document.querySelector('.nui-ov:last-of-type .nui-sh') || document.body; return [...o.querySelectorAll('*')].every((e) => e.getBoundingClientRect().right <= 391); }); }
async function setMin(target) { const s = await snap(); if (target > s.min) await page.evaluate((m) => NeonHost.apply({ min: m }, 'test'), Math.min(240, target - s.min)); await wait(200); }

try {
  section('進入新霓市');
  await page.goto(BASE + '/os/NeonCity.dc.html');
  await ready();
  let s = await snap();
  eq([s.atHome, s.dist, s.min], [true, 'alley', 480], '新生活：早上 8 點在舊巷的家');
  const coin0 = s.coin;

  section('我的家：每個房間、每件家具');
  await act('我的家');
  eq(await topId(), 'home', '點「我的家」打開住宅');
  await shot('01-home-bedroom');
  const STATES = ['locked', 'ready', 'busy', 'cool', 'taken', 'lack', 'fix', 'closed', 'done'];
  const rooms = ['臥室', '客廳', '廚房', '浴室', '工作室', '陽台', '玄關'];
  let seen = 0, allValid = true, allHaveActs = true;
  for (const r of rooms) {
    await chip(r);
    const cards = await top().locator('[data-obj]').all();
    for (const c of cards) { const st = await c.getAttribute('data-state'); if (STATES.indexOf(st) < 0) allValid = false; if (!(await c.locator('button.nui-row').count())) allHaveActs = false; seen++; }
  }
  eq(seen, 28, '七個房間共 28 件家具');
  ok(allValid, '每件家具的狀態都是 9 種之一');
  ok(allHaveActs, '每件家具都有按鈕');
  ok(await noOverflow(), '住宅畫面沒有橫向溢出');
  await chip('臥室');
  s = await snap();
  await cardAct('HM-001', '整理床鋪');
  let s2 = await snap();
  eq([s2.mood - s.mood, s2.min - s.min], [3, 10], '整理床鋪：心情 +3、花 10 分');
  ok(await card('HM-001').locator('button.nui-row[disabled]', { hasText: '整理床鋪' }).count() === 1, '整理床鋪：今天做過就變灰');
  ok(/今天已經做過了/.test(await card('HM-001').innerText()), '變灰的按鈕寫出原因');
  await cardAct('HM-007', '關燈');
  ok(/現在關著/.test(await card('HM-007').innerText()), '電燈：關掉了');
  await cardAct('HM-007', '開燈');
  ok(/現在開著/.test(await card('HM-007').innerText()), '電燈：再打開');
  await chip('廚房');
  eq(await stateOf('HM-015'), 'lack', '冰箱是空的：缺少材料');
  await shot('02-home-kitchen');
  await chip('浴室');
  ok(/缺少材料（洗衣精）/.test(await card('HM-022').innerText()), '洗衣機沒有洗衣精：缺少材料');
  await chip('客廳');
  eq(await stateOf('HM-012'), 'locked', '沒有寵物：寵物床未解鎖');
  s = await snap();
  await cardAct('HM-008', '坐下來休息');
  s2 = await snap();
  ok(s2.mood > s.mood || s2.en > s.en, '沙發：真的有回精力或心情');

  section('公寓大堂（08:00 管理處還沒開）');
  await chip('公寓大堂');
  eq(await stateOf('AP-005'), 'closed', '管理處 08:00 暫停營業');
  ok(/暫停營業（營業時間 09:00–21:00）/.test(await card('AP-005').innerText()), '寫出營業時間');
  ok(/第 \d+ 天才要繳|第 26 天起/.test(await card('AP-005').innerText()) || (await card('AP-005').locator('button.nui-row[disabled]').count()) >= 1, '房租還沒到期：按鈕變灰');
  await shot('03-lobby-closed');
  // 垃圾分類（每天第一次 舊巷聲望 +1）
  s = await snap();
  await cardAct('AP-010', '分類今天的垃圾');
  const trash = await page.evaluate(() => NeonPlace.R.trashSet(NeonHost.snap().day));
  for (let i = 0; i < trash.length; i++) { await tileK('item-' + i); await tileK('bin-' + trash[i][1]); }
  await foot('完成（社區聲望 +1）');
  s2 = await snap();
  eq((s2.rep.alley || 0) - (s.rep.alley || 0), 1, '垃圾分類全對：舊巷聲望 +1');
  await closeAll();
  await act('我的家');
  await chip('公寓大堂');
  eq(await stateOf('AP-010'), 'done', '今天的垃圾分好了：完成');

  section('便利商店：買便當 → 結帳 → 背包');
  await chip('玄關');
  await cardAct('HM-028', '下樓去便利商店');
  eq(await topId(), 'store', '玄關「下樓去便利商店」打開舊巷便利商店');
  await shot('04-store');
  const stock0 = (await ext()).sh.s['cvs.bento'];
  await cardAct('OL-002', '看看便當和生鮮');
  await row('番茄蛋包飯便當');
  await foot('放進購物袋');
  await top().locator('.nui-x').first().click(); await wait(250);
  await cardAct('OL-001', '查看商品');
  await row('礦泉水');
  await foot('放進購物袋');
  await foot('結帳');
  eq(await topId(), 'checkout', '打開結帳');
  const priceB = await page.evaluate(() => NeonPlace.R.price('cvs.bento') + NeonPlace.R.price('cvs.water'));
  await shot('05-checkout');
  s = await snap();
  await foot('付款 ' + priceB + ' NC');
  eq(await topId(), 'receipt', '付款後顯示電子收據');
  await shot('06-receipt');
  s2 = await snap();
  eq(s.coin - s2.coin, priceB, '霓幣扣了 ' + priceB + ' NC（便當＋礦泉水）');
  eq([s2.inv['cvs.bento'], s2.inv['cvs.water']], [1, 1], '便當和礦泉水放進背包');
  let x = await ext();
  eq(x.sh.s['cvs.bento'], stock0 - 1, '店裡便當庫存少 1');
  eq(x.rc.length, 1, '消費紀錄 1 筆');
  await foot('完成');
  await closeAll();

  section('背包：吃掉便當');
  await act('背包');
  eq(await topId(), 'bag', '打開背包');
  await shot('07-bag');
  await row('番茄蛋包飯便當');
  s = await snap();
  await foot('吃一個');
  s2 = await snap();
  ok(s2.food > s.food, '吃了便當：飽食上升（' + s.food + ' → ' + s2.food + '）');
  ok(!s2.inv['cvs.bento'], '便當從背包拿掉了');
  await closeAll();

  section('打工：面試 → 打卡 → 五項工作 → 下班結算');
  await setMin(540);
  await act('我的家'); await chip('玄關'); await cardAct('HM-028', '下樓去便利商店');
  await cardAct('OL-007', '應徵店員');
  eq(await topId(), 'interview', '打開面試');
  const ans = await page.evaluate(() => { const x = NeonPlace.ext(), qs = NeonPlace.R.interviewQs(NeonHost.snap().day, x.job.iv[1] || 0); return qs.map((q) => NeonPlace.D.TXT.interview[q].ok); });
  for (let n = 0; n < 3; n++) await tileK('q' + n + '-' + ans[n]);
  await shot('08-interview');
  await foot('交出答案');
  x = await ext();
  ok(x.job.h > 0, '答對 3 題：錄取成為店員');
  await cardAct('OL-007', '上班打卡');
  eq(await topId(), 'shift', '打開店員工作面板');
  await row('班次 09:00–13:00');
  x = await ext();
  ok(!!x.job.cur && x.job.cur.s === 0, '打卡上班（09:00–13:00 班）');
  const minIn = (await snap()).min;
  await shot('09-shift');
  // 交班
  await row('確認交班紀錄'); await foot('確認交班');
  // 檢查庫存
  await row('檢查商品庫存');
  const low = await page.evaluate(() => { const x = NeonPlace.ext(), s = NeonHost.snap(); return NeonPlace.R.stockSet(x, s.day, x.job.cur.s).filter((it) => it.n < 3).map((it) => it.code); });
  for (const k of low) await tileK(k);
  await foot('確認');
  // 補貨小遊戲
  await row('補充飲料貨架');
  const rs = await page.evaluate(() => NeonPlace.peek().set);
  for (const it of rs) { await tileK(it.code); await tileK('shelf-' + it.shelf); }
  // 收銀小遊戲
  await row('接待顧客');
  const cus = await page.evaluate(() => NeonPlace.peek().list);
  for (let i = 0; i < cus.length; i++) {
    const cu = cus[i];
    if (i === 0) await shot('10-cashier');
    if (cu.k !== 'buy') { await tileK('opt-' + cu.ok); continue; }
    for (const k of Object.keys(cu.want)) for (let q = 0; q < cu.want[k]; q++) await tileK(k);
    await foot('第 2 步');
    await tileK('amt-' + cu.total);
    if (cu.chg) await tileK('chg-' + cu.cOpts.indexOf(cu.coins));
  }
  await foot('回到工作面板');
  // 整理環境
  await row('整理店內環境');
  for (let i = 0; i < 3; i++) await tileK('spot-' + i);
  x = await ext();
  eq(await page.evaluate(() => NeonPlace.R.shiftPct(NeonPlace.ext().job.cur)), 100, '五項工作都做完：完成度 100%');
  eq(x.job.cur.pf, cus.filter((c) => c.k === 'buy').length, '每位買東西的客人都是完美結帳');
  await shot('11-shift-done');
  s = await snap();
  eq(s.min - minIn, 205, '五項工作真的花了 205 分（打卡 ' + minIn + ' → ' + s.min + '）');
  const pay = await page.evaluate(() => NeonPlace.R.shiftPay(100, NeonPlace.ext().job.cur.pf));
  await foot('下班結算');
  s2 = await snap();
  eq(s2.coin - s.coin, pay, '下班結算 +' + pay + ' NC（320 × 100% ＋ 完美結帳）');
  eq(s2.min, 780, '時間推到班次結束 13:00');
  ok(s2.en < s.en, '上班扣了精力');
  x = await ext();
  ok(!x.job.cur && x.job.hist.length === 1, '這一班記進打工紀錄，不能重複領');
  await closeAll();

  section('停電、故障、叫維修');
  s = await snap();
  await page.evaluate((d) => NeonHost.apply({ flags: { 'city.blackout': d } }, 'test'), s.day);
  await act('我的家'); await chip('廚房');
  ok(/暫停營業（停電）/.test(await card('HM-015').innerText()), '停電：冰箱暫停營業（停電）');
  eq(await stateOf('HM-015'), 'closed', '停電：狀態是暫停營業');
  await shot('12-blackout');
  await chip('臥室');
  eq(await stateOf('HM-001'), 'ready', '停電：床鋪還是可以用');
  await closeAll();
  await page.evaluate(() => NeonHost.apply({ flags: { 'city.blackout': null, 'home.broken': 'tv' } }, 'test'));
  await act('我的家'); await chip('客廳');
  eq(await stateOf('HM-009'), 'fix', '電視壞了：需要維護');
  await shot('13-broken-tv');
  s = await snap();
  const fixCost = await page.evaluate(() => NeonPlace.D.FIX.tv[1]);
  await cardAct('HM-009', '叫師傅修電視');
  s2 = await snap();
  eq([s.coin - s2.coin, s2.min - s.min, s2.flags['home.broken'] || null], [fixCost, 60, null], '叫維修：扣 ' + fixCost + ' NC、花 60 分、修好了');
  eq(await stateOf('HM-009'), 'ready', '修好的電視：可使用');

  section('房租與輕鬆模式');
  await chip('公寓大堂');
  eq(await stateOf('AP-005'), 'ready', '14:00 管理處開著');
  await cardAct('AP-005', '房租與輕鬆模式');
  await chip('開（不收房租）');
  eq(await page.evaluate(() => NeonHost.opt('place.relax')), true, '輕鬆模式存在裝置設定');
  await top().locator('.nui-x').first().click(); await wait(250);
  ok(/輕鬆模式/.test(await card('AP-005').innerText()), '管理處寫出輕鬆模式不收房租');
  await cardAct('AP-005', '房租與輕鬆模式');
  await chip('關（照常收房租）');
  await top().locator('.nui-x').first().click(); await wait(250);

  section('霓幣不夠');
  s = await snap();
  let left = s.coin - 20;
  while (left > 0) { const d = Math.min(20000, left); await page.evaluate((v) => NeonHost.apply({ coin: -v }, 'test'), d); left -= d; }
  await closeAll(); await act('我的家'); await chip('公寓大堂');
  ok(/霓幣不夠（要 30 NC）/.test(await card('AP-009').innerText()), '只剩 20 NC：公共洗衣房寫「霓幣不夠（要 30 NC）」');
  ok(await card('AP-009').locator('button.nui-row[disabled]', { hasText: '投 30 NC' }).count() === 1, '投幣按鈕變灰不能點');
  eq(await stateOf('AP-009'), 'lack', '只剩 20 NC：洗衣房的卡片狀態不是「可使用」，而是缺少材料（霓幣不夠）');
  await card('AP-009').scrollIntoViewIfNeeded();
  await shot('14-no-coin');
  await page.evaluate(() => NeonHost.apply({ coin: 5000 }, 'test'));
  await closeAll();

  section('重新整理：進度都還在');
  const before = await ext(); const sb = await snap();
  await wait(1200);
  await page.reload();
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await wait(800);
  await page.getByText('繼續', { exact: false }).last().click();
  await ready();
  const after = await ext(); const sa = await snap();
  eq(sa.inv['cvs.water'], 1, '背包的礦泉水還在');
  eq(after.sh.s, before.sh.s, '便利商店庫存一樣');
  eq(after.rc.length, 1, '電子收據還在');
  eq([after.job.h > 0, after.job.hist.length], [true, 1], '店員身分和打工紀錄還在');
  eq(after.rent, before.rent, '房租進度一樣');
  eq(sa.coin, sb.coin, '霓幣一樣');
  await act('我的家'); await chip('臥室');
  ok(await card('HM-001').locator('button.nui-row[disabled]', { hasText: '整理床鋪' }).count() === 1, '整理床鋪的冷卻還在');
  await shot('15-after-reload');
  await closeAll();

  section('打卡連點：不會多做一個動作');
  await setMin(1050);
  await page.evaluate(() => NeonPlace.open.store()); await wait(400);
  await cardAct('OL-007', '上班打卡');
  eq(await topId(), 'shift', '打開店員工作面板');
  s = await snap();
  const rb = await top().locator('button.nui-row', { hasText: '班次 18:00–22:00' }).first().boundingBox();
  const px = rb.x + rb.width / 2, py = rb.y + rb.height / 2;
  await page.mouse.click(px, py);
  const hit = await page.evaluate(([x0, y0]) => { const e = document.elementFromPoint(x0, y0); return e ? !!e.closest('.nui-bd') : true; }, [px, py]);
  ok(!hit, '打卡後新畫面的內容暫時不接受點擊（同位置的新按鈕點不到）');
  await page.mouse.click(px, py); await wait(700);
  x = await ext(); s2 = await snap();
  ok(!!x.job.cur && x.job.cur.s === 2, '連點打卡：打卡上 18:00 班');
  eq([s2.min, !!x.job.cur.br], [1080, false], '連點的第二下沒有打到「休息一下」（時間只推到 18:00）');
  eq(await topId(), 'shift', '連點的第二下沒有打開別的畫面');
  await row('確認交班紀錄'); await foot('確認交班');
  x = await ext(); ok(!!x.job.cur.t.ho, '做了交班（完成度 10%）');

  section('打卡後直接睡覺：隔天只能照做完的部分結算');
  await closeAll();
  await page.getByText('睡覺', { exact: true }).last().click(); await wait(800);
  await page.getByText('睡覺 · 進入第', { exact: false }).last().click(); await wait(4000);
  for (let i = 0; i < 12; i++) { s = await snap(); if (s.scr === 'city' && s.day === s2.day + 1) break; await wait(1000); const b = page.getByText('繼續', { exact: false }); if (await b.count()) await b.last().click().catch(() => {}); }
  s = await snap();
  eq(s.day, s2.day + 1, '睡到隔天');
  await closeAll();
  await page.evaluate(() => NeonPlace.open.store()); await wait(400);
  await row('上一班');
  eq(await topId(), 'shift', '打開沒結算的那一班');
  ok(await top().locator('.nui-foot button[disabled]', { hasText: '快速完成' }).count() === 1, '跨日的班：快速完成變灰');
  ok(/班次已經過了，只能照做完的部分結算/.test(await top().innerText()), '寫出原因：只能照做完的部分結算');
  await shot('16-stale-shift');
  s = await snap();
  await foot('下班結算');
  s2 = await snap(); x = await ext();
  eq([s2.coin - s.coin, s2.min - s.min], [32, 0], '補結算只拿 10% 的 32 NC，不推進時間');
  ok(s2.en < s.en, '補結算照完成度扣精力（' + s.en + ' → ' + s2.en + '）');
  ok(!x.job.cur && x.job.hist[x.job.hist.length - 1][4] === 0, '記成一般結算，不是快速完成');
  await closeAll();

  section('班次結束後才回來：不能快速完成、不能再做工作、不白拿時間');
  await setMin(540);
  await page.evaluate(() => NeonPlace.open.store()); await wait(400);
  await cardAct('OL-007', '上班打卡');
  await row('班次 09:00–13:00'); await wait(600);
  await row('確認交班紀錄'); await foot('確認交班');
  s = await snap();
  eq(s.min, 555, '確認交班花了 15 分');
  await closeAll();
  await setMin(780); await setMin(810);
  await page.evaluate(() => NeonPlace.open.store()); await wait(400);
  await cardAct('OL-007', '工作面板');
  eq(await topId(), 'shift', '打開工作面板');
  ok(await top().locator('.nui-foot button[disabled]', { hasText: '快速完成' }).count() === 1, '13:30（班次已經結束）：快速完成變灰');
  ok(await top().locator('button.nui-row[disabled]', { hasText: '檢查商品庫存' }).count() === 1, '班內工作也變灰');
  ok(/班次時間已經結束（13:00）/.test(await top().innerText()), '寫出原因：班次時間已經結束');
  await shot('17-late-shift');
  s = await snap();
  await foot('下班結算');
  s2 = await snap(); x = await ext();
  eq([s2.coin - s.coin, s2.min - s.min], [32, 0], '只照做完的 10% 拿 32 NC，時間不再推進');
  ok(s2.en < s.en, '照完成度扣精力');
  ok(!x.job.cur, '這班結算完了');
  await closeAll();

  section('房租到期：第 27 天在管理處繳第 2 期');
  x = await ext(); s = await snap();
  eq(x.rent.p, 1, '還沒繳過第 2 期');
  await page.evaluate(() => sessionStorage.setItem('npl-e2e-patch', JSON.stringify({ day: 27, min: 600 })));
  await page.reload();
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await wait(800);
  await page.getByText('繼續', { exact: false }).last().click();
  await ready();
  s = await snap();
  eq([s.day, s.min], [27, 600], '時間到了第 27 天 10:00');
  if (s.coin < 6000) { await page.evaluate((v) => NeonHost.apply({ coin: v }, 'test'), 6000 - s.coin); s = await snap(); }
  await closeAll(); await act('我的家'); await chip('公寓大堂');
  ok(/第 2 期/.test(await card('AP-005').innerText()), '管理處寫出第 2 期房租');
  await shot('18-rent-due');
  await cardAct('AP-005', '繳第 2 期房租 5000 NC');
  s2 = await snap(); x = await ext();
  eq([s.coin - s2.coin, x.rent.p], [5000, 2], '繳房租：扣 5000 NC，進度到第 2 期');
  ok(await card('AP-005').locator('button.nui-row[disabled]', { hasText: '房租' }).count() >= 1, '繳完後同一期不能再繳（按鈕變灰）');
  await shot('19-rent-paid');
  await closeAll(); await wait(1200);
  await page.reload();
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await wait(800);
  await page.getByText('繼續', { exact: false }).last().click();
  await ready();
  x = await ext();
  eq([x.rent.p, x.rent.log.length > 0], [2, true], '重新整理後房租進度與繳費紀錄還在');

  section('頁面沒有錯誤');
  eq(errors, [], '沒有 pageerror');
} catch (e) {
  fail++; console.log('  ✗ 測試中斷：' + (e && e.stack || e));
  try { await page.screenshot({ path: OUT + 'zz-error.png' }); } catch (e2) {}
}
await browser.close(); srv.close();
console.log(`\n共 ${pass} 過、${fail} 失敗`);
process.exit(fail ? 1 : 0);
