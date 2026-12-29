// 在慢網路先輸入，不能因為日程比錢包先載好就改記成日程。
import assert from 'node:assert/strict';
import {withBrowser,SIZES} from './browser.mjs';

await withBrowser(async ({browser,url}) => {
  const size = {...SIZES.phone};
  if (process.env.CHIZU_BROWSER === 'firefox') delete size.isMobile;
  const ctx = await browser.newContext({...size,serviceWorkers:'block',locale:'zh-TW',reducedMotion:'reduce'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  let release;
  const gate = new Promise(done => { release = done; });
  try {
    await p.route('**/modules/ledger/module.mjs', async r => { await gate; await r.continue(); });
    await Promise.all([p.waitForRequest('**/modules/ledger/module.mjs'),p.goto(url+'/chizu/#/chat',{waitUntil:'domcontentloaded'})]);
    const box = p.locator('.ch-in textarea');
    await box.waitFor();
    assert.equal(await p.locator('html[data-ready]').count(),0);
    const action = name => p.locator('.ch-start').getByRole('button',{name,exact:true});
    await action('寫筆記').click();
    const note = p.locator('.sh-cap');
    await note.locator('textarea').waitFor();
    await note.getByRole('button',{name:'關閉'}).click();
    await note.waitFor({state:'detached'});
    assert.ok(await action('記一筆').isDisabled());
    await action('今天的安排').click();
    await p.locator('.ch-a.is-done, .ch-grant button').first().waitFor();
    if (await p.locator('.ch-grant button').count()) await p.locator('.ch-grant').getByRole('button',{name:'不要'}).click();
    await p.locator('.ch-a.is-done').waitFor();
    assert.equal(await p.locator('html[data-ready]').count(),0);
    await p.locator('.ch-h [aria-label="開新對話"]').click();
    await action('整理清單').waitFor();
    const send = async t => {
      await box.fill(t);
      await p.locator('.ch-in [aria-label="送出"]').click();
      await p.locator('.ch-f [role=status]').filter({hasText:'載入工具'}).waitFor();
    };
    await send('明天下午三點看牙醫');
    await p.locator('.ch-in [aria-label="停止"]').click();
    await p.locator('.ch-in [aria-label="送出"]').waitFor();
    await send('早餐 90 元\n咖啡 60 元\n合計 150 元');
    release();
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    await p.locator('.ch-in [aria-label="送出"]').waitFor();
    const result = await p.evaluate(async () => {
      const s=(await import('./modules/chat/session.mjs')).session();
      const {store}=await import('./core/store.mjs');
      return [s.messages.peek().filter(m=>m.role==='ai').map(m=>m.state),
        ['task','event','inbox','expense'].map(k=>store.count(k))];
    });
    assert.deepEqual(result,[['stopped','done'],[0,0,0,0]]);
    assert.match(await p.locator('.ch-b').innerText(),/合計和明細|核對/);
    assert.deepEqual(errors,[]);
    console.log('✓ 對話先於錢包顯示，停止後不執行下一步，帶合計的收支交給錢包核對');
  } finally { release(); await ctx.close(); }
});
