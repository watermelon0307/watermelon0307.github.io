import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

// 兩頁文字 PDF，從第 2 頁找出其中一句。測試完全不讀使用者的檔案。
function samplePDF(){
  const page=n=>'<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /MediaBox [0 0 300 300] /Contents '+n+' 0 R >>';
  const stream=s=>{const text='BT /F1 12 Tf 20 150 Td ('+s+') Tj ET\n';return '<< /Length '+text.length+' >>\nstream\n'+text+'endstream';};
  const parts=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',page(6),page(7),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',stream('Contents'),stream('Meet near the library on Sunday.')];
  let pdf='%PDF-1.4\n',xref='0000000000 65535 f \n';
  parts.forEach((value,i)=>{
    xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
    pdf+=i+1+' 0 obj\n'+value+'\nendobj\n';
  });
  return Buffer.from(pdf+'xref\n0 8\n'+xref+'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n');
}
await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/brain'});
  p.setDefaultTimeout(40000);
  const b=(name,root=p)=>root.getByRole('button',{name,exact:true}).last();
  const main=p.locator('.kb-main'),panel=p.locator('.kb-panel');
  await main.waitFor();
  const send=async(files,label='加入暫用文件')=>{
    const event=p.waitForEvent('filechooser');
    await b(label).click();
    await (await event).setFiles(files);
  };
  const text={name:'週報.txt',mimeType:'text/plain',buffer:Buffer.from('第一組的彩排\nMeet at the gym on Friday.\n請帶海報。')};
  const csv={name:'分組.csv',mimeType:'text/csv',buffer:Buffer.from('姓名,地點\n小夏,彩排教室')};
  const pdf={name:'集合通知.pdf',mimeType:'application/pdf',buffer:samplePDF()};
  const extra=await p.evaluate(async()=>{
    const [{blocksToDocx},{Book,toXLSX},F,L,{me},{makeNote},{newBlock}]=await Promise.all(
      ['fmt/docx','calc/sheet','modules/brain/files','modules/brain/library','core/account','modules/notes/data','fmt/blocks'].map(m=>import('/chizu/'+m+'.mjs')));
    makeNote({title:'未選取的筆記',blocks:[newBlock('paragraph',{content:'Meet on Monday.'})]});
    const word=blocksToDocx({title:'週報',blocks:[{type:'paragraph',indent:0,content:'合唱組明天下午彩排'}]});
    const grid=toXLSX(new Book({sheets:[{name:'活動表',cells:{A1:'組別',B1:'教室',A2:'合唱組',B2:'美術教室'}}]}));
    const files=[new File([word],'行程.docx'),new File([grid],'活動.xlsx')];
    const {docs,errors}=await F.extract(files,[],me.peek().id,new AbortController().signal);
    const found=await L.ask('合唱組',docs);
    const result=[errors,found.rows.map(r=>r.doc.title).sort(),L.verify(found)];
    F.release(docs);
    return [...result,L.verify(found)];
  });
  assert.deepEqual(extra,[[],['活動.xlsx','行程.docx'],true,false]);
  await send([text,csv,pdf]);
  await b('已選 3 份').waitFor();
  const search=async q=>{await main.locator('textarea').fill(q);await b('查詢',main).click();};
  await search('Meet');
  const hits=main.locator('.kb-hit');await hits.nth(1).waitFor();
  assert.equal(await hits.count(),2);assert.doesNotMatch(await main.innerText(),/Monday/);
  const found=hits.filter({hasText:'Sunday'});
  assert.match(await found.innerText(),/p\.2/);
  await b('開啟來源',found).click();
  assert.match(await panel.locator('mark').innerText(),/library/);
  await p.keyboard.press('Escape');await panel.waitFor({state:'detached'});
  assert.equal(await p.evaluate(async()=>(await import('/chizu/core/registry.mjs')).runTool('knowledge_find',{question:'Sunday'}).then(r=>r.data.length)),0);
  await b('移除 集合通知.pdf').click();
  await b('已選 2 份').waitFor();await search('彩排');
  await hits.nth(1).waitFor();await b('存成筆記').click();await b('建立筆記',panel).click();
  await panel.waitFor({state:'detached'});
  const saved=await p.evaluate(async()=>{
    const [{store:S},{textOf}]=await Promise.all(['core/store','modules/notes/data'].map(m=>import('/chizu/'+m+'.mjs')));
    const a=S.all('note').filter(n=>n.knowledgeAnswer);
    return [a.length,textOf(a[0]),S.linksOf(a[0].id).length];
  });
  assert.equal(saved[0],1);assert.match(saved[1],/彩排教室/);assert.doesNotMatch(saved[1],/Sunday|Friday|帶海報/);assert.equal(saved[2],0);
  await b('移除 週報.txt').click();await b('移除 分組.csv').click();
  await b('全部來源').waitFor();assert.equal(await main.locator('textarea').inputValue(),'');
  await send([text]);await b('已選 1 份').waitFor();
  await p.evaluate(()=>location.hash='#/media');
  await p.locator('.studio-page').waitFor();
  await send([text,csv],'加入檔案');
  await p.getByText('分組.csv',{exact:true}).last().waitFor();
  await b('AI 整理').click();await p.getByText('根據來源回答',{exact:true}).last().click();
  await p.getByLabel('補充要求',{exact:true}).fill('彩排');
  await b('在文件中找原文').click();
  const output=p.getByLabel('整理結果',{exact:true}).last();
  await p.waitForFunction(()=>Array.from(document.querySelectorAll('.studio-page textarea')).some(t=>t.value.includes('[1]')&&t.value.includes('[2]')));
  assert.match(await output.inputValue(),/彩排教室/);assert.doesNotMatch(await output.inputValue(),/Friday|帶海報/);
  await p.evaluate(()=>location.hash='#/brain');await main.waitFor();
  assert.equal(await main.locator('.kb-attachments').count(),0);
  assert.deepEqual(await overflow(p),[]);assert.deepEqual(p.errors,[]);
  console.log('本機 PDF 頁碼、多份檔案、Word、Excel、段落引用、移除、暫用來源隔離、工作室問答與離開後清除');
});
