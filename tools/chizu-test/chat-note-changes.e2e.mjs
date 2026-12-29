import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({open}) => {
  const page = await open({size:'phone',path:'/chizu/#/chat',reduced:true});
  page.setDefaultTimeout(40000);
  await page.locator('html[data-ready]').waitFor({state:'attached'});
  await page.locator('.ch-in textarea').waitFor();
  const ids = await page.evaluate(async () => {
    const {settings} = await import('/chizu/core/settings.mjs');
    settings.set('perm.tool',{edit_note:'ask',merge_notes:'ask',append_note:'ask'});
    const {makeNote} = await import('/chizu/modules/notes/data.mjs');
    const {newBlock} = await import('/chizu/fmt/blocks.mjs');
    return ['展覽記錄','週末練習'].map((title,i) => makeNote({title,
      blocks:[newBlock('paragraph',{content:i?'備份段落':'原稿段落試驗'})]}).id);
  });
  const flush = () => page.evaluate(async () => (await import('/chizu/core/store.mjs')).flush());
  let peer;
  const change = async (id, patch) => {
    await flush();
    if (!peer) {
      peer = await page.context().newPage();
      await peer.goto(page.url().split('#')[0] + '#/notes', {waitUntil:'domcontentloaded'});
      await peer.locator('html[data-ready]').waitFor({state:'attached'});
      await page.bringToFront();
    }
    await peer.waitForFunction(async id => !!(await import('/chizu/core/store.mjs')).store.peek(id), id);
    await peer.evaluate(async ([id, patch]) => {
      const {store, flush} = await import('/chizu/core/store.mjs');
      store.update(id, patch);
      await flush();
    }, [id, patch]);
    await page.waitForFunction(async ([id, patch]) => {
      const note = (await import('/chizu/core/store.mjs')).store.peek(id);
      return Object.keys(patch).every(key => note?.[key] === patch[key]);
    }, [id, patch]);
  };

  const start = (tool,args) => page.evaluate(async ([tool,args]) => {
    const {session} = await import('/chizu/modules/chat/session.mjs');
    void session().act('處理指定的筆記',[{tool,args}]);
  }, [tool,args]);
  const review=page.locator('.ch-step.is-ask');
  const idle=()=>page.waitForFunction(async()=>!(await import('/chizu/modules/chat/session.mjs')).session().busy.peek());
  const inspect=()=>page.evaluate(async ids=>{
    const {store}=await import('/chizu/core/store.mjs');
    const {textOf}=await import('/chizu/modules/notes/data.mjs');
    const {session}=await import('/chizu/modules/chat/session.mjs');
    const list=ids.map(id=>store.peek(id));
    return {content:list.map(textOf),deleted:list.map(o=>!!o.deletedAt),saved:JSON.stringify(store.peek(session().id)?.messages)};
  },ids);
  await start('edit_note',{id:ids[0],markdown:'草稿改寫內容'});
  await review.getByText(/原稿段落試驗/).first().waitFor();
  await change(ids[0],{locked:true});
  await review.waitFor({state:'hidden'});
  await idle();
  assert.match(await page.locator('.ch-b').innerText(),/筆記或權限已變動/);
  assert.doesNotMatch(await page.locator('.ch-b').innerText(),/原稿段落試驗/);
  const first = await inspect();
  assert.equal(first.content[0],'原稿段落試驗');
  assert.doesNotMatch(first.saved,/原稿段落試驗/);
  console.log('✓ 第二分頁上鎖，核對畫面自動關閉，保留原稿且不儲存預覽');
  await change(ids[0],{locked:false});
  await start('merge_notes',{ids});
  await review.waitFor();
  await change(ids[1],{title:'已更新的第二篇'});
  await review.waitFor({state:'hidden'});
  await idle();
  assert.deepEqual((await inspect()).deleted,[false,false]);
  assert.deepEqual(await overflow(page),[]);
  console.log('✓ 合併時任一篇變動就保留整組，清除已過期的操作');
  await start('append_note',{id:ids[1],markdown:'核對後接著寫'});
  await review.getByRole('button',{name:'套用',exact:true}).click();
  await idle();
  assert.match((await inspect()).content[1],/核對後接著寫/);
  console.log('✓ 重新核對仍可正常追加');
  await flush();
  await change(ids[0],{pinned:true});
  await page.evaluate(()=>location.hash='#/notes');
  const row=id=>page.locator('[data-nid="'+id+'"]').first();
  await row(ids[1]).waitFor();
  await page.locator('.nt button[aria-label="更多"]').first().click();
  await page.locator('.cz-menu').getByText('選取多篇',{exact:true}).click();
  // 先點後面的一篇，再點清單頂端的釘選筆記。
  await row(ids[1]).click();
  await row(ids[0]).click();
  const merge = page.locator('.nt-bulk').getByRole('button',{name:'合成一篇'});
  const name = page.locator('.cz-ask input');
  await merge.click();
  await name.waitFor();
  assert.equal(await name.inputValue(),'展覽記錄');
  await change(ids[1],{title:'另一頁的補充'});
  await name.press('Enter');
  await page.getByText('筆記已變動，請重新確認',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(async ids=>{
    const {store} = await import('/chizu/core/store.mjs');
    return ids.map(id=>!!store.peek(id).deletedAt);
  },ids),[false,false]);
  await merge.click();
  await name.fill('展覽合訂本');
  await name.press('Enter');
  const undo=page.locator('.cz-toasts').getByRole('button',{name:'復原',exact:true}).last();
  await undo.waitFor();
  const content=await page.evaluate(async()=>{
    const {store} = await import('/chizu/core/store.mjs');
    const {textOf} = await import('/chizu/modules/notes/data.mjs');
    return textOf(store.all('note').find(o=>o.title==='展覽合訂本'));
  });
  assert.match(content,/原稿段落試驗[\s\S]*備份段落/);
  await undo.click();
  await row(ids[1]).waitFor();
  await row(ids[0]).waitFor();
  console.log('✓ 清單依釘選和顯示順序合併，變動時作廢，重新確認後可以復原');
  await page.context().close();
});
