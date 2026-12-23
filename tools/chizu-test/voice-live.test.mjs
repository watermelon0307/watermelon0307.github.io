// 字幕、指令、喚醒詞、朗讀在瀏覽器裡。辨識、朗讀、翻譯是假的，其他都是真的程式。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { fakeEar, fakeTranslator, fakeVoice, say } from './voice-fakes.mjs';

const TEXT = '起司放在室溫半小時再吃，香味才會出來。硬質的起司可以切薄一點，軟的就直接用湯匙挖。\n吃不完的部分用烘焙紙包起來，再放進盒子裡。一個星期內吃完最好。';
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'tablet', path: '/chizu/#/voice/captions', init: fakeEar + fakeVoice }); await page.waitForSelector('html[data-ready]', { timeout: 30000 }); await page.waitForSelector('.vc-foot .vc-key');
  const go = (h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h), all = (kind) => page.evaluate(async (k) => (await import('/chizu/core/store.mjs')).store.all(k).map((o) => structuredClone(o)), kind), key = () => page.click('.vc-foot .vc-key'), text = (s) => page.textContent(s), until = (fn, a) => page.waitForFunction(fn, a);

  await test('字幕：沒有翻譯的方式就只出原文，並說明', async () => {
    await page.evaluate(() => { delete window.Translator; }); await key(); await page.waitForSelector('.vc-foot.is-hear'); await say(page, 'Good morning', false); await until(() => document.querySelector('.is-now .vc-src')?.textContent.includes('Good morning')); await say(page, 'Good morning everyone', true); await page.waitForSelector('.vc-caps li:not(.is-now)'); assert.match(await text('.vc-caps li'), /Good morning everyone/); await page.waitForSelector('.tr-closed'); await key(); await page.waitForSelector('.vc-foot:not(.is-hear)');
  });
  await test('字幕：上面原文下面翻譯，可以放大到全畫面、轉過去給對面看', async () => {
    await page.evaluate(fakeTranslator); await page.click('button[aria-label=更多]'); await page.click('text=清掉重來'); await key(); await page.waitForSelector('.vc-foot.is-hear'); await say(page, 'the train leaves from platform three', false); await say(page, 'the train leaves from platform three', true); await until(() => document.querySelector('.vc-tr')?.textContent.includes('列車從第三月台發車')); await page.click('button[aria-label=放大給對面看]'); await page.waitForSelector('.vc-stage'); assert.match(await text('.vc-stage p'), /列車從第三月台發車/); await page.click('button[aria-label=轉過去給對面看]'); await page.waitForSelector('.vc-stage.is-flip'); await page.keyboard.press('Escape'); await page.waitForSelector('.vc-stage', { state: 'detached' }); await key(); await page.waitForSelector('.vc-foot:not(.is-hear)');
  });
  await test('指令：看得到聽到什麼；新增直接做，修改先給你看會變成怎樣', async () => {
    await go('#/voice/command'); await page.waitForSelector('.vc-tries'); await key(); await page.waitForSelector('.vc-foot.is-hear'); await say(page, '新增待辦買牛奶'); await until(() => document.querySelector('.vc-big')?.textContent.includes('新增待辦買牛奶')); await say(page, '新增待辦買牛奶', true); await key(); await page.waitForSelector('.vc-order.is-done'); assert.equal((await all('task'))[0].title, '買牛奶');
    const type = async (t) => { await page.fill('.vc-foot input', t); await page.keyboard.press('Enter'); }; await type('把買牛奶改成買豆漿'); await page.waitForSelector('.vc-order.is-confirm'); assert.match(await text('.vc-pre'), /買牛奶 → 買豆漿/); assert.equal((await all('task'))[0].title, '買牛奶', '還沒點頭就不能動'); await page.click('text=好，做吧'); await page.waitForSelector('.vc-order.is-big.is-done'); assert.equal((await all('task'))[0].title, '買豆漿');
    await page.click('.is-big >> text=復原'); await until(async () => (await import('/chizu/core/store.mjs')).store.all('task')[0].title === '買牛奶'); await type('刪除待辦買牛奶'); await page.waitForSelector('.vc-order.is-confirm'); await page.click('.is-big >> text=不要'); await page.waitForSelector('.vc-order.is-big.is-no'); assert.equal((await all('task')).length, 1);
    await type('記一則筆記 市集要帶零錢'); await page.waitForSelector('.vc-order.is-big.is-done'); assert.ok((await all('note')).some((n) => n.blocks.some((b) => /市集要帶零錢/.test(b.content || '')) || /市集要帶零錢/.test(n.title))); await type('香蕉飛機藍色'); await page.waitForSelector('.is-big.is-none'); assert.match(await text('.is-big'), /收件箱/); await type('打開日曆'); await until(() => location.hash === '#/calendar');
  });
  await test('喚醒詞：預設關著；打開後頂端一直看得到在聽，叫了名字才做事，關掉就停', async () => {
    assert.equal(await page.locator('.vc-pill').count(), 0); assert.equal(await page.evaluate(async () => (await import('/chizu/modules/voice/wake.mjs')).wake.peek()), null); await page.evaluate(() => { import('/chizu/modules/voice/wake.mjs').then((m) => { m.wakeOn(); }); }); await page.waitForSelector('.vc-pill.is-on'); assert.match(await text('.vc-pill'), /在聽/); await until(() => window.__ears.list.at(-1)?.live);
    await say(page, '新增待辦買蛋', true); await page.waitForTimeout(150); assert.ok(!(await all('task')).some((t) => t.title === '買蛋'), '沒叫名字不能做'); await say(page, '吱吱新增待辦買蛋', true); await page.waitForSelector('.vc-float .is-done'); assert.ok((await all('task')).some((t) => t.title === '買蛋')); await page.click('button[aria-label=不要聽了]'); await page.waitForSelector('.vc-pill', { state: 'detached' }); await until(() => !window.__ears.list.at(-1).live);
  });
  await test('朗讀：一句一句亮，換速度從那一句接著，離開頁面也繼續', async () => {
    await go('#/voice/read'); await page.waitForSelector('textarea.vc-paper'); await page.fill('textarea.vc-paper', TEXT); await page.click('.vc-go .is-primary'); await page.waitForSelector('.vc-read .is-now'); const first = await text('.is-now'); assert.match(first, /^起司放在室溫/); await until((t) => document.querySelector('.is-now')?.textContent !== t, first); assert.ok(await page.locator('.is-past').count());
    await page.click('.vc-player >> text=1 倍'); await page.click('text=1.5 倍'); await until(() => window.__said.at(-1).rate === 1.5); await page.click('.vc-read span >> text=吃不完的部分'); await until(() => /吃不完/.test(document.querySelector('.is-now')?.textContent)); await page.click('.vc-player button[aria-label=暫停]'); const held = await text('.is-now');
    await go('#/today'); await page.waitForSelector('.vc-pill'); assert.equal(await page.evaluate(() => navigator.mediaSession.metadata?.artist), '芝芝'); await page.click('button[aria-label=接著唸]'); await page.waitForSelector('button[aria-label=暫停朗讀]'); await page.click('button[aria-label=暫停朗讀]'); await go('#/voice/read'); await page.waitForSelector('.vc-read .is-now'); assert.ok((await text('.is-now')).length > 1, held);
  });
  await test('睡前定時：時間到，唸完那一句就停', async () => { await page.evaluate(async () => { window.__pace = 250; const m = await import('/chizu/modules/voice/reader.mjs'); m.jump(0); m.sleepIn(0.004); }); await until(async () => { const r = (await import('/chizu/modules/voice/reader.mjs')).reading.peek(); return r?.state === 'held' && !r.sleep && !r.over; }); });
  await test('關掉再打開，可以從上次那一句接著唸', async () => { await page.evaluate(async () => { window.__pace = 60000; (await import('/chizu/modules/voice/reader.mjs')).jump(2); }); await page.waitForTimeout(400); await page.reload(); await page.waitForSelector('html[data-ready]'); await page.waitForSelector('.vc-last'); await page.click('.vc-last button'); await page.waitForSelector('.vc-read .is-now'); assert.match(await text('.is-now'), /^吃不完的部分/); await page.click('text=換一段'); await page.waitForSelector('textarea.vc-paper'); });
  await test('唸得了文件：純文字、網頁檔、Markdown、Word；長的書分章節；讀不了的說得出原因', async () => {
    const r = await page.evaluate(async () => {
      const { sourceOf } = await import('/chizu/modules/voice/source.mjs'), { blocksToDocx } = await import('/chizu/fmt/docx.mjs'), { newBlock } = await import('/chizu/fmt/blocks.mjs'), file = (name, body, type = '') => sourceOf({ file: new File([body], name, { type }) }), bad = (p) => p.then(() => '', (e) => e.message), got = await blocksToDocx([newBlock('paragraph', { content: '文件裡的一段話。' })], { title: '週報' });
      const novel = Array.from({ length: 12 }, (_, i) => `第${i + 1}章 起司的一天\n${'今天的起司放在室溫半小時才切開來吃。'.repeat(160)}\n`).join('\n'), b = await file('小說.txt', novel);
      return { txt: await file('a.txt', '一段純文字。'), md: await file('b.md', '# 標題\n\n**粗體**的一段。'), html: await file('c.html', '<h1>大標</h1><p>網頁的一段。</p><script>alert(1)</script>'), docx: await file('d.docx', got.bytes || got.blob || got), chapters: b.chapters?.length, blank: await bad(file('e.txt', '  ')), odd: await bad(file('f.zip', 'PK', 'application/zip')) };
    });
    assert.equal(r.txt.text, '一段純文字。'); assert.match(r.md.text, /粗體的一段/); assert.ok(!/\*\*/.test(r.md.text)); assert.match(r.html.text, /網頁的一段/); assert.ok(!/alert/.test(r.html.text)); assert.match(r.docx.text, /文件裡的一段話/); assert.ok(r.chapters >= 10, String(r.chapters)); assert.match(r.blank, /讀不到文字/); assert.match(r.odd, /可以用 Word/);
  });
  await test('沒有畫面錯誤', () => assert.deepEqual(page.errors.filter((e) => !(/^404 /.test(e) && !/modules\/(?:voice|recorder)\//.test(e)) && !/Failed to load resource/.test(e)), []));
});
