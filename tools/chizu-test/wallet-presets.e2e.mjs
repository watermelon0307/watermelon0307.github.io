import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small'});
  p.setDefaultTimeout(45000);
  p.on('pageerror',e=>console.log(e.message));
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  await p.waitForSelector('.le-wallet');
  const seed=await p.evaluate(async()=>{
    const [L,T,{store:S}]=await Promise.all(['modules/ledger/data','core/time','core/store'].map(x=>import('/chizu/'+x+'.mjs')));
    const a=L.saveAcc(null,{type:'cash',title:'零錢',now:2000});
    const row=L.save({title:'上班公車',amount:32,date:T.addDays(T.today(),-3),type:'out',category:'move',account:a.id,
      shop:'轉運站',reference:'r_1',note:'旅程',invoice:'AB22001234',receipt:'blob_'+'A'.repeat(26),tags:['通勤']});
    L.refund(row,{amount:2});
    return {id:a.id,today:T.today()};
  });
  await p.locator('.le-fab').press('ArrowDown');
  await p.getByText('交易範本',{exact:true}).first().click();
  await p.waitForSelector('.le-presets');
  await p.getByRole('tab',{name:'從舊帳建立'}).click();
  const previous=btn('存為範本 · 上班公車');
  await previous.click();
  await btn('儲存範本').click();
  await p.getByRole('tab',{name:'已儲存'}).click();
  await btn('套用範本 · 上班公車').click();
  await p.waitForSelector('.le-add');
  const records=()=>p.evaluate(async()=>{
    const [{store:S},Z,A]=await Promise.all(['core/store','modules/ledger/safe','modules/ledger/ai-access'].map(x=>import('/chizu/'+x+'.mjs')));
    const x=S.all('moneytemplate')[0],rows=S.all('expense');
    return {x,count:rows.length,entry:rows.find(e=>!e.reference&&!e.refundOf),
      toolAllowed:x&&A.toolAllows(x),backup:x&&Z.backupRows().some(o=>o.id===x.id)};
  });
  const before=await records();
  assert.equal(before.count,2);
  assert.equal(before.toolAllowed,false);assert.equal(before.backup,true);
  assert.doesNotMatch(JSON.stringify(before.x),/旅程|AB22001234|blob_|r_1/);
  await btn('記下來').click();
  await p.locator('.le-add').waitFor({state:'detached'});
  const saved=await records(),e=saved.entry;
  assert.equal(saved.count,3);assert.equal(e.date,seed.today);assert.equal(e.title,'上班公車');
  assert.equal(e.account,seed.id);assert.equal(e.amount,32);assert.equal(e.shop,'轉運站');assert.deepEqual(e.tags,['通勤']);
  assert.ok(!e.receipt&&!e.reference&&!e.refundOf&&!e.invoice&&!e.note);
  await btn('修改範本 · 上班公車').click();
  await p.getByRole('textbox',{name:'交易名稱'}).fill('回程公車');
  await p.getByRole('switch',{name:'保留金額'}).click();
  await btn('儲存範本').click();
  await p.getByText('自填金額',{exact:true}).waitFor();
  await btn('移除範本 · 回程公車').click();
  await btn('移除',p.getByRole('dialog')).click();
  await p.getByText('還沒有交易範本',{exact:true}).waitFor();
  assert.equal((await records()).count,3);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('長按選單、從舊帳建立、日期、預填、排除憑證與退款、編輯金額選項及移除都通過');
});
