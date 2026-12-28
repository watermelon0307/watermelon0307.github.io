// 應用中心：四個分類、三種排列、拖曳換位置、疊成資料夾、自訂圖示、最近使用、搜尋；重新整理都還在，每一步都能復原。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const start = async (size = 'desktop', dark = false) => { const p = await open({ size, dark, path: '/chizu/#/apps' }); await p.waitForSelector('.ap-ss[aria-busy="false"] .ap-t', { timeout: 30000 }); return p; };
  const names = (p, sec) => p.locator(`[data-sec=${sec}] .ap-t b`).allInnerTexts(), T = (p, fn, arg) => p.evaluate(`(async () => { const T = await import('/chizu/modules/apps/tree.mjs'), S = (await import('/chizu/core/settings.mjs')).settings; return (${fn})({ T, S }, ${JSON.stringify(arg ?? null)}); })()`), wait = (p, ms = 250) => p.waitForTimeout(ms);
  const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b]; };
  const drag = async (p, from, to) => { const [x, y] = await mid(from); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 8, y + 8, { steps: 3 }); await p.mouse.move(to[0], to[1], { steps: 8 }); await wait(p, 60); await p.mouse.up(); await wait(p); };
  const page = await start(), tile = (id) => page.locator(`.ap-ss [data-app="${id}"]`);

  await test('四個分類照設計排，每個入口都打得開，沒有還沒做好的', async () => {
    assert.deepEqual(await page.locator('.ap-ss h2').evaluateAll((l) => l.map((e) => e.firstChild.data.trim())), ['常用工具', '生活與健康', '智能工具', '系統工具']);
    const daily = await names(page, 'daily'), life = await names(page, 'life'); assert.deepEqual(daily.slice(0, 4), ['待辦', '日程', '筆記', '專案']); assert.deepEqual(life.slice(0, 6), ['健康', '手帳', '習慣', '專注', '起司錢包', '備忘錄']);
    const l = await page.locator('.ap-ss a.ap-t').evaluateAll((x) => x.map((a) => a.getAttribute('href'))); assert.equal(new Set(l).size, l.length, '同一頁不要出現兩次');
    for (const h of l) { await page.evaluate((x) => { location.hash = x.slice(1); }, h); await wait(page, 500); assert.equal(await page.getByText(/沒有這一頁|還在熟成|沒有載入成功|暫時打不開/).count(), 0, h); }
    await page.evaluate(() => { location.hash = '#/apps'; }); await page.waitForSelector('.ap-ss[aria-busy="false"] .ap-t');
  });

  await test('拖到兩個中間換位置；拖到另一類也可以；重新整理還在', async () => {
    const [, y, b] = await mid(tile('tasks')); await drag(page, tile('projects'), [b.x + 6, y]); assert.deepEqual((await names(page, 'daily')).slice(0, 4), ['專案', '待辦', '日程', '筆記']);
    const [, y2, b2] = await mid(tile('health')); await drag(page, tile('inbox'), [b2.x + 6, y2]); assert.equal((await names(page, 'life'))[0], '收件箱'); await wait(page, 600); await page.reload(); await page.waitForSelector('.ap-ss[aria-busy="false"] .ap-t'); assert.equal((await names(page, 'life'))[0], '收件箱'); assert.equal(await page.locator('.ap-ghost').count(), 0);
  });

  await test('拖到圖示正中央變成資料夾；打開、改名、復原、拆開', async () => {
    const before = await names(page, 'life'); await drag(page, tile('focus'), await mid(tile('habits').locator('i'))); const f = page.locator('.ap-ss .ap-t.is-f'); assert.equal(await f.count(), 1); assert.equal(await f.locator('i > span').count(), 2); await page.locator('.cz-toast button', { hasText: '復原' }).last().click(); await wait(page); assert.deepEqual(await names(page, 'life'), before);
    await drag(page, tile('focus'), await mid(tile('habits').locator('i'))); await f.click(); await page.waitForSelector('.ap-in'); const n = page.locator('.ap-in input'); assert.equal(await n.inputValue(), '自律空間', '兩個同一組的，名字直接用那一組'); await n.fill('我的節奏'); await page.keyboard.press('Escape'); await wait(page, 400); assert.equal(await f.locator('b').innerText(), '我的節奏');
    await drag(page, tile('journal'), await mid(f.locator('i'))); assert.equal(await f.locator('i > span').count(), 3); await f.click({ button: 'right' }); await page.getByRole('menuitem', { name: '拆開資料夾' }).click(); await wait(page); assert.equal(await f.count(), 0); assert.deepEqual([...(await names(page, 'life'))].sort(), [...before].sort());
  });

  await test('不用拖也做得到：選單往前移、放進新資料夾、移到分類、釘到側邊欄；說明在選單最上面', async () => {
    await tile('flow').click({ button: 'right' }); assert.match(await page.locator('.cz-menu').innerText(), /排程|自動/); await page.getByRole('menuitem', { name: '往前移' }).click(); await wait(page); assert.equal((await names(page, 'smart'))[0], '自動化');
    await tile('dev').click({ button: 'right' }); await page.getByRole('menuitem', { name: '放進資料夾' }).click(); await page.getByRole('menuitem', { name: '新資料夾' }).click(); await page.locator('.cz-sheet input').fill('進階'); await page.keyboard.press('Enter'); await wait(page, 400); assert.ok((await names(page, 'system')).includes('進階')); assert.ok(!(await names(page, 'system')).includes('開發者'));
    await tile('mascot').click({ button: 'right' }); await page.getByRole('menuitem', { name: '釘到側邊欄' }).click(); await wait(page); assert.ok(await page.locator('.sh-nav [data-id=mascot]').count());
  });

  await test('三種排列：圖示不放說明，清單與卡片有；選了會記得', async () => {
    assert.equal(await page.locator('.ap-ss .ap-t > span').count(), 0); await page.getByRole('tab', { name: '清單' }).click(); await wait(page); assert.ok(await page.locator('.ap-ss .is-list .ap-t > span').count() > 10); await page.getByRole('tab', { name: '卡片' }).click(); await wait(page, 700); await page.reload(); await page.waitForSelector('.ap-ss[aria-busy="false"] .is-card .ap-t'); assert.equal(await page.getByRole('tab', { name: '卡片' }).getAttribute('aria-selected'), 'true'); await page.getByRole('tab', { name: '圖示' }).click(); await wait(page);
    await tile('notes').hover(); await page.waitForSelector('.ap-tip'); assert.ok((await page.locator('.ap-tip').innerText()).length > 3); await page.mouse.move(5, 5); await wait(page); assert.equal(await page.locator('.ap-tip').count(), 0);
  });

  await test('自訂圖示：應用中心和側邊欄一起換，恢復得回來', async () => {
    const icon = (l) => l.locator('use').first().getAttribute('href'), side = page.locator('.sh-nav [data-id=notes]'), was = await icon(tile('notes')); await tile('notes').click({ button: 'right' }); await page.getByRole('menuitem', { name: '更換圖示' }).click(); await page.waitForSelector('.sh-ie'); await page.getByRole('radio', { name: '海鹽藍' }).click(); await page.getByRole('button', { name: '選圖案' }).click(); await page.locator('.cz-ip button:has(svg use)').nth(3).click(); await wait(page, 300);
    const now = await icon(tile('notes')); assert.notEqual(now, was); assert.equal(await icon(side), now); assert.match(await tile('notes').getAttribute('style'), /--sea-soft/); await page.getByRole('button', { name: '恢復原本的' }).click(); await wait(page); assert.equal(await icon(tile('notes')), was); await page.keyboard.press('Escape'); await wait(page, 300);
  });

  await test('搜尋找得到收進組裡的功能；收起來的可以直接打開；恢復預設', async () => {
    const q = page.locator('.ap .cz-in input').first(); await q.fill('時光'); await wait(page); assert.deepEqual(await page.locator('.ap-t b').allInnerTexts(), ['資料管理', '時光機'].filter((x) => x)); await page.evaluate(async () => { (await import('/chizu/core/registry.mjs')).setOn('habits', false); }); await q.fill('習慣'); await wait(page); await page.getByRole('button', { name: '打開', exact: true }).click(); await wait(page); assert.ok((await page.locator('.ap-t b').allInnerTexts()).includes('習慣')); await q.fill('');
    await page.getByRole('button', { name: '更多', exact: true }).click(); await page.getByRole('menuitem', { name: '恢復預設排列' }).click(); await page.getByRole('button', { name: '恢復', exact: true }).click(); await wait(page, 400); assert.deepEqual((await names(page, 'daily')).slice(0, 4), ['待辦', '日程', '筆記', '專案']); assert.equal(await T(page, '({ S }) => S.peek("apps.tree") ?? null'), null);
  });

  await test('芝芝也會整理；最近使用照真的打開過的排', async () => {
    const r = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'), a = await runTool('arrange_apps', { view: 'list', folder: '身體', apps: ['健康管理', '習慣島'] }, { source: 'user' }); let e = ''; try { await runTool('arrange_apps', { folder: 'x', apps: ['不存在的東西'] }, { source: 'user' }); } catch (x) { e = x.message; } return [a.message, e]; }); assert.match(r[0], /清單.*2 個功能放進「身體」/); assert.match(r[1], /沒有找到/); await wait(page); assert.ok((await names(page, 'life')).includes('身體'));
    for (const h of ['notes', 'habits', 'projects']) { await page.evaluate((x) => { location.hash = '#/' + x; }, h); await wait(page, 300); } await page.evaluate(() => { location.hash = '#/apps'; }); await page.waitForSelector('.is-rec'); assert.deepEqual((await page.locator('.is-rec b').allInnerTexts()).slice(0, 3), ['專案', '習慣', '筆記']); assert.deepEqual(page.errors, []);
  });

  await test('手機按住再拖、捲動不會誤拖；各尺寸日夜都沒有左右超出', async () => {
    await Promise.all([['phone', false], ['small', true], ['tablet', true]].map(async ([size, dark]) => {
      const p = await start(size, dark); for (const v of ['list', 'card', 'icon']) { await T(p, '({ T }, v) => T.setView(v)', v); await wait(p, 150); assert.deepEqual(await overflow(p), [], `${size} ${v}`); }
      if (size === 'phone') { const c = await p.context().newCDPSession(p), a = await mid(p.locator('.ap-ss [data-app=projects]')), b = await mid(p.locator('.ap-ss [data-app=tasks]')), t = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await t('touchStart', a[0], a[1]); await wait(p, 320); for (let i = 1; i <= 8; i++) { await t('touchMove', a[0] + (b[2].x + 5 - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8); await wait(p, 20); } await t('touchEnd'); await wait(p); assert.equal((await names(p, 'daily'))[0], '專案'); assert.equal(await p.locator('.cz-menu').count(), 0, '拖的時候不會跳出選單'); }
      await p.evaluate(() => { location.hash = '#/apps/manage'; }); await wait(p, 400); assert.deepEqual(await overflow(p), []); assert.deepEqual(p.errors, []); await p.context().close();
    }));
  });
});
