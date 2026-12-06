// 新霓市・烤吐司／飲品調製小遊戲的瀏覽器端到端測試（Playwright，真的點畫面）
//
//   node tools/neon-test/mini.e2e.mjs
//   NEON_SHOT_DIR=/某個資料夾 node tools/neon-test/mini.e2e.mjs   截圖存到指定資料夾（預設系統暫存資料夾的 neon-mini）
//
// 流程：開新人生 → 用 NeonHost.apply 給自己材料 → 在家做一片吐司（真的拖曳塗抹、從碗裡拖配料、點選放置、旋轉、拿掉）
// → 收藏食譜、放進背包（連按兩次也只做一份）→ 重新整理、繼續遊戲 → 食譜與成品名字都還在 → 從料理台吃掉成品，數值改變
// → 離開確認（不扣東西）→ 飲品對單（按住倒、按住搖、封膜、插吸管）match 正確 → 店裡付費、不照單 match 為 false → 缺材料時選項是灰的
// 全程不能有 pageerror；手機 390×844 不能橫向溢出、底部按鈕不能被擋住；另外截一張桌機。
import { createServer } from 'node:http';
import { createReadStream, statSync, mkdirSync } from 'node:fs';
import { join, resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const SHOTS = process.env.NEON_SHOT_DIR || join(tmpdir(), 'neon-mini');
mkdirSync(SHOTS, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary' };
function serve() {
  const srv = createServer((req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

let pass = 0, fail = 0;
const failures = [];
const ok = (c, msg) => { if (c) pass++; else { fail++; failures.push(msg); console.log('  ✗ ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + '（實際 ' + JSON.stringify(a) + '，應該 ' + JSON.stringify(b) + '）');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CITIZEN = { v: 1, go: 1, name: '測試市民', gk: 'f', age: 22, dist: 'alley', car: 'busker', bg: 'warm', start: 'home' };

async function shot(page, name) { await page.screenshot({ path: join(SHOTS, name + '.png') }); }
async function snap(page) { return page.evaluate(() => window.NeonHost.snap()); }
// 畫面版面檢查：不能橫向溢出、面板和底部按鈕都在螢幕內
async function layoutOk(page, label) {
  const r = await page.evaluate(() => {
    const sh = document.querySelector('.nui-sh'), foot = sh && sh.querySelector('.nui-foot'), vw = window.innerWidth, vh = window.innerHeight;
    const over = [...document.querySelectorAll('.nui-sh *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > vw + 1 || b.left < -1); }).map((e) => e.className || e.tagName).slice(0, 3);
    const fb = foot ? foot.getBoundingClientRect() : null, small = [...document.querySelectorAll('.nui-sh button')].filter((b) => { const x = b.getBoundingClientRect(); return x.width && x.height && (x.height < 44 || x.width < 44) && getComputedStyle(b).display !== 'none'; }).map((b) => b.textContent.trim().slice(0, 10));
    return { sw: document.documentElement.scrollWidth, vw, over, footBottom: fb ? fb.bottom : 0, vh, small };
  });
  ok(r.sw <= r.vw, label + '：頁面沒有橫向溢出（' + r.sw + ' ≤ ' + r.vw + '）');
  ok(!r.over.length, label + '：面板裡沒有東西超出螢幕 ' + r.over.join(','));
  ok(r.footBottom > 0 && r.footBottom <= r.vh + 0.5, label + '：底部按鈕在螢幕內（' + Math.round(r.footBottom) + ' ≤ ' + r.vh + '）');
  ok(!r.small.length, label + '：按鈕至少 44px ' + r.small.join('、'));
}
async function waitAttr(page, sel, attr, min, timeout = 15000) {
  await page.waitForFunction(([s, a, m]) => { const e = document.querySelector(s); return e && Number(e.getAttribute(a)) >= m; }, [sel, attr, min], { timeout });
}
// 邏輯座標（畫布 360×280）→ 螢幕座標
async function cvPt(page, sel, x, y) { const b = await page.locator(sel).boundingBox(); return { x: b.x + x * b.width / 360, y: b.y + y * b.height / 280 }; }
async function drag(page, sel, from, to, steps = 12) {
  const a = await cvPt(page, sel, from[0], from[1]), b = await cvPt(page, sel, to[0], to[1]);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(a.x + (b.x - a.x) * i / steps, a.y + (b.y - a.y) * i / steps);
  await page.mouse.up();
}
const next = (page) => page.click('.nui-sh [data-nav="next"]');

(async () => {
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'zh-TW' });
  await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname === '127.0.0.1') r.continue(); else r.abort(); });
  await ctx.addInitScript((cz) => { try { if (!localStorage.getItem('warmth.neon.citizen')) localStorage.setItem('warmth.neon.citizen', JSON.stringify(cz)); } catch (e) {} }, CITIZEN);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.message || e)));
  try {
    console.log('· 開新人生');
    await page.goto(base + '/os/NeonCity.dc.html');
    await page.waitForFunction(() => window.NeonHost && window.NeonHost.snap().scr === 'city' && window.NeonMini && window.NeonMini.toast && window.NeonMini.drink && window.NeonCatalog, null, { timeout: 30000 });
    await sleep(1200);
    let s0 = await snap(page);
    ok(s0.scr === 'city', '進城了');
    // 給自己材料（白吐司故意不給，可頌也不給 → 要是灰的）
    let r = await page.evaluate(() => NeonHost.apply({ inv: { 'bread.thick': 2, 'spread.strawberry': 1, 'top.strawberry': 3, 'top.banana': 2, 'top.blueberry': 1, 'cvs.coffee': 1 }, food: -30 }, 'test'));
    ok(r.ok, '測試給材料成功 ' + (r.err || ''));
    s0 = await snap(page);

    // ================= 烤吐司 =================
    console.log('· 烤吐司：選麵包');
    await page.evaluate(() => { window.__res = null; window.__g = NeonMini.toast.open({ H: NeonHost, where: 'home', onDone: (x) => { window.__res = x; } }); });
    await page.waitForSelector('.nui-sh canvas.nm-cv');
    ok(await page.locator('[data-k="bread.croissant"]').isDisabled(), '沒有可頌：選項是灰的');
    ok(await page.locator('[data-k="bread.white"]').isDisabled(), '沒有白吐司：選項是灰的');
    ok((await page.locator('[data-k="bread.white"]').textContent()).includes('缺少材料'), '灰的選項寫「缺少材料」');
    ok(await page.locator('[data-nav="next"]').isDisabled(), '還沒選麵包不能下一步');
    ok((await page.locator('.nm-steps').textContent()).includes('第 1／6 步'), '步驟列顯示第 1／6 步');
    await page.click('[data-k="bread.thick"]');
    eq(await page.locator('[data-k="bread.thick"]').getAttribute('aria-pressed'), 'true', '選了厚切吐司');
    await shot(page, '01-toast-bread');
    await layoutOk(page, '烤吐司第 1 步');
    await next(page);

    console.log('· 烤吐司：烘烤');
    ok((await page.locator('.nm-steps').textContent()).includes('第 2／6 步'), '第 2／6 步');
    ok(await page.locator('[data-nav="next"]').isDisabled(), '還沒烤不能下一步');
    await page.click('[data-bake="start"]');
    await waitAttr(page, '.nm-gauge[data-done]', 'data-done', 0.3);
    await shot(page, '02a-toast-baking');
    ok(await page.locator('[data-nav="back"]').isDisabled(), '烘烤中不能回上一步');
    await waitAttr(page, '.nm-gauge[data-done]', 'data-done', 0.55);
    await page.click('[data-bake="stop"]');
    const t1 = await page.evaluate(() => window.__g.state.t);
    ok(t1 >= 0.55 && t1 < 0.66, '取出時是金黃（' + t1.toFixed(3) + '）');
    await sleep(400);
    const t2 = await page.evaluate(() => window.__g.state.t);
    eq(Number(t2.toFixed(4)), Number(t1.toFixed(4)), '取出後顏色不再變');
    await shot(page, '02b-toast-baked');
    await next(page);

    console.log('· 烤吐司：抹醬（真的拖曳）');
    await page.click('[data-k="spread.strawberry"]');
    for (let y = 70; y <= 172; y += 11) await drag(page, '.nm-cv', [124, y], [236, y + 4], 8);
    const cv = await page.evaluate(() => window.__g.state.cv);
    ok(cv > 0.6, '拖曳塗抹後覆蓋率 ' + Math.round(cv * 100) + '% > 60%');
    ok(Number(await page.locator('.nm-gauge[data-cv]').getAttribute('data-cv')) > 0.6, '覆蓋率條也更新了');
    // 在麵包外面塗：覆蓋率不變
    await drag(page, '.nm-cv', [20, 20], [60, 30], 4);
    const cv2 = await page.evaluate(() => window.__g.state.cv);
    eq(cv2, cv, '塗在麵包外面不算');
    await shot(page, '03-toast-spread');
    await layoutOk(page, '烤吐司抹醬');
    await next(page);

    console.log('· 烤吐司：配料（拖曳、點選、旋轉、拿掉）');
    // 從第 1 個碗（草莓）拖到麵包上
    await drag(page, '.nm-cv', [30, 250], [150, 100], 14);
    eq(await page.evaluate(() => window.__g.state.tp.length), 1, '從碗裡拖一個草莓到麵包上');
    // 拖到麵包外面：不算
    await drag(page, '.nm-cv', [30, 250], [20, 40], 10);
    eq(await page.evaluate(() => window.__g.state.tp.length), 1, '拖到麵包外面不會放上去');
    await page.click('[data-k="top.banana"]');
    eq(await page.evaluate(() => window.__g.state.tp.length), 2, '點一下就放上香蕉');
    const r0 = await page.evaluate(() => window.__g.state.tp[1].r);
    await page.click('[data-top="rotr"]'); await page.click('[data-top="rotr"]');
    const r1 = await page.evaluate(() => window.__g.state.tp[1].r);
    ok(Math.abs(r1 - r0 - 0.8) < 0.001, '按兩次右轉，角度變了');
    // 把第一個草莓拖到別的位置（移動）
    await drag(page, '.nm-cv', [150, 100], [205, 150], 10);
    const p0 = await page.evaluate(() => window.__g.state.tp[0]);
    ok(Math.abs(p0.x - 205) < 2 && Math.abs(p0.y - 150) < 2, '拖曳可以移動配料（' + p0.x.toFixed(0) + ',' + p0.y.toFixed(0) + '）');
    await drag(page, '.nm-cv', [30, 250], [160, 150], 12);
    await page.click('[data-k="top.blueberry"]');
    eq(await page.evaluate(() => window.__g.state.tp.length), 4, '放了 4 個');
    ok(await page.locator('[data-k="top.blueberry"]').isDisabled(), '藍莓用完了：按鈕變灰');
    await page.click('[data-top="del"]');
    eq(await page.evaluate(() => window.__g.state.tp.map((p) => p.k).sort()), ['banana', 'strawberry', 'strawberry'], '拿掉藍莓');
    ok(!(await page.locator('[data-k="top.blueberry"]').isDisabled()), '拿掉後藍莓又可以用');
    await shot(page, '04-toast-toppings');
    await layoutOk(page, '烤吐司配料');
    await next(page);

    console.log('· 烤吐司：擺盤');
    await page.click('[data-k="plate.neon"]');
    await page.click('[data-k="deco.sugar"]');
    await page.click('[data-k="cvs.coffee"]');
    await shot(page, '05-toast-plate');
    await next(page);

    console.log('· 烤吐司：完成');
    const name = await page.locator('.nm-big').getAttribute('data-name');
    ok(/鮮草莓果醬厚切吐司$/.test(name), '自動取名：' + name);
    await page.click('[data-k="fav"]');
    eq(await page.locator('[data-k="fav"]').getAttribute('aria-pressed'), 'true', '勾選同時收藏食譜');
    await shot(page, '06-toast-finish');
    await layoutOk(page, '烤吐司完成');
    const before = await snap(page);
    // 連按兩次「放進背包」：只會做一份
    await page.evaluate(() => { const b = document.querySelector('[data-act="bag"]'); b.click(); b.click(); });
    await page.waitForSelector('.nui-sh [data-act="fav"], .nui-sh .nm-big');
    const after = await snap(page);
    const pid = Object.keys(after.inv).find((k) => k.startsWith('toast.'));
    ok(!!pid, '背包多了成品 ' + pid);
    eq(after.inv[pid], 1, '連按兩次只多一份');
    eq(after.inv['bread.thick'], 1, '厚切吐司扣 1 片（2→1）');
    eq(after.inv['spread.strawberry'] || 0, 0, '草莓果醬扣 1');
    eq(after.inv['top.strawberry'], 1, '草莓扣 2 個（3→1）');
    eq(after.inv['top.banana'], 1, '香蕉扣 1 個');
    eq(after.inv['top.blueberry'], 1, '拿掉的藍莓沒有扣');
    eq(after.inv['cvs.coffee'], 1, '放背包時搭配的咖啡不會喝掉');
    eq(after.coin, before.coin, '在家做不花霓幣');
    eq(after.min, before.min + 15, '花了 15 分鐘');
    const rec = after.items.find((x) => x.id === 'recipe.' + pid);
    ok(rec && rec.n === name, '收藏裡有食譜「' + (rec && rec.n) + '」');
    await shot(page, '07-toast-result');
    await next(page);
    await page.waitForFunction(() => !document.querySelector('.nui-ov'));
    const res = await page.evaluate(() => window.__res);
    ok(res && res.ok && res.id === pid && res.name === name && res.score > 0 && res.match === null && res.action === 'bag', 'onDone 回傳成品：' + JSON.stringify(res));

    console.log('· 重新整理後還在');
    await sleep(1200);
    await page.reload();
    await page.waitForFunction(() => window.NeonMini && window.NeonMini.toast && window.NeonCatalog && window.NeonHost, null, { timeout: 30000 });
    eq(await page.evaluate((id) => window.NeonCatalog.get(id), pid), null, '還沒讀檔前目錄裡沒有這份成品（證明是讀檔後重新註冊的）');
    await page.locator('button', { hasText: '繼續' }).first().click();
    await page.waitForFunction((id) => window.NeonHost.snap().scr === 'city' && window.NeonCatalog.get(id), pid, { timeout: 15000 });
    eq(await page.evaluate((id) => window.NeonCatalog.name(id), pid), name, '重新整理後成品名字還在');
    const s2 = await snap(page);
    ok(s2.items.some((x) => x.id === 'recipe.' + pid && x.n === name), '重新整理後收藏的食譜還在');
    eq(s2.inv[pid], 1, '重新整理後背包裡還有成品');
    const ext = await page.evaluate(() => window.NeonHost.ext('mini'));
    ok(ext && ext.t && ext.t.some((d) => d.i === pid && d.f === 1), '自訂料理存在 H.ext("mini")，標記為收藏');
    ok(JSON.stringify(ext).length < 4000, '存檔資料很小（' + JSON.stringify(ext).length + ' 字）');

    console.log('· 從料理台吃掉成品');
    await page.evaluate(() => { window.__res2 = null; window.__g = NeonMini.toast.open({ H: NeonHost, where: 'home', onDone: (x) => { window.__res2 = x; } }); });
    await page.waitForSelector('[data-eat="' + pid + '"]');
    ok(await page.locator('.nm-panel', { hasText: '收藏的食譜' }).count() > 0, '料理台列出收藏的食譜');
    await shot(page, '08-toast-reopen');
    const e0 = await snap(page);
    await page.click('[data-eat="' + pid + '"]');
    await page.waitForFunction((id) => !window.NeonHost.snap().inv[id], pid);
    const e1 = await snap(page);
    ok(e1.food > e0.food, '吃掉後飽食增加 ' + e0.food.toFixed(1) + ' → ' + e1.food.toFixed(1));
    ok(e1.mood !== e0.mood, '吃掉後心情改變 ' + e0.mood.toFixed(1) + ' → ' + e1.mood.toFixed(1));
    eq(e1.inv[pid] || 0, 0, '成品從背包拿掉');
    // 照收藏的食譜再做：會選好麵包、跳到烘烤
    ok(await page.locator('[data-fav="recipe.' + pid + '"]').count() === 1, '收藏清單有這份食譜');
    await page.click('[data-use="recipe.' + pid + '"]');
    ok((await page.locator('.nm-steps').textContent()).includes('第 2／6 步'), '照食譜做：直接到烘烤');
    eq(await page.evaluate(() => window.__g.state.b), 'thick', '照食譜做：麵包選好了');
    // 離開：要確認，不扣東西
    const l0 = await snap(page);
    await page.click('.nui-sh .nui-x');
    await page.waitForSelector('.nui-sh:has-text("要離開嗎？")');
    await sleep(450);
    await shot(page, '09-toast-leave');
    await page.locator('.nui-row', { hasText: '離開' }).first().click();
    await page.waitForFunction(() => !document.querySelector('.nui-ov'));
    const l1 = await snap(page);
    eq(await page.evaluate(() => window.__res2), { ok: false }, '中途離開 onDone 回 {ok:false}');
    eq(l1.inv, l0.inv, '中途離開背包不變');
    eq(l1.coin, l0.coin, '中途離開霓幣不變');

    // ================= 飲品調製：對單 =================
    console.log('· 飲品：在家對單');
    r = await page.evaluate(() => NeonHost.apply({ inv: { 'tea.oolong': 1, 'milk.oat': 1, 'add.coconut': 1, 'tea.black': 1, 'milk.fresh': 1 } }, 'test'));
    ok(r.ok, '給飲品材料 ' + (r.err || ''));
    const order = { want: '蜜桃烏龍燕麥拿鐵，半糖少冰，加椰果', spec: { base: 'tea.oolong', milk: 'milk.oat', sugar: '半糖', ice: '少冰', adds: ['add.coconut'] } };
    await page.evaluate((o) => { window.__dres = null; window.__d = NeonMini.drink.open({ H: NeonHost, where: 'home', order: o, onDone: (x) => { window.__dres = x; } }); }, order);
    await page.waitForSelector('.nui-sh svg.nm-svg');
    ok(await page.locator('[data-k="tea.butterfly"]').isDisabled(), '沒有蝶豆花茶：選項是灰的');
    ok(await page.locator('.nm-order').count() === 1 && (await page.locator('.nm-order').textContent()).includes('蜜桃烏龍'), '上方顯示客人的單');
    ok((await page.locator('.nm-steps').textContent()).includes('第 1／7 步'), '飲品步驟列 第 1／7 步');
    await page.click('[data-k="cup.takeaway"]'); await page.click('[data-k="tea.oolong"]');
    await shot(page, '10-drink-base');
    await layoutOk(page, '飲品第 1 步');
    await next(page);
    await page.click('[data-k="milk.oat"]'); await next(page);
    ok(await page.locator('[data-nav="next"]').isDisabled(), '甜度冰塊沒選不能下一步');
    await page.click('[data-k="sugar.5"]'); await page.click('[data-k="ice.less"]'); await next(page);
    await page.click('[data-k="add.coconut"]');
    await shot(page, '11-drink-adds');
    await next(page);
    console.log('· 飲品：按住倒');
    const hb = await page.locator('[data-pour="hold"]').boundingBox();
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down();
    await waitAttr(page, '.nm-gauge[data-fill]', 'data-fill', 0.45);
    await shot(page, '12-drink-pouring');
    await waitAttr(page, '.nm-gauge[data-fill]', 'data-fill', 0.77);
    await page.mouse.up();
    const f = await page.evaluate(() => window.__d.state.f);
    ok(f >= 0.77 && f < 0.88, '按住倒到刻度線附近（' + f.toFixed(3) + '）');
    await sleep(300);
    eq(Number((await page.evaluate(() => window.__d.state.f)).toFixed(4)), Number(f.toFixed(4)), '放開就停');
    await next(page);
    console.log('· 飲品：按住搖、封膜、插吸管');
    ok(await page.locator('[data-straw]').isDisabled(), '還沒搖勻不能插吸管');
    const sb = await page.locator('[data-shake="hold"]').boundingBox();
    await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await page.mouse.down();
    await waitAttr(page, '.nm-gauge[data-shake]', 'data-shake', 0.4);
    await shot(page, '13-drink-shaking');
    await page.waitForFunction(() => window.__d.state.sh >= 1, null, { timeout: 10000 });
    await page.mouse.up();
    await page.click('[data-seal]'); await page.click('[data-straw]');
    await shot(page, '14-drink-sealed');
    await next(page);
    ok((await page.locator('.nm-cmp').getAttribute('data-match')) === 'true', '對單逐項比對全部符合');
    const dname = await page.locator('.nm-big').getAttribute('data-name');
    eq(dname, '蜜桃烏龍燕麥拿鐵・半糖少冰・椰果', '飲品自動命名');
    await shot(page, '15-drink-finish');
    await layoutOk(page, '飲品完成');
    await page.click('[data-act="deliver"]');
    await page.waitForSelector('.nui-sh [data-act="fav"]');
    await shot(page, '16-drink-result');
    await next(page);
    await page.waitForFunction(() => !document.querySelector('.nui-ov'));
    const dres = await page.evaluate(() => window.__dres);
    ok(dres && dres.ok && dres.match === true && dres.score >= 60 && dres.name === dname && dres.action === 'deliver', '飲品 onDone：match 正確 ' + JSON.stringify(dres));
    const d1 = await snap(page);
    eq([d1.inv['tea.oolong'] || 0, d1.inv['milk.oat'] || 0, d1.inv['add.coconut'] || 0], [0, 0, 0], '在家調飲扣掉茶底、燕麥奶、椰果');
    ok(!Object.keys(d1.inv).some((k) => k.startsWith('drink.')), '交給客人不會進背包');

    console.log('· 飲品：在店裡付費、不照單');
    const c0 = (await snap(page)).coin;
    await page.evaluate(() => { window.__dres2 = null; window.__d = NeonMini.drink.open({ H: NeonHost, where: 'teashop', supply: 'pay', order: { want: '全糖去冰紅茶拿鐵', spec: { base: 'black', milk: 'fresh', sugar: 10, ice: 'none' } }, onDone: (x) => { window.__dres2 = x; } }); });
    await page.waitForSelector('.nui-sh svg.nm-svg');
    ok(!(await page.locator('[data-k="tea.butterfly"]').isDisabled()), '在店裡：不用自己的材料，選項可以選');
    await page.click('[data-k="cup.glass"]'); await page.click('[data-k="tea.black"]');
    const price = Number(await page.locator('[data-price]').getAttribute('data-price'));
    await next(page); await page.click('[data-k="milk.fresh"]');
    const price2 = Number(await page.locator('[data-price]').getAttribute('data-price'));
    eq(price2, Math.round((30 + 10) * 0.85), '舊巷物價：紅茶＋鮮奶一杯 ' + price2 + ' NC');
    ok(price2 > price, '加奶價錢變高');
    await next(page); await page.click('[data-k="sugar.5"]'); await page.click('[data-k="ice.less"]'); await next(page); await next(page);
    await page.click('[data-pour="auto"]'); await next(page);
    await page.click('[data-shake="auto"]'); await page.click('[data-straw]'); await next(page);
    ok((await page.locator('.nm-cmp').getAttribute('data-match')) === 'false', '甜度冰塊不一樣：對單不符合');
    await page.click('[data-act="deliver"]');
    await page.waitForSelector('.nui-sh [data-act="fav"]');
    await next(page);
    await page.waitForFunction(() => !document.querySelector('.nui-ov'));
    const dres2 = await page.evaluate(() => window.__dres2);
    ok(dres2 && dres2.ok && dres2.match === false, '不照單 match 為 false ' + JSON.stringify(dres2));
    eq((await snap(page)).coin, c0 - price2, '在店裡付了 ' + price2 + ' NC');

    console.log('· 霓幣不夠：顯示原因、不能按');
    await page.evaluate(() => { window.__d = NeonMini.drink.open({ H: NeonHost, where: 'cafe', supply: 'pay', onDone: () => {} }); });
    await page.waitForSelector('.nui-sh svg.nm-svg');
    const spend = await page.evaluate(() => { const s = NeonHost.snap(); return s.coin; });
    if (spend > 0) await page.evaluate((c) => { let left = c; while (left > 0) { const d = Math.min(20000, left); NeonHost.apply({ coin: -d }, 'test'); left -= d; } }, spend);
    await page.click('[data-k="cup.glass"]'); await page.click('[data-k="tea.coffee"]'); await next(page); await next(page);
    await page.click('[data-k="sugar.0"]'); await page.click('[data-k="ice.none"]'); await next(page); await next(page);
    await page.click('[data-pour="auto"]'); await next(page); await page.click('[data-shake="auto"]'); await page.click('[data-straw]'); await next(page);
    ok(await page.locator('[data-act="eat"]').isDisabled(), '霓幣不夠：喝掉按鈕是灰的');
    ok((await page.locator('[data-act="eat"]').textContent()).includes('霓幣不夠'), '按鈕上寫「霓幣不夠」');
    await shot(page, '17-drink-nocoin');
    await page.click('.nui-sh .nui-x'); await page.locator('.nui-row', { hasText: '離開' }).first().click();
    await page.waitForFunction(() => !document.querySelector('.nui-ov'));

    console.log('· 收藏上限：吐司最多 30 份、可以刪掉');
    const cap = await page.evaluate(() => NeonMini._kit.FAVCAP);
    eq(cap, 30, '吐司收藏上限 30 份');
    const have = (await snap(page)).items.filter((x) => x.id.startsWith('recipe.toast.')).length;
    await page.evaluate((n) => { const all = []; for (let i = 0; i < n; i++) all.push({ id: 'recipe.toast.z' + String(i).padStart(4, '0'), n: '測試收藏' + i, cat: '食譜' }); for (let i = 0; i < all.length; i += 5) { const r = NeonHost.apply({ items: all.slice(i, i + 5) }, 'test'); if (!r.ok) throw new Error(r.err); } }, cap - have);
    eq((await snap(page)).items.filter((x) => x.id.startsWith('recipe.toast.')).length, cap, '收藏放滿 ' + cap + ' 份');
    await page.evaluate(() => { NeonHost.apply({ inv: { 'bread.wheat': 1, 'spread.butter': 1, 'top.egg': 1 } }, 'test'); window.__g = NeonMini.toast.open({ H: NeonHost, where: 'home' }); });
    await page.waitForSelector('.nm-favs[data-favs="' + cap + '"]');
    ok((await page.locator('.nm-favs').textContent()).includes('收藏的食譜（' + cap + '／' + cap + '）'), '清單標題寫「（30／30）」');
    ok((await page.locator('.nm-favs').textContent()).includes('收藏滿了'), '清單寫「收藏滿了」');
    eq(await page.locator('.nm-fav:visible').count(), 5, '先只列出最新 5 份');
    await page.click('[data-more]');
    eq(await page.locator('.nm-fav:visible').count(), cap, '按「顯示全部收藏」列出全部');
    ok(await page.locator('[data-fav="recipe.toast.z0000"] [data-use]').count() === 0, '找不到做法的收藏只能刪掉，沒有「照著做」');
    await page.locator('[data-fav="recipe.toast.z0003"]').scrollIntoViewIfNeeded();
    await shot(page, '19-toast-favs-full');
    await layoutOk(page, '收藏清單');
    // 收藏滿了：完成那一步不能勾「同時收藏」
    await page.click('[data-k="bread.wheat"]'); await next(page); await page.click('[data-bake="auto"]');
    await page.waitForFunction(() => window.__g.state.t > 0.5 && !window.__g.state.baking);
    await next(page); await page.click('[data-k="spread.butter"]'); await page.click('[data-spread="even"]');
    await next(page); await page.click('[data-k="top.egg"]'); await next(page); await next(page);
    await page.waitForSelector('[data-k="fav"]');
    ok(await page.locator('[data-k="fav"]').isDisabled(), '收藏滿了：「同時收藏食譜」是灰的');
    ok((await page.locator('[data-k="fav"]').textContent()).includes('收藏滿了'), '寫出原因「收藏滿了」');
    await shot(page, '20-toast-fav-full-finish');
    await page.click('.nui-sh .nui-x'); await page.locator('.nui-row', { hasText: '離開' }).first().click();
    await page.waitForFunction(() => !document.querySelector('.nui-ov'));
    // 刪掉一份：要按兩次確認
    await page.evaluate(() => { window.__g = NeonMini.toast.open({ H: NeonHost, where: 'home' }); });
    await page.waitForSelector('.nm-favs');
    await page.click('[data-more]');
    await page.click('[data-del="recipe.toast.z0002"]');
    ok((await snap(page)).items.some((x) => x.id === 'recipe.toast.z0002'), '按一次「刪掉」只會問「確定刪掉？」');
    ok((await page.locator('[data-del="recipe.toast.z0002"]').textContent()).includes('確定刪掉'), '按鈕變成「確定刪掉？」');
    await page.click('[data-del="recipe.toast.z0002"]');
    await page.waitForSelector('.nm-favs[data-favs="' + (cap - 1) + '"]');
    const sd = await snap(page);
    ok(!sd.items.some((x) => x.id === 'recipe.toast.z0002'), '再按一次：從收藏刪掉了');
    eq(sd.items.filter((x) => x.id.startsWith('recipe.toast.')).length, cap - 1, '收藏剩 ' + (cap - 1) + ' 份');
    ok(!(await page.locator('.nm-favs').textContent()).includes('收藏滿了'), '刪掉後不再顯示「收藏滿了」');
    ok(sd.items.some((x) => x.id === 'recipe.' + pid), '其他收藏還在');
    await page.click('.nui-sh .nui-x'); await page.locator('.nui-row', { hasText: '離開' }).first().click();
    await page.waitForFunction(() => !document.querySelector('.nui-ov'));

    console.log('· 桌機版面');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => { NeonHost.apply({ inv: { 'bread.wheat': 1, 'spread.butter': 1, 'top.egg': 1, 'top.cheese': 1 } }, 'test'); window.__g = NeonMini.toast.open({ H: NeonHost, where: 'home' }); });
    await page.click('[data-k="bread.wheat"]'); await next(page); await page.click('[data-bake="auto"]');
    await page.waitForFunction(() => window.__g.state.t > 0.5 && !window.__g.state.baking);
    await next(page); await page.click('[data-k="spread.butter"]'); await page.click('[data-spread="even"]');
    eq(await page.evaluate(() => window.__g.state.cv), 1, '「均勻抹開」覆蓋 100%');
    await next(page); await page.click('[data-k="top.egg"]'); await page.click('[data-k="top.cheese"]');
    await shot(page, '18-desktop-toast');
    await layoutOk(page, '桌機烤吐司');
    await page.click('.nui-sh .nui-x'); await page.locator('.nui-row', { hasText: '離開' }).first().click();
    await page.waitForFunction(() => !document.querySelector('.nui-ov'));
  } catch (e) {
    fail++; failures.push('測試中斷：' + (e && e.stack || e));
    console.log(e);
    try { await shot(page, '99-error'); } catch (x) {}
  }
  eq(errors, [], '沒有 pageerror');
  await browser.close(); srv.close();
  console.log('\n截圖：' + SHOTS);
  console.log((fail ? '✗' : '✓') + ' 小遊戲 e2e：' + pass + ' 過、' + fail + ' 失敗');
  failures.forEach((x) => console.log('    ' + x));
  process.exit(fail ? 1 : 0);
})();
