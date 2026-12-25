// 參考板與素材：放圖、取色、灰階、裁切、整理、匯出、收素材、用素材；重開還在，手機不超出。圖都是測試裡自己畫的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const wait = (p, ms = 350) => p.waitForTimeout(ms);
  const run = (p, fn, arg) => p.evaluate(`(async () => { const [D, { settings }, { store }, R] = await Promise.all(['modules/board/data', 'core/settings', 'core/store', 'core/registry'].map((f) => import('/chizu/' + f + '.mjs')));
    const pic = async (w, h, a, b, name) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.fillRect(0, h / 2, w, h / 2); return new File([await new Promise((r) => c.toBlob(r, 'image/png'))], name + '.png', { type: 'image/png' }); };
    return (${fn})({ D, settings, store, R, pic }, ${JSON.stringify(arg ?? null)}); })()`);
  const start = async (size = 'desktop') => { const p = await open({ size, path: '/chizu/#/board' }); await p.waitForSelector('.cz-ph', { timeout: 30000 }); return p; };
  const board = async (p, n = 3) => { const id = await run(p, async ({ D, pic }, k) => { const b = D.addBoard('咖啡店'), f = await Promise.all([pic(600, 400, '#c0392b', '#2c3e50', '紅'), pic(400, 600, '#27ae60', '#f1c40f', '綠'), pic(500, 500, '#8e44ad', '#ecf0f1', '紫')].slice(0, k)); D.putPics(b.id, await D.saveAll(f)); return b.id; }, n); await p.evaluate((i) => { location.hash = '#/board/' + i; }, id); await p.waitForSelector('.cv-node img'); await wait(p, 500); return id; };
  const nodes = (p, id) => run(p, ({ store }, i) => store.peek(i).nodes, id), hit = async (p, i = 0) => { const b = await p.locator('.cv-node:has(img)').nth(i).boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await wait(p, 300); }, bar = (p, name) => p.locator('.cvp-sel').getByRole('button', { name });

  await test('新增、改名、上傳圖片；重開還在', async () => {
    const p = await start(); await p.getByRole('button', { name: '空白的板子' }).click(); await p.waitForSelector('.cvp-bar'); const t = p.getByRole('textbox', { name: '參考板的名稱' }); await t.fill('雨天'); await t.press('Enter'); await wait(p);
    const [ch] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: '放圖片' }).first().click()]); const buf = await p.evaluate(async () => { const c = Object.assign(document.createElement('canvas'), { width: 300, height: 200 }); c.getContext('2d').fillRect(0, 0, 300, 200); return c.toDataURL('image/png').split(',')[1]; }); await ch.setFiles([{ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(buf, 'base64') }]);
    await p.waitForSelector('.cv-node img'); await wait(p); const l = await run(p, ({ D }) => D.boardsAll().map((b) => [b.title, b.nodes.length, b.nodes[0].w / b.nodes[0].h])); assert.deepEqual(l, [['雨天', 1, 1.5]]); await run(p, ({ store }) => store.flush()); await p.reload(); await p.waitForSelector('.cv-node img', { timeout: 30000 }); await p.close();
  });

  await test('取色在本機算；放在旁邊變成色塊；收進素材', async () => {
    const p = await start(), id = await board(p, 1); await hit(p); await bar(p, '取色').click(); const l = p.locator('.bd-pop .bd-pal button'); await l.first().waitFor(); const c = await l.evaluateAll((x) => x.map((b) => b.title)); assert.ok(c.length >= 2); assert.ok(c.some((h) => /^#c0/.test(h)), c.join());
    await p.getByRole('button', { name: '放在旁邊' }).click(); await wait(p); assert.equal((await nodes(p, id)).filter((n) => n.type === 'swatch').length, c.length); await p.keyboard.press('Control+z'); await wait(p); assert.equal((await nodes(p, id)).length, 1);
    await hit(p); await bar(p, '取色').click(); await p.getByRole('button', { name: '收進素材' }).click(); await wait(p); assert.equal(await run(p, ({ store }) => store.all('asset').filter((a) => a.type === 'color').length), c.length); await p.close();
  });

  await test('灰階、翻轉、裁切、鎖定、整理，都寫進板子', async () => {
    const p = await start(), id = await board(p), n0 = await nodes(p, id); await hit(p); await bar(p, '變成灰階').click(); await bar(p, '左右翻轉').click(); await wait(p, 200); let l = await nodes(p, id); assert.equal(l.filter((n) => n.data.gray && n.data.flipX).length, 1);
    await bar(p, '裁切').click(); const crop = p.locator('.bd-crop'); await crop.waitFor(); await crop.getByRole('button', { name: '1:1' }).click(); await crop.getByRole('button', { name: '裁好了' }).click(); await wait(p); l = await nodes(p, id); const c = l.find((n) => n.data.crop); assert.ok(c && Math.abs(c.w - c.h) < 1, JSON.stringify(c)); assert.equal(await crop.count(), 0);
    await bar(p, '更多').click(); await p.getByRole('menuitem', { name: '鎖定' }).click(); await wait(p, 200); assert.equal((await nodes(p, id)).filter((n) => n.locked).length, 1); await p.locator('.cvp-bar').getByRole('button', { name: '更多' }).click(); await p.getByRole('menuitem', { name: '用灰階看明暗' }).click(); await wait(p, 200); assert.ok(await p.locator('.bd.is-gray').count()); assert.equal(l.length, n0.length); await p.close();
  });

  await test('匯出 PNG：真的是一張圖，色塊也畫得出來', async () => {
    const p = await start(), id = await board(p, 2); await run(p, ({ D, store }, i) => { const b = store.peek(i); D.saveDoc(i, { nodes: [...b.nodes, ...D.swatches(['#ff0000'], { x: 0, y: 700 }).map((n) => ({ ...n, id: 's1', rot: 0, z: 9 }))], edges: [] }); }, id); await wait(p);
    const [d] = await Promise.all([p.waitForEvent('download'), (async () => { await p.locator('.cvp-bar').getByRole('button', { name: '更多' }).click(); await p.getByRole('menuitem', { name: '匯出成圖片' }).click(); })()]); assert.equal(d.suggestedFilename(), '咖啡店.png'); const { readFileSync } = await import('node:fs'), f = readFileSync(await d.path()); assert.equal(f.subarray(1, 4).toString(), 'PNG');
    const red = await p.evaluate(async (b) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()), c = Object.assign(document.createElement('canvas'), { width: m.width, height: m.height }), g = c.getContext('2d'); g.drawImage(m, 0, 0); const d = g.getImageData(0, 0, m.width, m.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] < 20 && d[i + 2] < 20) n++; return n; }, f.toString('base64')); assert.ok(red > 1000, '紅色的色塊 ' + red); await p.close();
  });

  await test('素材：收圖片、加標籤、篩選，從素材挑到板子上', async () => {
    const p = await start(), id = await board(p, 1); await run(p, async ({ D, pic, store }) => { const [a] = await D.addAssets([await pic(300, 300, '#112233', '#ddeeff', '老屋')]); store.update(a.id, { tags: ['木頭'] }); D.addColor('#ffd46a', '起司黃'); D.addLink('https://example.com/a'); }); await wait(p, 600);
    assert.ok((await run(p, ({ store }) => store.all('asset').find((a) => a.type === 'image').colors)).length >= 2, '收進來就先算好顏色'); await p.evaluate(() => { location.hash = '#/board/assets'; }); await p.waitForSelector('.bd-a'); assert.equal(await p.locator('.bd-a').count(), 3); await p.getByRole('button', { name: '#木頭' }).click(); await wait(p, 200); assert.equal(await p.locator('.bd-a').count(), 1);
    await p.evaluate((i) => { location.hash = '#/board/' + i; }, id); await p.waitForSelector('.cv-node img'); await p.getByRole('button', { name: '從素材挑' }).click(); await p.locator('.bd-pick .bd-a').first().waitFor(); await p.locator('.bd-pick .bd-a').nth(0).click(); await p.locator('.bd-pick .bd-a').nth(1).click(); await p.getByRole('button', { name: '放上 2 個' }).click(); await wait(p); assert.equal((await nodes(p, id)).length, 3); await p.close();
  });

  await test('工具：開板子帶顏色和文字、取配色、收素材、找素材', async () => {
    const p = await start(); await board(p, 1); const r = await run(p, async ({ R, store }) => { const go = (n, a) => R.runTool(n, a, { source: 'user' }), a = await go('create_board', { title: '海邊', colors: ['#112233', 'nope'], texts: ['光從左邊來'] }), b = await go('board_palette', { board: '咖啡' }), c = await go('add_asset', { hex: '#FFD46A', title: '起司黃', tags: ['暖色'] }), d = await go('find_assets', { tag: '暖色' }); await go('add_to_board', { board: '海邊', assets: c.ids }); return [store.peek(a.ids[0]).nodes.map((n) => n.type), b.data.length > 1, d.data.map((x) => x.hex)]; });
    assert.deepEqual(r, [['swatch', 'text', 'swatch'], true, ['#ffd46a']]); await p.close();
  });

  await test('手機：清單、板子、素材都不超出；知識庫的切換有參考板', async () => {
    const p = await start('phone'); await board(p); assert.deepEqual(await overflow(p), []); await p.evaluate(() => { location.hash = '#/board'; }); await p.waitForSelector('.bd-c'); assert.deepEqual(await overflow(p), []); assert.ok(await p.locator('.cz-hub').getByText('筆記').count()); await p.evaluate(() => { location.hash = '#/board/assets'; }); await wait(p, 500); assert.deepEqual(await overflow(p), []); await p.close();
  });
});
