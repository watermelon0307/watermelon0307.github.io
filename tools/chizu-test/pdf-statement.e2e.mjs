// 中英混合測試帳單包含兩張有文字的頁面與一張圖片。不得要求遠端辨識或留存原頁。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {billPDF} from './pdf-fixture.mjs';

await withBrowser(async({open,url})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'phone',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(60000);
  await p.waitForSelector('.le-wallet');
  const outside=[],maps=[];
  p.on('request',r=>{
    if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)outside.push(r.url());
    if(r.url().endsWith('.bcmap'))maps.push(r.url());
  });
  const data=billPDF().toString('base64');
  const before=await p.evaluate(async raw=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const {blobs}=await import('/chizu/core/blobs.mjs');
    const a=L.saveAcc(null,{title:'測試儲蓄',type:'bank',now:2560});
    const f=new File([Uint8Array.from(atob(raw),x=>x.charCodeAt(0))],'測試帳單.pdf',{type:'application/pdf'});
    const {readFile}=await import('/chizu/modules/chat/files.mjs');
    const {readBillPDF}=await import('/chizu/modules/ledger/pdf-lines.mjs');
    const {importCSV}=await import('/chizu/modules/ledger/io.mjs');
    const ctl=new AbortController();
    let stopped=false;
    try{await readBillPDF(f,{signal:ctl.signal,progress:()=>ctl.abort()});}catch(e){stopped=e.name==='AbortError';}
    window.loadPDF=()=>importCSV(f,{account:a.id});
    window.snapshotPDF=async()=>{
      const list=L.pick({}).map(t=>[t.title,t.amount,t.type,t.account]).sort((x,y)=>x[1]-y[1]);
      return {balance:L.balance(L.accOf(a.id)),list,count:(await blobs.keys()).length};
    };
    return {text:(await readFile(f)).text,stopped,state:await window.snapshotPDF(),id:a.id};
  },data);
  assert.equal(before.stopped,true);
  assert.match(before.text,/零用錢/);assert.match(before.text,/Book Shop/);
  assert.ok(maps.some(x=>x.includes('UniCNS-UTF16-H')));
  const state=()=>p.evaluate(()=>window.snapshotPDF());
  const picker=p.locator('.le-pdf-select'),detail=p.locator('.le-pdf-detail'),panel=p.locator('.le-import');
  const button=(name,root=picker)=>root.getByRole('button',{name,exact:true}).first();
  const line=i=>p.locator('.le-pdf-line').nth(i);
  const load=async()=>{
    await p.evaluate(()=>window.loadPDF());
    await line(2).waitFor();
  };
  await load();
  assert.match(await picker.innerText(),/已選 4 筆/);
  assert.match(await line(0).innerText(),/1 列未帶入/);
  assert.match(await line(2).innerText(),/無文字層/);
  assert.equal(await line(2).getByRole('checkbox').isDisabled(),true);
  await button('取消全選').click();
  assert.equal(await button('預覽交易').isDisabled(),true);
  await button('全選交易頁').click();
  await button('查看原頁',line(0)).click();
  await button('放大原頁',detail).click();
  await detail.locator('.le-pdf-page.is-large img').waitFor();
  assert.match(await detail.innerText(),/有多個金額/);
  const text=detail.getByRole('textbox',{name:'補上交易',exact:true});
  await text.fill('2026/12/04 待核對 35 120 3,000');
  await detail.getByRole('alert').waitFor();
  await text.fill('2026/12/04 交通 35 支出');
  await button('套用 1 筆',detail).click();
  await picker.getByText(/已選 5 筆/).waitFor();
  await button('取消').click();await picker.waitFor({state:'hidden'});
  assert.deepEqual(await state(),before.state);
  await p.evaluate(()=>{
    Object.defineProperty(window,'TextDetector',{configurable:true,value:class{
      async detect(){return [{rawValue:'測試頁首'},{rawValue:'2026/12/08 手帳 70 支出'}];}
    }});
  });
  await load();
  await button('查看原頁',line(2)).click();
  await detail.locator('img').waitFor();
  await button('裝置讀字',detail).click();
  await button('套用 1 筆',detail).waitFor();
  assert.equal(await text.inputValue(),'2026/12/08 手帳 70 支出');
  await button('套用 1 筆',detail).click();
  await line(1).getByRole('checkbox').click();
  await picker.getByText(/已選 3 筆/).waitFor();
  assert.deepEqual(await overflow(p),[]);
  await button('預覽交易').click();
  await panel.getByText(/3 筆可預覽/).waitFor();
  assert.equal(await panel.locator('.le-preview').count(),3);
  assert.deepEqual(await state(),before.state);
  await button('放進 3 筆',panel).click();
  await panel.waitFor({state:'hidden'});
  assert.deepEqual(await state(),{balance:2845,count:before.state.count,list:[
    ['手帳',70,'out',before.id],['車票',145,'out',before.id],['零用錢',500,'in',before.id]
  ]});
  await load();
  await p.evaluate(async()=>{(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',true);});
  await picker.waitFor({state:'hidden'});
  assert.equal((await state()).list.length,3);
  assert.deepEqual(outside,[]);
  assert.deepEqual(p.errors,[]);
  console.log('中文對照表、選頁、跳過餘額、補列、裝置讀字、取消及入帳通過');
});
