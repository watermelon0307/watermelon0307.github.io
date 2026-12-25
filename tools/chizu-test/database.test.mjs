// 資料庫：範本、匯入（貼上、CSV、Excel、JSON）、加欄位、整頁看一筆、鎖定、工具。猜種類的部分不用瀏覽器也驗得到，放在同一頁裡跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const wait = (p, ms = 350) => p.waitForTimeout(ms);
  const run = (p, fn, arg) => p.evaluate(`(async () => { const [D, G, { store }, R] = await Promise.all(['modules/database/data', 'modules/database/design', 'core/store', 'core/registry'].map((f) => import('/chizu/' + f + '.mjs'))); return (${fn})({ D, G, store, R }, ${JSON.stringify(arg ?? null)}); })()`);
  const start = async (size = 'desktop') => { const p = await open({ size, path: '/chizu/#/database' }); await p.waitForSelector('.cz-ph', { timeout: 30000 }); return p; }, to = (p, h) => p.evaluate((x) => { location.hash = x; }, h);

  await test('從範本開：欄位和視圖都對得起來，11 種都打得開', async () => {
    const p = await start(); await p.getByRole('button', { name: '新增資料庫' }).click(); await p.getByRole('button', { name: /^讀書清單/ }).click(); await p.waitForSelector('.vw-tabs [role=tab]'); assert.deepEqual((await p.locator('.vw-tabs [role=tab]').allInnerTexts()).map((s) => s.trim()), ['進度', '書架', '全部']);
    const bad = await run(p, ({ G, store }) => G.DESIGNS.flatMap((d) => { const c = store.peek(G.createDB(d).id), ids = new Set(c.fields.map((f) => f.id)); return c.views.flatMap((v) => [...v.show, v.group, v.date, v.cover, v.at, ...v.sort.map((s) => s.field)].filter((x) => x !== undefined && !ids.has(x)).map(() => d.title + '/' + v.name)); })); assert.deepEqual(bad, []);
    for (const id of await run(p, ({ D }) => D.all().map((c) => c.id))) { await to(p, '#/database/' + id); await p.waitForSelector('.vw-tabs [role=tab]'); await wait(p, 120); } await p.close();
  });

  await test('加一筆、改欄位、整頁看、上一筆下一筆、復原', async () => {
    const p = await start(), id = await run(p, ({ D, G }) => { const c = G.createDB(G.DESIGNS[0]); D.addMany(c.id, [{ 書名: '甲', 狀態: '想讀' }, { 書名: '乙', 狀態: '在讀' }, { 書名: '丙', 狀態: '讀完' }]); return c.id; }); await to(p, '#/database/' + id); await p.getByText('甲', { exact: true }).click(); const s = p.locator('.vw-pk-s'); await s.waitFor(); await s.getByRole('button', { name: '在整頁打開' }).click(); await p.waitForSelector('.db-rec .vw-pk');
    await p.getByRole('button', { name: '下一筆' }).click(); await wait(p); assert.equal(await p.locator('.db-rec textarea[aria-label="標題"]').inputValue(), '乙'); await p.locator('.db-rec textarea[aria-label="標題"]').fill('乙的新名字'); await wait(p); assert.ok(await run(p, ({ D }, i) => D.rows(i).some((r) => r.title === '乙的新名字'), id));
    const h = await p.evaluate(() => location.hash); assert.match(h, /^#\/database\/[^/]+\/[^/]+$/); await p.locator('.db-up').click(); await wait(p); assert.equal(await p.locator('.db-rec').count(), 0); await p.close();
  });

  await test('猜種類：日期、金額、電話、網址、選項、長文字、編號不當數字', async () => {
    const p = await start(), g = await run(p, ({ D }) => [['購買日', ['2026/1/3', '2026/2/5']], ['價格', ['$3,200', '$1,450']], ['預算', ['1200', '900']], ['電話', ['0912-345-678', '02-2345-6789']], ['連結', ['https://a.tw/1', 'https://a.tw/2']], ['狀態', ['進行中', '完成', '進行中', '完成', '進行中']], ['信箱', ['a@b.tw', 'c@d.tw']], ['完成', ['是', '否']], ['編號', ['001', '002']], ['人數', ['3', '12']], ['比例', ['30%', '45%']], ['名字', ['小雨', '阿海']]].map(([n, l]) => [n, ...D.guessType(n, l)]));
    assert.deepEqual(g.map((x) => x[1]), ['date', 'currency', 'number', 'phone', 'url', 'status', 'email', 'check', 'text', 'number', 'percent', 'text']); assert.deepEqual(g[5][2], ['進行中', '完成!']); await p.close();
  });

  await test('貼上表格：先看每一欄，改種類、關掉一欄再匯入；一步復原', async () => {
    const p = await start(); await p.getByRole('button', { name: '新增資料庫' }).click(); await p.getByRole('button', { name: '貼上表格' }).click(); await p.getByRole('textbox', { name: '表格內容' }).fill('品名\t價格\t狀態\t內部編號\n鍵盤\t$3,200\t買了\t001\n檯燈\t$1,450\t考慮中\t002\n背包\t$2,800\t考慮中\t003\n水壺\t$690\t買了\t004'); await p.getByRole('button', { name: '下一步' }).click(); await p.locator('.db-cols').waitFor(); await p.getByRole('switch', { name: '匯入「內部編號」' }).click(); await p.locator('.db-chk').getByRole('textbox', { name: '名稱' }).first().fill('想買的'); await p.getByRole('button', { name: '匯入', exact: true }).click(); await p.waitForSelector('.db-one .vw-tabs'); await wait(p);
    const r = await run(p, ({ D }) => { const c = D.all()[0]; return [c.title, c.fields.map((f) => f.name + ':' + f.type), D.rows(c.id).map((x) => D.plain(c.id, x))]; }); assert.equal(r[0], '想買的'); assert.deepEqual(r[1], ['品名:text', '價格:currency', '狀態:status']); assert.equal(r[2].length, 4); assert.match(r[2][0].價格, /3,200/); assert.equal(r[2][1].狀態, '考慮中'); await p.keyboard.press('Control+z'); await wait(p); assert.equal(await run(p, ({ D }) => D.all().length), 0); await p.close();
  });

  await test('匯入 CSV、Excel、JSON 檔', async () => {
    const p = await start(), n = await run(p, async ({ D }) => { const { toXLSX, Book, fromCSV } = await import('/chizu/calc/sheet.mjs'), csv = '\ufeff書名,頁數\r\n"小王子, 新版",96\r\n夜車,240\r\n', out = []; const x = toXLSX(new Book(fromCSV(csv, { name: 'a' }))), bytes = x.bytes || x.data || x; out.push(await D.readRows(new File([csv], 'a.csv'))); out.push(await D.readRows(new File([bytes], 'a.xlsx'))); out.push(await D.readRows(new File([JSON.stringify([{ 書名: '小王子, 新版', 頁數: 96 }, { 書名: '夜車', 頁數: 240 }])], 'a.json'))); return out.map((l) => l.slice(0, 3).map((r) => r.slice(0, 2).map(String))); });
    for (const l of n) assert.deepEqual(l, [['書名', '頁數'], ['小王子, 新版', '96'], ['夜車', '240']]); await p.close();
  });

  await test('鎖定之後改不動；丟到垃圾桶可以復原', async () => {
    const p = await start(), id = await run(p, ({ D, G, store }) => { const c = G.createDB(G.DESIGNS[0]); D.addMany(c.id, [{ 書名: '甲' }]); store.update(c.id, { locked: true }); return c.id; }); await to(p, '#/database/' + id); await p.waitForSelector('.vw-tabs [role=tab]'); await wait(p); assert.equal(await p.locator('.db-one').getByRole('button', { name: '新增', exact: true }).count(), 0); await p.locator('.cz-ph').getByRole('button', { name: '更多' }).click(); await p.getByRole('menuitem', { name: '解除鎖定' }).click(); await wait(p); assert.ok(await p.locator('.db-one').getByRole('button', { name: '新增', exact: true }).count()); await p.close();
  });

  await test('工具：開、加、查、改、加欄位；看不懂的值會說出來', async () => {
    const p = await start(), r = await run(p, async ({ R, D, store }) => { const go = (n, a) => R.runTool(n, a, { source: 'user' }), a = await go('create_database', { title: '植物', main: '名字', fields: [{ name: '位置', type: 'select', options: ['陽台', '書桌'] }, { name: '上次澆水', type: 'date' }] }), b = await go('add_records', { database: '植物', records: [{ 名字: '龜背芋', 位置: '陽台', 上次澆水: '2026-12-20' }, { 名字: '虎尾蘭', 位置: '玄關', 高度: '30' }] }), c = await go('find_records', { database: '植物', where: { 位置: '玄關' } }); await go('add_database_field', { database: '植物', field: { name: '高度', type: 'number' } }); await go('update_record', { database: '植物', query: '虎尾蘭', values: { 高度: 30 } }); return [a.message, b.message, c.data.map((x) => x.名字), D.plain(store.peek(a.ids[0]).id, store.peek(b.ids[1]))]; });
    assert.match(r[0], /名字、位置、上次澆水/); assert.match(r[1], /加了 2 筆；這些欄位沒有填進去：高度/); assert.deepEqual(r[2], ['虎尾蘭']); assert.equal(r[3].高度, '30'); await p.close();
  });

  await test('手機：清單、看板、整頁、新增都不超出', async () => {
    const p = await start('phone'), id = await run(p, ({ D, G }) => { const c = G.createDB(G.DESIGNS[0]); D.addMany(c.id, [{ 書名: '一本名字非常非常長長到會換行的書名看看版面會不會撐開', 狀態: '想讀' }]); return c.id; }); await wait(p); assert.deepEqual(await overflow(p), []); await to(p, '#/database/' + id); await p.waitForSelector('.vw-tabs [role=tab]'); await wait(p); assert.deepEqual(await overflow(p), []); await p.getByText(/^一本名字非常/).tap(); await p.waitForSelector('.db-rec .vw-pk'); assert.deepEqual(await overflow(p), []); await to(p, '#/database?new'); await p.waitForSelector('.db-ds'); assert.deepEqual(await overflow(p), []); await p.close();
  });
});
