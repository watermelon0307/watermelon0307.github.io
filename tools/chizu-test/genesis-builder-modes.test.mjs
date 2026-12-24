// 造物編輯器的手機操作與其他模式：改字、排序、每一種元件都放得進去、原始碼、資料表、流程、測試、版本
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { boot, keepOpen, until } from './genesis-run-boot.mjs';

let t, page; const mode = async (m) => { await page.evaluate((x) => go(`#/genesis/build/${appId}/${x}`, { replace: true }), m); await page.waitForTimeout(120); }, spec = (f) => page.evaluate(`(${f})(ed.peek())`), answer = async (text, ok) => { await page.locator('[role=dialog] input').last().fill(text); await page.locator('[role=dialog] button', { hasText: ok }).last().click(); };
before(async () => { t = keepOpen(withBrowser, { size: 'phone' }, async (p) => { await boot(p); await p.waitForSelector('.gb-dev [data-gid="welcome"]'); }); await t.ready; page = t.page; }); after(() => t.close());

test('手機：點一下、改字、換順序、換底色', async () => {
  await page.locator('.gb-dev [data-gid="welcome"]').click({ position: { x: 20, y: 12 } }); await page.locator('.gb-dock button', { hasText: '修改' }).click(); await page.locator('.gb-sheet .gb-tv input').first().fill('口袋片單'); assert.ok(await until(() => page.locator('.gb-dev [data-gid="welcome"]', { hasText: '口袋片單' }).count()));
  await page.locator('.gb-sheet [role=tab]', { hasText: '外觀' }).click(); await page.locator('.gb-sheet [aria-label="底色"] button[title="抹茶綠"]').click(); assert.equal(await spec((s) => s.pages[0].children[0].style.bg), 'matcha'); await page.locator('.gb-dock button[aria-label="往後移"]').click(); assert.equal(await spec((s) => s.pages[0].children[1].id), 'welcome');
  await page.locator('.gb-top button[aria-label^="復原"]').click(); await page.locator('.gb-top button[aria-label^="復原"]').click(); assert.equal(await spec((s) => s.pages[0].children[0].style?.bg ?? null), null); await page.evaluate(() => { ed.select([]); ed.panel.value = null; });
});
test('每一種元件都放得進去，畫得出來，也沒有寫錯', async () => {
  const bad = await page.evaluate(async () => { const out = [], { checkSpec } = G; ed.change((s) => ({ ...s, pages: [...s.pages, { id: 'lab', title: '全部', children: [] }] }), '加一頁'); ed.open('lab'); for (const c of G.kit()) { ed.select([]); const id = ed.add(c.type); const e = checkSpec(ed.peek()).filter((x) => x.level === 'error' && x.node === id); if (e.length) out.push(c.type + '：' + e[0].text); } await new Promise((r) => setTimeout(r, 1500)); for (const x of document.querySelectorAll('.gb-dev .gn-bad')) out.push(x.closest('[data-gid]')?.className + '：' + x.textContent.slice(0, 80)); return out; });
  assert.deepEqual(bad, []); assert.equal(await page.locator('.gb-dev .gn-page > [data-gid]').count(), await page.evaluate(() => G.kit().length)); await page.evaluate(() => { ed.change((s) => ({ ...s, pages: s.pages.filter((p) => p.id !== 'lab') }), '刪掉'); ed.open('home'); ed.select([]); });
});
test('原始碼：寫壞了會說哪裡，改好才能套用', async () => {
  await mode('code'); const area = page.locator('.gb-code'), was = await area.inputValue(); await area.fill(was.replace('"title"', '"title')); await page.waitForSelector('.gb-code-f .gb-bad'); assert.ok(await page.locator('.gb-code-f button', { hasText: '套用' }).isDisabled()); await area.fill(was.replace('"title": "收藏"', '"title": "片單"')); const btn = page.locator('.gb-code-f button', { hasText: '套用' }); assert.ok(await until(() => btn.isEnabled())); await btn.click(); assert.ok(await until(() => spec((s) => s.pages[0].title === '片單')));
});
test('資料：新增一張表，加欄位，畫面拿得到', async () => {
  await mode('data'); await page.locator('.gb-tables .is-add').click(); await answer('角色', '建立'); assert.ok(await until(() => spec((s) => s.tables.some((x) => x.name === '角色')))); assert.ok(await page.evaluate(() => { const t = ed.peek().tables.find((x) => x.name === '角色'), c = store.peek(store.peek(appId).tables[t.id]); return c.kind === 'collection' && c.appId === appId; }));
  await page.locator('.gb-tables button', { hasText: '作品' }).click(); await page.locator('.gb-data-b [role=tab]', { hasText: '欄位' }).click(); assert.ok(await page.locator('.gb-flist > div').count() >= 9); await page.locator('.gb-data-b [role=tab]', { hasText: '資料' }).click(); assert.ok(await until(() => page.locator('.gb-rows', { hasText: '原創動畫 A' }).count()));
});
test('流程：加一條，會變成真的 Flow，指到這張表，預設關著', async () => { await mode('flow'); await page.locator('.gb-recipes button', { hasText: '時通知我' }).click(); const f = await until(() => page.evaluate(() => { const a = ed.peek().automations.at(-1), f = store.peek(store.peek(appId).flows[a.id]); return a.id !== 'weekly' && f && { on: f.enabled, table: f.trigger.collectionId === store.peek(appId).tables.works, app: f.appId === appId }; })); assert.deepEqual(f, { on: false, table: true, app: true }); assert.equal(await page.locator('.gb-flows article').count(), 2); });
test('測試：把每個動作和每一頁跑一遍，真的資料不動', async () => { await mode('test'); const n = await page.evaluate(() => store.all('record').length); await page.locator('.gb-test-h button', { hasText: '開始測試' }).click(); await page.locator('.gb-test-h button', { hasText: '再測一次' }).waitFor({ timeout: 200000 }); assert.match(await page.locator('.gb-test-h h3').innerText(), /都跑得動/, await page.locator('.gb-problems').first().innerText().catch(() => '')); assert.equal(await page.evaluate(() => store.all('record').length), n); });
test('版本：存一版、改掉、回得去，資料留著', async () => {
  await mode('deploy'); await page.locator('.gb-group button', { hasText: '存一個版本' }).click(); await answer('上架前', '存起來'); await page.locator('.gb-vers li', { hasText: '上架前' }).waitFor(); await page.evaluate(() => ed.change((s) => ({ ...s, pages: s.pages.map((p, i) => (i ? p : { ...p, title: '亂改' })) }), '亂改')); const n = await page.evaluate(() => store.all('record').length);
  await page.locator('.gb-vers li', { hasText: '上架前' }).locator('button', { hasText: '回到這裡' }).click(); await page.locator('[role=dialog] button, [role=alertdialog] button', { hasText: '回到這一版' }).click(); assert.ok(await until(() => spec((s) => s.pages[0].title === '片單'))); assert.equal(await page.evaluate(() => store.all('record').length), n); assert.deepEqual(page.errors.filter((e) => !/serviceWorker/.test(e)), []);   // 測試用的起始程式碼進到隔離的自訂元件時會說這句，不是應用的錯

});
