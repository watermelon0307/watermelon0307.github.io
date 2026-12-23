// 詞庫的真實操作：加單字、遮住來背、變成卡片、從語伴學院加、考試、用說的
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const fresh = async (opt = {}) => { const page = await open({ size: 'phone', path: '/chizu/#/lexicon', ...opt }); await page.waitForSelector('.lx'); page.go = async (h) => { await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await page.waitForTimeout(350); }; return page; };
  const all = (page, kind) => page.evaluate((k) => import('/chizu/core/store.mjs').then((m) => m.store.all(k).map((o) => ({ ...o }))), kind);
  const clean = (page) => assert.deepEqual(page.errors.filter((e) => !/favicon|ERR_FILE/.test(e)), []);

  await test('加單字：教材有的字點一下帶入、羅馬字自動補、同時變成卡片；重複會擋', async () => {
    const page = await fresh(); await page.getByRole('button', { name: '加第一個' }).click(); await page.waitForSelector('.lx-form'); const box = page.locator('.lx-form input').first(); await box.fill('友達'); await page.waitForSelector('.lx-hit', { timeout: 8000 }); await page.locator('.lx-hit').click(); await page.getByRole('button', { name: '存起來，再加一個' }).click(); await page.waitForTimeout(250);
    const [w] = await all(page, 'word'); assert.equal(w.title, '友達'); assert.equal(w.reading, 'ともだち'); assert.equal(w.roman, 'tomodachi'); assert.equal(w.meaning, '朋友'); assert.equal(w.lang, 'ja'); const cards = await all(page, 'card'); assert.equal(cards.length, 2); assert.ok(cards.every((c) => c.wordId === w.id)); assert.equal(cards[0].front, '友達[ともだち]'); assert.deepEqual((await all(page, 'deck')).map((d) => d.title).sort(), ['日文', '詞庫'].sort());
    await box.fill('友達'); await page.getByRole('button', { name: '存起來，再加一個' }).click(); await page.waitForSelector('.lx-form .cz-note'); assert.match(await page.textContent('.lx-form .cz-note'), /已經在單字本/); assert.equal((await all(page, 'word')).length, 1); clean(page); await page.close();
  });
  await test('遮意思：點一下才看得到，再點才進去；改單字，卡片跟著改', async () => {
    const page = await fresh(); await page.evaluate(() => import('/chizu/modules/lexicon/tools.mjs').then((m) => m.run({ words: [{ word: '銀行', reading: 'ㄧㄣˊ ㄏㄤˊ', meaning: '存錢的地方', lang: 'zh' }, { word: 'render', reading: 'ˈrɛndər', meaning: '算繪', lang: 'en', example: 'It takes an hour to render the scene.', translation: '算繪要一小時。' }], card: true }))); await page.go('#/lexicon'); await page.waitForSelector('.lx-book ruby'); assert.deepEqual(await page.$$eval('.lx-book rt', (l) => l.map((x) => x.textContent)), ['ㄧㄣˊ', 'ㄏㄤˊ']);
    await page.getByText('遮意思').click(); const row = page.locator('.lx-book > div').filter({ hasText: 'render' }); const color = () => row.locator('span > i').first().evaluate((e) => getComputedStyle(e).color); assert.match(await color(), /, 0\)$|transparent/); await row.locator('button').first().click(); await page.waitForTimeout(150); assert.doesNotMatch(await color(), /, 0\)$|transparent/); assert.match(await page.evaluate(() => location.hash), /#\/lexicon$/); await row.locator('button').first().click(); await page.waitForSelector('.lx-one h1'); assert.match(await page.textContent('.lx-one'), /算繪[\s\S]*It takes an hour[\s\S]*2 張卡片/); assert.deepEqual(await overflow(page), []);
    await page.getByRole('button', { name: '編輯', exact: true }).click(); await page.waitForSelector('.lx-form'); await page.locator('.lx-form textarea').first().fill('算圖；呈現'); await page.waitForTimeout(800); const mine = (await all(page, 'card')).filter((c) => /render/.test(c.front + c.back)); assert.equal(mine.length, 2); assert.ok(mine.some((c) => c.back === '算圖；呈現') && mine.some((c) => c.front === '算圖；呈現')); clean(page); await page.close();
  });
  await test('從語伴學院加一整級；考試：錯的排回今天', async () => {
    const page = await fresh({ size: 'desktop' }); await page.go('#/lexicon/academy'); await page.waitForSelector('.lx-book', { timeout: 10000 }); await page.locator('.lx-all').getByRole('checkbox').click(); const n = +(/加 (\d+) 個/.exec(await page.textContent('.lx-foot')) || [])[1]; assert.ok(n >= 50); await page.locator('.lx-foot').getByRole('button').last().click(); await page.waitForFunction(() => location.hash === '#/lexicon'); assert.equal((await all(page, 'word')).length, n); assert.equal((await all(page, 'card')).length, n * 2);
    await page.go('#/lexicon/academy'); await page.waitForSelector('.lx-all'); assert.match(await page.textContent('.lx-all'), /都加過了/); await page.go('#/lexicon/test'); await page.getByRole('button', { name: '開始', exact: true }).click(); await page.waitForSelector('.kq'); await page.getByRole('button', { name: /不會，看答案/ }).click(); await page.waitForTimeout(300); const wrong = (await all(page, 'card')).filter((c) => (c.log || []).some((l) => l[1] === 1)); assert.equal(wrong.length, 1); clean(page); await page.close();
  });
  await test('用說的加；每日一字同一天固定；空的時候不報錯', async () => {
    const page = await fresh(); const r = await page.evaluate(async () => { const { match, run } = await import('/chizu/modules/lexicon/tools.mjs'), { wordOfDay } = await import('/chizu/modules/lexicon/widgets.mjs'), a = match('加日文單字：食べる（たべる）= 吃；水 = 水'), none = wordOfDay([], new Map()), x = run(a.args); const { store } = await import('/chizu/core/store.mjs'), l = store.all('word'); return { a: a.args, m: x.message, none, same: wordOfDay(l, new Map(), '2026-01-05').id === wordOfDay(l.slice().reverse(), new Map(), '2026-01-05').id, no: match('今天天氣如何') }; });
    assert.deepEqual(r.a.words[0], { word: '食べる', reading: 'たべる', meaning: '吃', lang: 'ja' }); assert.match(r.m, /加了 食べる、水（日文）/); assert.equal(r.none, null); assert.ok(r.same); assert.equal(r.no, null); clean(page); await page.close();
  });
});
