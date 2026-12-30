import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withBrowser,overflow} from './browser.mjs';

// 在兩份多頁文字裡來回定位。核對內容、行號與完整匯出，不只確認按鈕出現。
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/media',size:'small',reduced:true});
  p.setDefaultTimeout(30000);
  const app=p.locator('.studio-page');
  const btn=(name,root=app)=>root.getByRole('button',{name,exact:true}).last();
  const input=name=>app.getByRole('textbox',{name,exact:true});
  const draft=input('補充文字'),source=input('來源內容'),result=input('整理結果');
  const panel=app.locator('.vr-panel'),items=panel.locator('.vr-item');
  const find=panel.getByRole('searchbox');
  const selected=box=>box.evaluate(t=>[t.value.slice(t.selectionStart,t.selectionEnd),t.scrollTop>0]);
  const waitForHit=async(box,q)=>{
    await btn('返回整理結果').waitFor();
    await p.waitForFunction(s=>Array.from(document.querySelectorAll('.studio-page textarea')).some(t=>
      t.value.slice(t.selectionStart,t.selectionEnd).includes(s)),q);
    const [txt,scrolled]=await selected(box);
    assert.ok(txt.includes(q),txt);
    assert.ok(scrolled);
  };
  const text=stamp=>Array.from({length:31},(_,i)=>
    '讀書會討論 '+(i+1)+' 📚\n'+'這段保留，第二行有相同的內容。\n'+
    (i===29?'關鍵字琉璃花園 🌷 ':'')+stamp+' #'+(i+1)
  ).join('\n');
  await draft.fill(text('原紀錄'));
  await btn('加入來源').click();
  assert.equal(await draft.inputValue(),'');
  await draft.fill(text('修訂稿'));
  await btn('比較這兩份').click();
  await btn('本機逐行比較').click();
  await items.first().waitFor();
  assert.equal(await items.count(),5);
  assert.match(await result.inputValue(),/共 31 處，列出前 24 處/);
  await btn('下一頁').click();
  assert.match(await items.first().innerText(),/原紀錄 #6/);
  await find.fill('不存在的單字');
  await panel.getByText('沒有符合的差異。').waitFor();
  await find.fill('琉璃花園');
  assert.equal(await items.count(),1);
  await items.locator('.vr-left button').click();
  await waitForHit(source,'🌷 原紀錄 #30');
  await btn('返回整理結果').click();
  assert.equal(await find.inputValue(),'琉璃花園');
  await items.locator('.vr-right button').click();
  await waitForHit(draft,'🌷 修訂稿 #30');
  await btn('返回整理結果').click();
  const getting=p.waitForEvent('download');
  await btn('匯出全部差異').click();
  const bytes=await readFile(await (await getting).path(),'utf8');
  assert.match(bytes,/新稿第 93 行\n修訂稿 #31/);
  assert.match(bytes,/原稿第 3 行\n原紀錄 #1\b/);
  assert.doesNotMatch(bytes,/列出前/);
  assert.deepEqual(await overflow(p),[]);
  await btn('對調原稿與新稿').click();
  await panel.waitFor({state:'detached'});
  await btn('本機逐行比較').click();
  await items.first().waitFor();
  assert.equal(await find.inputValue(),'');
  assert.match(await items.first().locator('.vr-left').innerText(),/修訂稿/);
  await btn('本機逐行比較').click();
  await btn('還原上次結果').waitFor();
  await btn('還原上次結果').click();
  await items.first().locator('.vr-right button').click();
  await btn('返回整理結果').waitFor();
  await source.fill('  開場\n海邊\n');
  assert.equal(await panel.count(),0);
  assert.equal(await btn('返回整理結果').count(),0);
  assert.ok((await result.inputValue()).includes('逐行比較'));
  await draft.fill('開場\n海邊');
  await app.getByRole('checkbox',{name:'本機比較時略過行首尾空白'}).click();
  await btn('本機逐行比較').click();
  await panel.getByText('兩份內容相同。').waitFor();
  assert.match(await result.inputValue(),/已略過行首/);
  await btn('清空文件工作室').click();await btn('清空',p).click();
  await panel.waitFor({state:'detached'});
  assert.equal(await source.count(),0);
  assert.equal(await result.inputValue(),'');
  console.log('✓ 分頁、反向、搜尋、完整下載與回到兩份長文件原文');

  const files=['第一份','第二份'].map((name,i)=>({name:name+'.txt',mimeType:'text/plain',buffer:Buffer.from(
    '開場 ☕\r\n'+Array(66).fill('共同說明 📚').join('\r\n')+'\r\n\r\n'+(i?'週日':'週六')+'早晨在琉璃花園集合。'+(i?'':'\r\n')
  )}));
  const picked=p.waitForEvent('filechooser');
  await btn('加入檔案').click();await (await picked).setFiles(files);
  await app.getByText('第二份.txt',{exact:true}).waitFor();
  await btn('AI 整理').click();await p.getByText('根據來源回答',{exact:true}).last().click();
  await input('補充要求').fill('琉璃花園');
  await btn('在文件中找原文').click();
  const refs=app.locator('.vr-references button');
  await refs.nth(1).waitFor();
  for(const [name,day] of [['第二份','週日'],['第一份','週六']]){
    await refs.filter({hasText:name}).first().click();
    await waitForHit(source,'琉璃花園');
    assert.ok((await source.inputValue()).includes(day));
    await btn('返回整理結果').click();
  }
  assert.doesNotMatch(decodeURIComponent(p.url()),/琉璃花園|第二份/);
  await btn('移除 第一份.txt').click();
  assert.equal(await refs.count(),0);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 混合 CRLF 與表情符號的兩份文件能從回答直接定位，修改來源後移除舊連結');
});
