// 素材箱在瀏覽器裡：放檔案、補授權、篩選沒寫授權的、3D 看得到、只有索引的格式照實說。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const go = async (page, hash, ms = 600) => { await page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), hash); await page.waitForTimeout(ms); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEUlEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg==', 'base64');
const OBJ = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 2 3\nf 1 2 4\nf 1 3 4\nf 2 3 4\n', GPL = 'GIMP Palette\nName: 海邊\n#\n 31  39  71\t夜裡\n255 231 179\t燈\n';
const list = (page) => page.evaluate(() => import('/chizu/modules/assets/data.mjs').then(({ assets }) => assets.all().map((a) => ({ id: a.id, title: a.title, kind: a.kind, license: a.license, colors: a.colors?.length || 0 }))));

test('放四種檔案進素材箱：種類自己認、補授權、篩選、打開看', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/assets' }); await page.getByText('把用過的素材收在一起').waitFor(); await page.getByRole('button', { name: '放素材' }).first().click();
  const [pick] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.cz-menu').getByText('從裝置選檔案').click()]);
  await pick.setFiles([{ name: '石板.png', mimeType: 'image/png', buffer: PNG }, { name: '燈塔.obj', mimeType: 'text/plain', buffer: Buffer.from(OBJ) }, { name: '海邊.gpl', mimeType: 'text/plain', buffer: Buffer.from(GPL) }, { name: '角色.fbx', mimeType: 'application/octet-stream', buffer: Buffer.from('Kaydara FBX Binary') }]); await page.waitForTimeout(1500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(500); const all = await list(page), by = (t) => all.find((a) => a.title.startsWith(t)); assert.equal(all.length, 4); assert.equal(by('石板').kind, 'pic'); assert.equal(by('燈塔').kind, 'model'); assert.equal(by('海邊').colors, 2); assert.equal(by('角色').kind, 'model');
  await go(page, '#/assets?right=lack'); assert.equal(await page.locator('.az-grid li').count(), 4, '都還沒寫授權');
  await page.evaluate((id) => import('/chizu/modules/assets/data.mjs').then(({ assets }) => assets.save(id, { license: 'own' })), by('石板').id); await page.waitForTimeout(300); assert.equal(await page.locator('.az-grid li').count(), 3);
  await go(page, '#/assets/' + by('燈塔').id, 2500); assert.ok(await page.locator('.az-look canvas').count(), 'OBJ 要看得到'); await go(page, '#/assets/' + by('角色').id, 900); assert.ok(!(await page.locator('.az-look canvas').count())); assert.match(await page.locator('.az-d').innerText(), /角色/);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500); assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors, []);
}));
