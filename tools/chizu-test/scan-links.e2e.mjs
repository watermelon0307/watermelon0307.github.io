import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

// 使用單色測試圖驗證各入口。只加入草稿，不向任何模型送出訊息。
await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/chat',reduced:true});
  p.setDefaultTimeout(30000);
  const button=(name,parent=p)=>parent.getByRole('button',{name,exact:true}).last();
  const field=(name,parent=p)=>parent.getByRole('textbox',{name,exact:true}).last();
  const scan=p.locator('.im-wrap');
  async function attach(trigger){
    const waiter=p.waitForEvent('filechooser');
    await trigger.click();
    await (await waiter).setFiles({name:'不公開的原圖.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await scan.locator('.im-thumb').waitFor();
  }
  const png=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=600;c.height=400;
    const g=c.getContext('2d');g.fillStyle='#e5f4e8';g.fillRect(0,0,c.width,c.height);
    return c.toDataURL().split(',')[1];
  });
  await field('訊息').fill('還沒寫完的草稿');
  await button('更多',p.locator('.ch-h')).click();
  await p.locator('.cz-menu button').filter({hasText:'影像工作室'}).last().click();
  await scan.waitFor();
  await attach(scan.locator('.im-choices button').first());
  await field('逐頁文字',scan).fill('只給筆記');
  await button('帶圖去對話',scan).click();
  await button('加入草稿',p.locator('.cz-ask')).click();
  await p.locator('.ch-th img').waitFor();
  assert.equal(await field('訊息').inputValue(),'還沒寫完的草稿');
  assert.equal(await p.locator('.ch-th').count(),1);
  await button('移除圖片').click();
  await button('附上東西').click();
  await p.locator('.cz-menu button').filter({hasText:'影像工作室'}).last().click();
  await scan.locator('.im-landing').waitFor();
  await attach(scan.locator('.im-choices button').first());
  await button('遮蔽',scan).click();
  await button('套用遮蔽').click();
  await scan.getByText(/已遮蔽/).waitFor();
  await button('加入對話草稿 · 1 張',scan).click();
  await p.locator('.ch-th img').waitFor();
  await p.locator('.ch-th img').evaluate(el=>el.decode());
  const after=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const {session}=await import('/chizu/modules/chat/session.mjs');
    const {compose}=await import('/chizu/modules/chat/drafts.mjs');
    const draft=compose(session()).data.peek();
    return [store.all('chat').length,store.all('note').length,draft.imgs.length,draft.docs.length,draft.text];
  });
  assert.deepEqual(after,[0,0,1,0,'還沒寫完的草稿']);
  await button('移除圖片').click();
  await p.evaluate(()=>{location.hash='#/scan';});
  await scan.locator('.im-view img').waitFor();
  assert.equal(await field('逐頁文字',scan).inputValue(),'只給筆記');
  await field('影像筆記標題',scan).fill('影像的私密標題');
  await button('去整理文字',scan).click();
  await field('來源內容').waitFor();
  assert.match(await field('來源內容').inputValue(),/只給筆記/);
  assert.doesNotMatch(decodeURIComponent(p.url()),/只給筆記|影像的私密標題/);
  assert.match(p.url(),/#\/media\?scan=/);
  assert.equal(await p.evaluate(async()=>{
    const {takeText}=await import('/chizu/modules/media/transfer.mjs');
    return !!takeText('scan',location.hash.split('=')[1]);
  }),false);
  await attach(button('加入檔案'));
  await field('逐頁文字',scan).fill('圖像稿件內容');
  await button('加入來源',scan).click();
  await scan.waitFor({state:'hidden'});
  assert.match(await field('來源內容').inputValue(),/圖像稿件內容/);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  await p.context().close();
  console.log('✓ 對話兩個入口只加入勾選畫面，文字來源在同帳號只取用一次');
});
