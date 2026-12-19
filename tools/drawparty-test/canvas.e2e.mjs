// 傳話遊戲的畫板（os/dp-canvas.js）：在真的瀏覽器裡畫線、復原、油漆桶、圖形、套索、圖層、吸管、橡皮擦、存檔格式與回放。
// 跑法：PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/drawparty-test/canvas.e2e.mjs [--shots 資料夾]
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
import { readFile, mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const shotDir = (() => { const i = process.argv.indexOf('--shots'); return i > 0 ? process.argv[i + 1] : ''; })();
if (shotDir) await mkdir(shotDir, { recursive: true });
let passed = 0;
function check(ok, msg) { assert.ok(ok, msg); console.log('✓', msg); passed++; }

const HARNESS = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/os/drawparty.css"><style>html,body{margin:0;height:100%;background:#FBF6EC}#dp{position:fixed;inset:0;padding:10px;box-sizing:border-box}#host{width:100%;height:100%}</style></head>
<body><div id="dp"><div id="host"></div></div>
<script src="/os/brush-engine.js"></script><script src="/os/dp-canvas.js"></script></body></html>`;

const browser = await chromium.launch({ headless: true });
async function open(viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.hostname !== 'dp.test') return route.abort();
    if (u.pathname === '/h.html') return route.fulfill({ body: HARNESS, contentType: 'text/html; charset=utf-8' });
    const path = resolve(root, '.' + decodeURIComponent(u.pathname));
    if (!path.startsWith(resolve(root) + sep)) return route.abort();
    try { await readFile(path); return await route.fulfill({ path }); } catch { return route.fulfill({ status: 404, body: '' }); }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error('pageerror:', e.message); });
  await page.goto('http://dp.test/h.html');
  await page.waitForFunction(() => window.DPCanvas && window.WarmthBrush);
  return { ctx, page, errors };
}
async function mount(page, opts = '{}') {
  await page.evaluate(o => { if (window.pad) window.pad.destroy(); window.pad = DPCanvas.mount(document.getElementById('host'), Object.assign({ unlocked: () => false }, o)); }, typeof opts === 'string' ? JSON.parse(opts) : opts);
  await page.waitForTimeout(120);
}
/** 畫布上的正規化座標 → 螢幕座標 */
async function at(page, x, y) {
  return page.evaluate(([x, y]) => {
    const cv = document.querySelector('.dpc-cv'), r = cv.getBoundingClientRect(), v = window.pad._view();
    return [r.left + v.x + x * v.w * v.z, r.top + v.y + y * v.h * v.z];
  }, [x, y]);
}
async function drag(page, pts, steps = 8) {
  const a = await at(page, pts[0][0], pts[0][1]);
  await page.mouse.move(a[0], a[1]); await page.mouse.down();
  for (let i = 1; i < pts.length; i++) { const b = await at(page, pts[i][0], pts[i][1]); await page.mouse.move(b[0], b[1], { steps }); }
  await page.mouse.up();
}
/** 用 render() 畫成 400×300，讀 (x, y) 的顏色 */
async function px(page, x, y, draw) {
  return page.evaluate(([x, y, d]) => {
    const c = DPCanvas.render(d || window.pad.toJSON(), 400, 300), p = c.getContext('2d').getImageData(Math.floor(x * 400), Math.floor(y * 300), 1, 1).data;
    return [p[0], p[1], p[2]];
  }, [x, y, draw || null]);
}
const near = (a, b, t = 40) => Math.abs(a[0] - b[0]) <= t && Math.abs(a[1] - b[1]) <= t && Math.abs(a[2] - b[2]) <= t;
const PAPER = [247, 241, 230];
const ops = page => page.evaluate(() => window.pad.toJSON().ops.map(o => o.t));

try {
  const { ctx, page, errors } = await open({ width: 900, height: 700 });
  await mount(page);
  check(await page.locator('.dpc-cv').count() === 1, '畫板放好了');
  check(await page.locator('.dpc-btn[data-tool]').count() >= 7, '工具列有筆刷、橡皮擦、油漆桶、吸管、圖形、套索、移動');

  // 畫一條線
  await page.evaluate(() => { pad.setBrush('round'); pad.setColor('#2B2B33'); pad.setSize(14); });
  await drag(page, [[0.2, 0.5], [0.5, 0.5], [0.8, 0.5]]);
  let o = await page.evaluate(() => pad.toJSON().ops);
  check(o.length === 1 && o[0].t === 's' && o[0].pts.length >= 6, '畫一筆：記成一個向量筆畫（' + o[0].pts.length + ' 點）');
  check(o[0].pts.every(p => p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1), '座標都是 0～1');
  check(near(await px(page, 0.5, 0.5), [43, 43, 51], 60), '線畫在對的位置');
  check(near(await px(page, 0.5, 0.2), PAPER, 20), '別的地方還是紙');

  // 復原／重做
  await page.keyboard.press('Control+z');
  check((await ops(page)).length === 0, 'Ctrl+Z 復原');
  check(near(await px(page, 0.5, 0.5), PAPER, 20), '復原之後線不見了');
  await page.keyboard.press('Control+Shift+z');
  check((await ops(page)).length === 1, 'Ctrl+Shift+Z 重做');
  const live = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => { const c = document.querySelector('.dpc-cv'); r(c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[0]); }))));
  check(live < 120, '畫板上看得到重做回來的線');

  // 圖形：矩形，然後油漆桶填裡面
  await page.evaluate(() => { pad.load(DPCanvas.empty()); pad.setTool('rect'); pad.setColor('#2B2B33'); pad.setSize(8); });
  await drag(page, [[0.3, 0.3], [0.7, 0.7]]);
  check((await ops(page)).join() === 'sh', '畫一個矩形');
  await page.evaluate(() => { pad.setTool('fill'); pad.setColor('#E8536B'); });
  await drag(page, [[0.5, 0.5], [0.5, 0.5]], 1);
  check((await ops(page)).join() === 'sh,f', '油漆桶記成一個填色');
  check(near(await px(page, 0.5, 0.5), [232, 83, 107], 30), '矩形裡面填成紅色');
  check(near(await px(page, 0.1, 0.1), PAPER, 20), '矩形外面沒有被填到');
  check(near(await px(page, 0.5, 0.5, await page.evaluate(() => DPCanvas.unpack(DPCanvas.pack(pad.toJSON())))), [232, 83, 107], 30), '存檔格式（pack）再打開，一樣是紅色');

  // 吸管
  await page.evaluate(() => { pad.setColor('#4D8FE0'); pad.setTool('picker'); });
  await drag(page, [[0.5, 0.5], [0.5, 0.5]], 1);
  check(await page.evaluate(() => pad.color()) === '#E8536B', '吸管吸到紅色');

  // 套索：圈住矩形（連填色）往右移
  await page.evaluate(() => pad.setTool('lasso'));
  await drag(page, [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8], [0.2, 0.21]], 4);
  await drag(page, [[0.5, 0.5], [0.6, 0.5]], 6);
  await page.keyboard.press('Enter');
  o = await page.evaluate(() => pad.toJSON().ops);
  check(o.length === 3 && o[2].t === 'tf' && o[2].ids.length === 2, '套索選到矩形和填色，移動記成一個變形');
  check(Math.abs(o[2].m[4] - 0.1) < 0.02, '往右移了約 0.1');
  check(near(await px(page, 0.75, 0.5), [232, 83, 107], 30), '移動之後右邊是紅色');
  check(near(await px(page, 0.33, 0.5), PAPER, 25), '原本的左邊空出來了');
  await page.keyboard.press('Control+z');
  check(near(await px(page, 0.33, 0.5), [232, 83, 107], 30), '復原移動，回到原位');
  await page.keyboard.press('Control+Shift+z');

  // 橡皮擦
  await page.evaluate(() => { pad.setTool('eraser'); pad.setSize(30); });
  await drag(page, [[0.5, 0.35], [0.5, 0.65]]);
  check(near(await px(page, 0.5, 0.5), PAPER, 30), '橡皮擦擦掉了');
  check(near(await px(page, 0.62, 0.5), [232, 83, 107], 30), '旁邊沒擦到的還是紅色');

  // 圖層：開第二層，在上面畫，藏起來
  await page.click('.dpc-btn[data-act="layers"]');
  await page.click('.dpc-wide[data-act="ly-add"]');
  check(await page.locator('.dpc-ly').count() === 2, '新增圖層');
  await page.evaluate(() => { pad.setBrush('marker'); pad.setColor('#6BBF59'); pad.setSize(40); });
  await page.keyboard.press('Escape');
  await drag(page, [[0.1, 0.1], [0.3, 0.1]]);
  const green = await px(page, 0.2, 0.1);
  check(green[1] > green[0] + 20, '第二層畫了綠色馬克筆（半透明）');
  await page.click('.dpc-btn[data-act="layers"]');
  const visBtns = page.locator('.dpc-ly-v');
  await visBtns.first().click();   // 最上面那一層（列表反過來排）
  check(near(await px(page, 0.2, 0.1), PAPER, 25), '把圖層藏起來，綠色看不到');
  await page.keyboard.press('Control+z');
  check((await px(page, 0.2, 0.1))[1] > 200, '復原：圖層又看得到了');
  await page.keyboard.press('Escape');

  if (shotDir) await page.screenshot({ path: shotDir + '/board-desk.png' });

  // 清空與復原
  const n0 = (await ops(page)).length;
  await page.click('.dpc-btn[data-act="clear"]');
  await page.click('.dpc-chip[data-act="clear-yes"]');
  check(await page.evaluate(() => pad.isEmpty()), '清空畫布');
  await page.keyboard.press('Control+z');
  check((await ops(page)).length === n0 && !(await page.evaluate(() => pad.isEmpty())), '清空也能復原');

  // 商城筆刷沒買：鎖住
  await page.evaluate(() => pad.setTool('brush'));
  await page.click('.dpc-btn[data-tool="brush"]');
  const locked = await page.locator('.dpc-brush.locked').count();
  check(locked === 4, '沒買、沒試用的 4 支商城筆刷是鎖住的');
  check(await page.evaluate(() => pad.setBrush('oil')) === false, '鎖住的筆刷選不起來');
  await page.keyboard.press('Escape');

  // 回放：唯讀畫板照時間畫出來，最後和原圖一樣
  const json = await page.evaluate(() => pad.toJSON(true));
  await page.evaluate(() => { window.pad.destroy(); window.pad = DPCanvas.mount(document.getElementById('host'), { readonly: true }); });
  await page.waitForTimeout(100);
  const t0 = Date.now();
  await page.evaluate(d => new Promise(r => { window.pad.play(d, { speed: 6, onDone: r }); }), json);
  check(Date.now() - t0 < 8000, '回放跑完（' + (Date.now() - t0) + 'ms）');
  const same = await page.evaluate(d => {
    const a = DPCanvas.render(d, 200, 150).getContext('2d').getImageData(0, 0, 200, 150).data, b = DPCanvas.render(window.pad.toJSON(), 200, 150).getContext('2d').getImageData(0, 0, 200, 150).data;
    let diff = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) diff++;
    return diff / (a.length / 4);
  }, json);
  check(same < 0.01, '回放完的畫和原圖一樣（差 ' + (same * 100).toFixed(2) + '%）');
  check(await page.locator('.dpc-bar').count() === 0, '唯讀畫板沒有工具列');

  // 一筆到底
  await mount(page, { oneStroke: true });
  await drag(page, [[0.2, 0.3], [0.6, 0.3]]);
  await drag(page, [[0.2, 0.6], [0.6, 0.6]]);
  check((await ops(page)).length === 1, '一筆到底：第二筆畫不上去');
  await page.keyboard.press('Control+z');
  await drag(page, [[0.2, 0.6], [0.6, 0.6]]);
  check((await ops(page)).length === 1, '復原之後可以重畫一筆');

  // 缺色：只能用指定顏色
  await mount(page, { colors: ['#E8536B', '#4D8FE0', '#F6D04D'] });
  check(await page.locator('.dpc-side .dpc-sw').count() === 3, '缺色挑戰：色盤只有 3 色');
  await page.evaluate(() => pad.setColor('#000000'));
  check(await page.evaluate(() => pad.color()) === '#E8536B', '不能換成指定以外的顏色');

  // 縮放（Ctrl＋滾輪）後畫的位置還是對的
  await mount(page);
  const c = await at(page, 0.5, 0.5);
  await page.mouse.move(c[0], c[1]);
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -200); await page.keyboard.up('Control');
  await page.waitForTimeout(60);
  check(await page.evaluate(() => pad._view().z) > 1.5, 'Ctrl＋滾輪放大');
  await page.evaluate(() => { pad.setBrush('round'); pad.setSize(10); });
  await drag(page, [[0.45, 0.5], [0.55, 0.5]]);
  const pts = await page.evaluate(() => pad.toJSON().ops[0].pts);
  check(Math.abs(pts[0][0] - 0.45) < 0.01 && Math.abs(pts[pts.length - 1][0] - 0.55) < 0.02, '放大之後下筆位置正確');

  // 效能：一筆 400 點
  const ms = await page.evaluate(() => {
    const pts = []; for (let i = 0; i < 400; i++) pts.push([0.1 + i / 500, 0.5 + Math.sin(i / 20) * 0.2, i * 8, 0]);
    const t = performance.now(); DPCanvas.render({ v: 1, bg: 'cream', layers: [{ id: 1 }], ops: [{ t: 's', l: 1, b: 'pencil', c: '#333333', s: 6, a: 1, seed: 3, at: 0, pts }] }, 1200, 900); return performance.now() - t;
  });
  check(ms < 400, '400 點的鉛筆重畫 ' + ms.toFixed(0) + 'ms');

  check(errors.length === 0, '沒有程式錯誤');
  await ctx.close();

  // 手機
  const m = await open({ width: 390, height: 760 });
  await mount(m.page);
  await m.page.evaluate(() => { pad.setBrush('crayon'); pad.setColor('#F4A23C'); });
  await drag(m.page, [[0.2, 0.4], [0.5, 0.6], [0.8, 0.4]]);
  check((await ops(m.page)).length === 1, '手機也能畫');
  if (shotDir) {
    await m.page.click('.dpc-btn[data-tool="brush"]');
    await m.page.screenshot({ path: shotDir + '/board-phone-brush.png' });
    await m.page.keyboard.press('Escape');
    await m.page.click('.dpc-cur');
    await m.page.screenshot({ path: shotDir + '/board-phone-color.png' });
  }
  check(m.errors.length === 0, '手機沒有程式錯誤');
  await m.ctx.close();
  console.log('\n全部通過：' + passed + ' 項');
} finally {
  await browser.close();
}
