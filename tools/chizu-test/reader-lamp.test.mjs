// 閱讀燈：貼一段文字就能讀、只亮一段、一行、詞組會自己往下；讀書時和書架記同一個位置
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { STORY, addFile, go, objs, until, mine } from './reader-kit.mjs';

test('手機：貼文字、換讀法、自動往下、記得書讀到哪', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/lamp' }), button = (name) => page.getByRole('button', { name, exact: true }).last(), lit = () => page.locator('.is-lit').first().textContent(), mode = async (name) => { await page.getByRole('tab', { name, exact: true }).click(); await page.waitForTimeout(350); }; page.setDefaultTimeout(15000);
  await button('貼一段文字').click(); await page.fill('.lp-paste textarea', ['第一段很短。', '第二段也很短。', '第三段。', '第四段。'].join('\n')); await button('開始讀').click(); await page.waitForSelector('.is-lit'); assert.equal(await lit(), '第一段很短。'); assert.equal(await page.locator('.is-lit').count(), 1); await button('往下').click(); assert.ok(await until(async () => (await lit()) === '第二段也很短。')); await button('往上').click(); assert.ok(await until(async () => (await lit()) === '第一段很短。'));
  await button('自動往下').click(); assert.ok(await until(async () => (await lit()) !== '第一段很短。', 8000), '自動往下要會動'); await button('停').click(); const was = await lit(); await page.waitForTimeout(2200); assert.equal(await lit(), was, '按停就停');
  const id = await addFile(page, Buffer.from(STORY), '小火.txt', { onShelf: true }); await go(page, '#/lamp/read?id=' + id); await page.waitForSelector('.is-lit'); await mode('一行'); const gap = () => page.evaluate(() => { const s = document.querySelector('.lp').getBoundingClientRect(), u = document.querySelector('.lp-veil.is-up').getBoundingClientRect(), l = document.querySelector('.lp-veil.is-low').getBoundingClientRect(); return [Math.round(l.top - u.bottom), Math.round(u.bottom - s.top)]; }), [high, top] = await gap(); assert.ok(high > 24 && high < 70 && top > 100, '只露出一行：' + [high, top]);
  await mode('詞組'); const first = await page.locator('.lp-one b').textContent(); await button('自動往下').click(); assert.ok(await until(async () => (await page.locator('.lp-one b').textContent()) !== first)); await button('停').click(); await mode('一段'); for (let i = 0; i < 4; i++) { await button('往下').click(); await page.waitForTimeout(500); } await page.waitForTimeout(1200); const b = (await objs(page, 'book')).find((x) => x.id === id); assert.ok(b.place.o > 0 && b.pct > 0, '書架上的進度要跟著走'); await button('離開閱讀燈').click(); assert.deepEqual(mine(page), []);
}));
