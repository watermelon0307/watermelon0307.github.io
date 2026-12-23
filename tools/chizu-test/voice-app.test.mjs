// 聽寫在瀏覽器裡：說話時就出現、停下來想不會斷、變成筆記／待辦日程／重點／心智圖／收件箱、詞庫、多人、純本機模式。
// 辨識用假的（真的要連到瀏覽器廠商），其他都是真的程式。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
import { fakeEar, fakeVoice, say, hang } from './voice-fakes.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/voice', init: fakeEar + fakeVoice }); await page.waitForSelector('html[data-ready]', { timeout: 30000 }); await page.waitForSelector('.vc-foot .vc-key');
  const all = (kind) => page.evaluate(async (k) => (await import('/chizu/core/store.mjs')).store.all(k).map((o) => structuredClone(o)), kind), sheetGone = () => page.waitForSelector('.cz-sheet', { state: 'detached' }), shut = async () => { await page.keyboard.press('Escape'); await sheetGone(); }, set = (k, v) => page.evaluate(([a, b]) => import('/chizu/core/settings.mjs').then((m) => m.settings.set(a, b)), [k, v]);
  const paper = () => page.evaluate(async () => (await import('/chizu/modules/voice/doc.mjs')).paper.peek().text), blank = () => page.evaluate(() => import('/chizu/modules/voice/doc.mjs').then((m) => m.change({ text: '', digest: null, saved: null, multi: false }))), hear = async (...l) => { for (const t of l) { await say(page, t.slice(0, 2)); await say(page, t, true); } };

  await test('說話時字就出現；辨識自己斷掉會接著聽，前面說的都還在', async () => {
    await page.click('.vc-foot .vc-key'); await page.waitForSelector('.vc-foot.is-hear'); await say(page, '下週三下午'); await page.waitForFunction(() => document.querySelector('.vc-tail')?.textContent.includes('下週三下午')); await say(page, '下週三下午三點跟小安開會', true); await page.waitForFunction(() => document.querySelector('.vc-paper').textContent.startsWith('下週三下午三點跟小安開會'));
    const n = await page.evaluate(() => window.__ears.list.length); await hang(page); await page.waitForFunction((k) => window.__ears.list.length > k && window.__ears.list.at(-1).live, n); await hear('海報這週五以前要送印', '記得問阿哲星期六有沒有空'); await page.click('.vc-foot .vc-key'); await page.waitForSelector('.vc-foot.is-done');
    const t = await paper(); assert.match(t, /^下週三下午三點跟小安開會[，。]海報這週五以前要送印[，。]記得問阿哲星期六有沒有空。$/);
  });
  await test('變成待辦和日程：可以拿掉不要的，加完能一次復原', async () => {
    await page.click('.vc-turn button:nth-child(1)'); await page.waitForSelector('.vc-plans li'); assert.equal(await page.locator('.vc-plans li').count(), 3); await page.click('.vc-plans li:nth-child(3) [role=checkbox]'); assert.match(await page.textContent('.vc-plans .is-primary'), /加入 2 件/); await page.click('.vc-plans .is-primary'); await sheetGone();
    const [e] = await all('event'), k = await all('task'); assert.match(e.title, /小安開會|跟小安開會/); assert.match(e.startAt, /T15:00/); assert.deepEqual(k.map((x) => x.title), ['海報要送印']); assert.ok(k[0].due); await page.click('.cz-toasts >> text=復原'); await page.waitForFunction(async () => { const { store } = await import('/chizu/core/store.mjs'); return !store.all('task').length && !store.all('event').length; });
  });
  await test('存成筆記：內容在、標題像樣，再按一次是打開它而不是再存一份', async () => {
    await page.click('.vc-go .is-primary'); await page.waitForSelector('text=打開筆記'); const [n] = await all('note'); assert.equal(n.source, 'voice'); assert.ok(n.title.length > 1 && n.title.length < 40, n.title); assert.ok(n.blocks.some((b) => /海報這週五/.test(b.content || ''))); assert.equal((await all('note')).length, 1);
    await page.click('.vc-go .is-primary'); await page.waitForFunction((id) => location.hash.includes(id), n.id); await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/voice'))); await page.waitForSelector('.vc-foot.is-done');
  });
  await test('重點和心智圖打得開，心智圖存成筆記', async () => {
    await page.click('.vc-turn button:nth-child(2)'); await page.waitForSelector('.dg'); assert.match(await page.textContent('.dg'), /海報要送印/); await shut(); await page.click('.vc-turn button:nth-child(3)'); await page.waitForSelector('.vc-map canvas'); await page.click('.vc-mind .is-primary'); await page.waitForFunction(() => location.hash.startsWith('#/notes/')); assert.ok((await all('note')).some((n) => n.type === 'mindmap')); await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/voice')));
  });
  await test('詞庫：常聽錯的字自動換掉；說「換行、句號」會變成標點', async () => {
    await page.waitForSelector('.vc-foot .vc-key'); await blank(); await page.click('button[aria-label=更多]'); await page.click('text=常聽錯的字'); await page.waitForSelector('.vc-words'); await page.locator('.vc-words input').nth(0).fill('吱主'); await page.locator('.vc-words input').nth(1).fill('芝祖'); await page.click('.vc-words form button'); await page.waitForSelector('.vc-words li'); await shut();
    await page.click('.vc-foot .vc-key'); await page.waitForSelector('.vc-foot.is-hear'); await hear('先去吱主買蛋糕 換行 再回家'); await page.click('.vc-foot .vc-key'); await page.waitForSelector('.vc-foot.is-done'); assert.equal(await paper(), '先去芝祖買蛋糕\n再回家');
  });
  await test('放進收件箱，紙就清空', async () => { await page.click('.vc-turn button:nth-child(4)'); await page.waitForFunction(() => document.querySelector('textarea.vc-paper')?.value === ''); const [i] = await all('inbox'); assert.match(i.content, /^先去芝祖買蛋糕\n再回家/); });
  await test('好幾個人說話：點了名字，那個人說的就寫在他底下', async () => {
    await set('voice.people', ['小安', '阿哲']); await page.click('button[aria-label=更多]'); await page.click('text=有好幾個人說話'); await page.click('.vc-foot .vc-key'); await page.waitForSelector('.vc-names'); await page.click('.vc-names >> text=小安'); await hear('我們先看首頁'); await page.click('.vc-names >> text=阿哲'); await hear('設計稿畫好了'); await page.click('.vc-foot .vc-key'); await page.waitForSelector('.vc-paper.is-who'); assert.deepEqual((await paper()).split('\n').map((l) => l.split('：')[0]), ['小安', '阿哲']);
    await page.click('.vc-whobar >> text=小安'); await page.click('.vc-paper button:nth-child(2)'); assert.deepEqual((await paper()).split('\n').map((l) => l.split('：')[0]), ['小安', '小安']);
  });
  await test('草稿關掉再打開還在', async () => { await page.waitForTimeout(500); await page.reload(); await page.waitForSelector('html[data-ready]'); await page.waitForSelector('.vc-paper.is-who'); assert.match(await page.textContent('.vc-paper'), /設計稿畫好了/); });
  await test('麥克風被擋下來時，說得出怎麼打開', async () => { await blank(); await page.evaluate(() => { window.__ears.deny = 'not-allowed'; }); await page.click('.vc-foot .vc-key'); await page.waitForSelector('.cz-toast'); assert.match(await page.textContent('.cz-toasts'), /麥克風/); await page.waitForSelector('.vc-foot:not(.is-hear)'); await page.evaluate(() => { window.__ears.deny = ''; }); });
  await test('純本機模式：裝置上聽不了這個語言，就把麥克風收起來並說明', async () => { await set('ai.localOnly', true); await page.waitForSelector('.vc-foot .vc-key', { state: 'detached' }); assert.match(await page.textContent('.vc-foot'), /純本機模式/); await set('ai.localOnly', false); await page.waitForSelector('.vc-foot .vc-key'); assert.match(await page.textContent('.vc-foot'), /送到它的廠商/); });
  await test('沒有畫面錯誤，小手機上不會左右捲動', async () => { const p = await open({ size: 'small', path: '/chizu/#/voice', init: fakeEar + fakeVoice }); for (const h of ['', '/captions', '/command', '/read']) { await p.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go('#/voice' + x)), h); await p.waitForTimeout(350); assert.deepEqual(await overflow(p), [], h || '聽寫'); } assert.deepEqual(own(page.errors), []); assert.deepEqual(own(p.errors), []); });
});
/** 別的模組還沒寫好的檔案不算這裡的錯 */
function own(list) { return list.filter((e) => !(/^404 /.test(e) && !/modules\/(?:voice|recorder)\//.test(e)) && !/Failed to load resource/.test(e)); }
