import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/media',size:'phone',reduced:true});
  p.setDefaultTimeout(30000);
  const app=p.locator('.studio-page'),draft=p.locator('.ch-in textarea');
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  const box=name=>app.getByRole('textbox',{name,exact:true});
  const docs=[['甲稿.txt','企劃書\n週一交件\n待辦 刪掉的內容'],['乙稿.txt','企劃書\n週三交件\n待辦 修訂後校對']];
  const posts=[];
  p.on('request',r=>{if(r.method()==='POST')posts.push(r.url());});
  await box('補充文字').fill('工作室的另一份資料');
  await btn('加入來源',app).click();
  await box('補充文字').fill('不在這次比較的資料');
  await p.evaluate(()=>location.hash='#/chat');
  await draft.fill('輸入框的內容不跟過去');
  await btn('附上東西').click();
  const event=p.waitForEvent('filechooser');
  await p.getByRole('menuitem',{name:'檔案'}).click();
  await (await event).setFiles(docs.map(([name,text])=>({name,mimeType:'text/plain',buffer:Buffer.from(text)})));
  const compare=btn('比較這兩份',p.locator('.ch-f'));
  await compare.waitFor();
  assert.deepEqual(await overflow(p),[]);
  for(let i=0;i<2;i++){
    await compare.click();
    await app.locator('.vr-setup').getByText('乙稿.txt').waitFor();
    assert.equal(await app.locator('.studio-sources>div').count(),3);
    assert.equal(await app.getByRole('checkbox',{name:'納入補充文字'}).getAttribute('aria-checked'),'false');
    assert.equal(await app.getByRole('checkbox',{name:'納入整理 貼上文字 1'}).getAttribute('aria-checked'),'false');
    assert.equal(await box('補充文字').inputValue(),'不在這次比較的資料');
    assert.doesNotMatch(await app.innerText(),/輸入框的內容/);
    const token=new URL(p.url()).hash;
    assert.match(token,/^#\/media\?chat=[\w-]+$/);
    assert.equal(await p.evaluate(async()=>
      !!(await import('./modules/media/transfer.mjs')).takeText('chat',location.hash.split('=')[1])
    ),false);
    await btn('本機逐行比較',app).click();
    await app.locator('.vr-item').first().waitFor();
    const summary=await box('整理結果').inputValue();
    assert.doesNotMatch(summary,/工作室的另一份|不在這次比較|輸入框的內容/);
    assert.match(summary,/週一交件[\s\S]*週三交件/);
    await app.locator('.studio-todo').filter({hasText:'修訂後校對'}).waitFor();
    assert.doesNotMatch(await app.locator('.studio-todo').allInnerTexts().then(a=>a.join()),/刪掉的內容/);
    assert.deepEqual(await overflow(p),[]);
    await p.goBack();
    await compare.waitFor();
    assert.equal(await draft.inputValue(),'輸入框的內容不跟過去');
    assert.equal(await p.locator('.ch-u').count(),0);
  }
  assert.deepEqual(posts,[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 對話附件直接在本機比較，沒有送出問題或既有草稿。返回再比較時不會重複增加來源');
});
