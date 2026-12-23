// 劇情、分鏡、動畫在瀏覽器裡：新的劇情寫兩句就能試玩、玩到結局會記住、手繪分鏡、PDF 與 GIF。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser, overflow } from './browser.mjs';

const go = async (page, hash, ms = 600) => { await page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), hash); await page.waitForTimeout(ms); };
const samples = async (page) => { await page.waitForSelector('.cz-page'); return page.evaluate(async () => { await (await import('/chizu/core/samples.mjs')).addSamples(); const { store } = await import('/chizu/core/store.mjs'); return Object.fromEntries(['story', 'shots', 'motion'].map((k) => [k, store.all(k)[0].id])); }); };
const read = (page, id) => page.evaluate((x) => import('/chizu/core/store.mjs').then(({ store }) => store.peek(x)), id);
const save = async (page, click) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), click()]); return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) }; };
const more = async (page, label) => { await page.locator('.cz-ph').getByRole('button', { name: '更多' }).click(); await page.locator('.cz-menu').getByText(label, { exact: true }).click(); };

test('新的劇情：加一段對話、寫字、接上開頭，馬上試玩看得到', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/' }); await page.waitForSelector('.cz-page'); await go(page, '#/story/new/story', 1200); assert.match(await page.evaluate(() => location.hash), /#\/story\/s\//);
  const id = await page.evaluate(() => location.hash.split('/')[3]); await page.locator('.ju-panel textarea').first().fill('退潮的早上。'); await page.locator('.ju-bar').getByRole('button', { name: '對話' }).click(); await page.waitForTimeout(400);
  await page.locator('.ju-panel textarea').first().fill('海退了，郵局開門了。'); await page.waitForTimeout(500);
  const doc = (await read(page, id)).doc; assert.ok(doc.nodes.some((n) => n.type === 'talk' && n.data.lines?.some((l) => l.text === '海退了，郵局開門了。'))); assert.equal(doc.edges.length, 2, '新的段落會接在前面那一段後面');
  await page.locator('.cz-ph').getByRole('button', { name: '試玩' }).click(); await page.locator('.ju-say').waitFor(); for (let i = 0; i < 12 && !/海退了/.test(await page.locator('.ju-play').innerText()); i++) { await page.keyboard.press('Space'); await page.waitForTimeout(150); } assert.match(await page.locator('.ju-play').innerText(), /海退了/); assert.deepEqual(page.errors, []);
}));

test('範例劇情玩到結局：選項走得下去、結局會記成看過、可以回上一句', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/' }), ids = await samples(page); await page.evaluate(() => import('/chizu/core/settings.mjs').then(({ settings }) => settings.set('story.play', { speed: 'now' }))); await go(page, `#/story/s/${ids.story}/play`, 900); let picks = 0;
  for (let i = 0; i < 260 && !(await page.locator('.ju-fin').count()); i++) { const o = page.locator('.ju-choose button:not([disabled])'); if (await o.count()) { await o.first().click(); picks++; } else await page.keyboard.press('Space'); await page.waitForTimeout(40); }
  await page.locator('.ju-fin h2').waitFor(); assert.ok(picks >= 2); assert.equal((await read(page, ids.story)).seen.length, 1); assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors, []);
}));

test('分鏡：手繪會存成縮圖、匯出 PDF；動畫存成 GIF', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/' }), ids = await samples(page); await go(page, '#/story/b/' + ids.shots, 800);
  await page.locator('.ju-shots .is-add button').click(); await page.waitForTimeout(700); if (!(await page.locator('.ju-shot').count())) await page.locator('.ju-shots li[data-id] button').last().click();
  const box = await page.locator('.ju-shot-p canvas').first().boundingBox(); await page.mouse.move(box.x + 60, box.y + 60); await page.mouse.down(); await page.mouse.move(box.x + 160, box.y + 110, { steps: 8 }); await page.mouse.move(box.x + 240, box.y + 70, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(2600);
  const shot = (await read(page, ids.shots)).shots.at(-1); assert.ok(shot.ink, '筆跡要留著，之後還能改'); assert.ok(shot.thumb, '停筆之後存一張縮圖'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  const pdf = await save(page, async () => { await more(page, '存成 PDF'); await page.waitForTimeout(500); const ok = page.getByRole('dialog').getByRole('button', { name: /存成 PDF|PDF/ }); if (await ok.count()) await ok.last().click(); }); assert.equal(pdf.bytes.subarray(0, 4).toString(), '%PDF');
  await go(page, '#/story/m/' + ids.motion, 1200); const gif = await save(page, () => more(page, '存成 GIF')); assert.equal(gif.bytes.subarray(0, 6).toString(), 'GIF89a'); assert.ok(gif.bytes.length > 5000); assert.deepEqual(page.errors, []);
}));
