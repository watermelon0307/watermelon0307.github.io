// 首頁的小工具與版面：畫面上改得到的，用說的也改得到；兩邊是同一份，都退得回來。手機也管得到版面。
import test from 'node:test'; import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const start = async (size = 'phone') => {
    const p = await open({ size, path: '/chizu/#/today' }); await p.waitForSelector('html[data-ready] .td-w');
    await p.evaluate(async () => { const [H, { store }, { settings }, { runTool }, { plan }, U] = await Promise.all(['modules/today/home.mjs', 'core/store.mjs', 'core/settings.mjs', 'core/registry.mjs', 'ai/rules.mjs', 'core/ui.mjs'].map((f) => import('/chizu/' + f))); Object.assign(window, { H, store, settings, runTool, plan, U }); window.has = (id) => H.currentLayout().items.some((i) => i.id === id); window.sizeOf = (id) => H.currentLayout().items.find((i) => i.id === id)?.size; window.order = () => H.currentLayout().items.map((i) => i.id); });
    return p;
  };
  const say = async (p, text) => { const box = p.getByLabel('告訴芝芝你想記下什麼').first(); await box.fill(text); await box.press('Enter'); };
  // 要你點頭的那張卡：先看上面寫會變什麼，再按下去
  const agree = async (p, words) => { const card = p.locator('.ch-step.is-ask').last(); await card.waitFor(); assert.match(await card.innerText(), words); await card.locator('footer button').last().click(); await card.waitFor({ state: 'detached' }); };

  await test('說「在首頁加一個習慣小工具」：已經有就照實說；沒有的真的放上去，能復原', async () => {
    const p = await start(), r = await p.evaluate(() => runTool('add_home_widget', { widgets: ['習慣'] })); assert.match(r.message, /習慣.*本來就在首頁上/); assert.ok(!r.undoId);
    await say(p, '在首頁加一個月曆小工具'); await p.waitForFunction(() => has('today.month')); await p.getByText('「月曆」放到首頁了').waitFor(); await p.waitForSelector('.td-w[data-id="today.month"]');
    await p.getByRole('button', { name: '復原' }).last().click(); await p.waitForFunction(() => !has('today.month')); assert.equal(await p.locator('.td-w[data-id="today.month"]').count(), 0); assert.deepEqual(p.errors, []);
  });
  await test('拿掉、放大、換位置、換版面：先給看會變什麼，按了才動，之後能復原', async () => {
    const p = await start('desktop');
    await say(p, '把習慣從首頁拿掉'); await p.locator('.ch-step.is-ask').waitFor(); assert.ok(await p.evaluate(() => has('today.habits')), '還沒按就動了'); await agree(p, /習慣[\s\S]*拿掉/); await p.waitForFunction(() => !has('today.habits'));
    await p.locator('.ch-step').last().getByRole('button', { name: '復原' }).click(); await p.waitForFunction(() => has('today.habits')); assert.equal(await p.evaluate(() => order().indexOf('today.habits')), 4, '放回原來的位置');
    await say(p, '首頁的日曆放大一點'); await agree(p, /今天的日程[\s\S]*中[\s\S]*大/); await p.waitForFunction(() => sizeOf('today.schedule') === 'l');
    await say(p, '把收件箱移到首頁最上面'); await agree(p, /第 6 個[\s\S]*第 1 個/); await p.waitForFunction(() => order()[0] === 'today.inbox');
    await say(p, '把首頁換成工作模式'); await agree(p, /平日[\s\S]*工作/); await p.waitForFunction(() => H.currentLayout().id === 'work');
    await say(p, '把天氣從首頁拿掉'); await p.getByText('首頁上沒有「天氣」').last().waitFor(); assert.equal(await p.locator('.ch-step.is-ask').count(), 0, '沒有東西要改就不用問'); assert.deepEqual(p.errors, []);
  });
  await test('沒有的小工具照實說，不會假裝做了', async () => {
    const p = await start(), r = await p.evaluate(async () => { const before = JSON.stringify(H.layouts()), a = await runTool('change_home', { do: 'remove', widgets: ['天氣'] }, { source: 'ai' }), b = await runTool('add_home_widget', { widgets: ['天氣'] }, { source: 'ai' }), c = await runTool('home_widgets', { find: '天氣' }, { source: 'ai' }); return { a, b, c, same: JSON.stringify(H.layouts()) === before }; });
    assert.match(r.a.message, /首頁上沒有「天氣」。現在有/); assert.ok(!r.a.undoId); assert.ok(r.same); assert.ok(r.b.message && r.c.message);
  });
  await test('每一種改法都退得回來，而且只退那一步', async () => {
    const p = await start(), r = await p.evaluate(async () => {
      const was = JSON.stringify(H.layouts()), out = {}, back = (r) => store.undoStep(r.undoId), go = (n, a) => runTool(n, a);
      const two = await go('add_home_widget', { widgets: ['月曆', '倒數'], to: '最上面' }); out.first = order()[0]; const big = await go('change_home', { do: 'resize', widgets: ['今天的待辦'], size: 'l' });
      back(two); out.kept = sizeOf('today.tasks'); out.gone = !has('today.month'); back(big); out.same1 = JSON.stringify(H.layouts()) === was;
      const mk = await go('add_home_layout', { name: '週末', widgets: ['習慣', '月曆'] }); out.now = H.currentLayout().name; out.items = order(); const rn = await go('rename_home_layout', { layout: '週末', name: '假日' }); out.renamed = H.currentLayout().name;
      let dup = ''; try { await go('add_home_layout', { name: '平日' }); } catch (e) { dup = e.message; } out.dup = dup;
      const del = await go('delete_home_layout', { layout: '假日' }); out.left = H.layouts().map((l) => l.name); back(del); out.again = H.currentLayout().name; back(rn); back(mk); out.same2 = JSON.stringify(H.layouts()) === was; out.end = H.currentLayout().name;
      const rs = await go('change_home', { do: 'remove', widgets: ['專注'] }); await go('change_home', { do: 'reset' }); out.reset = has('today.focus'); return out;
    });
    assert.equal(r.first, 'today.month'); assert.equal(r.kept, 'l', '退掉加小工具的時候，後來改的大小要留著'); assert.ok(r.gone && r.same1); assert.equal(r.now, '週末'); assert.deepEqual(r.items, ['today.habits', 'today.month']); assert.equal(r.renamed, '假日'); assert.match(r.dup, /已經有「平日」/); assert.ok(!r.left.includes('假日')); assert.equal(r.again, '假日'); assert.ok(r.same2); assert.equal(r.end, '平日'); assert.ok(r.reset);
  });
  await test('手機的首頁設定：新增、改名、刪除版面，打開「依時間自動切換」', async () => {
    const p = await start('phone'), menu = async () => { await p.click('button[aria-label="首頁設定"]'); await p.click('.cz-menu button:has-text("版面：")'); }, pick = (t) => p.click(`.cz-menu button:has-text("${t}")`), type = async (v) => { await p.waitForSelector('.cz-sheet input'); await p.fill('.cz-sheet input', v); await p.keyboard.press('Enter'); };
    await menu(); await pick('另存成新版面'); await type('週末'); await p.waitForFunction(() => H.currentLayout().name === '週末'); await p.waitForSelector('.td-ed'); await p.click('.td-ed button:has-text("完成")');
    await menu(); await pick('改名'); await type('假日'); await p.waitForFunction(() => H.currentLayout().name === '假日');
    await menu(); await pick('刪除這個版面'); await p.click('.cz-sheet button.is-danger, .cz-sheet button:has-text("刪除")'); await p.waitForFunction(() => !H.layouts().some((l) => l.name === '假日'));
    await menu(); await pick('依時間自動切換'); await p.waitForFunction(() => H.isAuto()); await menu(); assert.equal(await p.locator('.cz-menu button.is-on:has-text("依時間自動切換")').count(), 1); assert.deepEqual(p.errors, []);
  });
});
