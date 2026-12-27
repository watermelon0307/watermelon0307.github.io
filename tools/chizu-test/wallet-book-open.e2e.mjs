// 使用瀏覽器的檔案開啟回呼，測試匯入前核對、取消、重試與獨立的加密收據。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

const path='/chizu/money.html#/ledger',pass='只在測試中使用的密碼';
await withBrowser(async({open})=>{
  const a=await open({path}),p=await open({path,size:'small',init:()=>{
    Object.defineProperty(window,'launchQueue',{value:{setConsumer(fn){window.openWalletPacket=fn;}}});
  }});
  for(const page of [a,p]){page.setDefaultTimeout(35000);await page.locator('.le-wallet').waitFor();}
  await p.waitForFunction(()=>!!window.openWalletPacket);
  const files=await a.evaluate(async pass=>{
    const [{store},L,{blobs},F,B,R]=await Promise.all(['core/store','modules/ledger/data','core/blobs',
      'modules/ledger/book-exchange','modules/ledger/book-package','modules/ledger/book-receipts'].map(n=>import('/chizu/'+n+'.mjs')));
    const c=document.createElement('canvas');c.width=160;c.height=90;
    const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,160,90);g.fillStyle='#555';g.fillText('Trip 180',16,24);
    const receipt=await blobs.put(await new Promise(done=>c.toBlob(done)),{name:'私人原圖.png',private:true});
    const b=store.create('lbook',{title:'雲端之旅',me:'a',currency:'TWD',members:[{id:'a',name:'沐'},{id:'b',name:'葵'}]});
    const e=L.save({title:'高鐵票',bookId:b.id,receipt,payer:'a',split:{mode:'even',parts:{a:1,b:1}},amount:180});
    const data=F.packBook(b.id,'edit','b'),date='2026-12-26';
    const key=await B.makeBookFile(data,date,{pass,repeat:pass,format:'sealed'});
    const proof=await R.sealReceipts(b,[e],pass);
    const bytes=async f=>Array.from(new Uint8Array(await f.arrayBuffer()));
    return {id:b.id,files:[[key.name,await bytes(key)],['收據.cproof',await bytes(proof)]],plain:JSON.stringify(data)};
  },pass);
  const state=()=>p.evaluate(async()=>{
    const [{store},F]=await Promise.all(['core/store','modules/ledger/book-exchange'].map(n=>import('/chizu/'+n+'.mjs')));
    const book=store.all('lbook')[0],e=store.all('expense')[0];
    return [book?.id||'',e?.amount||0,!!e?.receivedProof,book?F.packBook(book.id).list[0].rev:null];
  });
  const btn=name=>p.getByRole('button',{name,exact:true}).first();
  const dialog=p.locator('.cz-sheet-w').first();
  const secret=p.locator('input[type=password]').first();
  await p.evaluate(async files=>window.openWalletPacket({files:files.map(([name,bytes])=>({getFile:async()=>
    new File([new Uint8Array(bytes)],name,{type:'application/octet-stream'})}))}),files.files);
  const pick=p.locator('.le-wallet-pickup');
  await pick.waitFor();assert.doesNotMatch(await pick.innerText(),/雲端之旅|高鐵票|私人原圖/);
  await btn(/預覽加密收據/).click();
  await secret.fill(pass);await btn('打開並預覽').click();
  await p.getByRole('alert').filter({hasText:'請先匯入或解鎖對應的共同帳本'}).first().waitFor();
  await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  assert.deepEqual(await state(),['',0,false,null]);
  await btn(/預覽共同帳本/).click();
  await secret.fill(pass);await btn('解鎖並核對').click();
  await p.locator('.le-exchange').waitFor();
  assert.deepEqual(await state(),['',0,false,null]);
  await btn('取消').click();await dialog.waitFor({state:'detached'});
  await btn(/預覽共同帳本/).click();
  await secret.fill(pass);await btn('解鎖並核對').click();
  await btn('確認匯入').click();await dialog.waitFor({state:'detached'});
  await btn(/預覽共同帳本/).waitFor({state:'detached'});
  assert.deepEqual(await state(),[files.id,180,false,'a.1']);
  await btn(/預覽加密收據/).click();
  await secret.fill(pass);await btn('打開並預覽').click();
  await p.locator('.le-proof-list').waitFor();
  assert.match(await dialog.innerText(),/雲端之旅/);
  assert.ok(await btn('附上所選照片').isDisabled());
  await p.getByRole('switch',{name:'選取 高鐵票'}).click();
  await dialog.locator('img[alt="預覽收據"]').waitFor();
  assert.deepEqual(await overflow(p),[]);
  await btn('附上所選照片').click();
  await p.waitForURL('**#/ledger/book/'+files.id);
  assert.deepEqual(await state(),[files.id,180,true,'a.1']);
  // 舊版明文共同帳本也不得拆成一般匯入或重複入帳。
  await p.evaluate(plain=>window.openWalletPacket({files:[{getFile:async()=>new File([plain],'旅行.json',{type:'application/json'})}]}),files.plain);
  await btn(/預覽交易明細/).click();
  await p.locator('.le-exchange').waitFor();
  await btn('確認匯入').click();await p.waitForURL('**#/ledger/book/'+files.id);
  assert.deepEqual(await state(),[files.id,180,true,'a.1']);
  for(const page of [a,p])assert.deepEqual(page.errors,[]);
});
