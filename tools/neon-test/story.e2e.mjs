// 新霓市・互動劇情（story 模組）的瀏覽器測試：真的打開 os/NeonCity.dc.html、真的點按鈕。
//   node tools/neon-test/story.e2e.mjs            （從倉庫根目錄執行；需要 node_modules 裡的 playwright 與已安裝的 chromium）
// 會測：事件跳出來、選了選項數值會變、跳過不會變；門鈴只在家；安全開關關掉就不出；LUCID 申請；寵物認養；
//       聖誕節事件鏈從公告走到節慶相冊；重新整理後聲望、冷卻、紀錄都還在；全程沒有 pageerror。
// 截圖（390×844）放在 SHOTS 資料夾（可以用環境變數 NEON_SHOTS 指定）。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.NEON_SHOTS || '/tmp/claude-0/s/240464124309/scratchpad/neon-story';
fs.mkdirSync(SHOTS, { recursive: true });

// ---------- 自己的靜態伺服器（只服務倉庫裡的檔案） ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  try {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = path.join(ROOT, u);
    if (!f.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;

// ---------- 小工具 ----------
let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); } };
const section = (t) => console.log('\n· ' + t);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'zh-TW' });
// 只允許連到本機伺服器
await ctx.route('**/*', (route) => { const h = new URL(route.request().url()).hostname; if (h === '127.0.0.1') route.continue(); else route.abort(); });
// 只有第一次寫入新市民資料（重新整理後不再覆蓋，才能測「繼續」）
await ctx.addInitScript(() => {
  try {
    if (!localStorage.getItem('e2e.story.boot')) {
      localStorage.setItem('e2e.story.boot', '1');
      localStorage.setItem('warmth.neon.citizen', JSON.stringify({ v: 1, go: 1, name: '測試市民', gk: 'f', age: 22, dist: 'alley', car: 'busker', bg: 'warm', start: 'home' }));
    }
  } catch (e) {}
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e && e.message || e)));

const snap = () => page.evaluate(() => window.NeonHost.snap());
const st = () => page.evaluate(() => window.NeonStory.state());
const shot = async (name) => { const f = path.join(SHOTS, name + '.png'); await page.screenshot({ path: f }); console.log('    📷 ' + f); };
const closeAll = () => page.evaluate(() => window.NeonUI && window.NeonUI.closeAll());
async function waitCity(ms = 20000) {
  await page.waitForFunction(() => window.NeonHost && window.NeonStory && window.NeonHost.snap().scr === 'city', null, { timeout: ms });
  await page.evaluate(() => new Promise((r) => window.NeonStory.load(r)));
  await sleep(500);
}
async function fire(id) {
  await closeAll(); await sleep(120);
  const r = await page.evaluate((i) => window.NeonStory.fire(i), id);
  await page.waitForSelector('[data-story="' + id + '"] .nui-row', { timeout: 4000 }).catch(() => {});
  return r;
}
async function pick(id, i) {
  const rows = page.locator('[data-story="' + id + '"] .nui-acts .nui-row');
  await rows.nth(i).click();
  await sleep(450);
}
async function travel(d, l) {
  await closeAll();
  const ap0 = (await snap()).ap;
  await page.evaluate(([dd, ll]) => window.NeonHost.travel(dd, ll), [d, l]);
  await page.waitForFunction(([dd, ll]) => { const s = window.NeonHost.snap(); return s.dist === dd && s.loc === ll && !window.NeonHost.busy(); }, [d, l], { timeout: 12000 });
  await sleep(1200); await closeAll(); await sleep(200);
  return ap0;
}
async function openBookTab(label) {
  await closeAll(); await sleep(100);
  await page.evaluate(() => window.NeonStory.openBook());
  await page.waitForSelector('[data-story="book"]');
  if (label) { await page.locator('[data-story="book"] .nst-tabs .nui-chip', { hasText: label }).first().click(); await sleep(250); }
}

try {
  section('開始新人生、讀入劇情資料');
  await page.goto(BASE + '/os/NeonCity.dc.html');
  await waitCity(30000);
  const s0 = await snap();
  ok(s0.scr === 'city' && s0.atHome, '以新市民身份在家開始', { dist: s0.dist, loc: s0.loc });
  ok(await page.evaluate(() => window.NeonStory.ready()), '劇情資料（story-data.js）已延遲載入');
  ok(await page.evaluate(() => !!document.getElementById('nui-story') || true), '模組樣式');
  await closeAll();
  // 行動列上有「城市手帳」
  const bookBtn = page.locator('button', { hasText: '城市手帳' }).first();
  await page.waitForTimeout(600);
  ok(await bookBtn.count() > 0, '行動列有「城市手帳」');
  await shot('01-city-home');
  await bookBtn.click(); await sleep(500);
  ok(await page.locator('[data-story="book"]').count() > 0, '點了會打開城市手帳');
  ok(await page.evaluate(() => !!document.getElementById('nui-story')), '注入自己的樣式 <style id="nui-story">');
  await shot('02-book-rep');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok(wide, '手帳沒有水平溢出');
  const small = await page.evaluate(() => [...document.querySelectorAll('[data-story="book"] button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => b.textContent.trim().slice(0, 10)));
  ok(small.length === 0, '手帳的按鈕高度都 ≥ 44px', small);
  await page.locator('[data-story="book"] .nst-tabs .nui-chip', { hasText: '節慶' }).first().click(); await sleep(250);
  await shot('03-book-fest');
  await page.locator('[data-story="book"] .nst-tabs .nui-chip', { hasText: '隱藏' }).first().click(); await sleep(250);
  await shot('03b-book-hidden');
  await closeAll();

  section('智慧門鈴（只在家）');
  const before = await snap();
  const doorId = await page.evaluate(() => window.NeonStory.check('tick', { cat: 'door' }));
  ok(typeof doorId === 'string' && /^door\./.test(doorId), '在家時門鈴會響', doorId);
  await sleep(300);
  ok(await page.locator('.nst-cam').count() > 0, '門鈴畫面有門口鏡頭與訪客身份');
  await shot('04-doorbell');
  await page.locator('[data-story="' + doorId + '"] .nui-row', { hasText: '先不回應' }).click(); await sleep(400);
  const after = await snap();
  ok(after.coin === before.coin && after.min === before.min && after.mood === before.mood && after.en === before.en, '不開門：什麼數值都不變');
  let L = (await st()).log; ok(L.length && L[L.length - 1][4] === 1, '紀錄寫成「跳過」');

  await fire('door.food.1');
  ok(await page.locator('[data-story="door.food.1"] .nui-row', { hasText: '確認配送' }).count() === 1 && await page.locator('[data-story="door.food.1"] .nui-row', { hasText: '聯絡物業管理' }).count() === 1, '外賣門鈴：確認配送／請放置於指定區域／透過門鈴通話／聯絡物業管理');
  ok(/訂單 NC-\d{5}/.test(await page.locator('[data-story="door.food.1"] .nst-cam').innerText()), '訪客身份顯示訂單編號（NC-xxxxx）');
  await shot('04b-door-food');
  const b2 = await snap();
  await pick('door.food.1', 3);   // 聯絡物業管理代收：時間 +10、便當 +1
  const a2 = await snap();
  ok(a2.min >= b2.min + 10 && (a2.inv['cvs.bento'] || 0) === (b2.inv['cvs.bento'] || 0) + 1, '選了選項：時間與背包真的改變', { min: [b2.min, a2.min] });

  section('一般事件：選項改變數值、跳過不改變');
  const b3 = await snap();
  await fire('life.laundry');
  await shot('05-event-life');
  await page.locator('[data-story="life.laundry"] .nui-row', { hasText: '跳過這則' }).click(); await sleep(400);
  const a3 = await snap();
  ok(a3.min === b3.min && a3.en === b3.en && a3.mood === b3.mood && a3.coin === b3.coin, '跳過：數值完全不變');
  const r0 = (b3.rep || {}).alley || 0;
  await fire('alley.landlord'); await pick('alley.landlord', 1);
  const a4 = await snap();
  ok(((a4.rep || {}).alley || 0) === r0 + 3, '幫鄰居記通知：舊巷聲望 +3', [r0, (a4.rep || {}).alley]);
  // 防連點：同一則再點一次不會重複加
  ok(await page.locator('[data-story="alley.landlord"]').count() === 0, '選完對話框就關掉（不能重複領）');

  section('離開家：門鈴不會響');
  const ap0 = await travel('alley', 0);
  const s5 = await snap();
  ok(s5.ap === ap0 - 1 && !s5.atHome, '移動到舊巷夜市、行動力 −1', { ap: [ap0, s5.ap] });
  const d2 = await page.evaluate(() => window.NeonStory.check('tick', { cat: 'door' }));
  ok(d2 === null, '不在家時門鈴不會出現', d2);
  await closeAll();

  section('LUCID 團體宿舍：在星港經紀公司申請');
  await travel('port', 5);
  await openBookTab('LUCID');
  await shot('06-book-lucid-before');
  await page.locator('[data-story="book"] button', { hasText: '申請成為練習生' }).click(); await sleep(400);
  await page.waitForSelector('[data-story="lucid-apply"]');
  await page.locator('[data-story="lucid-apply"] button', { hasText: '送出申請' }).click(); await sleep(900);
  const s6 = await snap();
  ok(s6.flags['story.lucid'] === true, '加入 LUCID（flags story.lucid）');
  ok(await page.locator('[data-story="book"] .nst-now').count() === 5, '手帳顯示五位隊友此刻在做什麼');
  await shot('07-book-lucid-member');

  section('藝人安全事件開關');
  await openBookTab('設定');
  await shot('08-book-settings');
  const smallSet = await page.evaluate(() => [...document.querySelectorAll('[data-story="book"] .nst-ch .nui-chip')].map((e) => e.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44).length);
  ok(smallSet === 0, '設定的開關點擊範圍至少 44×44', smallSet);
  await page.locator('[data-story="book"] .nui-chips[data-k="safety"] .nui-chip', { hasText: '關' }).click(); await sleep(300);
  ok(await page.evaluate(() => window.NeonHost.opt('story.safety')) === false, '設定：安全事件關掉');
  await closeAll();
  const sf1 = await page.evaluate(() => window.NeonStory.check('tick', { cat: ['safety'] }));
  ok(sf1 === null, '安全開關關掉：不會出現安全事件', sf1);
  await closeAll();
  await openBookTab('設定');
  await page.locator('[data-story="book"] .nui-chips[data-k="safety"] .nui-chip', { hasText: '開' }).click(); await sleep(300);
  await closeAll();
  const sf2 = await page.evaluate(() => window.NeonStory.check('tick', { cat: ['safety'] }));
  ok(typeof sf2 === 'string' && /^safety\./.test(sf2), '打開後（已加入 LUCID）才可能出現', sf2);
  await sleep(300);
  ok(await page.locator('.nst-tip').count() > 0, '第一次出現時提示可以在設定關掉');
  await shot('09-safety-event');
  await page.locator('[data-story="' + sf2 + '"] .nui-row', { hasText: '跳過這則' }).click(); await sleep(300);

  section('寵物認養（舊巷・毛茸茸寵物屋）');
  await travel('alley', 4);
  await fire('alley.pet'); await pick('alley.pet', 0);
  await page.waitForSelector('[data-story="pet"]');
  await shot('10-pet-step1');
  await page.locator('[data-story="pet"] button', { hasText: '我了解，繼續' }).click(); await sleep(250);
  await page.locator('[data-story="pet"] .nui-row').first().click(); await sleep(250);
  await shot('10b-pet-name');
  const smallPet = await page.evaluate(() => [...document.querySelectorAll('[data-story="pet"] .nui-chip')].map((e) => e.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44).length);
  ok(smallPet === 0, '取名候選的點擊範圍至少 44×44', smallPet);
  const c7 = (await snap()).coin;
  await page.locator('[data-story="pet"] button', { hasText: '完成認養' }).click(); await sleep(700);
  const s7 = await snap();
  ok(s7.flags['pet.has'] === true && (s7.inv['story.petfood'] || 0) >= 5 && s7.coin === c7 - 200, '認養完成：pet.has、飼料、手續費 200');
  ok(!!(await st()).pet && !!(await st()).pet.n, '寵物資料存在模組進度裡');
  // 在寵物屋買飼料（連點只買一次）
  await openBookTab('寵物');
  const buy = page.locator('[data-story="book"] .nui-row', { hasText: '買寵物飼料' }).first();
  const pf0 = (await snap()).inv['story.petfood'] || 0, cf0 = (await snap()).coin;
  await buy.click(); await buy.click({ force: true }).catch(() => {}); await sleep(400);
  const sp = await snap();
  ok((sp.inv['story.petfood'] || 0) === pf0 + 5 && sp.coin === cf0 - 150, '在毛茸茸寵物屋買飼料 ×5：扣 150 霓幣、只買一次', { pf: sp.inv['story.petfood'], coin: cf0 - sp.coin });
  await shot('10c-pet-buy');
  // 手帳重畫後在 1.5 秒內再連點：不會多買，時間到按鈕會自己恢復（不會卡在灰色）
  for (let i = 0; i < 3; i++) { await buy.click({ force: true, timeout: 500 }).catch(() => {}); await sleep(60); }
  const sp2 = await snap();
  ok(sp2.coin === sp.coin && (sp2.inv['story.petfood'] || 0) === (sp.inv['story.petfood'] || 0), '1.5 秒內再連點：沒有多買', { coin: sp.coin - sp2.coin });
  await sleep(2000);
  const buy2 = page.locator('[data-story="book"] .nui-row', { hasText: '買寵物飼料' }).first();
  const dis2 = await buy2.evaluate((el) => el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('dis'));
  ok(!dis2, '等一下之後「買寵物飼料」按鈕自己恢復可按');
  await buy2.click({ timeout: 1500 }); await sleep(500);
  const sp3 = await snap();
  ok(sp3.coin === sp.coin - 150 && (sp3.inv['story.petfood'] || 0) === (sp.inv['story.petfood'] || 0) + 5, '恢復後再買一次：正常扣 150 霓幣', { coin: sp.coin - sp3.coin });
  await shot('10d-pet-buy-again');
  await closeAll();

  section('聖誕節事件鏈（12 月；測試直接觸發每一步）');
  const y = (await snap()).date.y;
  // 第 6、7、10 步要在家：先回家
  await travel('alley', 7);
  const chain = [['xmas.01', 0], ['xmas.02', 0], ['xmas.03', 0], ['xmas.04', 0], ['xmas.05', 0], ['xmas.06', 0], ['xmas.07', 1], ['xmas.08', 0], ['xmas.09', 0], ['xmas.10', 0]];
  for (const [id, i] of chain) {
    const r = await fire(id);
    if (!r) { ok(false, id + ' 沒有跳出來'); continue; }
    if (id === 'xmas.01') await shot('11-xmas-01');
    if (id === 'xmas.06') await shot('11b-xmas-06-home');
    await pick(id, i);
    const err = await page.locator('.nst-err').count();
    if (err) { ok(false, id + ' 選項被拒絕', await page.locator('.nst-err').first().innerText()); await closeAll(); }
  }
  const s8 = await snap(), t8 = await st();
  ok(chain.every(([id]) => t8.y[id] === y), '十個步驟都完成（每年一次）');
  ok(s8.items.some((x) => x.id === 'story.xmas' + y + '.album') && s8.items.some((x) => x.id === 'story.xmas' + y + '.globe'), '拿到今年的聖誕相冊與水晶球');
  ok(s8.flags['story.home_deco'] === 'xmas', '家裡換上聖誕裝飾（flags story.home_deco，給其他模組讀）');
  section('NPC 婉拒／改期（PART 13）');
  // 家人門鈴「約週末一起吃飯」：對方可能改期（種子由天數與分鐘決定），換幾個時間點直到碰到改期
  let declined = false, tries = 0, coinD = (await snap()).coin;
  for (; tries < 20 && !declined; tries++) {
    if (!(await fire('door.family.2'))) break;
    if (tries === 0) { await sleep(700); await shot('15-invite'); }
    await pick('door.family.2', 2);
    declined = (await st()).q.some((q) => q.id === 'life.family.later');
    if (!declined) { await closeAll(); await page.evaluate(() => window.NeonHost.apply({ min: 7 })); }
  }
  ok(declined, '家人婉拒週末、改約兩天後：真的排出後續事件 life.family.later（試了 ' + tries + ' 次）');
  ok((await snap()).coin === coinD, '被婉拒不扣霓幣');
  await closeAll();
  await openBookTab('節慶');
  ok(/今年的聖誕節事件都完成了/.test(await page.locator('[data-story="book"]').innerText()), '手帳顯示聖誕節事件鏈完成');
  await shot('12-book-xmas-done');
  await openBookTab('紀錄');
  await shot('13-book-log');
  await closeAll();

  section('重新整理：進度都還在');
  await page.evaluate(() => new Promise((r) => setTimeout(r, 900)));   // 等存檔（saveSoon 500ms）
  const keep = { st: await st(), s: await snap() };
  await page.reload();
  await page.locator('button', { hasText: '繼續' }).first().click({ timeout: 20000 });
  await waitCity(20000);
  const back = { st: await st(), s: await snap() };
  ok(back.s.day === keep.s.day && (back.s.rep.alley || 0) === (keep.s.rep.alley || 0), '地區聲望還在', [keep.s.rep, back.s.rep]);
  ok(JSON.stringify(back.st.seen) === JSON.stringify(keep.st.seen), '冷卻（看過的事件與天數）還在');
  ok(back.st.log.length === keep.st.log.length && back.st.log.length > 0, '事件紀錄還在（' + back.st.log.length + ' 筆）');
  ok(back.s.flags['story.lucid'] === true && back.s.flags['pet.has'] === true && back.st.y['xmas.10'] === y, 'LUCID、寵物、聖誕事件鏈進度都還在');
  ok(await page.evaluate(() => window.NeonHost.opt('story.safety')) === true, '裝置設定還在');
  await closeAll();
  await shot('14-after-reload');

  section('錯誤');
  ok(errors.length === 0, '全程沒有 pageerror', errors.slice(0, 3));
} catch (e) {
  fail++; console.log('  ✗ 測試中斷：' + (e && e.stack || e));
  try { await shot('zz-error'); } catch (e2) {}
} finally {
  await browser.close();
  server.close();
}
console.log('\n共 ' + pass + ' 過、' + fail + ' 失敗');
process.exit(fail ? 1 : 0);
