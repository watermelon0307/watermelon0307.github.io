// 區塊編輯器：手機上的工具列、插入選單、長按搬移與底部選單（真的瀏覽器，觸控）
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
import { lab } from './editor-lab.mjs';

const P = (content, more) => ({ type: 'paragraph', content, ...more });
test('手機', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone' }), start = async (blocks, props) => { await page.evaluate(() => { document.querySelector('#lab')?.remove(); }); return lab(page, { blocks, props }); };
    // 瀏覽器自動化沒有真的螢幕鍵盤，用縮短看得到的高度代替
    const keyboard = (h) => page.evaluate((h) => { const v = window.visualViewport; Object.defineProperty(v, 'height', { configurable: true, get: () => innerHeight - h }); v.dispatchEvent(new Event('resize')); }, h);

    await t.test('工具列貼著鍵盤，按了不會收起鍵盤、選取還在', async () => {
      const ed = await start([P('第一段文字'), P('第二段')]);
      assert.equal(await page.locator('.ed-key').count(), 0);
      await page.tap('#lab .ed-txt'); await keyboard(300); await page.waitForTimeout(450);
      const bar = await page.locator('.ed-key').boundingBox(); assert.equal(Math.round(bar.y + bar.height), 544); assert.ok(bar.height >= 48);
      await ed.caret(0, 1, 0, 3); await page.waitForTimeout(80); await page.tap('.ed-key [aria-label="粗體"]'); assert.equal((await ed.blocks())[0].content, '第**一段**文字'); assert.equal(await ed.sel(), '0:1→0:3');
      await ed.caret(1, 3); await page.waitForTimeout(80); await page.tap('.ed-key [aria-label="往內縮"]'); await page.tap('.ed-key [aria-label="核取清單"]'); assert.equal((await ed.blocks())[1].type, 'checkbox');
      await page.tap('.ed-key [aria-label="收起鍵盤"]'); await page.waitForTimeout(60); assert.equal(await page.locator('.ed-key').count(), 0); await keyboard(0);
    });
    await t.test('插入選單在鍵盤上方，點了就換成那一種', async () => {
      const ed = await start([P('')]);
      await page.tap('#lab .ed-txt'); await keyboard(300); await page.waitForTimeout(450); await page.tap('.ed-key [aria-label="插入"]'); await page.waitForTimeout(80);
      const list = await page.locator('.ed-pop').boundingBox(), bar = await page.locator('.ed-key').boundingBox(); assert.ok(list.y + list.height <= bar.y && list.y > 0);
      const row = await page.locator('.ed-it').first().boundingBox(); assert.ok(row.height >= 44);
      await page.tap('.ed-it:has-text("大標題")'); assert.equal((await ed.blocks())[0].type, 'heading'); await ed.ime(['ㄅ'], '標'); assert.equal((await ed.blocks())[0].content, '標'); await keyboard(0);
    });
    await t.test('長按提起一塊：移動就搬，放開出選單', async () => {
      const ed = await start([P('甲'), P('乙'), P('丙')]); await page.evaluate(() => document.activeElement?.blur());
      const at = async (i) => { const b = await page.locator('#lab .ed-b').nth(i).boundingBox(); return { x: b.x + 40, y: b.y + b.height / 2 }; }, touch = (type, p) => ed.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
      const a = await at(0), z = await at(2); await touch('touchStart', a); await page.waitForTimeout(520); assert.equal(await ed.sel(), 'pick 0');
      await touch('touchMove', { x: a.x, y: a.y + 20 }); await touch('touchMove', { x: a.x, y: z.y + 40 }); await page.waitForTimeout(40); await touch('touchEnd'); await page.waitForTimeout(120); assert.equal((await ed.md()).replace(/paragraph:/g, ''), '乙\n丙\n甲');
      await page.tap('.ed-key [aria-label="完成"]'); const b = await at(1); await touch('touchStart', b); await page.waitForTimeout(520); await touch('touchEnd'); await page.waitForTimeout(400); await page.tap('.cz-menu button:has-text("刪除")'); await page.waitForTimeout(300); assert.equal((await ed.md()).replace(/paragraph:/g, ''), '乙\n甲');
      await touch('touchStart', await at(0)); await page.waitForTimeout(520); await touch('touchEnd'); await page.waitForTimeout(350); await page.evaluate(() => history.length && document.querySelector('.cz-sheet-w').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await page.waitForTimeout(350);
      const more = await at(1); await touch('touchStart', more); await touch('touchEnd'); await page.waitForTimeout(60); assert.equal(await ed.sel(), 'pick 0,1');          // 選了一塊之後，點別塊就一起選
      await page.tap('.ed-key [aria-label="往內縮"]'); await page.tap('.ed-key [aria-label="複製一份"]'); await page.waitForTimeout(60); assert.equal((await ed.blocks()).length, 4);
      assert.equal(await page.evaluate(() => document.activeElement === document.body), true);          // 對整塊做事時不會把鍵盤叫出來，所以還能再長按搬移
      assert.deepEqual((await overflow(page)).slice(0, 3), []);
    });
    assert.deepEqual(page.errors.filter((e) => !/404|模組「.+」沒有載入/.test(e)), []);
  });
});
