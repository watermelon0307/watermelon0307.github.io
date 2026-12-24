// 說到不想活了：聊天、今日那一行、快速記錄、語音都先關心人，不會多出一件待辦。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const count = (page) => page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); return ['task', 'event', 'inbox', 'health'].map((k) => store.all(k).length); });

test('先關心人，不變成待辦', { timeout: 900000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]', { timeout: 60000 });
  const before = await count(page), line = page.getByLabel('告訴芝芝你想記下什麼').first();
  await line.fill('明天想死了算了'); await line.press('Enter');
  const card = page.locator('.ch-a .mo-care').last(); await card.waitFor({ timeout: 30000 });
  const text = await card.innerText(); assert.match(text, /我有點擔心你/); assert.match(text, /119/); assert.match(text, /1925/);
  assert.equal(await card.locator('a[href="tel:1925"]').count(), 1);
  assert.deepEqual(await count(page), before, '什麼都沒有多出來');
  // 不是在說這個：照平常處理
  // 要等到真的回完（is-done）：「芝芝在想」的轉圈也是 .ch-a 裡的 <p>，只等它出現的話，下一句會在她還在忙的時候送出去，被擋下來
  await page.getByRole('button', { name: '不是在說這個，照平常處理' }).click(); await page.waitForFunction(() => !document.querySelector('.ch-a .mo-care'), null, { timeout: 15000 }); await page.waitForFunction(() => document.querySelector('.ch-a.is-done :is(.ch-step, .ch-ask, .cz-md, p)'), null, { timeout: 30000 });
  // 口頭禪不會跳出來
  const box = page.getByLabel('訊息'); await box.fill('笑死我了'); await page.waitForTimeout(150); await box.press('Enter'); await page.waitForFunction(() => document.querySelectorAll('.ch-a').length >= 2, null, { timeout: 30000 }); await page.waitForTimeout(600); assert.equal(await page.locator('.ch-a .mo-care').count(), 0);
  assert.deepEqual(page.errors, []);
}));

test('快速記錄和語音也一樣；放了信任的人會排在最前面', { timeout: 900000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]', { timeout: 60000 });
  await page.evaluate(async () => { const { settings } = await import('/chizu/core/settings.mjs'); settings.set('mood.contacts', [{ id: 'c1', name: '姊姊', tel: '0912345678', note: '' }]); const { openCapture } = await import('/chizu/shell/capture.mjs'); openCapture({ text: '不想活了' }); });
  const card = page.locator('.sh-cap .mo-care'); await card.waitFor({ timeout: 30000 }); const names = await card.locator('.cz-row b, .cz-row strong').allInnerTexts(); assert.ok(/姊姊/.test(names.join()) || /姊姊/.test(await card.innerText())); assert.ok((await card.innerText()).indexOf('姊姊') < (await card.innerText()).indexOf('安心專線'), '自己放的人在前面，專線也還在');
  assert.equal(await page.locator('.sh-cap-p').count(), 0, '不會猜成待辦或日程');
  const before = await count(page); await page.evaluate(async () => { const { obey } = await import('/chizu/modules/voice/order.mjs'); await obey('我想傷害自己'); }); assert.deepEqual(await count(page), before);
  assert.deepEqual(page.errors, []);
}));
