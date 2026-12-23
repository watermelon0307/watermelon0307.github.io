// 整個芝芝的還原點：命名、先比較再還原、那之後新增的可以一起收掉、一次改很多筆前自動留一個；芝芝用的三個工具。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/history/points' }); await page.waitForSelector('.hs-new', { timeout: 30000 });
  const titles = () => page.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('note').map((o) => o.title).sort())), points = () => page.evaluate(async () => (await (await import('/chizu/modules/history/points.mjs')).listPoints()).map((p) => p.label));
  const tool = (name, args = {}, source = 'user') => page.evaluate(async ([n, a, s]) => { const { runTool } = await import('/chizu/core/registry.mjs'); try { const r = await runTool(n, a, { source: s, confirm: async () => true }); return { message: r.message, data: r.data }; } catch (e) { return { error: e.message }; } }, [name, args, source]);
  await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); for (const [id, title] of [['x1', '甲'], ['x2', '乙'], ['x3', '丙']]) store.create('note', { id, title, blocks: [{ id: 'b' + id, type: 'paragraph', content: '內容' + title }] }); });

  await test('留一個、改東西、比較、還原；那之後新增的一起收掉；按復原全部回來', async () => {
    await page.locator('.hs-new .is-primary').click(); await page.locator('[role=dialog] input').last().fill('大整理之前'); await page.keyboard.press('Enter'); await page.waitForSelector('.hs-points'); assert.deepEqual(await points(), ['大整理之前']);
    await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), id = (t) => store.all('note').find((o) => o.title === t).id; store.update(id('甲'), { title: '甲改過' }); await store.destroy([id('乙')]); store.create('note', { title: '後來加的' }); });
    await page.locator('.hs-points .cz-row-main').first().click(); const dlg = page.locator('.hs-past'); await dlg.locator('.hs-more').first().waitFor(); const say = await dlg.innerText(); assert.match(say, /改回當時的樣子\s*1 筆/); assert.match(say, /不見的放回來\s*1 筆/); assert.match(say, /那之後才新增的\s*1 筆/); await dlg.locator('[role=switch]').click(); await dlg.locator('.is-primary').click(); await page.waitForSelector('.hs-past', { state: 'detached' });
    assert.deepEqual(await titles(), ['丙', '乙', '甲'].sort()); assert.equal((await points()).length, 2, '還原前先留了一個現在的'); await page.locator('.cz-toast button', { hasText: '復原' }).last().click(); await page.waitForFunction(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('note').some((o) => o.title === '甲改過'))); assert.ok((await titles()).includes('後來加的'));
    await page.locator('.hs-points [aria-label^="丟掉"]').first().click(); await page.locator('[role=dialog] button, [role=alertdialog] button', { hasText: '丟掉' }).last().click(); await page.waitForFunction(async () => (await (await import('/chizu/modules/history/points.mjs')).listPoints()).length === 1);
  });

  await test('芝芝一次動很多筆之前自動留一個；十分鐘內不重複、自己動手不留、關掉就不留', async () => {
    const run = (source) => page.evaluate(async (s) => { const { runTool, tools, defineTool } = await import('/chizu/core/registry.mjs'); if (!tools.has('zz_many')) defineTool({ name: 'zz_many', title: '改很多筆', perm: 'update', desc: '測試', params: { type: 'object', properties: {} }, bulk: () => 40, run: () => ({ message: '好' }) }); await runTool('zz_many', {}, { source: s, confirm: async () => true }); }, source), n = (await points()).length;
    await run('user'); assert.equal((await points()).length, n); await run('ai'); await run('ai'); const now = await points(); assert.equal(now.length, n + 1); assert.match(now[0], /改很多筆/);
    // 換一個新的頁面（十分鐘的計時重算）：關著就不留，打開才留
    const reset = async (on) => { await page.evaluate(async (v) => { const { settings } = await import('/chizu/core/settings.mjs'), { store } = await import('/chizu/core/store.mjs'); settings.set('history.points', v); await store.flush?.(); }, on); await page.reload(); await page.waitForSelector('.hs-points', { timeout: 30000 }); };
    await reset(false); await run('ai'); assert.equal((await points()).length, n + 1); await reset(true); await run('ai'); assert.equal((await points()).length, n + 2);
  });

  await test('工具：列出版本、回到上一版（先給前後對照）、留還原點；聽得懂人話', async () => {
    const id = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), { snapshot } = await import('/chizu/core/versions.mjs'), o = store.create('note', { title: '配色草稿', blocks: [{ id: 'c1', type: 'paragraph', content: '用暖黃色。' }] }); await snapshot(o.id, '自己留的', { label: '初稿', force: true }); store.update(o.id, { title: '配色定稿', blocks: [{ id: 'c1', type: 'paragraph', content: '用冷灰色。' }] }); return o.id; });
    const l = await tool('list_versions', { title: '配色定稿' }); assert.match(l.message, /初稿/); assert.equal(l.data.length, 1); const pre = await page.evaluate(async (i) => { const { tools } = await import('/chizu/core/registry.mjs'); return tools.get('restore_object_version').preview({ id: i }); }, id); assert.deepEqual(pre[0], { title: '標題', before: '配色定稿', after: '配色草稿' }); assert.equal(pre[1].title, '內容');
    const r = await tool('restore_object_version', { id }); assert.match(r.message, /剛才那一版也留著/); assert.equal((await titles()).includes('配色草稿'), true); assert.match((await tool('restore_object_version', { title: '不存在的筆記' })).error, /找不到/); assert.match((await tool('create_restore_point', { label: '收工' })).message, /收工/);
    const kinds = await page.evaluate(async () => { const { modules } = await import('/chizu/core/registry.mjs'), mine = ['history', 'trash', 'settings'], own = new Set(mine.flatMap((m) => (modules.get(m).tools || []).map((t) => t.name))); return [...modules.values()].filter((m) => !mine.includes(m.id)).flatMap((m) => (m.tools || []).map((t) => t.name)).filter((n) => own.has(n)); }); assert.deepEqual(kinds, [], '和別的模組同名的話，後登錄的會把這一支蓋掉');
    const said = await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'), t = (n, s) => tools.get(n).match(s, {})?.args || null; return [t('restore_object_version', '把配色定稿還原到上一版'), t('restore_object_version', '幫我把主城設定改回昨天的樣子').title, t('create_restore_point', '留一個還原點，叫大掃除之前'), t('list_versions', '看配色定稿的版本紀錄'), t('restore_object_version', '把窗戶打開')]; }); assert.deepEqual(said, [{ title: '配色定稿' }, '主城設定', { label: '大掃除之前' }, { title: '配色定稿' }, null]);
  });
  assert.deepEqual(page.errors.filter((e) => !/404|modules\/(?!settings|trash|history)/.test(e)), []);
});
