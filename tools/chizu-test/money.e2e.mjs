// 五入口、分筆預覽、資產卡、借還與報銷。只用瀏覽器的臨時資料庫。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger',size:'phone'});
  p.setDefaultTimeout(75000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.waitForSelector('.le-wallet');
  const db=fn=>p.evaluate(`Promise.all(['modules/ledger/data','core/store','core/time','modules/ledger/due-data','modules/ledger/read','modules/ledger/reports'].map(k=>import('/chizu/'+k+'.mjs'))).then(([L,{store:S},T,D,R,Q])=>(${fn})({L,S,T,D,R,Q}))`);
  const bar=p.locator('.le-bottom'), button=(name,r=p)=>r.getByRole('button',{name,exact:true});
  const nav=async(name,where)=>{await button(name,bar).click();await p.waitForSelector(where);};
  assert.deepEqual(await bar.locator('button:not(.le-fab)').allTextContents(),['首頁','帳單','分析','資產','我的']);
  assert.equal(await p.locator('.sh-bar').count(),0);
  assert.equal(await db(({S})=>S.count('expense')),0);
  const demo='今天午餐120元，搭車45元，買了一杯65元的奶茶。';
  const rows=await db(({R})=>[R.readMany('今天午餐120元，搭車45元，買了一杯65元的奶茶。').map(x=>[x.title,x.amount,x.category]),R.readMany('週五要買書380元'),R.readMany('明天要付房租1200元')]);
  assert.deepEqual(rows,[[['午餐',120,'food'],['搭車',45,'move'],['奶茶',65,'drink']],[],[]]);
  const pos=await p.locator('.le-fab').boundingBox();
  await p.mouse.move(pos.x+23,pos.y+22);await p.mouse.down();
  await p.getByText('AI 記帳',{exact:true}).waitFor();await p.mouse.up();
  assert.equal(await p.locator('.le-add').count(),0);
  await p.getByText('AI 記帳',{exact:true}).click();
  const input=p.locator('.le-smart input');
  await input.fill(demo);await input.press('Enter');
  await p.waitForSelector('.le-bat');
  assert.equal(await p.locator('.le-bat li').count(),3);
  assert.match(await p.locator('.le-bat footer').innerText(),/\$230/);
  assert.equal(await db(({S})=>S.count('expense')),0);
  await button('確認記帳').click();
  await p.locator('.le-bat').waitFor({state:'hidden'});
  await p.locator('.le-smart').waitFor({state:'hidden'});
  assert.equal(await db(({L})=>L.total(L.pick()).out),230);
  await nav('帳單','.le-day');
  const balances=await db(({L,S,D})=>{
    const a=L.saveAcc(null,{title:'現金',type:'cash',now:1000});
    const bank=L.saveAcc(null,{title:'銀行',type:'bank',now:0});
    const res=[];
    for (const direction of ['lend','borrow']){
      const loan=D.recordLoan({direction,person:'小凱',amount:300,account:a.id});
      res.push([L.balance(a),L.balance(loan),L.worth().n,L.total(L.pick()).net]);
      D.repay(loan.id,{amount:120,account:a.id});
      res.push([L.balance(a),L.balance(loan),L.worth().n,L.total(L.pick()).net]);
      let denied=false;
      try{D.repay(loan.id,{amount:181,account:a.id});}catch{denied=true;}
      res.push(denied);
      D.repay(loan.id,{amount:180,account:a.id});
    }
    const e=L.save({title:'車票',amount:400,account:a.id,category:'move'});
    D.saveClaim(e.id,{amount:350,recipient:'社團',sent:true});
    L.refund(e,{amount:70});
    D.reimburse(e.id,{amount:100,account:bank.id});
    res.push(D.claimOf(S.get(e.id)));
    let blocked=false;
    try{D.reimburse(e.id,{amount:231,account:bank.id});}catch{blocked=true;}
    res.push(blocked);
    D.reimburse(e.id,{amount:230,account:bank.id});
    res.push([D.claimOf(S.get(e.id)).stage,L.balance(a),L.balance(bank),L.total(L.pick()).out,L.total(L.pick()).in]);
    return res;
  });
  assert.deepEqual(balances,[
    [700,300,1000,-230],[820,180,1000,-230],true,[1300,-300,1000,-230],[1180,-180,1000,-230],true,
    {amount:350,paid:100,available:230,left:230,stage:'部分入帳'},true,['已入帳',670,330,230,0]]);
  await nav('資產','.le-stack');
  await p.locator('.le-stack .le-tile').first().click();await p.waitForSelector('.le-acc-h .is-art');
  await nav('資產','.le-asset-links');await button('借還與報銷').click();await p.waitForSelector('.le-dues');
  await p.getByRole('tab',{name:'報銷',exact:true}).click();
  await p.getByText('已入帳',{exact:true}).first().waitFor();
  await nav('我的','.le-profile');
  await button('暗黑').click();await p.waitForSelector('.le-night');await nav('分析','.le-links');
  assert.equal(await p.locator('.le-night').count(),1);
  await nav('首頁','.le-wallet');await button('快速記帳',bar).click();await p.waitForSelector('.le-add');
  assert.deepEqual(errors,[]);
  assert.equal((await overflow(p)).length,0);
  console.log('✓ 五個入口、AI 記帳確認、資產堆疊、借出借入、分次還款、部分退款與報銷、主題');
});
