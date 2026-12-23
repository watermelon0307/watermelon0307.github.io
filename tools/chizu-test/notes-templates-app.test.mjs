// 模板工坊與分享的畫面：填空、開成筆記、存成模板、每日預設、圖片、QR、網站檔。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withBrowser } from './browser.mjs';
import { boot } from './notes-ai-kit.mjs';
import { unzip } from '../../chizu/fmt/zip.mjs';

await withBrowser(async ({ open }) => {
  const [desk, phone] = await Promise.all([boot(open, 'desktop'), boot(open, 'phone')]), down = async (p, act) => { const [d] = await Promise.all([p.waitForEvent('download'), act()]); return { name: d.suggestedFilename(), bytes: new Uint8Array(await readFile(await d.path())) }; };
  await test('挑一份、填主題、開成筆記', async () => {
    await phone.nav('#/notes/templates'); await phone.locator('input[type=search]').first().fill('康乃爾'); await phone.locator('.nttp-card').first().click(); await phone.waitForSelector('.nttp-paper h1'); const input = phone.locator('.nttp-form input').first(); await input.fill('光合作用'); await phone.until(() => document.querySelector('.nttp-paper').innerText.includes('光合作用')); await phone.getByRole('button', { name: '用這份開始寫' }).click(); await phone.until(() => S.all('note').some((n) => n.fromTemplate)); const n = (await phone.all('note')).find((x) => x.fromTemplate); assert.equal(n.type, 'lesson'); assert.match(n.title + JSON.stringify(n.blocks), /光合作用/); await phone.until((i) => location.hash.includes(i), n.id);
  });
  await test('把筆記存成模板，設成每日筆記的預設，翻到新的一天就用它', async () => {
    const id = await desk.add('我的晨間', '## 今天最重要的一件\n\n先把最難的做完。\n\n## 感謝'); await desk.nav('#/notes/' + id); await desk.evaluate((i) => { import('/chizu/modules/notes/templates/index.mjs').then((m) => m.saveAsTemplate(i)); }, id); await desk.getByLabel('模板名稱').waitFor(); await desk.getByRole('button', { name: '存成模板' }).click(); await desk.until(() => S.all('notetpl').length === 1); const t = (await desk.all('notetpl'))[0];
    await desk.nav('#/notes/templates?id=' + t.id); await desk.waitForSelector('.nttp-paper'); await desk.locator('.nttp-one').getByRole('button', { name: '更多' }).click(); await desk.getByRole('menuitem', { name: '每日筆記都用這份' }).click(); await desk.until((i) => settings.get('notes.tpl.daily') === i, t.id); await desk.nav('#/notes/daily'); await desk.until(() => document.querySelector('.nt-in')?.innerText.includes('今天最重要的一件'));
  });
  await test('分享：先提醒密碼，圖片存得下來而且是 1080 寬，太長的不硬塞 QR', async () => {
    const id = await desk.add('站務', '測試機密碼：cheese123\n\n' + '這一段很長，寫的是官網改版的來龍去脈與每個人的分工。'.repeat(60)); await desk.evaluate((i) => { import('/chizu/modules/notes/share/index.mjs').then((m) => m.openShare([i])); }, id); await desk.waitForSelector('.ntsh-ways'); assert.match(await desk.innerText('.ntsh-warn'), /密碼/); assert.ok(!/cheese123/.test(await desk.innerText('.ntsh'))); await desk.locator('.ntsh-ways button', { hasText: '圖片' }).click(); await desk.waitForSelector('.ntsh-view img'); const png = await down(desk, () => desk.getByRole('button', { name: /存成圖片|存下來/ }).click()); assert.deepEqual([...png.bytes.slice(1, 4)], [80, 78, 71]); assert.equal(new DataView(png.bytes.buffer, png.bytes.byteOffset).getUint32(16), 1080);
    await desk.locator('.ntsh-back').click(); await desk.locator('.ntsh-ways button', { hasText: 'QR' }).click(); await desk.waitForSelector('.ntsh-code svg'); assert.match(await desk.innerText('.ntsh-qr'), /太長/); await desk.keyboard.press('Escape');
    const got = await desk.evaluate(async (i) => { const { runTool } = await import('/chizu/core/registry.mjs'); const r = await runTool('share_note', { note: i }, { source: 'user' }); return r.data || r.result?.data; }, id); assert.match(got.text, /密碼：●●●●/); assert.equal(got.masked, 1);
  });
  await test('做成網站：下載得到可以直接打開的一包，私人與上鎖的不在裡面', async () => {
    const f = await desk.evaluate(() => { const f = D.ensureFolder('公開'); add('入口', '先看 [[細胞]]。', { folderId: f }); add('細胞', '粒線體。', { folderId: f }); add('不公開的', '祕密內容', { folderId: f, tags: ['私人'] }); return f; }); await desk.nav('#/notes/share/site?folder=' + f); await desk.getByRole('button', { name: /產生網站（2 頁）/ }).waitFor(); const z = await down(desk, () => desk.getByRole('button', { name: /產生網站/ }).click()), files = await unzip(z.bytes), names = files instanceof Map ? [...files.keys()] : Array.isArray(files) ? files.map((x) => x.name || x.path) : Object.keys(files); assert.ok(names.includes('index.html') && names.includes('.nojekyll') && names.includes('怎麼放上網.txt'), names.join()); assert.equal(names.filter((x) => x.startsWith('n/')).length, 2); await desk.until((k) => settings.get('notes.share.sites')?.[k]?.count === 2, f);
  });
});
