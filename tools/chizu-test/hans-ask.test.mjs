// 打簡體也要用得到：離線規則挑到同一個工具、內容留著原本打的字；搜尋列、全部功能、圖示都找得到。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('打簡體', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]');
    const plan = (s) => page.evaluate((x) => import('/chizu/ai/rules.mjs').then((m) => m.plan(x)).then((l) => l.map((p) => ({ tool: p.tool.name, args: p.args }))), s), go = (h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h);
    await t.test('同一句話，繁體簡體挑到同一個工具', async () => {
      for (const [a, b] of [['買牛奶', '买牛奶'], ['記一下：主城的鐘每天只準兩次', '记一下：主城的钟每天只准两次'], ['每天早上七點整理今天的行程和待辦', '每天早上七点整理今天的行程和待办'], ['切換成海鹽主題', '切换成海盐主题'], ['打開設定', '打开设置'], ['復原', '复原']]) { const [x, y] = [await plan(a), await plan(b)]; assert.ok(x.length, a); assert.deepEqual(y.map((p) => p.tool), x.map((p) => p.tool), b); }
    });
    await t.test('記下來的是原本打的字', async () => { const got = JSON.stringify((await plan('记一下：主城的钟每天只准两次'))[0].args); assert.match(got, /主城的钟每天只准两次/); assert.doesNotMatch(got, /鐘|兩/); assert.equal((await plan('买牛奶'))[0].args.title, '买牛奶'); });
    await t.test('用簡體的名稱也換得到主題', async () => { const id = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'), [{ args }] = await (await import('/chizu/ai/rules.mjs')).plan('切换成海盐主题'); await runTool('change_look', args, { source: 'user' }); return document.documentElement.dataset.theme; }); assert.equal(id, 'sea'); });
    await t.test('搜尋列：设置、自动化 找得到功能', async () => {
      for (const [q, name] of [['设定', '設定'], ['自动化', '自動化'], ['资料库', '資料庫']]) { await page.keyboard.press('Control+k'); const box = page.locator('.is-find input'); await box.fill(q); await page.locator('.is-find [role=option]', { hasText: name }).first().waitFor({ timeout: 4000 }); await page.keyboard.press('Escape'); await page.locator('.is-find').waitFor({ state: 'detached' }); }
    });
    await t.test('全部功能的搜尋', async () => { await go('#/apps'); const box = page.getByRole('searchbox', { name: '找功能' }); await box.fill('记账'); await page.getByText('記帳', { exact: false }).first().waitFor({ timeout: 200000 }); await box.fill('自动化'); await page.locator('.ap-t', { hasText: '自動化' }).first().waitFor({ timeout: 4000 }); });
    await t.test('圖示：打中文找得到，名稱是中文', async () => {
      await page.evaluate(async () => { const { pickIcon } = await import('/chizu/core/ui.mjs'); pickIcon(document.querySelector('.sh-pane h1'), null).then((v) => { window.__icon = v; }); }); const box = page.locator('.cz-ip input'); await box.waitFor();
      for (const [q, name] of [['貓', '貓'], ['猫', '貓'], ['音樂', '音樂'], ['运动', '跑步'], ['cat', '貓']]) { await box.fill(q); await page.locator('.cz-ip-g').getByRole('button', { name, exact: true }).first().waitFor({ timeout: 3000 }); }
      assert.equal(await page.locator('.cz-ip-g').getByRole('button', { name: '散布圖' }).count(), 0, 'cat 不該找到 chart-scatter'); await page.locator('.cz-ip-g').getByRole('button', { name: '貓', exact: true }).click(); await page.waitForFunction(() => window.__icon === 'cat');
    });
    assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []);
  });
});
