// 計算：真的打字、看結果、在搜尋列直接得到答案、開報價單
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const go = (page, h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h);
test('計算', { timeout: 200000 }, (t) => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/calc' }), small = await open({ size: 'phone', path: '/chizu/#/calc/note' });
  await t.test('鍵盤打算式、按 Enter、點歷史拿回來', async () => {
    await page.waitForSelector('.calc-pad'); await page.keyboard.type('(1200+350)*2'); await page.waitForFunction(() => document.querySelector('.calc-out').textContent.includes('3,100')); await page.keyboard.press('Enter'); await page.keyboard.type('+10%'); await page.waitForFunction(() => document.querySelector('.calc-out').textContent.includes('3,410')); await page.keyboard.press('Escape');
    await page.locator('.calc-tape button').first().click(); await page.waitForFunction(() => /3,100|1200/.test(document.querySelector('.calc-screen').textContent));
  });
  await t.test('搜尋列直接給答案：算式、換算、顏色', async () => {
    for (const [q, want] of [['123*4', '492'], ['3 公斤 換 磅', '6.61'], ['#ffd66b', '214']]) { await page.keyboard.press('Control+k'); await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.closest('.is-find')); await page.keyboard.type(q); await page.waitForFunction((w) => document.querySelector('.is-find')?.innerText.includes(w), want, { timeout: 6000 }); await page.keyboard.press('Escape'); await page.waitForSelector('.is-find', { state: 'detached' }); }
  });
  await t.test('公式筆記：手機上每一行的結果都對齊，會自己存', async () => {
    await small.waitForSelector('.calc-paper textarea'); await small.fill('.calc-paper textarea', '機票 = 12800\n飯店 = 3200 * 4 這一行寫得很長很長會換到第二行去才對\n3 公里 換 英里\n今天 + 30 天\nsum'); await small.waitForFunction(() => document.querySelectorAll('.calc-line > button').length >= 3);
    const rows = await small.evaluate(() => [...document.querySelectorAll('.calc-line')].map((l) => { const a = l.children[0].getBoundingClientRect(), b = l.children[1].getBoundingClientRect(), one = 2.01875 * 16; return { off: Math.abs(a.top - b.top), tall: Math.round(a.height / one), row: Math.round(l.getBoundingClientRect().height / one) }; })); assert.ok(rows.every((r) => r.off < 2 && r.tall === r.row), JSON.stringify(rows)); assert.deepEqual(await overflow(small), []);
    assert.equal(await small.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('calcsheet').length), 1);
  });
  await t.test('報價單：一句話開好，成品上有總計，Excel 打得開', async () => {
    const r = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'); return runTool('make_quote', { client: '小安設計', title: '官網改版', items: [{ name: '網站設計', qty: 1, unit: '式', price: 48000 }], discount: 10 }, { source: 'user' }); }); assert.equal(r.ok, true, r.message); await go(page, r.open); await page.waitForFunction(() => { const s = document.querySelector('.calc-a4 > div')?.shadowRoot?.textContent || ''; return s.includes('小安設計') && /45,360|43,200/.test(s); }); const size = await page.evaluate(() => document.querySelector('.calc-a4 > div').getBoundingClientRect().width); assert.ok(size > 300, '成品有畫出來，寬 ' + size);
    const kinds = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), { quoteExcel } = await import('/chizu/modules/calc/quote-doc.mjs'), b = await quoteExcel(store.all('quotation')[0]), u = b instanceof Uint8Array ? b : new Uint8Array(await b.arrayBuffer()); return [u[0], u[1], u.length > 2000]; }); assert.deepEqual(kinds, [0x50, 0x4b, true]);
  });
  await t.test('工具：計算與換算給得出答案，換不了的會說', async () => {
    const out = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'), go = (n, a) => runTool(n, a, { source: 'user' }).catch((e) => ({ ok: false, message: e.message })); return [await go('calculate', { expression: '1200 打 85 折' }), await go('convert_unit', { text: '100 華氏 換 攝氏' }), await go('convert_unit', { text: '3 公斤 換 公里' })].map((r) => [r.ok, r.message]); }); assert.match(out[0][1], /1,?020/); assert.match(out[1][1], /37\.7/); assert.equal(out[2][0], false);
  });
  assert.deepEqual([...page.errors, ...small.errors], []);
}));
