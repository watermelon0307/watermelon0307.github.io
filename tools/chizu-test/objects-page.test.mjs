// 萬能物件（瀏覽器）：建立、連起來、兩邊都看得到、自訂種類、合併、刪掉復原。
import test from 'node:test';
import assert from 'node:assert/strict';
import { overflow, withBrowser } from './browser.mjs';

const go = async (page, h, wait = 400) => { await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await page.waitForTimeout(wait); };
const run = (page, fn, arg) => page.evaluate(`(async (arg) => { const { store } = await import('/chizu/core/store.mjs'), { runTool } = await import('/chizu/core/registry.mjs'); return (${fn})(store, runTool, arg); })(${JSON.stringify(arg ?? null)})`);
const field = (page, name) => page.getByRole('group', { name, exact: true }), main = (page) => page.locator('.cz-sheet .is-primary').last(), sheet = (page, name, ...args) => page.evaluate(`import('/chizu/modules/objects/${name.split('.')[0]}.mjs').then((m) => { m.${name.split('.')[1]}(${args.map((a) => JSON.stringify(a)).join(',')}); })`);

const SCENES = {
  '建一本書，連到送書的人：兩邊都看得到，關係各有叫法': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/objects' }); await page.waitForSelector('.cz-page'); const an = await run(page, '(s) => s.create("person", { title: "小安" }).id'); await sheet(page, 'sheets.openNew', 'book'); await field(page, '名稱').locator('input').first().fill('動畫師生存手冊'); await main(page).click(); await page.waitForFunction(() => !document.querySelector('.cz-sheet')); const book = await run(page, '(s) => s.all("record").find((r) => r.title === "動畫師生存手冊")?.id'); assert.ok(book);
    await run(page, '(s, t) => t("link_objects", { a: "動畫師生存手冊", b: "小安", relation: "送的人" })'); await go(page, '#/objects/' + book); assert.match(await page.locator('.ob-r').innerText(), /小安/); await go(page, '#/contacts/' + an); assert.match(await page.locator('.ct-main').innerText(), /動畫師生存手冊/); assert.match(await page.locator('.ct-main').innerText(), /送的東西|送的/); assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors, []);
  },
  '自訂「遊戲角色」：建種類、加一個、有自己的頁面；丟掉可以復原': async (open) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/objects' }); await page.waitForSelector('.cz-page'); await sheet(page, 'sheets.openType'); await field(page, '名稱').locator('input').first().fill('遊戲角色'); await main(page).click(); await page.waitForFunction(() => !document.querySelector('.cz-sheet')); const type = await run(page, '(s) => s.all("collection").find((c) => c.title === "遊戲角色")?.id'); assert.ok(type); const id = await page.evaluate(async (t) => (await import('/chizu/modules/objects/types.mjs')).createObject({ type: t, title: '芝士騎士' }).id, type);
    await go(page, '#/objects/type/' + type); await page.locator('.cz-page').getByText('芝士騎士').first().waitFor(); await go(page, '#/objects/' + id); await page.locator('.ob-one').getByText('芝士騎士').first().waitFor(); await page.getByRole('button', { name: '更多', exact: true }).first().click(); await page.locator('.cz-over').getByText(/垃圾桶|刪除/).first().click(); await page.waitForTimeout(400); assert.ok(await run(page, '(s, t, id) => s.peek(id).deletedAt', id)); await page.getByRole('button', { name: '復原', exact: true }).last().click(); await page.waitForTimeout(300); assert.equal(await run(page, '(s, t, id) => !!s.peek(id).deletedAt', id), false); assert.deepEqual(page.errors, []);
  },
  '合併同一個人：資料合在一起，連結改指過去，一次復原全部回來': async (open) => {
    const page = await open({ size: 'phone', path: '/chizu/#/today' }); await page.waitForSelector('.sh-pane'); const ids = await run(page, '(s) => { const a = s.create("person", { title: "林小安", phones: [{ label: "手機", value: "0912345678" }] }), b = s.create("person", { title: "小安", emails: [{ label: "公司", value: "an@cheese.example" }] }), n = s.create("note", { title: "會議", links: [{ to: b.id, rel: "相關" }] }); return { a: a.id, b: b.id, n: n.id }; }');
    await sheet(page, 'merge-page.openMerge', ids.a, ids.b); await main(page).click(); await page.waitForFunction(() => !document.querySelector('.cz-sheet')); const now = await run(page, '(s, t, i) => ({ n: s.all("person").length, mail: s.all("person")[0].emails?.[0]?.value, to: s.peek(i.n).links[0].to === s.all("person")[0].id })', ids); assert.deepEqual(now, { n: 1, mail: 'an@cheese.example', to: true }); await run(page, '(s) => s.undo()'); assert.equal(await run(page, '(s) => s.all("person").length'), 2); assert.equal(await run(page, '(s, t, i) => s.peek(i.n).links[0].to === i.b', ids), true); assert.deepEqual(page.errors, []);
  }
};
test('萬能物件頁', { timeout: 240000, concurrency: 3 }, (t) => withBrowser(({ open }) => Promise.all(Object.entries(SCENES).map(([name, fn]) => t.test(name, () => fn(open))))));
