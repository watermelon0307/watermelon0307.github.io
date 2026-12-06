// 新霓市・成長模組（os/neon/growth.js）瀏覽器端到端測試
// 用法（在 repo 根目錄）：node tools/neon-test/growth.e2e.mjs
// 真的點：城市選單 → 技能樹（練習、連點、每天 3 次、休息提醒、缺材料、霓幣不夠、太晚、太累→去睡覺、里程碑領獎、專精）、
//         衣櫃（預覽、換上、穿搭存檔與刪除、不在家不能換）、冰箱與保存（睡兩晚→到期提醒→過期→丟掉）、重新整理後進度都還在。
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = (process.env.NEON_SHOTS || path.join(process.env.TMPDIR || '/tmp', 'neon-growth')).replace(/\/?$/, '/');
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
  if (!sessionStorage.getItem('ngr-e2e')) {
    sessionStorage.setItem('ngr-e2e', '1');
    localStorage.setItem('warmth.neon.citizen', JSON.stringify({ v: 1, go: 1, name: '測試市民', gk: 'f', age: 22, dist: 'alley', car: 'busker', bg: 'warm', start: 'home' }));
  }
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));

const wait = (ms) => page.waitForTimeout(ms);
const snap = () => page.evaluate(() => NeonHost.snap());
const ext = () => page.evaluate(() => NeonGrowth.ext());
const skill = (k) => page.evaluate((kk) => NeonHost.skills().find((s) => s.k === kk), k);
const shot = async (n) => { await wait(350); await page.screenshot({ path: OUT + n + '.png' }); };
const top = () => page.locator('.nui-ov').last();
async function ready() {
  await page.waitForFunction(() => window.NeonHost && window.NeonGrowth && NeonHost.snap().scr === 'city', null, { timeout: 30000 });
  await wait(1800);
}
async function closeAll() { for (let i = 0; i < 12 && (await page.locator('.nui-ov').count()); i++) { await top().locator('.nui-x').first().click(); await wait(260); } }
// 故事面板上的行動按鈕（模組入口）
async function act(name) {
  const vp = page.viewportSize();
  const box = await page.evaluate(([n, w, hh]) => {
    const L = [...document.querySelectorAll('span')].filter((e) => !e.children.length && e.textContent.trim() === n).map((e) => {
      let a = e, p = false; while (a && a !== document.body) { if (getComputedStyle(a).cursor === 'pointer') { p = true; break; } a = a.parentElement; }
      if (p && a.scrollIntoView) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = e.getBoundingClientRect(); return p && r.y > 0 && r.y < hh && r.x >= 0 && r.x < w ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }).filter(Boolean).sort((a, b) => b.y - a.y);
    return L[0] || null;
  }, [name, vp.width, vp.height]);
  if (!box) throw new Error('找不到行動：' + name);
  await page.mouse.click(box.x, box.y); await wait(450);
}
async function row(text) { await top().locator('button.nui-row', { hasText: text }).first().click(); await wait(320); }
async function chip(text) { await top().locator('.nui-chip', { hasText: text }).first().click(); await wait(250); }
async function topId() { return page.evaluate(() => { const o = [...document.querySelectorAll('.nui-ov')].pop(); if (!o) return null; const e = o.querySelector('[data-ngr]'); return e ? e.getAttribute('data-ngr') : null; }); }
async function noOverflow() { const w = page.viewportSize().width; return page.evaluate((vw) => { const o = [...document.querySelectorAll('.nui-ov')].pop(); if (!o) return true; const sh = o.querySelector('.nui-sh'), r0 = sh.getBoundingClientRect(); return r0.left >= -1 && r0.right <= vw + 1 && [...sh.querySelectorAll('*')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.right <= r0.right + 1 && r.left >= r0.left - 1); }); }, w); }
// 所有按鈕的點擊範圍至少 44px 高
async function tall() { return page.evaluate(() => { const o = [...document.querySelectorAll('.nui-ov')].pop(); return [...o.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => [b.textContent.trim().slice(0, 10), Math.round(b.getBoundingClientRect().height)]).filter((x) => x[1] < 40); }); }
const pr = (k) => top().locator(`[data-pr="${k}"]`);
async function practice(k) { await pr(k).locator('button.nui-row').first().click(); await wait(650); }
const give = (fx) => page.evaluate((f) => NeonHost.apply(f, 'test'), fx);
async function addXp(k, n) { while (n > 0) { const d = Math.min(60, n); await give({ skill: { [k]: d } }); n -= d; } await wait(150); }
async function sleepOnce() { const d = (await snap()).day; await page.evaluate(() => { NeonUI.closeAll(); return NeonHost.sleep(); }); await page.waitForFunction((d0) => NeonHost.snap().day === d0 + 1 && !NeonHost.busy(), d, { timeout: 15000 }); await wait(700); }

try {
  section('進入新霓市');
  await page.goto(BASE + '/os/NeonCity.dc.html');
  await ready();
  let s = await snap();
  eq([s.atHome, s.dist, s.min], [true, 'alley', 480], '新生活：早上 8 點在舊巷的家');
  eq((await ext()).pr, { d: 0, c: {}, st: 0 }, '全新的存檔：模組進度是空的也能跑');

  section('城市選單');
  await act('城市選單');
  const menuText = await top().innerText();
  ok(/技能樹/.test(menuText) && /衣櫃/.test(menuText) && /冰箱與保存/.test(menuText), '城市選單裡有技能樹、衣櫃、冰箱與保存');
  await shot('01-menu');
  await row('技能樹');
  eq(await topId(), 'skills', '點「技能樹」打開總覽');
  eq(await top().locator('[data-skill]').count(), 12, '12 種技能都列出來');
  ok(/離下一級還差 12 經驗/.test(await top().innerText()), '寫出離下一級還差多少');
  ok(await noOverflow(), '技能樹總覽沒有橫向溢出');
  eq(await tall(), [], '技能樹總覽：按鈕都夠大');
  await shot('02-skills');

  section('練習：語言（背單字，哪裡都可以、免費）');
  await top().locator('[data-skill="lang"]').click(); await wait(350);
  eq(await topId(), 'skill', '點「語言」打開技能頁');
  eq(await top().locator('[data-pr]').count(), 4, '語言有 4 個練習');
  ok(/地點：城裡哪裡都可以/.test(await pr('words').innerText()) && /30 分・精力 −3/.test(await pr('words').innerText()) && /經驗 \+10/.test(await pr('words').innerText()), '練習卡寫出地點、時間、精力、經驗');
  eq(await pr('talk').getAttribute('data-ok'), '0', '「語言交換」要到學習類的地點，在家是灰的');
  ok(/要到學習類的地點/.test(await pr('talk').innerText()), '變灰的練習寫出原因');
  ok(await noOverflow(), '技能頁沒有橫向溢出');
  eq(await tall(), [], '技能頁：按鈕都夠大');
  await shot('03-skill-lang');
  s = await snap();
  // 連點：同一顆按鈕快速點兩下，再點重畫後同位置的新按鈕
  await pr('words').locator('button.nui-row').first().scrollIntoViewIfNeeded(); await wait(200);
  const b0 = await pr('words').locator('button.nui-row').first().boundingBox();
  await page.mouse.click(b0.x + b0.width / 2, b0.y + b0.height / 2);
  await page.mouse.click(b0.x + b0.width / 2, b0.y + b0.height / 2);
  await page.mouse.click(b0.x + b0.width / 2, b0.y + b0.height / 2);
  await wait(700);
  let s2 = await snap();
  eq([s2.skill.lang, s2.min - s.min, Math.round(s.en - s2.en)], [10, 30, 5], '連點三下只算一次：經驗 +10、過 30 分、精力少 5（花 3＋時間自然消耗）');
  eq((await ext()).pr.c.lang, 1, '今天練了 1 次');
  ok(/練完了：語言經驗 \+10/.test(await top().innerText()), '練完有結果訊息');
  await practice('words'); await practice('words');
  s2 = await snap();
  eq([s2.skill.lang, (await ext()).pr.c.lang], [30, 3], '練滿 3 次：經驗 30');
  eq(await pr('words').getAttribute('data-ok'), '0', '第 4 次：按鈕變灰');
  ok(/今天已經練 3 次了，明天再來/.test(await pr('words').innerText()), '寫出「今天已經練 3 次了」');
  await pr('words').locator('button.nui-row').first().click({ force: true }).catch(() => {}); await wait(300);
  eq((await snap()).skill.lang, 30, '硬點變灰的按鈕也不會多算');
  ok(/休息一下再繼續/.test(await top().innerText()) && /連續練了 3 次/.test(await top().innerText()), '連續練 3 次：提醒休息');
  await top().locator('.nui-bd').evaluate((e) => { e.scrollTop = 0; }); await shot('04-rest-hint');
  s = await snap();
  await row('休息 15 分鐘');
  s2 = await snap();
  eq([s2.min - s.min, (await ext()).pr.st], [15, 0], '休息 15 分鐘：時間過 15 分，連續次數歸零');
  ok(!/休息一下再繼續/.test(await top().innerText()), '休息後提醒消失');

  section('練習：料理（要材料）、繪畫（要霓幣）');
  await closeAll();
  await page.evaluate(() => NeonGrowth.open.skill('cook')); await wait(350);
  eq(await pr('knife').getAttribute('data-ok'), '0', '沒有青菜：練刀工是灰的');
  ok(/缺少材料：青菜/.test(await pr('knife').innerText()), '寫出缺少材料：青菜');
  await shot('05-cook-lack');
  await give({ inv: { 'food.veg': 2 } }); await closeAll();
  await page.evaluate(() => NeonGrowth.open.skill('cook')); await wait(350);
  eq(await pr('knife').getAttribute('data-ok'), '1', '有青菜了：可以練');
  await practice('knife');
  s2 = await snap();
  eq([s2.skill.cook, s2.inv['food.veg']], [18, 1], '練刀工：經驗 +18、用掉一把青菜');
  eq((await ext()).f.b['food.veg'], [[1, 1]], '保存期限的紀錄跟著扣一把');
  await closeAll();
  s = await snap();
  for (let c = s.coin - 5; c > 0; c -= 20000) await give({ coin: -Math.min(20000, c) });
  eq((await snap()).coin, 5, '（測試準備）霓幣剩 5');
  await page.evaluate(() => NeonGrowth.open.skill('paint')); await wait(350);
  eq(await pr('color').getAttribute('data-ok'), '0', '只剩 5 NC：調色練習（材料費 20 NC）是灰的');
  ok(/霓幣不夠/.test(await pr('color').innerText()), '寫出霓幣不夠');
  await give({ coin: 3000 }); await closeAll();

  section('里程碑與專精');
  await addXp('code', 192);
  await page.evaluate(() => NeonGrowth.open.skill('code')); await wait(350);
  eq((await skill('code')).lv, 5, '程式剛好 192 經驗：LV.5');
  eq(await top().locator('[data-mile="5"]').getAttribute('data-st'), 'ready', 'LV.5 里程碑可以領');
  eq(await top().locator('[data-mile="10"]').getAttribute('data-st'), 'lock', 'LV.10 還沒到');
  ok(await top().locator('[data-mile="10"]').isDisabled(), '還沒到的里程碑不能點');
  ok(/初學者/.test(await top().locator('.nui-h').innerText()), '標題顯示稱號「初學者」');
  ok(await top().locator('[data-spec="a"]').isDisabled() && /到 LV.10 才能選專精/.test(await top().locator('[data-spec="a"]').innerText()), 'LV.5 還不能選專精（寫原因）');
  await top().locator('[data-mile="5"]').scrollIntoViewIfNeeded(); await shot('06-milestone-ready');
  const mb = await top().locator('[data-mile="5"]').boundingBox();
  await page.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2); await page.mouse.click(mb.x + mb.width / 2, mb.y + mb.height / 2); await wait(700);
  s2 = await snap();
  eq(s2.items.filter((i) => i.id === 'growth.cert.code.5').length, 1, '領到一張證書（連點也只有一張）');
  eq([await top().locator('[data-mile="5"]').getAttribute('data-st'), (await ext()).ms.code], ['got', [5]], '領過就標「已領」');
  ok(await top().locator('[data-mile="5"]').isDisabled(), '領過的不能再點');
  await addXp('code', 972 - 192); await closeAll();
  await page.evaluate(() => NeonGrowth.open.skill('code')); await wait(350);
  eq((await skill('code')).lv, 10, '程式 LV.10');
  s = await snap();
  await top().locator('[data-mile="10"]').click(); await wait(700);
  s2 = await snap();
  eq([s2.coin - s.coin, s2.items.some((i) => i.id === 'growth.cert.code.10')], [100, true], 'LV.10 里程碑：證書＋100 NC');
  await top().locator('[data-spec="b"]').click(); await wait(350);
  ok(/選專精：解題派/.test(await top().innerText()), '選專精會先問一次');
  await shot('07-spec-ask');
  await row('就選「解題派」');
  eq((await ext()).sp.code, { d: 'b', re: 0 }, '專精記下來了');
  eq(await top().locator('[data-spec="b"]').getAttribute('data-on'), '1', '目前的專精標出來');
  ok(await top().locator('[data-spec="a"]').isDisabled() && /到 LV.20 可以重選一次/.test(await top().locator('[data-spec="a"]').innerText()), '另一個方向：到 LV.20 才能重選');
  ok(/經驗 \+12（專精 \+20%）/.test(await pr('puzzle').innerText()), '同方向的練習：10 → 12，按鈕上寫清楚');
  ok(/經驗 \+34/.test(await pr('tool').innerText()) && !/專精/.test(await pr('tool').locator('.nui-acts').innerText()), '另一個方向的練習不變');
  await top().locator('[data-spec="b"]').scrollIntoViewIfNeeded(); await shot('08-spec-picked');
  s = await snap();
  await practice('puzzle');
  eq((await snap()).skill.code - s.skill.code, 12, '練一次真的拿到 12 經驗');

  section('衣櫃（在家）');
  await closeAll();
  await act('衣櫃');
  eq(await topId(), 'wardrobe', '在家：行動列的「衣櫃」打開衣櫃');
  s = await snap();
  ok(await top().locator('[data-act="wear"]').isDisabled(), '還沒選：換上是灰的');
  ok(/目前穿的/.test(await top().innerText()), '目前穿的標出來');
  const cur = s.av, newOutfit = cur.outfit === 1 ? 2 : 1;
  await top().locator(`.ngr-opt[data-opt="${newOutfit}"]`).click(); await wait(250);
  eq(await top().locator('.ngr-pv').getAttribute('data-ch'), '1', '預覽：有 1 項要換');
  ok(/→/.test(await top().locator('[data-pv="outfit"]').innerText()), '預覽寫出「原本 → 換成」');
  eq((await snap()).av.outfit, cur.outfit, '只是預覽，身上還沒換');
  await chip('髮色');
  const newHc = cur.hc === 2 ? 3 : 2;
  await top().locator(`.ngr-sw [data-opt="${newHc}"]`).click(); await wait(250);
  ok(await top().locator('.ngr-sw button i').count() >= 6, '髮色用色塊顯示');
  await shot('09-wardrobe-preview');
  await chip('後髮');
  ok(await top().locator('.nui-chip').count() > 20, '後髮款式都列出來');
  ok(await noOverflow(), '衣櫃沒有橫向溢出');
  eq(await tall(), [], '衣櫃：按鈕都夠大');
  await shot('10-wardrobe-hair');
  const wb = await top().locator('[data-act="wear"]').boundingBox();
  await page.mouse.click(wb.x + wb.width / 2, wb.y + wb.height / 2); await page.mouse.click(wb.x + wb.width / 2, wb.y + wb.height / 2); await wait(700);
  s2 = await snap();
  eq([s2.av.outfit, s2.av.hc, s2.av.hb, s2.min - s.min], [newOutfit, newHc, cur.hb, 10], '換上：服裝和髮色換了、其他不變，只花一次 10 分鐘');
  eq([s2.av.face, s2.av.skin, s2.av.eyes], [cur.face, cur.skin, cur.eyes], '臉、膚色、眼睛不會被動到');
  ok(/換好了/.test(await top().innerText()), '換好有訊息');
  // 穿搭存檔
  await chip('穿搭存檔');
  await top().locator('.ngr-in').fill('上班穿');
  await top().locator('[data-act="save-cur"]').click(); await wait(600);
  eq((await ext()).w.sets.map((x) => x.n), ['上班穿'], '存了一套「上班穿」');
  await chip('服裝'); await top().locator(`.ngr-opt[data-opt="${cur.outfit}"]`).click(); await wait(250);
  await top().locator('[data-act="wear"]').click(); await wait(700);
  eq((await snap()).av.outfit, cur.outfit, '換回原本的服裝');
  await chip('穿搭存檔');
  await shot('11-wardrobe-sets');
  s = await snap();
  await top().locator('[data-set="0"] button.nui-row', { hasText: '換上這套' }).click(); await wait(700);
  s2 = await snap();
  eq([s2.av.outfit, s2.min - s.min], [newOutfit, 10], '一鍵換回存好的那套（花 10 分）');
  ok(await top().locator('[data-set="0"] button.nui-row[disabled]', { hasText: '換上這套' }).count() === 1, '現在就是這套：換上變灰');
  await top().locator('[data-set="0"] button.nui-row', { hasText: '刪掉這套' }).click(); await wait(350);
  ok(/刪掉「上班穿」？/.test(await top().innerText()), '刪除會先問');
  await row('留著');
  eq((await ext()).w.sets.length, 1, '選「留著」：沒刪');
  await top().locator('[data-set="0"] button.nui-row', { hasText: '刪掉這套' }).click(); await wait(350);
  await row('刪掉');
  eq((await ext()).w.sets.length, 0, '選「刪掉」：刪了');
  await top().locator('.ngr-in').fill('回家穿'); await top().locator('[data-act="save-cur"]').click(); await wait(600);
  await closeAll();

  section('衣櫃（不在家）');
  const went = await page.evaluate(() => NeonHost.travel('alley', 0));
  ok(went, '走去舊巷夜市');
  await page.waitForFunction(() => !NeonHost.busy() && !NeonHost.snap().atHome, null, { timeout: 20000 }); await wait(900);
  await closeAll();
  eq(await page.evaluate(() => NeonGrowth.M.acts(NeonHost.snap()).length), 0, '不在家：行動列沒有衣櫃');
  await page.evaluate(() => NeonGrowth.open.wardrobe()); await wait(350);
  await top().locator('.ngr-opt[data-opt="0"]').click(); await wait(250);
  ok(await top().locator('[data-act="wear"]').isDisabled() && /回家才能換/.test(await top().locator('[data-act="wear"]').innerText()), '不在家：換上是灰的，寫「回家才能換」');
  await chip('穿搭存檔');
  ok(await top().locator('[data-set="0"] button.nui-row[disabled]', { hasText: '換上這套' }).count() === 1, '不在家：存檔的「換上這套」也是灰的');
  await shot('12-wardrobe-away');
  await closeAll();
  // 在外面：出門才能做的練習變成可以
  await page.evaluate(() => NeonGrowth.open.skill('photo')); await wait(350);
  eq([await pr('street').getAttribute('data-ok'), await pr('still').getAttribute('data-ok')], ['1', '0'], '在夜市（生活類）：街拍可以、在家才能做的變灰');
  ok(/回家才能練/.test(await pr('still').innerText()), '寫「回家才能練」');
  await closeAll();

  section('太晚、太累');
  s = await snap();
  for (let m = 1415 - s.min; m > 0; m -= 240) await give({ min: Math.min(240, m) });
  await page.evaluate(() => NeonGrowth.open.skill('photo')); await wait(350);
  ok(/太晚了，今天來不及/.test(await pr('street').innerText()), '快半夜：練習變灰，寫「太晚了」');
  await closeAll();
  await give({ en: -40 }); await give({ en: -40 }); await give({ en: -40 });
  await page.evaluate(() => NeonGrowth.open.skill('music')); await wait(350);
  ok((await snap()).en < 15, '精力低於 15');
  ok(/你累了，先休息/.test(await top().innerText()), '太累：出現休息卡');
  eq(await top().locator('[data-pr][data-ok="1"]').count(), 0, '太累：所有練習都不能做');
  ok(/太累了，先休息/.test(await pr('ear').innerText()), '練習寫「太累了，先休息」');
  await top().locator('.nui-bd').evaluate((e) => { e.scrollTop = 0; }); await shot('13-tired');
  // 買一個便當（保存 1 天）再去睡，看隔天的提醒
  await give({ inv: { 'cvs.bento': 2, 'top.egg': 1 } });
  eq(await page.evaluate(() => NeonGrowth.fresh('cvs.bento')), { total: 2, ok: 0, soon: 2, bad: 0, due: 2 }, 'NeonGrowth.fresh：便當明天到期');
  const d0 = (await snap()).day;
  await row('去睡覺'); await wait(500);
  await page.waitForFunction((d) => NeonHost.snap().day === d + 1 && !NeonHost.busy(), d0, { timeout: 15000 });
  eq(await page.locator('.nui-ov').count(), 0, '按「去睡覺」：面板關掉、真的睡到隔天');
  await wait(500);

  section('冰箱與保存');
  s = await snap();
  eq([s.day, s.atHome], [2, true], '第 2 天，在家醒來');
  await page.waitForFunction(() => /今天到期：番茄蛋包飯便當/.test(document.body.innerText), null, { timeout: 5000 }).then(() => ok(true, '早上提醒：便當今天到期'), () => ok(false, '早上提醒：便當今天到期'));
  await shot('14-morning-toast');
  eq((await ext()).pr.c, {}, '新的一天：練習次數重算');
  await sleepOnce();
  eq((await ext()).f.wd, 3, '第 3 天早上又提醒了一次（已過期）');
  await act('城市選單'); await row('冰箱與保存');
  eq(await topId(), 'fresh', '打開冰箱與保存');
  eq(await top().locator('[data-bad="cvs.bento"]').count(), 1, '便當列在「已經過期」');
  ok(/過期 1 天了/.test(await top().locator('[data-bad="cvs.bento"]').innerText()), '寫出過期幾天');
  ok(/雞蛋 ×1/.test(await top().innerText()), '雞蛋列在還新鮮');
  eq((await snap()).inv['cvs.bento'], 2, '過期的東西沒有被自動刪掉');
  ok(await noOverflow(), '冰箱與保存沒有橫向溢出');
  eq(await tall(), [], '冰箱與保存：按鈕都夠大');
  await shot('15-fresh-expired');
  await row('丟掉 ×2');
  ok(/丟掉 番茄蛋包飯便當 ×2？/.test(await top().innerText()), '丟掉會先問');
  await row('先留著');
  eq((await snap()).inv['cvs.bento'], 2, '選「先留著」：沒丟');
  await row('丟掉 ×2'); await row('丟掉');
  s2 = await snap();
  eq([s2.inv['cvs.bento'] || 0, s2.inv['top.egg']], [0, 1], '丟掉過期的便當，雞蛋還在');
  eq(await top().locator('[data-bad]').count(), 0, '過期清單空了');
  ok(/丟掉了：番茄蛋包飯便當 ×2/.test(await top().innerText()), '丟完有訊息');
  // 一半過期、一半新鮮：只丟過期的
  await closeAll();
  await give({ inv: { 'cvs.onigiri': 2 } }); await wait(200);
  await page.evaluate(() => NeonGrowth.fresh('cvs.onigiri'));
  await sleepOnce(); await sleepOnce();
  await give({ inv: { 'cvs.onigiri': 3 } });
  eq(await page.evaluate(() => NeonGrowth.fresh('cvs.onigiri')), { total: 5, ok: 0, soon: 3, bad: 2, due: 4 }, '飯糰：2 個過期、3 個剛買的');
  await page.evaluate(() => NeonGrowth.open.fresh()); await wait(350);
  await shot('16-fresh-mixed');
  await row('丟掉 ×2'); await row('丟掉');
  eq(await page.evaluate(() => NeonGrowth.fresh('cvs.onigiri')), { total: 3, ok: 0, soon: 3, bad: 0, due: 6 }, '只丟過期的 2 個，剛買的 3 個留著');
  // 冰箱壞掉
  await give({ flags: { 'home.broken': 'fridge' } }); await closeAll();
  await page.evaluate(() => NeonGrowth.open.fresh()); await wait(350);
  ok(/冰箱壞了/.test(await top().innerText()) && /快一倍/.test(await top().innerText()), '冰箱壞掉時面板會說');
  await shot('17-fridge-broken');
  await give({ flags: { 'home.broken': null } }); await closeAll();

  section('重新整理後進度還在');
  await wait(1200);
  await page.reload();
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await wait(800);
  await page.getByText('繼續', { exact: false }).last().click();
  await ready();
  const x = await ext(); s = await snap();
  eq([x.ms.code, x.sp.code, x.w.sets.map((q) => q.n)], [[5, 10], { d: 'b', re: 0 }, ['回家穿']], '里程碑、專精、穿搭存檔都還在');
  eq([s.av.outfit, s.av.hc, (await skill('code')).lv], [newOutfit, newHc, 10], '換過的造型和技能等級都還在');
  eq(x.f.b['cvs.onigiri'], [[5, 3]], '保存期限的紀錄還在');
  await page.evaluate(() => NeonGrowth.open.skill('code')); await wait(350);
  eq([await top().locator('[data-mile="5"]').getAttribute('data-st'), await top().locator('[data-mile="10"]').getAttribute('data-st')], ['got', 'got'], '重新整理後里程碑還是「已領」，不能再領');
  await closeAll();

  section('桌機版面（1280×800）');
  await page.setViewportSize({ width: 1280, height: 800 }); await wait(600);
  await page.evaluate(() => NeonGrowth.open.skills()); await wait(350);
  ok(await noOverflow(), '桌機：技能樹總覽沒有溢出');
  await shot('18-desktop-skills');
  await page.evaluate(() => NeonGrowth.open.skill('code')); await wait(350);
  ok(await noOverflow(), '桌機：技能頁沒有溢出');
  await shot('19-desktop-skill');
  await closeAll();
  await page.evaluate(() => NeonGrowth.open.wardrobe()); await wait(350);
  ok(await noOverflow(), '桌機：衣櫃沒有溢出');
  await shot('20-desktop-wardrobe');
  await closeAll();
  await page.evaluate(() => NeonGrowth.open.fresh()); await wait(350);
  ok(await noOverflow(), '桌機：冰箱與保存沒有溢出');
  await shot('21-desktop-fresh');
  await closeAll();

  section('頁面沒有錯誤');
  eq(errors, [], '沒有 pageerror');
} catch (e) {
  fail++; console.log('  ✗ 測試中斷：' + (e && e.stack || e));
  try { await page.screenshot({ path: OUT + 'zz-error.png' }); } catch (e2) {}
}
await browser.close(); srv.close();
console.log(`\n共 ${pass} 過、${fail} 失敗`);
process.exit(fail ? 1 : 0);
