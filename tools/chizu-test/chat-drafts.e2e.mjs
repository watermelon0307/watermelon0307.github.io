import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({open}) => {
  const p = await open({ size: 'small', reduced: true, path: '/chizu/#/chat' });
  p.setDefaultTimeout(30000);
  const ready = () => p.locator('html[data-ready]').waitFor({state:'attached'});
  const box = p.locator('.ch-in textarea');
  const btn = name => p.getByRole('button', { name, exact:true }).first();
  const draft = async value => {
    await box.waitFor();
    await p.waitForFunction(t => document.querySelector('.ch-in textarea')?.value === t, value);
  };
  const select = async name => {
    await btn('之前的對話').click();
    await p.locator('.ch-record').filter({hasText:name}).locator('button').first().click();
    await p.locator('.ch-history').waitFor({state:'detached'});
  };
  await ready();
  const a = '會議還要帶什麼', b = '先不傳的第二個想法';
  await box.fill('會議');
  await box.fill(a);
  await p.reload();
  await ready();
  await draft(a);
  const previousFeed = await p.locator('.ch-feed .ch-b').elementHandle();
  await btn('開新對話').click();
  await draft('');
  // WebKit 可能在對話切換後才送出捲動事件。以舊節點重播，不依賴機器或動畫時間。
  assert.equal(await previousFeed.evaluate(feed => {
    if (feed.isConnected) return false;
    feed.dispatchEvent(new Event('scroll'));
    return true;
  }), true);
  await previousFeed.dispose();
  await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  assert.deepEqual(p.errors,[]);
  await box.fill(b);
  await select(a);
  await draft(a);
  await p.reload();
  await ready();
  await draft(a);
  await select(b);
  await draft(b);
  await btn('更多').click();
  await p.getByText('臨時對話',{exact:true}).first().click();
  await p.locator('.ch-temp').waitFor();
  await draft('');
  await box.fill('不應寫入的臨時輸入');
  await btn('結束').click();
  await draft(b);
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('不應寫入的臨時輸入')), false);
  const backup = await p.evaluate(async () => {
    const {prefs} = await import('./modules/sync/backup.mjs');
    const {store} = await import('./core/store.mjs');
    return [store.count('chat'),Object.hasOwn(prefs(),'ai.draft'),Object.hasOwn(prefs(true),'ai.draft')];
  });
  assert.deepEqual(backup,[0,false,false]);
  console.log('✓ 未送出的文字可在兩份新對話間切換，重新整理能接續，臨時輸入與備份隔離');

  const first = '六月的討論', second = '社團紀錄';
  await p.evaluate(async names => {
    const {store} = await import('./core/store.mjs');
    for(const title of names)store.create('chat',{title,messages:[]});
  },[first,second]);
  await select(first);
  await draft('');
  await box.fill('第一段待確認');
  await btn('附上東西').click();
  const [chooser] = await Promise.all([
    p.waitForEvent('filechooser'),
    p.getByRole('menuitem', {name: '檔案'}).click()
  ]);
  await chooser.setFiles({name: '討論草案.txt', mimeType: 'text/plain', buffer: Buffer.from('僅給第一段')});
  await p.locator('.ch-att').filter({hasText:'討論草案.txt'}).waitFor();
  await select(second);
  await draft('');
  assert.equal(await p.locator('.ch-att').count(),0);
  await box.fill('第二段待確認');
  assert.equal(await p.evaluate(async () => {
    const {settings} = await import('./core/settings.mjs');
    return settings.peek('ai.draft').items.find(i => i.id === settings.peek('ai.chat'))?.text;
  }), '第二段待確認');
  await select(first);
  await draft('第一段待確認');
  assert.match(await p.locator('.ch-att').innerText(), /討論草案/);
  await select(second);
  await draft('第二段待確認');
  await p.reload();
  await ready();
  await draft('第二段待確認');
  await select(first);
  await draft('第一段待確認');
  assert.equal(await p.locator('.ch-att').count(),0);
  await btn('送出').click();
  await p.locator('.ch-u').filter({hasText:'第一段待確認'}).waitFor();
  await draft('');
  await select(second);
  await draft('第二段待確認');
  await select(first);
  await draft('');
  const purged = await p.evaluate(async title => {
    const {store} = await import('./core/store.mjs');
    const {settings} = await import('./core/settings.mjs');
    const {draftList} = await import('./modules/chat/drafts.mjs');
    const id = store.all('chat').find(c=>c.title === title).id;
    const active = () => draftList().some(d=>d.id === id);
    store.remove(id);
    const hidden = !active();
    store.restore(id);
    const restored = active();
    store.remove(id);
    await store.destroy(id);
    return [hidden, restored, settings.peek('ai.draft')?.items.some(d=>d.id === id) || false];
  },second);
  assert.deepEqual(purged,[true,true,false]);
  const late = await p.evaluate(async () => {
    const {store}=await import('./core/store.mjs');
    const {session}=await import('./modules/chat/session.mjs');
    const s=session(), id=s.id;
    // 先讓本機清單判讀走完，確定對話已進入「正在等工具」才模擬晚到。
    let release, started;
    const preparing = new Promise(resolve=>{started=resolve;});
    s.prepare=()=>new Promise(resolve=>{release=resolve;started();});
    const answer=s.send('這一段正在回覆');
    await Promise.race([preparing,answer.then(()=>{throw Error('未等到工具載入');})]);
    const before=store.all('chat').length;
    store.remove(id);
    await store.destroy(id);
    release(true);
    await answer;
    return [!!id, session()!==s, s.ctl.signal.aborted, store.has(id), before-store.all('chat').length];
  });
  assert.deepEqual(late,[true,true,true,false,1]);
  await draft('');
  assert.equal(await p.locator('.ch-u').count(),0);
  console.log('✓ 永久刪除後不因較晚完成的回覆重新建立對話');
  // 若還沒進入 prepare 就被刪掉，不得等候載入或重新寫回。
  const early = await p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    const {session}=await import('./modules/chat/session.mjs');
    const {settings}=await import('./core/settings.mjs');
    settings.set('ai.fast',true);
    const s=session();
    let calls=0;
    s.prepare=async()=>{calls++;return true;};
    const answer=s.send('今天有哪些待辦？'), id=s.id;
    store.remove(id);
    await store.destroy(id);
    await answer;
    return [!!id,session()!==s,s.ctl.signal.aborted,store.has(id),calls];
  });
  assert.deepEqual(early,[true,true,true,false,0]);
  await draft('');
  console.log('✓ 刪除與工具載入交錯時，尚未開始的操作不繼續執行');
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 各段歷史對話只帶回自己的草稿，附件留在本頁，送出一份不清掉另一份');
});
