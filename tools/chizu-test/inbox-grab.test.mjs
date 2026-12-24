// 手機、平板選了字：下面出現一顆「收進收件箱」；外文的翻譯併在同一條；有自己選字工具列的地方不出現；設定可以關。
import test from 'node:test'; import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const start = async (size) => { const page = await open({ size, path: '/chizu/#/inbox' }); await page.waitForSelector('html[data-ready]', { state: 'attached' }); await page.evaluate(async () => { const [{ store }, { settings }, { go }] = await Promise.all(['core/store.mjs', 'core/settings.mjs', 'core/router.mjs'].map((f) => import('/chizu/' + f))); Object.assign(window, { S: store, settings, go }); }); return page; };
  // 在畫面上放一段字再選起來（top：離上面多遠）
  const pick = (page, text, top = 300, tag = 'p') => page.evaluate(({ text, top, tag }) => { document.getElementById('t-pick')?.remove(); const el = document.createElement(tag); el.id = 't-pick'; if (tag !== 'p') el.contentEditable = 'true'; el.textContent = text; el.style.cssText = `position:fixed;z-index:30;left:20px;right:20px;top:${top}px;margin:0;padding:6px;background:var(--bg)`; document.body.append(el); getSelection().selectAllChildren(el); }, { text, top, tag });
  const bar = (page) => page.locator('.ib-grab'), quiet = (page) => page.waitForTimeout(700);
  const page = await start('phone');

  await test('選字 → 按「收進收件箱」：進了收件箱、選取收起來；復原就拿回去', async () => {
    await pick(page, '鐘樓的影子會動，但鐘不會。'); await bar(page).waitFor(); await bar(page).getByRole('button', { name: '收進收件箱' }).click(); await page.waitForFunction(() => S.all('inbox').length === 1);
    assert.deepEqual(await page.evaluate(() => { const o = S.all('inbox')[0]; return [o.content, o.from, String(getSelection())]; }), ['鐘樓的影子會動，但鐘不會。', 'capture', '']); await bar(page).waitFor({ state: 'detached' }); await page.getByRole('button', { name: '復原' }).last().click(); await page.waitForFunction(() => !S.all('inbox').length);
  });
  await test('停的位置不蓋住選到的字，也不蓋住底部的輸入列；取消選取就收起來', async () => {
    for (const top of [120, 420, 700]) {
      await pick(page, '主角怕冷，是因為小時候掉進過湖裡。', top); await quiet(page); const r = await page.evaluate(() => { const b = document.querySelector('.ib-grab').getBoundingClientRect(), t = document.getElementById('t-pick').getBoundingClientRect(), dock = innerHeight - parseFloat(getComputedStyle(document.querySelector('.sh')).getPropertyValue('--dock-h')); return { apart: Math.max(t.top - b.bottom, b.top - t.bottom), above: dock - b.bottom, in: b.left >= 0 && b.right <= innerWidth && b.top >= 0 }; });
      assert.ok(r.apart > 8 && r.above > 8 && r.in, `選的字在 ${top}：${JSON.stringify(r)}`);
    }
    await page.evaluate(() => getSelection().removeAllRanges()); await bar(page).waitFor({ state: 'detached' });
  });
  await test('選到外文：翻譯併在同一條，不會有兩顆疊在一起；中文就只有一顆', async () => {
    await pick(page, 'The clock tower strikes twice every single day.'); await bar(page).getByRole('button', { name: '翻譯' }).waitFor(); assert.equal(await page.locator('.tr-pill').count(), 0); await bar(page).getByRole('button', { name: '翻譯' }).click(); await page.locator('.tr-quick').waitFor(); await page.keyboard.press('Escape'); await page.locator('.tr-quick').waitFor({ state: 'detached' });
    await pick(page, '這一段是中文，不用翻譯。'); await bar(page).waitFor(); await quiet(page); assert.equal(await bar(page).getByRole('button').count(), 1);
  });
  await test('正在編輯的地方不出現：那裡有自己的工具列', async () => { await page.evaluate(() => getSelection().removeAllRanges()); await bar(page).waitFor({ state: 'detached' }); await pick(page, '正在編輯的一段字', 300, 'div'); await quiet(page); assert.equal(await bar(page).count(), 0); });
  await test('設定關掉就不出現；外文的翻譯鈕回到自己的位置', async () => {
    await page.evaluate(() => { document.getElementById('t-pick')?.remove(); go('#/settings/inbox'); }); const sw = page.getByRole('switch', { name: '選字時出現收進收件箱' }); await sw.click(); assert.equal(await page.evaluate(() => settings.peek('inbox.pill')), false);
    await pick(page, 'The clock tower strikes twice every single day.'); await page.locator('.tr-pill').waitFor(); assert.equal(await bar(page).count(), 0); assert.deepEqual(page.errors, []);
  });
  await test('電腦上不出現按鈕，照舊按 Alt+S', async () => {
    const desk = await start('desktop'); await pick(desk, '桌面上選的一段字'); await quiet(desk); assert.equal(await bar(desk).count(), 0); await desk.keyboard.press('Alt+KeyS'); await desk.waitForFunction(() => S.all('inbox')[0]?.content === '桌面上選的一段字'); assert.deepEqual(desk.errors, []); await desk.close();
  });
});
