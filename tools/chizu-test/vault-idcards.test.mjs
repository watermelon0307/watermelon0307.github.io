// 證件夾：新增一張（照片裁切）、翻面、碰一下複製、疊起來再抽出來、到期提醒不說是哪一張、加註影本、附檔。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const PASS = 'maple-otter-27-cocoa', mine = (page) => page.errors.filter((e) => /vault|idcards/.test(e) || (/^例外/.test(e) && !/modules\/(?!vault|idcards)/.test(e)));
const btn = (page, name) => page.getByRole('button', { name, exact: true }).last(), type = async (page, label, text) => { const el = page.getByRole('textbox', { name: label, exact: true }).last(); await el.click(); await el.fill(text); return el; };
const make = (page) => page.evaluate(async (pass) => { window.S = await import('/chizu/modules/vault/safe.mjs'); window.K = await import('/chizu/modules/vault/kinds.mjs'); await S.boot(); await S.create(pass); await S.codeNoted(); }, PASS);
const picture = async (page) => Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#9bb'; g.fillRect(0, 0, 900, 1200); g.fillStyle = '#244'; g.fillRect(100, 400, 700, 400); return c.toDataURL('image/png').split(',')[1]; }), 'base64');

test('證件夾', async (t) => {
  await withBrowser(async ({ open }) => {
    await t.test('手機：放進一張護照、翻面、複製、提醒、附檔', async () => {
      const page = await open({ path: '/chizu/#/idcards', permissions: ['clipboard-read', 'clipboard-write'] }); await page.locator('.vt-set').waitFor(); await make(page); await page.getByText('放第一張證件').click(); await page.getByRole('radio', { name: '護照' }).click();
      const pick = async (open, file) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), open()]); await fc.setFiles(file); }, front = async () => { await btn(page, '加上正面的照片').click(); await page.getByRole('menuitem', { name: '選照片' }).last().click(); };   // 上一張選單可能還在收起來的動畫裡
      await pick(front, { name: 'x.heic', mimeType: 'image/heic', buffer: Buffer.from('not an image') }); await page.getByText('這張圖打不開').waitFor(); await pick(front, { name: '護照.png', mimeType: 'image/png', buffer: await picture(page) }); await page.locator('.vt-crop img').waitFor();
      const spot = await page.locator('.vt-crop').boundingBox(); await page.mouse.move(spot.x + 150, spot.y + 90); await page.mouse.down(); await page.mouse.move(spot.x + 150, spot.y + 900, { steps: 4 }); await page.mouse.up(); await btn(page, '轉 90 度').click(); await btn(page, '轉 90 度').click(); await btn(page, '用這張').click(); await page.locator('.vt-shot.has-img img').waitFor();
      await type(page, '姓名', '王小美'); await type(page, '護照號碼', '312345678'); await type(page, '有效期限', '116/4/22'); await page.getByText('2027/04/22　民國 116 年').waitFor(); await page.getByRole('group', { name: '到期提醒' }).waitFor(); await pick(() => btn(page, '加檔案').click(), { name: '簽證.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 visa') }); await btn(page, '存起來').click();
      const card = page.locator('.idc-c.is-on .vt-id'); await card.locator('img').waitFor(); assert.match(page.url(), /#\/idcards\/[\w-]{20,}$/); const size = await page.evaluate(async () => { const it = S.live.value[0], b = await createImageBitmap(await S.photoBlob(it.photos.front)); return [b.width / b.height, it.files.map((f) => f.name), Object.keys(it.photos).length]; }); assert.ok(Math.abs(size[0] - 1.42) < 0.01, '裁成護照的比例'); assert.deepEqual(size.slice(1), [['簽證.pdf'], 2]);
      await card.click(); await page.locator('.vt-id-in.is-back').waitFor(); await btn(page, '複製護照號碼').click(); await page.waitForTimeout(120); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '312345678');
      await page.getByText('簽證.pdf').click(); const link = page.getByRole('link', { name: '打開' }); await link.waitFor(); await page.waitForFunction(() => document.querySelector('.vt-sheet a[href^="blob:"]')); assert.equal(await page.evaluate(async () => (await fetch(document.querySelector('.vt-sheet a[href^="blob:"]').href)).text()), '%PDF-1.4 visa');
      const told = await page.evaluate(async () => { const { dueSoon } = await import('/chizu/modules/vault/module.mjs'); await S.saveDue(); S.lock(); const all = await dueSoon({ from: Date.parse('2026-01-01'), to: Date.parse('2028-01-01') }); return all.map((r) => [r.key.split('-').pop(), new Date(r.at).toISOString().slice(0, 10), r.title + r.body + r.key]); });
      assert.deepEqual(told.map((r) => r.slice(0, 2)), [['180', '2026-10-24'], ['14', '2027-04-08'], ['0', '2027-04-22']]); assert.ok(told.every((r) => !/護照|王小美|3123/.test(r[2])), '通知裡不寫是哪一張'); assert.deepEqual(await overflow(page), []); assert.deepEqual(mine(page), []); await page.context().close();
    });

    await t.test('一疊：抽出一張，其他的收起來也按不到；電腦上並排，影本壓上用途', async () => {
      const page = await open({ path: '/chizu/#/idcards' }); await page.locator('.vt-set').waitFor(); await make(page); const png = (await picture(page)).toString('base64');
      await page.evaluate(async (b64) => { const photo = await (await fetch('data:image/png;base64,' + b64)).blob(); await S.saveMany([['nid', '王小美'], ['nhi', '王小美'], ['driver', '王小美']].map(([kind, name]) => ({ item: K.fresh('id', { kind, name, number: 'A123456789' }), photos: kind === 'nid' ? { front: photo, back: photo } : {} }))); await S.save(K.fresh('id', { kind: 'member', org: '晨光書店', number: '2900123456784' })); }, png);
      await page.locator('.idc-c').nth(3).waitFor(); assert.equal(await page.locator('.idc-c').count(), 4); await page.getByRole('button', { name: '健保卡，王小美' }).click({ position: { x: 60, y: 24 } }); await page.locator('.idc-c.is-on').waitFor(); await page.waitForTimeout(450); assert.equal(await page.locator('.idc-c[inert]').count(), 3); assert.equal(await page.locator('.idc-c.is-on header b').first().textContent(), '健保卡');
      await btn(page, '返回').click(); await page.waitForTimeout(450); assert.equal(await page.locator('.idc-c[inert]').count(), 0); assert.deepEqual(await overflow(page), []);
      await page.setViewportSize({ width: 1280, height: 800 }); await page.locator('.idc-desk').waitFor(); await page.locator('.idc-t').first().click({ position: { x: 60, y: 20 } }); await page.locator('.idc-big').getByLabel('更多').click(); await page.getByRole('menuitem', { name: '做一份加註的影本' }).click(); await type(page, '給誰、做什麼用', '租屋簽約'); await page.waitForTimeout(300);
      const [dl] = await Promise.all([page.waitForEvent('download'), btn(page, '存成圖片').click()]); assert.match(dl.suggestedFilename(), /^身分證影本-\d{4}-\d\d-\d\d\.jpg$/); await page.locator('.idc-big').getByLabel('更多').click(); await page.getByRole('menuitem', { name: '刪除' }).click(); await btn(page, '復原').click(); await page.locator('.idc-t').nth(3).waitFor(); assert.deepEqual(mine(page), []); await page.context().close();
    });
  });
});
