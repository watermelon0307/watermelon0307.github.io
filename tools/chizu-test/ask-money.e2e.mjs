// 首頁輸入與聽寫走同一條路。顯示收支後等使用者確認，不能當成一般待辦直接新增。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const p = await open({ path: '/chizu/#/today', size: 'phone', reduced: true, fixedTime: '2026-12-27T12:00:00+08:00' });
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({ state: 'attached' });
  const form = p.locator('.sh-ask:visible').first(), input = form.locator('input'), batch = p.locator('.le-bat');
  const day = '今天午餐120元，搭車45元，買了一杯65元的奶茶。';
  const draft = '原本的快速建立草稿';
  const setting = (k,v) => p.evaluate(async ([k,v]) => (await import('/chizu/core/settings.mjs')).settings.set(k,v), [k,v]);
  const snapshot = () => p.evaluate(async () => {
    const { store } = await import('/chizu/core/store.mjs');
    const { settings } = await import('/chizu/core/settings.mjs');
    return [store.all('expense').map(e=>e.amount).sort((a,b)=>a-b),store.count('task'),store.count('event'),store.count('inbox'),settings.peek('cap.draft')];
  });
  const idle = () => form.locator('input:not([readonly])').waitFor();
  const ready = () => p.waitForFunction(() => document.querySelector('.le-bat') || !document.querySelector('.sh-ask input')?.value);
  const empty = [[],0,0,0,draft];
  await setting('cap.draft', draft);
  await input.fill(day);
  await input.press('Enter');
  await ready();
  assert.deepEqual(await snapshot(), empty);
  assert.equal(await batch.locator('li').count(),3);
  assert.match(await batch.locator('footer').innerText(), /230/);
  assert.deepEqual(await overflow(p),[]);
  await p.keyboard.press('Escape');
  await batch.waitFor({ state: 'detached' });
  await idle();
  assert.equal(await input.inputValue(),day);
  assert.deepEqual(await snapshot(),empty);
  await form.getByRole('button',{ name:'送出' }).click();
  await batch.waitFor();
  await batch.locator('button[type=submit]').click();
  await batch.waitFor({ state: 'detached' });
  await idle();
  const posted = [[45,65,120],0,0,0,draft];
  assert.deepEqual(await snapshot(),posted);
  assert.equal(await input.inputValue(),'');

  await setting('ledger.veil', true);
  const tea = '今天下午茶 88 元';
  await input.fill(tea);
  await input.press('Enter');
  await p.getByText('金額已隱藏，請先在錢包顯示金額',{ exact:true }).first().waitFor();
  await idle();
  assert.equal(await input.inputValue(),tea);
  assert.deepEqual(await snapshot(),posted);
  assert.equal(await batch.count(),0);
  await setting('ledger.veil', false);
  await input.press('Enter');
  await batch.waitFor();
  assert.equal(await batch.locator('li').count(),1);
  await p.evaluate(()=>history.back());
  await batch.waitFor({ state:'detached' });
  await idle();
  assert.equal(await input.inputValue(),tea);
  assert.deepEqual(await snapshot(),posted);

  // 一般待辦照舊使用原本的快速輸入，不需要開錢包。
  await input.fill('買牛奶');
  await input.press('Enter');
  await ready();
  assert.deepEqual(await snapshot(),[[45,65,120],1,0,0,draft]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 告訴芝芝先核對再入帳，返回可修改，隱藏金額及快速建立草稿維持原樣');
});
