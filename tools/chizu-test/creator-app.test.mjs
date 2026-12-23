// 創作工坊在瀏覽器裡：從空的開始建作品與角色、名字變連結、直播倒數、版本雜湊、設定圖匯出。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser, overflow } from './browser.mjs';

const go = async (page, hash, ms = 500) => { await page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), hash); await page.waitForTimeout(ms); };
const run = (page, name, args) => page.evaluate(([n, a]) => import('/chizu/modules/creator/tools.mjs').then(({ tools }) => tools.find((t) => t.name === n).run(a, {})), [name, args]);
const read = (page, id) => page.evaluate((x) => import('/chizu/core/store.mjs').then(({ store }) => store.peek(x)), id);
const ready = (page) => page.waitForSelector('.cz-page');
const samples = async (page) => { await ready(page); return page.evaluate(async () => { await (await import('/chizu/core/samples.mjs')).addSamples(); const { works, castOf } = await import('/chizu/modules/creator/data.mjs'), w = works()[0]; return { w: w.id, who: castOf(w.id)[0].id }; }); };
const save = async (page, click) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), click()]); return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) }; };

test('手機上從空的開始：作品 → 角色 → 關係 → 寫到地名自動變連結', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/creator' });
  await page.getByText('從一個作品開始').waitFor(); await page.getByRole('button', { name: '新作品' }).first().click();
  await page.getByRole('button', { name: '建立作品' }).click(); await page.waitForTimeout(200); assert.match(await page.evaluate(() => location.hash), /#\/creator$/, '沒寫名字不能建立');
  await page.getByPlaceholder('例如：晚潮郵局').fill('星燈街'); await page.getByRole('button', { name: '建立作品' }).click(); await page.waitForFunction(() => location.hash.startsWith('#/creator/w/'));
  const w = await page.evaluate(() => location.hash.split('/')[3]);
  for (const name of ['阿燈', '小渡']) { await go(page, `#/creator/w/${w}/who`); await page.getByRole('button', { name: '加角色' }).first().click(); await page.getByRole('dialog').getByRole('textbox').first().fill(name); await page.getByRole('button', { name: '建立角色' }).click(); await page.waitForTimeout(500); }
  await run(page, 'link_characters', { from: '小渡', to: '阿燈', rel: '師父' }); await run(page, 'create_location', { title: '舊港口', work: '星燈街' });
  const id = await page.evaluate(() => import('/chizu/modules/creator/data.mjs').then(({ people }) => people.all().find((p) => p.title === '小渡').id));
  await go(page, '#/creator/who/' + id, 900); assert.equal(await page.locator('.cr-name').innerText(), '小渡'); await page.locator('.cr-bonds').getByText('阿燈').waitFor();
  await page.locator('.cr-notes [contenteditable=true]').first().click(); await page.keyboard.type('他每天去舊港口等船'); await page.locator('.cr-kick').click(); await page.waitForTimeout(700);
  assert.match(JSON.stringify((await read(page, id)).blocks), /他每天去\[\[舊港口\]\]等船/); assert.deepEqual(await overflow(page), []);
  await go(page, `#/creator/w/${w}`, 700); for (const t of ['阿燈', '小渡', '舊港口']) await page.locator('.cz-pb').getByText(t, { exact: true }).first().waitFor(); assert.deepEqual(page.errors, []);
}));

test('直播：照流程倒數，下一段會換；版本雜湊只在內容變了才變；設定圖存成圖片與 PDF', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/' }), ids = await samples(page), plan = await run(page, 'create_stream_plan', { title: '畫封面', minutes: 60 }), live = plan.ids[0], list = (await read(page, live)).rundown;
  await go(page, '#/creator/live/' + live); await page.getByRole('button', { name: '開始直播' }).click(); await page.locator('.cr-air h1').waitFor(); assert.equal(await page.locator('.cr-air h1').innerText(), list[0].title);
  await page.waitForTimeout(1300); assert.match(await page.locator('.cr-air strong').innerText(), /^\d+:\d\d$/); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); assert.equal(await page.locator('.cr-air h1').innerText(), list[1].title);
  const hashes = await page.evaluate(async ({ w, who }) => { const { store } = await import('/chizu/core/store.mjs'), { diffOf, fingerprint, saveProof } = await import('/chizu/modules/creator/hash.mjs'), work = store.peek(w), a = await saveProof(work), b = await fingerprint(work); store.update(who, { props: { ...store.peek(who).props, line: '換了一句' } }); const c = await fingerprint(store.peek(w)), d = diffOf(a, c); return { a: a.hash, b: b.hash, c: c.hash, changed: d.changed.length }; }, ids);
  assert.match(hashes.a, /^[0-9a-f]{64}$/); assert.equal(hashes.a, hashes.b); assert.notEqual(hashes.a, hashes.c); assert.equal(hashes.changed, 1);
  await go(page, '#/creator/who/' + ids.who, 900); await page.getByRole('button', { name: '設定圖' }).click(); await page.locator('.cr-paper :is(canvas, img)').first().waitFor();
  const png = await save(page, () => page.getByRole('button', { name: '存成圖片' }).click()); assert.match(png.name, /\.png$/); assert.equal(png.bytes.subarray(1, 4).toString(), 'PNG'); assert.ok(png.bytes.length > 20000);
  const pdf = await save(page, () => page.getByRole('button', { name: '全部存成 PDF' }).click()); assert.equal(pdf.bytes.subarray(0, 4).toString(), '%PDF'); assert.deepEqual(page.errors, []);
}));
