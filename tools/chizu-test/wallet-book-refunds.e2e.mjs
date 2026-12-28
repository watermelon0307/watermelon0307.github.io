// 兩邊的退款抵支出、預算與收支分類應相同。固定使用容易和遮密文字混淆的隨機識別碼。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

const options={path:'/chizu/money.html#/ledger/books',size:'small',fixedTime:'2026-12-28T14:00:00+08:00'};
const sale='expense_01MAXKR1NRCVVKAH7AVES0160S';
const dropped='expense_01MAXKR1NRACVCW2AJ37Q48Y2W';
const read=p=>p.evaluate(async()=>{
  const [{store:s},{bookTotals}]=await Promise.all(['core/store','modules/ledger/bookprefs'].map(n=>import('/chizu/'+n+'.mjs')));
  const book=s.all('lbook')[0],rows=s.all('expense');
  const {spent,income,left}=bookTotals(book,rows);
  return {spent,income,left,n:rows.length};
});
await withBrowser(async({open})=>{
  const a=await open(options),b=await open(options);
  for(const p of [a,b])await p.getByRole('button',{name:'匯入別人給的'}).first().waitFor();
  const pack=await a.evaluate(async({sale,dropped})=>{
    const [{store:s},F]=await Promise.all(['core/store','modules/ledger/book-exchange'].map(n=>import('/chizu/'+n+'.mjs')));
    const book=s.create('lbook',{title:'車站旅行',currency:'TWD',me:'a',budget:1000,members:[{id:'a',name:'甲'},{id:'b',name:'乙'}]});
    const row=(type,title,amount,data={})=>s.create('expense',{bookId:book.id,type,title,amount,currency:'TWD',date:'2026-12-28',
      split:{mode:'even',parts:{a:1,b:1}},payer:'a',account:'account_mine',receipt:'blob_mine',...data});
    row('out','來回車票',600,{id:sale});
    row('out','零食',60,{id:dropped});
    row('in','部分退款',80,{refundOf:sale});
    row('in','未配對退款',40,{refundOf:'external'});
    row('in','補助',100);
    return F.packBook(book.id,'edit','b');
  },{sale,dropped});
  assert.doesNotMatch(JSON.stringify(pack),/account_mine|blob_mine/);
  assert.deepEqual(await read(a),{spent:540,income:100,left:460,n:5});
  const cleaned=await b.evaluate(async file=>{
    const F=await import('/chizu/modules/ledger/book-exchange.mjs');
    const rows=F.cleanBook(file).list;
    return rows.filter(x=>x.type==='in').map(x=>[x.title,x.refundOf]).sort();
  },pack);
  assert.deepEqual(cleaned,[['部分退款',sale],['未配對退款','external'],['補助',null]].sort());
  // 交換檔的文字仍要遮密。識別碼只接受正確的字串，不把無效的退款當收入。
  const checked=await b.evaluate(async file=>{
    const F=await import('/chizu/modules/ledger/book-exchange.mjs');
    const row=file.list[0];
    file.book.members.push({id:'cvvabc',name:'小青'});
    const list=[{...row,note:'收據 CVV ABC'}, {...row,id:['expense_fake']},
      {...row,id:'expense_wrong',type:'in',refundOf:'沒有對應記錄'},
      {...row,id:'expense_refund',type:'in',refundOf:[row.id]}];
    const x=F.cleanBook({...file,list,gone:[{id:[row.id],at:row.updatedAt}]});
    return [x.members.at(-1).id,x.list[0].note,x.bad,x.gone.length];
  },pack);
  assert.deepEqual(checked,['cvvabc','收據 ••••',3,0]);
  const exported=await b.evaluate(async file=>{
    const [{store:s},F]=await Promise.all(['core/store','modules/ledger/book-exchange'].map(n=>import('/chizu/'+n+'.mjs')));
    const x=F.cleanBook(file);
    // 模擬舊版已把未配對退款存成收入，收件後未再編輯。
    const legacy=structuredClone(x);
    legacy.list.find(e=>e.refundOf==='external').refundOf=null;
    F.mergeBook(legacy,'b');
    const repeat=F.mergeBook(legacy,'b');
    return {repeat,privateLinks:s.all('expense').some(e=>e.account||e.receipt),id:x.id};
  },pack);
  assert.deepEqual(exported.repeat,{add:0,upd:0,del:0,goals:0});
  assert.equal(exported.privateLinks,false);
  const previous={spent:580,income:140,left:420,n:5};
  assert.deepEqual(await read(b),previous);
  const preview=b.locator('.le-exchange'),diff=preview.locator('.le-book-diffs');
  const openFile=async()=>{
    const [chooser]=await Promise.all([b.waitForEvent('filechooser'),b.getByRole('button',{name:'匯入別人給的',exact:true}).first().click()]);
    await chooser.setFiles({name:'旅行.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
    await diff.waitFor();
  };
  await openFile();
  assert.equal(await diff.locator('article').count(),1);
  assert.equal(await diff.getByText('保留本機').getAttribute('aria-pressed'),'true');
  assert.match(await diff.innerText(),/退款會抵扣支出[\s\S]*收入 · 甲[\s\S]*退款 · 甲[\s\S]*未配對原消費/);
  assert.deepEqual(await overflow(b),[]);
  if(process.env.BOOK_PREVIEW) {
    await b.setViewportSize({width:390,height:844});
    await b.screenshot({path:process.env.BOOK_PREVIEW,animations:'disabled'});
  }
  await preview.getByRole('button',{name:'取消',exact:true}).click();
  await preview.waitFor({state:'detached'});
  assert.deepEqual(await read(b),previous);
  await openFile();
  await diff.getByRole('button',{name:'使用對方版本'}).click();
  assert.match(await preview.innerText(),/修改 1 筆/);
  assert.deepEqual(await read(b),previous);
  await preview.getByRole('button',{name:'確認匯入',exact:true}).click();
  await preview.waitFor({state:'detached'});
  assert.deepEqual(await read(b),await read(a));
  const changes=await b.evaluate(async({id,dropped})=>{
    const [{store:s},F]=await Promise.all(['core/store','modules/ledger/book-exchange'].map(n=>import('/chizu/'+n+'.mjs')));
    s.remove(dropped);
    return F.packBook(id,'edit','a');
  },{id:exported.id,dropped});
  const result=await a.evaluate(async x=>{
    const F=await import('/chizu/modules/ledger/book-exchange.mjs');
    const file=F.cleanBook(x);
    const ids=F.exchangePlan(file,'a').remove.map(e=>e.id);
    return {ids,first:F.mergeBook(file,'a'),again:F.mergeBook(file,'a')};
  },changes);
  assert.deepEqual(result.ids,[dropped]);
  assert.equal(result.first.del,1);
  assert.deepEqual(result.again,{add:0,upd:0,del:0,goals:0});
  assert.deepEqual(await read(a),{spent:480,income:100,left:520,n:4});
  assert.deepEqual(await read(b),await read(a));
  for(const p of [a,b])assert.deepEqual(p.errors,[]);
});
