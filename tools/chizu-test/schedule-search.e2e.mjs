// 搜尋列把同一句安排送到本機核對。按 Enter 時還在搜尋，也不能直接新增或送到聊天。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({open}) => {
  const p = await open({path:'/chizu/#/today',size:'small',reduced:true,fixedTime:'2026-12-31T00:45:00+08:00'});
  p.setDefaultTimeout(32000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const state = () => p.evaluate(async () => {
    const {store}=await import('./core/store.mjs');
    return [store.all('event').map(e=>[e.title,e.startAt.slice(0,16)]),
      store.all('task').map(t=>[t.title,t.due,t.dueTime]), store.count('chat'),store.count('expense')];
  });
  const show = () => p.evaluate(async()=>(await import('./shell/palette.mjs')).openPalette());
  const field = p.locator('.sh-find-in input');
  const options = p.locator('#sh-find-l [role=option]');
  const preview = p.locator('.sh-schedule'), rows=preview.locator('.sh-plan');
  const empty = [[],[],0,0];
  const back = async () => {
    await preview.getByRole('button',{name:'返回修改'}).click();
    await preview.waitFor({state:'detached'});
  };
  const confirm = async name => {
    await preview.getByRole('button',{name}).click();
    await field.waitFor({state:'detached'});
  };
  const undo = async () => {
    await p.locator('.cz-toasts').getByRole('button',{name:'復原'}).last().click();
    assert.deepEqual(await state(),empty);
  };
  try {
    await show();
    const group='明天早上九點開會，提醒我下午兩點看牙醫，晚上七點讀書';
    await field.fill(group);
    await field.press('Enter');
    await rows.nth(2).waitFor();
    assert.deepEqual(await state(),empty);
    assert.equal(await preview.getByRole('button',{name:'先選日期'}).isDisabled(),true);
    assert.deepEqual(await overflow(p),[]);
    await back();
    assert.equal(await field.inputValue(),group);
    await options.filter({hasText:'預覽 3 項安排'}).click();
    await rows.first().getByRole('button').filter({hasText:'12/31'}).click();
    assert.equal(await rows.count(),3);
    for(const row of await rows.all()) assert.match(await row.locator('small').innerText(),/今天/);
    await confirm('建立 3 項');
    assert.deepEqual(await state(),[[['開會','2026-12-31T09:00'],['讀書','2026-12-31T19:00']],[['看牙醫','2026-12-31','14:00']],0,0]);
    await undo();
    console.log('✓ 搜尋後立即 Enter，三項安排在本機一起確認，保留待辦與日程兩種類型並一起復原');
    await show();
    const single='待辦 2月30日早上九點整理資料';
    await field.fill(single);
    await options.filter({hasText:'新增待辦'}).filter({hasText:'先核對'}).click();
    await rows.first().getByRole('button',{name:'自訂日期'}).click();
    await preview.locator('input[type=date]').fill('2028-02-29');
    assert.deepEqual(await state(),empty);
    await confirm('確認加入');
    assert.deepEqual(await state(),[[],[['整理資料','2028-02-29','09:00']],0,0]);
    await undo();
    console.log('✓ 單件日期問題不用切換到聊天，填日期後才建立');
    await show();
    await field.fill(group);
    await field.press('Enter');
    await field.fill('9:00讀書，10:00開會，11:00整理資料');
    const next=options.filter({hasText:'預覽 3 項安排'}).filter({hasText:'整理資料'});
    await next.waitFor();
    assert.equal(await preview.count(),0);
    assert.deepEqual(await state(),empty);
    await next.click();
    await rows.nth(2).waitFor();
    assert.deepEqual(await rows.locator('b').allInnerTexts(),['讀書','開會','整理資料']);
    await back();
    assert.deepEqual(await state(),empty);
    assert.deepEqual(p.errors,[]);
    console.log('✓ 改字會作廢舊的送出要求，取消不會留下對話或資料');
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(-426),p.errors.slice(-3));
    throw e;
  }
});
