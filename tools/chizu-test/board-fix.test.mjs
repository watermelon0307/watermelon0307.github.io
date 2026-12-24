// 畫布和牆剛打開時的快捷鍵、關係圖的圖例、個人網站的三顆鈕、夜晚的縮圖和手寫圖片
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withBrowser } from './browser.mjs';

const start = async (open, opt) => {
  const page = await open({ path: '/chizu/#/today', ...opt }); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 40000 });
  await page.evaluate(async () => { const { moreReady } = await import('/chizu/core/registry.mjs'); await moreReady(); await (await import('/chizu/core/samples.mjs')).addSamples(); await new Promise((r) => setTimeout(r, 300)); }); return page;
};
const go = async (page, hash, sel) => { await page.evaluate((h) => { document.activeElement?.blur(); location.hash = h; }, hash); await page.waitForSelector(sel, { timeout: 15000 }); await page.waitForTimeout(700); };
const first = (page, kind) => page.evaluate(async (kind) => (await import('/chizu/core/store.mjs')).store.all(kind)[0].id, kind);

await withBrowser(async ({ open }) => {
  const page = await start(open, { size: 'desktop' });

  for (const [name, kind, hash, at] of [['便利貼牆', 'wall', '#/sticky/', '__wall'], ['畫布', 'canvas', '#/canvas/', '__canvas']]) {
    await test(`${name}：剛打開、什麼都沒點就能全選、移動、刪除、復原`, async () => {
      await go(page, hash + (await first(page, kind)), '.cv-surface .cv-node');
      const s = (js) => page.evaluate(`((s) => ${js})(window.${at}.surface)`), off = () => page.evaluate(() => document.activeElement.blur()), press = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(320); }, count = () => s('s.getDoc().nodes.length'), all = await count(), top = await s('s.getDoc().nodes.filter((n) => !n.parentId && !n.groupId).length');
      assert.equal(await page.evaluate(() => document.activeElement === document.body), true, '剛打開時焦點還在整頁上'); await press('Control+a');
      assert.equal(await page.evaluate(() => String(getSelection())), '', '不會選到整頁的字'); assert.equal(await s('s.selection.ids.length'), top);
      const x = await s('s.node(s.selection.ids[0]).x'); await off(); await press('ArrowRight'); await page.waitForTimeout(500); assert.equal(await s('s.node(s.selection.ids[0]).x'), x + 1); await off(); await press('Control+z'); assert.equal(await s('s.node(s.selection.ids[0]).x'), x);
      await off(); await press('Control+a'); await off(); await press('Delete'); assert.ok((await count()) < all, '刪得掉'); await off(); await press('Control+z'); assert.equal(await count(), all, '復原得回來');
    });
    await test(`${name}：在輸入框、對話框裡按，不會動到${name}；Tab 還是走得出去`, async () => {
      const s = (js) => page.evaluate(`((s) => ${js})(window.${at}.surface)`), all = await s('s.getDoc().nodes.length'); await s('s.selectAll()'); await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press('Control+k'); await page.waitForSelector('input:focus'); await page.keyboard.type('abc'); await page.keyboard.press('Control+a'); assert.equal(await page.evaluate(() => document.activeElement.selectionEnd - document.activeElement.selectionStart), 3, '選的是框裡的字'); await page.keyboard.press('Delete');
      assert.equal(await page.evaluate(() => document.activeElement.value), ''); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Delete'); assert.equal(await s('s.getDoc().nodes.length'), all, '對話框開著的時候不算'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => !!document.activeElement.closest('.cv-surface')), false, 'Tab 先走到頁面的開頭');
    });
  }

  await test('專案的關係圖：只有一份圖例，狀態和人物都在裡面，按一下只看那一種', async () => {
    const id = await page.evaluate(async () => {
      const { store } = await import('/chizu/core/store.mjs'), { projectSource, viewsOf, saveViews } = await import('/chizu/modules/projects/source.mjs'), { defaultView } = await import('/chizu/views/index.mjs'), p = store.all('project').find((x) => /起司開發工作區/.test(x.title)), src = projectSource(p.id); saveViews(p.id, [...viewsOf(p, src), defaultView(src, 'graph', { id: 'v_graph' })]); return p.id;
    }); await go(page, `#/projects/${id}?v=v_graph`, '.mv-gf .gx-legend');
    for (const width of [1440, 1180, 820, 390]) {
      await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(500); assert.equal(await page.locator('.mv-gf ul:visible').count(), width > 600 ? 1 : 0, `${width}：圖例只有一份，手機收成一顆鈕`);
      if (width < 600) await page.getByRole('button', { name: '圖例' }).click(); const names = await page.locator('.gx-legend li').allInnerTexts(); assert.deepEqual(names.map((x) => x.replace(/\s*\d+$/, '')), ['待處理', '進行中', '已完成', '人物'], `${width}`);
      const boxes = await page.locator('.gx-legend li').evaluateAll((l) => l.map((x) => x.getBoundingClientRect()).map((b) => [b.top, b.bottom])); assert.ok(boxes.every((b, i) => !i || b[0] >= boxes[i - 1][1] - 1), `${width}：一列一列，不會疊`);
    }
    await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(400); const row = page.locator('.gx-legend button', { hasText: '人物' }); await row.click(); assert.equal(await row.getAttribute('aria-pressed'), 'true');
  });

  await test('個人網站：三顆鈕的字完整，1440 到 390 都一樣', async () => {
    const id = await page.evaluate(async () => (await import('/chizu/modules/site/data.mjs')).makeSite({ title: '小夜的作品集', design: 'grid' }).id); await go(page, '#/site/' + id, '.si-add');
    for (const width of [1440, 1180, 820, 390]) { await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(350); if (!(await page.locator('.si-add').isVisible())) await page.getByRole('tab', { name: '內容' }).click(); assert.deepEqual(await page.locator('.si-add .cz-btn > span').evaluateAll((l) => l.map((x) => [x.textContent, x.scrollWidth <= x.clientWidth])), [['筆記', true], ['作品', true], ['連結', true]], `寬 ${width}`); }
  });
  assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []); await page.context().close();

  const night = await start(open, { size: 'desktop', dark: true });
  await test('夜晚：畫布縮圖的線和框看得清楚', async () => {
    await night.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'); await runTool('create_canvas', { title: '流程', start: 'flow' }); }); await go(night, '#/canvas', '.cnv-item .cnv-th svg');
    const low = await night.evaluate(async () => {
      const { contrast } = await import('/chizu/canvas/theme.mjs').catch(() => ({})), rgb = (c) => { const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; }, lum = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }, ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
      const th = document.querySelector('.cnv-item .cnv-th'), paper = rgb(getComputedStyle(th).backgroundColor); return [...th.querySelectorAll('svg path')].map((p) => getComputedStyle(p)).filter((c) => c.stroke !== 'none').map((c) => ratio(rgb(c.stroke), paper)).sort((a, b) => a - b)[0];
    }); assert.ok(low >= 4, `最淡的線和紙的對比只有 ${low?.toFixed(2)}`);
  });
  await test('夜晚：手寫「存成圖片」是白紙黑字', async () => {
    const id = await night.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), { newBlock } = await import('/chizu/fmt/blocks.mjs'); const flat = []; for (let i = 0; i < 30; i++) flat.push(100 + i * 20, 200 + (i % 5) * 6, 0.5); return store.create('note', { title: '夜裡寫的', type: 'ink', blocks: [newBlock('ink', { strokes: [{ b: 'pen', c: 'ink', s: 11, p: flat }], h: 1018, paper: 'line' })] }).id; });
    await go(night, '#/notes/' + id, '.ntty-page svg'); await night.getByRole('button', { name: '第 1 頁的選單' }).click(); const [file] = await Promise.all([night.waitForEvent('download'), night.getByRole('menuitem', { name: '存成圖片' }).click()]), png = (await readFile(await file.path())).toString('base64');
    const seen = await night.evaluate(async (b64) => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), x = c.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 300) dark++; return { corner: [...d.slice(0, 3)], dark }; }, png);
    assert.deepEqual(seen.corner, [255, 255, 255]); assert.ok(seen.dark > 800, `深色的點只有 ${seen.dark}`);
  });
  assert.deepEqual(night.errors.filter((e) => !/404/.test(e)), []);
});
