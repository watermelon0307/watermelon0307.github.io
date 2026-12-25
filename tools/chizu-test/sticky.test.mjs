// 便利貼：貼、打勾、換顏色、變成待辦／日程／筆記、排序、分牆、自由貼、分堆，每一步都能復原；手機不會被底欄蓋住。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const wait = (p, ms = 350) => p.waitForTimeout(ms);
  const run = (p, fn, arg) => p.evaluate(`(async () => { const [D, { settings }, { store }, R, G] = await Promise.all(['modules/sticky/data', 'core/settings', 'core/store', 'core/registry', 'modules/sticky/sort'].map((f) => import('/chizu/' + f + '.mjs'))); return (${fn})({ D, settings, store, R, G }, ${JSON.stringify(arg ?? null)}); })()`);
  const start = async (size = 'desktop', texts = []) => { const p = await open({ size, path: '/chizu/#/sticky' }); await p.waitForSelector('.cz-ph', { timeout: 30000 }); if (texts.length) { await run(p, ({ D, store }, l) => store.tx('x', () => l.forEach((t, i) => D.stick(t, { style: D.PAPERS[i % 6][0] }))), texts); await p.waitForSelector('.sk-n'); await wait(p, 500); } return p; };
  const names = (p) => p.locator('.sk-n').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')));

  await test('貼一張、打勾、換顏色；空白的不會留下來', async () => {
    const p = await start(); await p.getByRole('button', { name: '貼一張' }).first().click(); const t = p.getByRole('textbox', { name: '便利貼的內容' }); await t.fill('買牛奶'); await t.press('End'); await t.press('Enter'); await p.getByRole('button', { name: '可以勾的一行' }).click(); await wait(p, 120);
    await p.keyboard.type('雞蛋'); await p.keyboard.press('Enter'); await wait(p, 120); await p.keyboard.type('吐司'); await p.keyboard.press('Enter'); await wait(p, 120); await p.keyboard.press('Enter'); await wait(p, 120);
    assert.equal(await run(p, ({ store }) => store.all('sticky')[0].content.trimEnd()), '買牛奶\n☐ 雞蛋\n☐ 吐司'); await p.getByRole('radio', { name: '湖水藍' }).click(); await p.keyboard.press('Escape'); await wait(p);
    await p.getByRole('checkbox', { name: '雞蛋' }).click(); await wait(p, 150); const o = await run(p, ({ store }) => { const x = store.all('sticky')[0]; return [x.content.trimEnd(), x.style]; }); assert.deepEqual(o, ['買牛奶\n☑ 雞蛋\n☐ 吐司', 'blue']);
    await p.getByRole('button', { name: '貼一張' }).first().click(); await wait(p, 300); await p.keyboard.press('Escape'); await wait(p); assert.equal(await run(p, ({ store }) => store.all('sticky').length), 1); await p.close();
  });

  await test('變成待辦、日程、筆記：內容帶過去，原本那張撕掉，復原會回來', async () => {
    const p = await start('desktop', ['回覆房東訊息\n記得附照片', '跟小雨吃飯', '讀書心得\n☑ 第一章\n☐ 第二章']);
    const turn = async (name, to) => { await p.locator('.sk-n', { hasText: name }).click(); await p.locator('.sk-paper').getByRole('button', { name: to }).click(); await wait(p, 450); };
    await turn('回覆房東訊息', '變成待辦'); assert.deepEqual(await run(p, ({ store }) => [store.all('task').map((t) => t.title), store.all('sticky').length]), [['回覆房東訊息'], 2]); await p.keyboard.press('Control+z'); await wait(p); assert.deepEqual(await run(p, ({ store }) => [store.all('task').length, store.all('sticky').length]), [0, 3]);
    await turn('跟小雨吃飯', '排進日程'); assert.equal(await run(p, ({ store }) => store.all('event')[0]?.title), '跟小雨吃飯'); await turn('讀書心得', '存成筆記'); assert.equal(await run(p, ({ store }) => store.all('note')[0]?.title), '讀書心得'); assert.deepEqual(await names(p), ['回覆房東訊息']); await p.close();
  });

  await test('排好：拖到前面；釘選永遠在最前面；丟掉可以復原', async () => {
    const p = await start('desktop', ['第一張', '第二張', '第三張']); const a = await names(p), box = (i) => p.locator('.sk-n').nth(i).boundingBox(), f = await box(2), t = await box(0);
    await p.mouse.move(f.x + 60, f.y + 60); await p.mouse.down(); await p.mouse.move(f.x + 40, f.y + 50, { steps: 4 }); await p.mouse.move(t.x + 12, t.y + 60, { steps: 12 }); await wait(p, 200); await p.mouse.up(); await wait(p, 450); assert.deepEqual(await names(p), [a[2], a[0], a[1]]);
    await run(p, ({ D, store }, n) => D.pin(store.all('sticky').find((o) => o.content === n).id), a[1]); await wait(p); assert.equal((await names(p))[0], a[1]); await p.locator('.sk-n').first().focus(); await p.keyboard.press('Delete'); await wait(p, 250); assert.equal((await names(p)).length, 2); await p.getByRole('button', { name: '復原' }).first().click(); await wait(p); assert.equal((await names(p)).length, 3); await p.close();
  });

  await test('分牆：貼到別面、拿掉時選搬走或一起丟', async () => {
    const p = await start('desktop', ['行李清單', '買牛奶']); const w = await run(p, ({ D, store }) => { const x = D.addWall('旅行'); D.moveTo(store.all('sticky').find((o) => o.content === '行李清單').id, x.id); return x.id; }); await wait(p); assert.deepEqual(await names(p), ['買牛奶']);
    await p.getByRole('tab', { name: '旅行' }).click(); await wait(p); assert.deepEqual(await names(p), ['行李清單']); await run(p, ({ D }, id) => D.dropWall(id, true), w); await wait(p); assert.equal(await run(p, ({ D }) => D.onWall(null).length), 2); await p.evaluate(() => { location.hash = '#/sticky'; }); await wait(p); assert.equal((await names(p)).length, 2); await p.close();
  });

  await test('自由貼：搬動、手寫、重開還在；換回排好內容一樣', async () => {
    const p = await start('desktop', ['主城的鐘', '週末想去海邊']); await p.getByRole('tab', { name: '自由貼' }).click(); await p.waitForSelector('.cv-node'); await wait(p, 500);
    const b = await p.locator('.cv-node').first().boundingBox(); await p.mouse.move(b.x + 50, b.y + 50); await p.mouse.down(); await p.mouse.move(b.x + 90, b.y + 190, { steps: 8 }); await p.mouse.up(); await wait(p);
    const at = await run(p, ({ store }) => store.all('sticky').map((o) => [o.x, o.y]).sort()); assert.ok(at.some(([, y]) => y > 60), JSON.stringify(at));
    await p.locator('.cvp-bar').getByRole('button', { name: '筆' }).click(); await p.mouse.move(700, 560); await p.mouse.down(); await p.mouse.move(820, 600, { steps: 10 }); await p.mouse.up(); await wait(p); assert.equal(await run(p, ({ D }) => D.wallOf(null).extra.nodes.filter((n) => n.type === 'ink').length), 1);
    await run(p, ({ store }) => store.flush()); await p.reload(); await p.waitForSelector('.cv-node', { timeout: 30000 }); await wait(p, 500); assert.deepEqual([await p.locator('.cv-node').count(), await run(p, ({ D }) => D.docOf(null).nodes.length)], [2, 3], '兩張便利貼加一筆手寫'); await p.getByRole('tab', { name: '排好' }).click(); await wait(p); assert.equal((await names(p)).length, 2); await p.close();
  });

  await test('匯出：存下來的真的是一張 PNG', async () => {
    const p = await start('desktop', ['買牛奶', '寄信']); const [d] = await Promise.all([p.waitForEvent('download'), (async () => { await p.locator('.cz-ph').getByRole('button', { name: '更多' }).click(); await p.getByRole('menuitem', { name: '匯出成圖片' }).click(); })()]); assert.equal(d.suggestedFilename(), '隨手貼.png');
    const { readFileSync } = await import('node:fs'); assert.equal(readFileSync(await d.path()).subarray(1, 4).toString(), 'PNG'); await p.close();
  });

  await test('分堆：先看怎麼分才套用，同一堆同一個顏色，一步復原', async () => {
    const p = await start('desktop', ['海邊要帶防曬', '週末去海邊', '報告第二章', '報告的參考資料']); await run(p, ({ G }) => { G.openSort(null); }); const s = p.locator('.sk-sort section'); await s.first().waitFor(); assert.ok((await s.count()) >= 2); const before = await run(p, ({ store }) => store.all('sticky').map((o) => o.style).join());
    assert.equal(before, await run(p, ({ store }) => store.all('sticky').map((o) => o.style).join())); await p.getByRole('button', { name: '套用' }).click(); await wait(p); const same = await run(p, ({ store }) => { const c = (t) => store.all('sticky').filter((o) => o.content.includes(t)).map((o) => o.style); return [new Set(c('海邊')).size, new Set(c('報告')).size, new Set([...c('海邊'), ...c('報告')]).size]; }); assert.deepEqual(same, [1, 1, 2]);
    await p.keyboard.press('Control+z'); await wait(p); assert.equal(await run(p, ({ store }) => store.all('sticky').map((o) => o.style).join()), before); await p.close();
  });

  await test('工具與快速建立：用說的貼、找、改、變成待辦', async () => {
    const p = await start(); const r = await run(p, async ({ R, store }) => { const go = (n, a) => R.runTool(n, a, { source: 'user' }); const a = await go('create_sticky', { texts: ['買郵票', '寄信'], color: 'pink' }); const b = await go('list_stickies', { query: '郵票' }); await go('edit_sticky', { query: '郵票', text: '買郵票兩張', pinned: true }); await go('turn_sticky', { query: '寄信', to: 'task' }); return [a.message, b.message.includes('買郵票'), store.all('sticky').map((o) => [o.content, o.style, o.pinned]), store.all('task').map((t) => t.title)]; });
    assert.deepEqual(r, ['貼了 2 張便利貼', true, [['買郵票兩張', 'pink', true]], ['寄信']]); await p.close();
  });

  await test('手機：不左右超出，畫布工具列沒被底欄和芝芝蓋住', async () => {
    const p = await start('phone', ['買牛奶\n☐ 牛奶', '這是一張寫得比較長的便利貼，看看在手機上會不會把版面撐開來'], {}); assert.deepEqual(await overflow(p), []); await p.getByRole('tab', { name: '自由貼' }).click(); await p.waitForSelector('.cvp-bar'); await wait(p, 500);
    for (const n of ['選取', '便利貼', '筆', '文字', '更多']) assert.ok(await p.locator('.cvp-bar').getByRole('button', { name: n, exact: true }).evaluate((el) => { const r = el.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el.contains(t); }), n + ' 被蓋住');
    await p.locator('.cvp-bar').getByRole('button', { name: '筆', exact: true }).tap(); await wait(p, 300); assert.ok(await p.locator('.cvp-pen').isVisible()); assert.deepEqual(await overflow(p), []); await p.close();
  });
});
