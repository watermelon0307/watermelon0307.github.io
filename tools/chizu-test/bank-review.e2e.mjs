import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/match',size:'small'});
  p.setDefaultTimeout(25000);
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  const go=page=>p.evaluate(path=>location.hash='#/ledger/'+path,page);
  const row=name=>p.locator('.le-check-row').filter({hasText:name}).first();
  const data=()=>p.evaluate(async()=>{
    const [L,R]=await Promise.all(['data','review-data'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
    const a=L.accounts().find(x=>x.title==='測試卡');
    const x=L.total(L.pick({}));
    return [R.pending().length,L.balance(a),x.in,x.out];
  });
  await btn('加帳戶').waitFor();
  const day=await p.evaluate(async()=>{
    const [L,T]=await Promise.all(['modules/ledger/data','core/time'].map(n=>import('/chizu/'+n+'.mjs')));
    const a=L.saveAcc(null,{type:'bank',title:'測試卡',now:10000});
    L.saveAcc(null,{type:'cash',title:'現金',now:0});
    L.save({account:a.id,type:'out',title:'鉛筆',amount:100,category:'shop'});
    return T.today();
  });
  await btn('需要核對').click();
  await btn('已標記').waitFor();
  await btn('已核對').click();
  await p.locator('.le-verify-row').waitFor({state:'detached'});
  const [f]=await Promise.all([p.waitForEvent('filechooser'),btn('比對銀行流水').click()]);
  await f.setFiles({name:'支出.csv',mimeType:'text/csv',buffer:Buffer.from('日期,名稱,金額,類型,分類\n'+day+',鉛筆,100,支出,購物\n'+day+',資料夾,235,支出,購物')});
  await p.locator('.le-preview').last().waitFor();
  assert.equal(await p.locator('.le-preview').count(),2);
  assert.match(await p.locator('.le-preview').first().innerText(),/疑似重複/);
  await btn('存到待確認').click();
  await p.locator('.le-import').waitFor({state:'detached'});
  assert.deepEqual(await data(),[1,9900,0,100]);
  await p.reload();
  await p.getByRole('button',{name:/待確認 1 筆/}).first().click();
  await btn('編輯',row('資料夾')).click();
  await p.getByLabel('草稿金額',{exact:true}).fill('200');
  await btn('儲存草稿').click();
  await row('資料夾').getByText('$200',{exact:true}).first().waitFor();
  await btn('確認入帳',row('資料夾')).click();
  await p.locator('.le-check-row').waitFor({state:'detached'});
  assert.deepEqual(await data(),[0,9700,0,300]);
  const guard=await p.evaluate(async()=>{
    const [L,R]=await Promise.all(['data','review-data'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
    const a=L.accounts().find(x=>x.title==='測試卡'),b=L.accounts().find(x=>x.title==='現金');
    const [r]=R.enqueue([
      {type:'out',title:'可忽略',amount:21,category:'shop',account:a.id},
      {type:'out',title:'鉛筆',amount:105,category:'shop',account:a.id},
      {type:'out',title:'轉出',amount:500,account:a.id,transferHint:true},
      {type:'in',title:'轉入',amount:500,account:b.id,transferHint:true}
    ],'bank');
    R.saveDraft(r.id,{amount:25});
    try{R.post([r.id],{expected:new Set([r])});}catch(e){return e.message;}
  });
  assert.match(guard,/變更/);
  assert.deepEqual(await overflow(p),[]);
  await btn('合併轉帳').click();await btn('合併為轉帳').click();
  await p.locator('.le-check-row').filter({hasText:'轉入'}).waitFor({state:'detached'});
  assert.deepEqual(await data(),[2,9200,0,300]);
  await p.getByRole('button',{name:/只補手續費/}).click();await btn('記錄手續費').click();
  await row('鉛筆').waitFor({state:'detached'});
  assert.deepEqual(await data(),[1,9195,0,305]);
  await btn('忽略').click();
  await p.locator('.le-check-row').waitFor({state:'detached'});
  await go('recycle');
  await btn('放回錢包').waitFor();
  assert.equal(await p.locator('.le-recycle .le-row').count(),1);
  await btn('放回錢包').click();
  assert.deepEqual(await data(),[1,9195,0,305]);
  await go('import');
  await btn('批量記帳').or(p.getByRole('button',{name:/批量記帳.*手動/})).first().click();
  await p.locator('.le-bat').waitFor();
  await btn('存到待確認').waitFor();
  assert.deepEqual(p.errors,[]);
});
