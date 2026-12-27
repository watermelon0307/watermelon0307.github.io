import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/books',size:'phone'});
  p.setDefaultTimeout(60000);
  await p.getByText('還沒有帳本',{exact:true}).first().waitFor();
  const button=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  const route=path=>p.evaluate(path=>{location.hash='#/ledger/'+path;},path);
  const seed=await p.evaluate(async()=>{
    const [{store:S},L]=await Promise.all([import('/chizu/core/store.mjs'),import('/chizu/modules/ledger/data.mjs')]);
    const book=title=>S.create('lbook',{title,me:'owner',members:[{id:'owner',name:'我'}],solo:true,currency:'TWD'}).id;
    const b=book('秘密文具店'),c=book('私密圖書館');
    const acc=L.saveAcc(null,{type:'cash',title:'隨身現金',now:5000});
    const e=L.save({title:'收藏鋼筆',shop:'飛魚',vat:'99990000',amount:1472,bookId:b,account:acc.id});
    L.save({title:'收藏畫冊',amount:222,bookId:c,account:acc.id});
    return {b,c,e:e.id,a:acc.id};
  });
  await route('book/'+seed.b);
  const menu=button('帳本設定');
  await menu.click();
  await p.getByText('設定獨立密碼',{exact:true}).first().click();
  const fields=p.locator('.le-form input[type=password]');
  await fields.first().fill('4826');
  await fields.last().fill('4826');
  await button('設定',p.locator('.le-form')).click();
  const gate=p.locator('.le-gate');
  await gate.waitFor();
  assert.doesNotMatch(await p.locator('body').innerText(),/秘密文具店|收藏鋼筆|1,472/);
  await p.evaluate(async({c})=>{
    const K=await import('/chizu/modules/ledger/lock.mjs');
    await K.setBookPin(c,'3920');
  },seed);
  const inspect=async()=>p.evaluate(async({b,c,e,a})=>{
    const [K,{store:S},L,Z,I,J]=await Promise.all(['modules/ledger/lock','core/store','modules/ledger/data','modules/ledger/safe','modules/ledger/invoice','modules/ledger/report-kit'].map(n=>import('/chizu/'+n+'.mjs')));
    const visible=L.pick({}).map(e=>e.title);
    let blocked=false,locked=false;
    try{await Z.sealAll('test-backup');}catch{blocked=true;}
    try{L.saveAcc(a,{type:'cash',title:'隨身現金',now:L.balance(S.get(a))});}catch{locked=true;}
    return {visible,blocked,locked,safe:J.allowedExpense(S.get(e)),vat:I.shopOfVat('99990000'),
      balance:L.balance(S.get(a)),book:K.bookShut(S.get(b)),other:K.bookShut(S.get(c)),on:K.lock.value.on};
  },seed);
  assert.deepEqual(await inspect(),{visible:[],blocked:true,locked:true,safe:false,vat:'',balance:5000,book:true,other:true,on:false});
  await route('books');
  await p.locator('.le-books').waitFor();
  assert.doesNotMatch(await p.locator('.le-books').innerText(),/秘密文具店|私密圖書館/);
  await p.evaluate(async()=>{(await import('/chizu/modules/ledger/export.mjs')).openExport();});
  await p.getByText('匯出收支',{exact:true}).first().waitFor();
  assert.doesNotMatch(await p.locator('.cz-sheet').first().innerText(),/秘密文具店|私密圖書館|哪一本/);
  await p.reload();
  await p.locator('.le-books').waitFor();
  await route('book/'+seed.b);
  const unlock=async(pin,ok=true)=>{
    await gate.locator('input').fill(pin);
    await button('打開',gate).click();
    if(ok)await gate.waitFor({state:'detached'});
    else await gate.getByText('密碼不對',{exact:true}).waitFor();
  };
  await unlock('3920',false);
  await unlock('4826');
  await menu.waitFor();
  assert.deepEqual(await inspect(),{visible:['收藏鋼筆'],blocked:true,locked:true,safe:true,vat:'飛魚',balance:3528,book:false,other:true,on:false});
  await route('book/'+seed.c);
  await unlock('3920');
  assert.equal((await inspect()).balance,3306);
  const clean=await p.evaluate(async()=>{
    const K=await import('/chizu/modules/ledger/lock.mjs'),Z=await import('/chizu/modules/ledger/safe.mjs');
    const out=await Z.openAll(await Z.sealAll('device-only'),'device-only');
    await K.setPin('6291');
    K.close();
    return out.items.filter(o=>o.kind==='lbook');
  });
  assert.doesNotMatch(JSON.stringify(clean),/"hash"|"salt"|"pin"|"iter"|bookLocks/);
  await gate.getByText('收支上鎖了',{exact:true}).waitFor();
  await gate.locator('input').fill('6291');
  await button('打開',gate).click();
  await gate.getByText('這本帳上鎖了',{exact:true}).waitFor();
  await unlock('6291',false);
  await unlock('3920');
  await menu.waitFor();
  assert.equal((await inspect()).book,true);
  assert.deepEqual(await overflow(p),[]);
  // 匯出、重開、錢包解鎖與個別帳本解鎖的權限彼此獨立。
  const result=await p.evaluate(async({b,c})=>{
    const K=await import('/chizu/modules/ledger/lock.mjs');
    const {store:S}=await import('/chizu/core/store.mjs');
    let refused=false;
    try{await K.dropBookPin(b);}catch{refused=true;}
    await K.dropBookPin(c);await K.drop();
    return {refused,any:K.anySeparate(),old:K.bookShut(S.get(b)),other:K.bookShut(S.get(c))};
  },seed);
  assert.deepEqual(result,{refused:true,any:true,old:true,other:false});
  await route('book/'+seed.b);
  await unlock('4826');
  await menu.waitFor();
  // 同來源另一個分頁送出上鎖通知，必須令這裡已打開的帳本重新要求密碼。
  const second=await p.context().newPage();
  await second.goto(new URL('/__chizu_host.html',p.url()).toString());
  await second.evaluate(()=>localStorage.setItem('cz.ledger.relock','close.test'));
  await gate.waitFor();
  assert.doesNotMatch(await p.locator('body').innerText(),/收藏鋼筆|秘密文具店/);
  await second.close();
  assert.deepEqual(p.errors,[]);
  console.log('✓ 兩本私密帳各自解鎖、錢包密碼隔離、查詢、餘額校正、匯出、分頁再上鎖與重開');
});
