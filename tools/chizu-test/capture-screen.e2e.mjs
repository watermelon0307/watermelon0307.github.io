import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

async function verify(page, see = async () => {}) {
  page.setDefaultTimeout(45000);
  await page.locator('html[data-ready]').waitFor({state:'attached'});
  const original = '待辦 取包裹\n明天下午 3 點參加讀書會\n午餐 120 元\n咖啡 65 元\n合計 185 元';
  const draft = page.locator('.ch-in textarea');
  await draft.fill(original);
  await page.locator('.ch-start').getByRole('button',{name:'整理清單'}).click();
  const cap = page.locator('.sh-cap'), field = cap.locator('textarea'), rows = cap.locator('.sh-cap-next button');
  const action = cap.getByRole('button',{name:'核對收支'});
  const geometry = () => cap.evaluate(root => {
    const rect = selector => root.querySelector(selector).getBoundingClientRect();
    const footer = rect('footer'), head = rect('header'), body = rect('.sh-cap-body');
    const last = rect('.sh-cap-next button:last-child');
    const hit = document.elementFromPoint(last.x + last.width/2,last.y + last.height/2);
    return {head:head.y, footer:footer.bottom, available:innerHeight - parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb') || 0),
      gap:footer.y-body.bottom, last:footer.y-last.bottom, clickable:!!hit?.closest('.sh-cap-next button'), scrollHeight:body.height};
  });
  await action.waitFor();
  await rows.nth(1).waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const check = async (name,all) => {
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await see(name);
    const rect = await geometry();
    assert.ok(rect.head >= -1 && rect.gap >= -1 && rect.footer <= rect.available + 1 && rect.scrollHeight >= 52,JSON.stringify(rect));
    if (all) assert.ok(rect.last >= -1 && rect.clickable,JSON.stringify(rect));
    assert.deepEqual(await overflow(page),[]);
  };
  await check('mixed', true);
  // 模擬瀏覽器收到 visualViewport 高度變更後留給輸入法的空間，不打開系統鍵盤。
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--kb','288px');
    document.documentElement.toggleAttribute('data-kb',true);
  });
  await check('keyboard', false);
  await rows.last().scrollIntoViewIfNeeded();
  await check('last', true);
  await rows.last().click();
  assert.equal(await field.evaluate(el => el.value.slice(el.selectionStart,el.selectionEnd)),'明天下午 3 點參加讀書會');
  assert.equal(await field.inputValue(),original);
  await page.evaluate(() => {
    document.documentElement.style.removeProperty('--kb');
    document.documentElement.removeAttribute('data-kb');
  });
  const repeated = ['待辦 取包裹','午餐 100 元','待辦 交報告','待辦 取包裹','待辦 借書'];
  const more = repeated.join('\n');
  await field.fill(more);
  const details = cap.locator('.sh-cap-next');
  await details.locator('summary').filter({hasText:'4 項'}).waitFor();
  await details.locator('summary').click();
  await rows.nth(2).click();
  assert.equal(await field.evaluate(el=>el.selectionStart),more.lastIndexOf('待辦 取包裹'));
  await cap.getByRole('button',{name:'關閉'}).click();
  await cap.waitFor({state:'detached'});
  assert.equal(await draft.inputValue(),more);
  assert.equal(await page.evaluate(async () => {
    const {store} = await import('./core/store.mjs');
    return store.count('expense') + store.count('task') + store.count('event');
  }),0);
  assert.deepEqual(page.errors,[]);
}

await withBrowser(async ({open}) => {
  const page = await open({ size:'small', reduced:true, path:'/chizu/#/chat' });
  await verify(page);
  console.log('✓ 小螢幕、鍵盤空間、末行可點、重複行選取、關閉後原文保留，沒有新增紀錄');
});
