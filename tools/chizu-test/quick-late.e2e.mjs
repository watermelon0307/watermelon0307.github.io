// 在入口真正註冊之前先輸入，不因背景下載順序把草稿交給別的工具。
import assert from 'node:assert/strict';
import {withBrowser, SIZES, overflow} from './browser.mjs';

await withBrowser(async ({browser, url}) => {
  const ctx = await browser.newContext({...SIZES.desktop, locale:'zh-TW', timezoneId:'Asia/Taipei', serviceWorkers:'block'});
  const p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(35000);
  p.on('pageerror', e => errors.push(e.message));
  let allowTask, allowInbox;
  const tasks = new Promise(r => { allowTask = r; }), inbox = new Promise(r => { allowInbox = r; });
  try {
    await p.route('**/modules/tasks/module.mjs', async r => { await tasks; await r.continue(); });
    await p.route('**/modules/inbox/module.mjs', async r => { await inbox; await r.continue(); });
    // 白天說明天可以直接建立。不能讓測試主機的凌晨時刻碰巧改變這個案例。
    await p.clock.setFixedTime(new Date('2026-12-29T12:00:00+08:00'));
    await p.goto(url + '/chizu/#/today', {waitUntil:'domcontentloaded'});
    await p.locator('.cz-page').first().waitFor();
    const cap = p.locator('.sh-cap'), box = cap.locator('textarea');
    const hint = cap.getByText('工具載入中，可先輸入或選擇工具。', {exact:true});
    const current = () => p.evaluate(async () => {
      const {store} = await import('/chizu/core/store.mjs');
      return ['task','inbox','event'].map(k => store.all(k).length);
    });
    await p.keyboard.press('Alt+t');
    await box.waitFor();
    await box.fill('明天下午三點繳房租');
    await hint.waitFor();
    assert.ok(await cap.locator('footer button').last().isDisabled());
    await box.press('Enter');
    assert.equal(await box.inputValue(),'明天下午三點繳房租');
    assert.deepEqual(await current(),[0,0,0]);

    // 待辦先就緒，收件箱仍未載好，仍可只建立一筆指定待辦。
    allowTask();
    await cap.locator('.sh-to .is-on', {hasText:'待辦'}).waitFor();
    await hint.waitFor({state:'hidden'});
    await box.press('Enter');
    await cap.waitFor({state:'detached'});
    assert.deepEqual(await current(),[1,0,0]);
    assert.equal(await p.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('task')[0].title),'繳房租');

    await p.keyboard.press('Alt+n');
    // 即使已有待辦與日程，只要仍在等待其他工具，也不能先送出其中一行。
    const lines='買牛奶\n後天早上九點看牙醫';
    await box.fill(lines);
    await hint.waitFor();
    await box.press('Control+Enter');
    assert.deepEqual(await current(),[1,0,0]);
    assert.equal(await box.inputValue(),lines);
    await box.fill('忽然想到可以把陽台改成小花園');
    await hint.waitFor();
    await box.press('Enter');
    assert.deepEqual(await current(),[1,0,0]);
    const [choose] = await Promise.all([p.waitForEvent('filechooser'), cap.getByRole('button',{name:'檔案',exact:true}).click()]);
    await choose.setFiles({name:'草稿.txt',mimeType:'text/plain',buffer:Buffer.from('測試')});
    await cap.getByText('草稿.txt',{exact:true}).waitFor();
    await hint.waitFor();
    assert.ok(await cap.locator('footer button').last().isDisabled());
    assert.deepEqual(await overflow(p),[]);
    allowInbox();
    await cap.locator('.sh-to .is-on',{hasText:'收件箱'}).waitFor();
    assert.equal(await box.inputValue(),'忽然想到可以把陽台改成小花園');
    assert.deepEqual(await current(),[1,0,0]);
    await cap.getByRole('button',{name:'放進收件箱'}).click();
    await cap.waitFor({state:'detached'});
    assert.deepEqual(await current(),[1,1,0]);
    const n = await p.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('inbox')[0]);
    assert.equal(n.files?.length || n.fileIds?.length,1);
    // 凌晨說「明天」必須先選天亮後或隔天，等確認後才能新增一次。
    await p.clock.setFixedTime(new Date('2026-12-30T01:00:00+08:00'));
    await p.keyboard.press('Alt+t');
    await box.fill('明天下午三點領包裹');
    await cap.getByText(/現在還沒天亮/).waitFor();
    await box.press('Enter');
    assert.deepEqual(await current(),[1,1,0]);
    assert.ok(await cap.locator('footer button').last().isDisabled());
    await cap.locator('.sh-plan-q').getByRole('button',{name:/12\/31/}).click();
    await box.press('Enter');
    await cap.waitFor({state:'detached'});
    assert.deepEqual(await current(),[2,1,0]);
    assert.deepEqual(await p.evaluate(async () => {
      const t=(await import('/chizu/core/store.mjs')).store.all('task').find(x=>x.title==='領包裹');
      return [t?.due,t?.dueTime];
    }),['2026-12-31','15:00']);
    assert.deepEqual(errors,[]);
    console.log('✓ 快速建立等到指定工具可用，提早輸入的待辦、文字和附件都留在原處');
  } finally {
    allowTask();
    allowInbox();
    await ctx.close();
  }
});
