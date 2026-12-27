import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const path='/chizu/money.html#/ledger/books',pass='共同測試帳本專用密碼';
const btn=(p,name)=>p.getByRole('button',{name,exact:true}).first();
const click=(p,name)=>btn(p,name).click();
const secret=p=>p.locator('input[type=password][aria-label="檔案密碼"]');
const rows=p=>p.evaluate(async()=>{
  const {store}=await import('/chizu/core/store.mjs');
  return [store.all('lbook'),store.all('expense')];
});
async function getFile(p){
  const [download]=await Promise.all([p.waitForEvent('download'),click(p,'下載檔案')]);
  const name=download.suggestedFilename();
  return {name,mimeType:name.endsWith('.json')?'application/json':'application/octet-stream',buffer:await readFile(await download.path())};
}
async function choose(p,name,f){
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),click(p,name)]);
  await chooser.setFiles(f);
}
await withBrowser(async({open})=>{
  const a=await open({path,size:'small'}),b=await open({path,dark:true});
  for(const p of [a,b]){
    p.setDefaultTimeout(30000);
    await btn(p,'開一本').waitFor();
  }
  const id=await a.evaluate(async()=>{
    const {store:s}=await import('/chizu/core/store.mjs');
    const book=s.create('lbook',{title:'山城小旅行',currency:'CNY',me:'a',members:[{id:'a',name:'晴'},{id:'b',name:'雨'}],access:{b:'view'},budget:1200});
    const row=s.create('expense',{type:'out',title:'巴士車資',amount:56,currency:'CNY',category:'trip',account:'account_private',receipt:'blob_not_shared',date:'2026-12-17',split:{mode:'even',parts:{a:1,b:1}},payer:'a',bookId:book.id});
    const hidden=s.create('expense',{...row,id:'expense_private_sold',title:'私密交易',secret:true});
    s.create('expense',{...row,id:'expense_private_refund',title:'私密退款',type:'in',refundOf:hidden.id});
    s.create('expense',{...row,id:'expense_private_locked',title:'私人備註',locked:true});
    location.hash='#/ledger/book/'+book.id;
    return row.id;
  });
  const build=async repeat=>{
    await secret(a).fill(pass);
    await a.locator('input[type=password][aria-label="再輸入一次"]').fill(repeat);
    await click(a,'做成檔案');
  };
  await click(a,'傳給對方');
  await secret(a).waitFor();
  assert.equal(await a.getByRole('tab',{name:'加密帳本'}).getAttribute('aria-selected'),'true');
  assert.deepEqual(await overflow(a),[]);
  await build('兩次輸入不一致');
  await a.getByText('兩次輸入的密碼不同。',{exact:true}).first().waitFor();
  await build(pass);
  await btn(a,'下載檔案').waitFor();
  await a.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.update(id,{title:'公車車資'}),id);
  await click(a,'下載檔案');
  await a.getByText('帳本已變動，請重新製作檔案。',{exact:true}).first().waitFor();
  assert.equal(await secret(a).inputValue(),'');
  await build(pass);
  const f=await getFile(a);
  assert.match(f.name,/^共同帳本-\d{4}-\d\d-\d\d\.cbook$/);
  assert.doesNotMatch(f.buffer.toString(),/山城小旅行|車資|account_private|blob_not_shared|共同測試帳本專用密碼/);
  await choose(b,'匯入別人給的',f);
  await secret(b).fill('錯誤的測試密碼');
  await click(b,'解鎖並核對');
  await b.getByText('密碼不對，打不開。',{exact:true}).first().waitFor();
  assert.doesNotMatch(await b.locator('body').innerText(),/山城小旅行|車資/);
  await secret(b).fill(pass);
  await secret(b).press('Enter');
  await btn(b,'確認匯入').waitFor();
  assert.match(await b.locator('body').innerText(),/公車車資/);
  const preview=await b.locator('.le-exchange').innerText();
  assert.equal(preview.match(/CNY/g)?.length,1);
  assert.match(preview,/¥56/);assert.doesNotMatch(preview,/CN¥/);
  assert.deepEqual(await overflow(b),[]);
  assert.deepEqual(await rows(b),[[],[]]);
  await click(b,'確認匯入');
  await btn(b,'匯入更新').waitFor();
  const [[book],[row]]=await rows(b);
  assert.equal(book.me,'b');assert.equal(book.role,'view');assert.equal(book.budget,1200);
  assert.equal(row.amount,56);assert.equal(row.title,'公車車資');
  assert.ok(!row.account&&!row.receipt);
  await click(a,'傳給對方');
  await a.getByRole('tab',{name:'JSON',exact:true}).click();
  await a.getByText(/這份 JSON 未加密/).first().waitFor();
  assert.equal(await secret(a).count(),0);
  await click(a,'做成檔案');
  const plain=await getFile(a);
  assert.equal(JSON.parse(plain.buffer).role,'view');
  assert.doesNotMatch(plain.buffer.toString(),/account_private|blob_not_shared|expense_private|私人備註|私密交易|共同測試帳本專用密碼/);
  assert.equal(JSON.parse(plain.buffer).list.length,1);
  await choose(b,'匯入更新',plain);
  await click(b,'確認匯入');
  assert.equal((await rows(b))[1].length,1);
  // 早期的可編輯副本不能恢復已調整成唯讀的權限。大筆更新可以核對所有分頁。
  const next=JSON.parse(plain.buffer);
  next.at='2001-01-01T00:00:00.000Z';next.role='edit';
  const base=next.list[0];
  next.list[0]={...base,amount:60,updatedAt:'2080-01-02T00:00:00.000Z'};
  for(let i=1;i<=101;i++)next.list.push({...base,id:'expense_batch'+i,title:'票券 '+i});
  next.list.at(-1).currency='JPY';
  const bulk={...plain,buffer:Buffer.from(JSON.stringify(next))};
  await choose(b,'匯入更新',bulk);
  const panel=b.locator('.le-exchange');
  await panel.locator('summary').first().waitFor();
  assert.equal(await panel.locator('summary').count(),50);
  await panel.locator('summary').first().click();
  const diff=await panel.locator('details[open]').innerText();
  assert.match(diff,/56.*→.*60/);assert.match(diff,/修改前/);assert.match(diff,/修改後/);
  await panel.locator('select[aria-label="跳至帳單範圍"]').selectOption('2');
  await panel.locator('summary').filter({hasText:'票券 101'}).waitFor();
  assert.equal(await panel.locator('summary').count(),2);
  assert.match(await panel.locator('summary').last().innerText(),/JPY 56/);
  assert.deepEqual(await overflow(b),[]);
  await click(b,'確認匯入');
  const [books,all]=await rows(b);
  assert.equal(books[0].role,'view');
  assert.equal(all.length,102);assert.equal(all.find(e=>e.id===id).amount,60);
  await choose(b,'匯入更新',plain);
  await panel.waitFor();
  await b.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.update(id,{title:'本機版本'}),id);
  await panel.waitFor({state:'hidden'});
  await b.getByText('帳本在預覽後有變動，請重新匯入。',{exact:true}).first().waitFor();
  for(const p of [a,b]){
    assert.deepEqual(p.errors,[]);
    assert.deepEqual(await overflow(p),[]);
  }
});
console.log('✓ 兩台裝置加密交換、過期檔重做、密碼重試、預覽、唯讀角色與舊 JSON 去重');
