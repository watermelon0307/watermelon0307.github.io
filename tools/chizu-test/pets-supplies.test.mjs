// 寵物用品：還能用幾天的算法、頁面上的操作、買好了自己補回來、聽得懂的話。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { isLow, openNew, restock, runsOut, stockLeft, stockText } from '../../chizu/modules/home/life/stock.mjs';

const bag = { by: 'pack', opened: '2026-12-01', lasts: 30, stock: 1, unit: '包' }, can = { by: 'count', perDay: 2, stock: 20, countedAt: '2026-12-20', unit: '罐' };
test('一包用好幾天的：開著的那包加上沒開的', () => {
  assert.deepEqual([stockLeft(bag, '2026-12-11').days, stockLeft(bag, '2026-12-11').open, runsOut(bag)], [50, 20, '2027-01-30']); assert.equal(stockLeft({ ...bag, stock: 0 }, '2027-02-01').days, 0);
  assert.equal(isLow({ ...bag, stock: 0 }, '2026-12-23'), false); assert.equal(isLow({ ...bag, stock: 0 }, '2026-12-24'), true); assert.match(stockText({ ...bag, stock: 0 }, '2026-12-24'), /還可以用 7 天，沒有備用的/); assert.deepEqual(restock(bag, 2, '2026-12-11'), { stock: 3 });
});
test('一天用幾個的：照天數扣，買了從現在的數量加上去', () => {
  assert.deepEqual([stockLeft(can, '2026-12-23').have, stockLeft(can, '2026-12-23').days, runsOut(can)], [14, 7, '2026-12-30']); assert.deepEqual(restock(can, 24, '2027-01-10'), { stock: 24, countedAt: '2027-01-10' }, '早就用完了，不能倒扣');
  assert.equal(stockLeft({ ...can, perDay: 1.5 }, '2026-12-21').have, 19); assert.equal(stockText({ ...can, stock: 0 }, '2026-12-23'), '用完了');
});
test('開新的一包會把「大約幾天」修準；放著很久沒記的不算', () => {
  const a = openNew(bag, '2026-12-27'); assert.deepEqual([a.opened, a.stock, a.lasts], ['2026-12-27', 0, 26]); const b = openNew({ ...bag, ...a }, '2027-01-24'); assert.deepEqual([b.spans, b.lasts], [[26, 28], 27]);
  assert.equal(openNew(bag, '2027-06-01').lasts, undefined); assert.deepEqual([openNew({ by: 'pack', lasts: 14, stock: 1, opened: null }, '2026-12-23').opened, openNew({ by: 'pack', lasts: 14, stock: 1 }, '2026-12-23').stock], ['2026-12-23', 0]);
});

test('在頁面上加用品、放到購物清單、買好了補回來', { timeout: 120000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/pets' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
  await page.evaluate(async () => { const D = await import('/chizu/modules/pets/data.mjs'); D.pets.add({ title: '咪咪', kind: 'cat', order: 0, daily: [] }); D.pets.add({ title: '豆豆', kind: 'dog', order: 1, daily: [] }); });
  await page.getByRole('button', { name: '加用品' }).click(); const box = page.getByRole('dialog', { name: '加用品' }); await box.getByRole('radio', { name: '貓砂' }).click(); await box.getByRole('textbox', { name: '名稱' }).fill('豆腐砂 6 公升'); await box.getByRole('textbox', { name: '一包大約用幾天' }).fill('5'); await box.getByRole('button', { name: '加進來' }).click();
  const row = page.locator('.pt-stock li').first(); await row.getByText('大約還可以用 5 天，沒有備用的').waitFor();
  await row.getByRole('button', { name: '要買' }).click(); await row.getByRole('link', { name: '在購物清單' }).waitFor();
  const r = await page.evaluate(async () => {
    const [K, D, { plan }, { runTool, tools }, T] = await Promise.all([import('/chizu/modules/kitchen/data.mjs'), import('/chizu/modules/pets/data.mjs'), import('/chizu/ai/rules.mjs'), import('/chizu/core/registry.mjs'), import('/chizu/modules/pets/tools.mjs')]), out = {}, first = async (s) => (await plan(s))?.[0]?.tool?.name || null;
    const w = K.wantList().open; out.want = w.map((x) => [x.title, x.amount, x.note]); K.checkout({ items: w }); out.after = D.supplies.all().map((s) => [s.title, s.stock]); out.left = K.wantList().open.length;
    out.say = []; for (const s of ['貓砂還剩多少', '開了一包新的貓砂', '買了兩包貓砂', '貓砂快沒了', '豆豆的飼料一包可以吃 40 天']) out.say.push([s, await first(s)]);
    const change = await tools.get('update_pet_supply').preview({ name: '貓砂', opened: true }); out.preview = change.map((x) => [x.field, x.before, x.after]); out.msg = (await runTool('update_pet_supply', { name: '貓砂', bought: 2 }, { by: 'user' })).message; out.fresh = (await runTool('add_pet_supply', { name: '飼料', pet: '豆豆', lasts: 40 }, { by: 'user' })).message;
    const { runsOut } = await import('/chizu/modules/home/life/stock.mjs'), s = D.supplies.all()[0], at = new Date(`${runsOut(s)}T10:25`).getTime() - 7 * 864e5; out.remind = T.reminders({ from: at - 6e4, to: at + 6e4 }).filter((x) => /^pets\.stock/.test(x.key)).map((x) => [x.title, x.actions.map((a) => a.label).join()]); return out;
  });
  assert.deepEqual(r.want, [['豆腐砂 6 公升', '1 包', '咪咪的快用完了']]); assert.deepEqual(r.after, [['豆腐砂 6 公升', 1]]); assert.equal(r.left, 0);
  assert.deepEqual(r.say.map((x) => x[1]), ['pet_supplies', 'update_pet_supply', 'update_pet_supply', 'add_to_shopping', 'add_pet_supply'], JSON.stringify(r.say)); assert.deepEqual(r.preview.map((x) => x[0]), ['開封日', '還沒開的']); assert.equal(r.preview[1][2], '0 包'); assert.match(r.msg, /還有 3 包沒開/); assert.match(r.fresh, /飼料記好了，大約還可以用 40 天/);
  assert.deepEqual(r.remind, [['咪咪的豆腐砂 6 公升大約再 7 天用完', '加到購物清單,打開']]);
  await page.locator('.pt-stock li').first().getByRole('button').first().click(); await page.getByRole('menuitem', { name: '開了新的一包' }).waitFor(); assert.deepEqual(page.errors, []);
}));
