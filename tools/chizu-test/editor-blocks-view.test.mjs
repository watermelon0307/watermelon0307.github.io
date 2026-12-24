// 唯讀顯示與差異預覽：真的瀏覽器。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('唯讀顯示與差異預覽', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone' }), wait = (ms) => page.waitForTimeout(ms);
    await page.waitForSelector('html[data-ready]', { state: 'attached' });                // 等開機後補載的清單到齊，才不會算進卡片預覽
    // 把 BlockView 直接畫在一個空的容器裡
    const draw = (list) => page.evaluate(async (list) => {
      const [lib, v] = await Promise.all([import('/chizu/core/lib.mjs'), import('/chizu/editor/view.mjs')]);
      document.querySelector('#lab')?.remove(); const box = document.createElement('div'); box.id = 'lab'; box.style.cssText = 'position:fixed;inset:0;z-index:70;overflow:auto;background:var(--bg);padding:16px'; document.body.append(box);
      const t0 = performance.now(); lib.render(lib.html`<div>${list.map((p, i) => lib.html`<section key=${i} style="margin-bottom:8px"><${v.BlockView} ...${p} /></section>`)}</div>`, box); box.getBoundingClientRect(); return performance.now() - t0;
    }, list);
    const B = (id, type, content, more) => ({ id, type, content, indent: 0, ...more });
    const note = (n) => [B('h' + n, 'heading', `第 ${n} 篇`, { level: 2 }), B('p' + n, 'paragraph', '今天把**行程**排好了，還要確認 [飯店](https://example.com) 和機票，記得帶護照影本。'.repeat(2)), B('c' + n, 'checkbox', '買網卡', { checked: n % 2 === 0 }), B('t' + n, 'table', '', { header: true, rows: [['日期', '花費'], ['5/1', '2400']] }), B('g' + n, 'code', 'const a = 1;\nlet b = 2;', { lang: 'js' }), B('m' + n, 'math', 'a^2+b^2'), B('k' + n, 'chart', '', { data: [{ name: 'a', 值: 1 }] }), B('q' + n, 'quote', '最後一句')];

    await t.test('卡片預覽：50 張很快，不載入重的程式，超過高度會淡掉', async () => {
      const loaded = []; page.on('request', (r) => loaded.push(r.url()));
      await draw([{ blocks: note(0), compact: true, max: 150 }]); const ms = await draw(Array.from({ length: 50 }, (_, n) => ({ blocks: note(n), compact: true, max: 150 }))); await wait(300);
      assert.ok(ms < 220, `50 張花了 ${Math.round(ms)} ms`); assert.deepEqual(loaded.filter((u) => /katex|charts\/|graph\/|three|blocks\/index/.test(u)), []);
      const tall = await page.evaluate(() => [...document.querySelectorAll('#lab .bv')].map((e) => [e.offsetHeight, e.classList.contains('is-cut')])); assert.ok(tall.every(([h, cut]) => h <= 150 && cut));
    });

    await t.test('完整顯示：文字和編輯器同一套樣子，特殊區塊用同一個元件，收合可以打開', async () => {
      await draw([{ blocks: [B('a', 'heading', '標題', { level: 1 }), B('n1', 'numbered', '一'), B('n2', 'numbered', '二'), B('t', 'toggle', '細節', { open: false }), B('i', 'paragraph', '藏起來的', { indent: 1 }), B('tb', 'table', '', { rows: [['甲', '乙']] }), B('x', 'divider', '')] }]); await page.waitForSelector('#lab .eb-tb td', { timeout: 8000 });
      const seen = () => page.evaluate(() => document.querySelector('#lab').innerText); assert.ok(!(await seen()).includes('藏起來的')); await page.click('#lab .is-toggle > button.ed-mk'); await wait(60); assert.ok((await seen()).includes('藏起來的'));
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#lab .is-numbered > .ed-mk')].map((e) => e.dataset.n)), ['1.', '2.']); assert.equal(await page.locator('#lab [contenteditable="true"]').count(), 0);
    });

    const review = (o) => page.evaluate(async (o) => { document.querySelector('#lab')?.remove(); const m = await import('/chizu/editor/review.mjs'); window.answer = 'wait'; m[o.text ? 'reviewText' : 'reviewEdit'](o).then((v) => { window.answer = v; }); }, o), done = async () => { await page.waitForFunction(() => window.answer !== 'wait'); return page.evaluate(() => window.answer); };
    await t.test('差異預覽：一段一段選，套用後只有選到的改了；不改了就是 null', async () => {
      const before = [B('1', 'paragraph', '我們明天下午三點在咖啡店見面討論報告'), B('2', 'paragraph', '記得帶電腦'), B('3', 'paragraph', '預算大概五千元左右')], after = [B('1', 'paragraph', '我們明天下午四點在圖書館見面討論報告'), B('2', 'paragraph', '記得帶電腦'), B('3', 'paragraph', '預算最多五千元')];
      await review({ title: '芝芝改好了：改得更通順', before, after }); await page.waitForSelector('.eb-rv-h'); assert.equal(await page.locator('.eb-rv-h').count(), 2); assert.ok(await page.locator('.eb-rv ins').count() && await page.locator('.eb-rv del').count());
      const wide = await page.evaluate(() => { const s = document.querySelector('.eb-rv').getBoundingClientRect(); return s.right <= innerWidth && [...document.querySelectorAll('.eb-rv *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1); }); assert.ok(wide, '手機上不會超出畫面');
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('.eb-rv-h')].every((e) => e.scrollHeight <= e.clientHeight + 1)), '每一段都完整，按鈕沒有被切掉');
      await page.locator('.eb-rv-h').nth(1).locator('button:has-text("保留原本")').click(); await page.click('.eb-rv-f button:has-text("套用")'); assert.deepEqual((await done()).map((b) => b.content), ['我們明天下午四點在圖書館見面討論報告', '記得帶電腦', '預算大概五千元左右']); await wait(350);
      await review({ title: '改', before, after }); await page.waitForSelector('.eb-rv-h'); await page.click('.eb-rv-f button:has-text("不改了")'); assert.equal(await done(), null); await wait(350);
      await review({ title: '改', text: true, before: '第一行\n第二行', after: '第一行\n\n第二行！' }); await page.waitForSelector('.eb-rv-h'); await page.click('.eb-rv-f button:has-text("套用")'); assert.equal(await done(), '第一行\n\n第二行！');
    });
    assert.deepEqual(page.errors.filter((e) => !/mascot/.test(e)), []);
  });
});
