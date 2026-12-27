// 同一瀏覽器資料庫中的芝芝與獨立錢包。真正開兩頁，讓 IndexedDB 和變更通知走完。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({url,open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'phone'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.le-wallet');
  const seed=await p.evaluate(async()=>{
    const [L,{flush}]=await Promise.all(['modules/ledger/data','core/store'].map(k=>import('/chizu/'+k+'.mjs')));
    const a=L.saveAcc(null,{type:'bank',title:'生活卡',now:5600});
    const e=L.save({type:'out',account:a.id,amount:150,title:'書籍',category:'study'});
    await flush();
    return {a:a.id,e:e.id};
  });
  const other=await p.context().newPage(),errors=[];
  other.setDefaultTimeout(30000);
  other.on('pageerror',e=>errors.push(e.message));
  await other.goto(url+'/chizu/#/ledger');
  await other.waitForSelector('.le-wallet');
  async function change(id,patch){
    await other.evaluate(async({id,patch})=>{
      const {store,flush}=await import('/chizu/core/store.mjs');
      if(!store.peek(id))throw Error('兩頁沒有共用同一筆紀錄');
      store.update(id,patch);
      await flush();
    },{id,patch});
    await p.waitForFunction(async({id,patch})=>{
      const {store}=await import('/chizu/core/store.mjs');
      const o=store.peek(id);
      return Object.entries(patch).every(([key,v])=>o?.[key]===v);
    },{id,patch});
  }
  const get=id=>p.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.peek(id),id);
  const enter=async props=>p.evaluate(async v=>{(await import('/chizu/modules/ledger/form.mjs')).openEntry(v);},props);
  await enter({id:seed.e});
  const add=p.locator('.le-add');
  await add.locator('.le-name input').fill('舊分頁修改');
  await change(seed.e,{title:'新版書名',amount:220});
  await add.locator('.le-ok').click();
  assert.equal((await get(seed.e)).title,'新版書名');
  assert.equal((await get(seed.e)).amount,220);
  assert.ok(await add.isVisible());
  await add.getByRole('button',{name:'刪除',exact:true}).click();
  assert.ok(!(await get(seed.e)).deletedAt);
  const reload=add.getByRole('button',{name:'載入新版',exact:true});
  await reload.click();
  const dialog=p.getByRole('dialog').filter({hasText:'這張表單未儲存的修改會清除。'});
  await dialog.getByRole('button',{name:'取消',exact:true}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await add.locator('.le-name input').inputValue(),'舊分頁修改');
  await reload.click();
  await dialog.getByRole('button',{name:'載入新版',exact:true}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await add.locator('.le-name input').inputValue(),'新版書名');
  await add.locator('.le-name input').fill('新筆記本');
  await add.locator('.le-ok').click();
  await add.waitFor({state:'detached'});
  assert.equal((await get(seed.e)).title,'新筆記本');

  await p.evaluate(async id=>{(await import('/chizu/modules/ledger/accounts.mjs')).openAccount(id);},seed.a);
  const account=p.locator('.le-form');
  await account.waitFor();
  await change(seed.a,{title:'旅行卡'});
  await account.locator('button[type=submit]').click();
  assert.equal((await get(seed.a)).title,'旅行卡');
  assert.ok(await account.isVisible());
  assert.equal(await account.getByLabel('帳戶名稱').inputValue(),'生活卡');
  await account.getByRole('button',{name:'載入新版',exact:true}).click();
  await dialog.getByRole('button',{name:'載入新版',exact:true}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await account.getByLabel('帳戶名稱').inputValue(),'旅行卡');
  await change(seed.e,{amount:350});
  await account.getByRole('alert').filter({hasText:'餘額已變動'}).waitFor();
  await account.locator('button[type=submit]').click();
  assert.equal((await get(seed.e)).amount,350);
  assert.equal(await p.evaluate(async id=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    return L.balance(L.accounts().find(a=>a.id===id));
  },seed.a),5250);
  await p.keyboard.press('Escape');
  await account.waitFor({state:'detached'});

  await enter({type:'out',amount:18,title:'捷運',account:seed.a});
  await add.waitFor();
  await change(seed.a,{closed:true});
  await add.locator('.le-ok').click();
  assert.ok(await add.isVisible());
  assert.equal(await p.evaluate(async()=>(await import('/chizu/modules/ledger/data.mjs')).pick({}).length),1);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(p.errors,[]);
  console.log('雙頁變更同步、舊表單不可覆寫或刪除、重新開啟可編輯、不可新增到封存帳戶');
});
