// 參考板：有會看圖的模型時照內容分類（用假的模型，不連外）
// 時間上限放寬：瀏覽器要跟別的測試排隊，真正跑只要十幾秒
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { fakeModel } from './notes-ai-kit.mjs';

const go = (page, hash) => page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), hash);
/** 直接放幾張單色的圖上去：上半一色、下半一色 */
const seed = (page) => page.evaluate(async () => {
  const { storePicture, newBoard, addTo } = await import('/chizu/modules/board/data.mjs'), nodes = [];
  for (const [name, a, b, w, h] of [['紅', '#C0392B', '#F5B7B1', 400, 300], ['藍', '#2E5FA3', '#AEC6E8', 300, 400], ['綠', '#3C8D4F', '#BFE3C6', 400, 400]]) {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, w, h / 2); g.fillStyle = b; g.fillRect(0, h / 2, w, h / 2);
    nodes.push(await storePicture(new File([await new Promise((ok) => c.toBlob(ok))], name + '.png', { type: 'image/png' })));
  }
  const o = newBoard({ title: '測試' }); addTo(o.id, nodes); return o.id;
});
const ready = (page) => page.waitForFunction(() => window.__board?.pictures.length >= 3 && document.querySelector('.cv-image img')?.complete);

test('有會看圖的模型時照內容分：圖縮小才送、先預覽、認不得的放其他、設成不給模型看就不送', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const T = Date.now(), page = await open({ size: 'desktop' }), id = await seed(page), model = await fakeModel(page), get = (f, a) => page.evaluate(f, a);
  await go(page, '#/board/' + id); await ready(page); await page.waitForTimeout(500);
  const look = async () => { await page.click('.rb-tool:has-text("排緊")'); await page.click('.rb-arr button:has-text("內容")'); };
  model.reply = '{"kinds":["場景","服裝","外星人"]}'; await look(); await page.waitForSelector('.rb-done:has-text("就這樣")');
  const sent = model.seen[0].messages.at(-1).content.filter((c) => c.type === 'image_url'); assert.equal(sent.length, 3);
  assert.ok(sent.every((c) => /^data:image\//.test(c.image_url.url) && c.image_url.url.length < 200000), '送的是縮小過的圖');
  const groups = () => get(() => { const l = window.__board.surface.getDoc().nodes; return l.filter((n) => n.type === 'frame').map((f) => [f.data.title, l.filter((n) => n.parentId === f.id).map((n) => n.data.alt).join()]); });
  await page.click('.rb-done:has-text("就這樣")'); await page.waitForTimeout(500); assert.deepEqual((await groups()).sort(), [['其他', '綠'], ['場景', '紅'], ['服裝', '藍']].sort());
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300); assert.deepEqual(await groups(), [], '復原一次就回到原本');
  // 模型亂回也不會壞，板子不動
  const before = JSON.stringify(await get(() => window.__board.surface.getDoc())); model.reply = '這些圖都很美'; await look(); await page.waitForSelector('.cz-toast, .rb-done:has-text("不要")', { timeout: 20000 });
  if (await page.locator('.rb-done:has-text("不要")').count()) await page.click('.rb-done:has-text("不要")'); await page.waitForTimeout(500); assert.equal(JSON.stringify(await get(() => window.__board.surface.getDoc())), before);
  // 這塊板子不給模型看：一張都不送
  const n = model.seen.length; await get(() => import('/chizu/core/settings.mjs').then((m) => m.settings.set('ai.kinds', { board: false }))); await page.waitForTimeout(3200);
  await look(); await page.waitForSelector('.cz-toast:has-text("設成不給模型看")'); await page.waitForTimeout(500); assert.equal(model.seen.length, n, '一張都沒送出去');
  assert.deepEqual(page.errors, []); console.log('排到瀏覽器之後跑了 ' + Math.round((Date.now() - T) / 1000) + ' 秒');
}));
