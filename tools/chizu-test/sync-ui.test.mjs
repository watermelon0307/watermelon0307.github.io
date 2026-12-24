// 真的瀏覽器：搬進來（選檔、預覽、收回）、帶走（加密的一個檔）再放回來、說一句話、今日頁的小工具。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { withBrowser, overflow } from './browser.mjs';
import { davServer, see, go, press, run, device, mine } from './sync-kit.mjs';

const dav = await davServer({ cors: true }), SHOTS = process.env.CHIZU_SHOTS; after(() => dav.close()); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const choose = async (page, words, files) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), press(page, words)]); await c.setFiles(files); };
const md = (name, text) => ({ name, mimeType: 'text/markdown', buffer: Buffer.from(text) });

test('搬進來、帶走、放回來、用說的', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const page = await device(open, dav, 'phone', '手機'), titles = () => run(page, (store) => store.all('note').map((n) => n.title).sort());
  // 搬進來：先看再放，重複搬不會變兩份，能整批收回
  await go(page, '#/sync/import/markdown'); await choose(page, '選檔案', [md('旅行.md', '# 旅行\n\n找 [[小安]]\n'), md('小安.md', '朋友\n')]); await see(page, '放進來 2 則'); await shot(page, 'preview'); assert.deepEqual(await titles(), [], '還沒按之前什麼都不放'); await press(page, '放進來 2 則'); await see(page, '2 則都搬好了'); assert.deepEqual(await titles(), ['小安', '旅行']);
  await go(page, '#/sync/import'); await see(page, '搬過的'); await go(page, '#/sync/import/markdown'); await choose(page, '選檔案', [md('旅行.md', '# 旅行\n\n找 [[小安]]\n'), md('小安.md', '朋友\n')]); await see(page, '都搬過了'); await go(page, '#/sync/import/notion'); await choose(page, '選檔案', [{ name: '壞掉.zip', mimeType: 'application/zip', buffer: Buffer.from('PK\x03\x04不是壓縮檔') }]); await see(page, '壓縮檔打不開'); await go(page, '#/sync/import'); await see(page, '搬過的'); await shot(page, 'import'); assert.deepEqual(await overflow(page), []);
  // 帶走：加密的一個檔，全部弄丟之後從檔案放回來
  await go(page, '#/sync/export'); await page.locator('.cz-tg').nth(1).click(); await see(page, '就真的打不開'); await page.locator('input[type=password]').nth(0).fill('冰箱裡有三塊起司'); await page.locator('input[type=password]').nth(1).fill('冰箱裡有三塊起司'); const [file] = await Promise.all([page.waitForEvent('download'), press(page, '存下來')]), bytes = readFileSync(await file.path()); assert.match(file.suggestedFilename(), /^芝芝備份 .*\.chizu$/); assert.ok(!bytes.includes(Buffer.from('旅行')));
  await run(page, (store) => store.destroy(store.everything().map((o) => o.id))); await go(page, '#/sync/restore'); await see(page, '打開備份檔'); await choose(page, '打開備份檔', { name: file.suggestedFilename(), mimeType: 'application/octet-stream', buffer: bytes }); await see(page, '這個檔案有加密'); const unlock = async (word) => { await page.locator('.cz-sheet input').fill(word); await page.locator('.cz-sheet button').filter({ hasText: /^打開$/ }).click(); }; await unlock('亂打的密語'); await see(page, '不對'); await unlock('冰箱裡有三塊起司'); await see(page, '現在沒有了'); await shot(page, 'restore'); await press(page, /^放回 \d+ 項$/); await see(page, '選一個時間'); assert.deepEqual(await titles(), ['小安', '旅行']);
  // 用說的：沒有地點時說清楚怎麼做；有了就真的備份；還原一定先列出來
  const say = (name, text, preview) => page.evaluate(async ([n, t, p]) => { const { toolList } = await import('/chizu/core/registry.mjs'), l = typeof toolList === 'function' ? toolList() : toolList.value, tool = l.find((x) => x.name === n), hit = tool.match(t); return { args: hit?.args ?? null, out: hit ? (p ? await tool.preview(hit.args) : await tool.run(hit.args, {})) : null }; }, [name, text, preview]);
  assert.match((await say('backup_now', '幫我備份一下')).out.message, /先選一個/); assert.match((await say('backup_now', '現在備份', true)).out, /不會連到任何地方/, '還沒有地點：預覽照實說'); await page.evaluate((c) => import('/chizu/sync/index.mjs').then((m) => m.addPlace({ connId: c })), page.conn);
  const where = (await say('sync_now', '同步一下', true)).out; assert.match(where, /會連到你設定的地點：「.+」/, '對外連線之前說清楚連到哪裡'); assert.match((await say('sync_obsidian', '把筆記同步到 Obsidian', true)).out, /還沒有連 Obsidian/); assert.match((await say('backup_now', '現在備份')).out.message, /備份好了/); assert.match((await say('list_backups', '有哪些備份')).out.message, /今天/);
  await run(page, (store) => store.remove(store.all('note').find((n) => n.title === '小安').id)); const see1 = await say('restore_backup', '從備份找回「小安」', true); assert.deepEqual(see1.args, { find: '小安' }); assert.equal(see1.out[0].title, '小安'); assert.equal((await titles()).length, 1, '預覽時還沒動'); await say('restore_backup', '從備份找回「小安」'); assert.deepEqual(await titles(), ['小安', '旅行']);
  assert.equal((await say('backup_now', '把備份那則筆記刪掉')).args, null, '模糊的不要自己接'); assert.deepEqual((await say('import_data', '從 Notion 匯入')).args, { from: 'notion' });
  const names = ['backup_now', 'sync_now', 'sync_obsidian', 'list_backups', 'restore_backup', 'import_data', 'export_data']; assert.deepEqual(await page.evaluate((l) => import('/chizu/core/registry.mjs').then((r) => l.filter((n) => r.tools.get(n)?.module !== 'sync')), names), [], '名稱沒有被別的模組蓋掉');
  // 今日頁的小工具
  await page.evaluate(() => Promise.all([import('/chizu/core/registry.mjs'), import('/chizu/core/lib.mjs')]).then(async ([r, l]) => { const list = typeof r.widgetList === 'function' ? r.widgetList() : r.widgetList.value, w = list.find((x) => x.id === 'sync.last'), View = await w.load(), el = document.createElement('div'); el.className = 'td'; el.style.cssText = 'position:fixed;inset:80px 16px auto;z-index:99;background:var(--bg)'; el.id = 'w'; document.body.append(el); l.render(l.html`<${View} size="s" />`, el); })); await page.waitForFunction(() => /備份/.test(document.querySelector('#w')?.innerText || '')); await shot(page, 'widget'); assert.match(await page.locator('#w').innerText(), /現在備份/); assert.deepEqual(mine(page), []);
}));
