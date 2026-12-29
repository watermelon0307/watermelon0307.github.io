// 使用真實輸入列。對話可使用測試模型，但查自己的待辦、習慣與日程應由本機回答。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({open}) => {
  const p = await open({size:'phone', path:'/chizu/#/chat', reduced:true, fixedTime:'2026-12-31T10:00:00+08:00'});
  p.setDefaultTimeout(40000);
  const requests = [];
  await p.route('**/agenda-model/chat/completions', async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({json:{choices:[{message:{role:'assistant',content:'這是測試模型的回答'},finish_reason:'stop'}]}});
  });
  const field = p.locator('.ch-in textarea');
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await field.waitFor();
  await p.evaluate(async () => {
    const {store} = await import('./core/store.mjs');
    const {settings} = await import('./core/settings.mjs');
    const {today,addDays} = await import('./core/time.mjs');
    const date = today(), next = addDays(date,1);
    settings.set('ai.providers',[{id:'qa',name:'測試連線',base:location.origin+'/agenda-model',type:'openai',model:'fixture',tools:false}]);
    settings.set('ai.default','qa');
    store.create('task',{title:'領取訂製相簿',due:next});
    store.create('task',{title:'領取明信片',due:date});
    store.create('habit',{title:'晨間練琴',logs:{[date]:1}});
    store.create('habit',{title:'傍晚速寫',target:3,unit:'張',logs:{[date]:1}});
    store.create('event',{title:'閱讀習慣講座',startAt:next+'T10:00:00+08:00',endAt:next+'T11:00:00+08:00'});
  });
  const ask = async text => {
    const answers = p.locator('.ch-a');
    const n = await answers.count();
    await field.fill(text);
    await p.locator('.ch-in [aria-label="送出"]').click();
    const row = answers.nth(n);
    await row.waitFor();
    await p.locator('.ch-in [aria-label="送出"]').waitFor();
    const msg = await row.innerText();
    assert.equal(await row.evaluate(el => el.classList.contains('is-done')),true,msg);
    return msg;
  };
  const pending = await ask('今天還有哪些習慣沒做？');
  assert.match(pending,/傍晚速寫/);
  assert.match(pending,/1\/3/);
  assert.doesNotMatch(pending,/晨間練琴|領取|講座|最近 30 天/);
  const done = await ask('今天已完成的习惯有哪些？');
  assert.match(done,/晨間練琴/);
  assert.doesNotMatch(done,/傍晚速寫/);
  const tasks = await ask('明天的待辦有哪些？');
  assert.match(tasks,/領取訂製相簿/);
  assert.doesNotMatch(tasks,/領取明信片|講座/);
  const event = await ask('明天閱讀習慣講座有什麼安排？');
  assert.match(event,/閱讀習慣講座/);
  assert.doesNotMatch(event,/晨間練琴|傍晚速寫|領取/);
  assert.equal(requests.length,0);
  assert.match(await ask('為什麼雲會飄？'),/測試模型的回答/);
  assert.equal(requests.length,1);
  assert.doesNotMatch(JSON.stringify(requests[0].messages),/晨間練琴|傍晚速寫|領取訂製相簿|領取明信片|閱讀習慣講座/);
  const counts = await p.evaluate(async () => {
    const {store} = await import('./core/store.mjs');
    return ['habit','task','event','expense'].map(k => store.count(k));
  });
  assert.deepEqual(counts,[2,2,1,0]);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 未打卡、已完成、跨年待辦與同名講座各自查詢，沒有寫入或帶進下輪模型訊息');
});
