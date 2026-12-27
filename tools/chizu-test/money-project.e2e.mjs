import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/costs',size:'phone'});
  p.setDefaultTimeout(38000);
  const btn=name=>p.getByRole('button',{name,exact:true}).first();
  await btn('開新專案').waitFor();
  const id=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const L=await import('/chizu/modules/ledger/data.mjs');
    const projectId=store.create('project',{title:'設計協作'}).id;
    const a=L.saveAcc(null,{type:'cash',title:'現金',now:600});
    L.save({projectId,account:a.id,title:'私人代付',amount:50});
    location.hash='#/ledger/costs?id='+projectId;
    return projectId;
  });
  await btn('開獨立專案帳本').click();
  await btn('記成本').waitFor();
  const checks=await p.evaluate(async id=>{
    const [P,C,L,S,I,T]=await Promise.all(['modules/ledger/project-book','modules/ledger/costs','modules/ledger/data','core/store','modules/ledger/import-model','core/time'].map(n=>import('/chizu/'+n+'.mjs')));
    const bookId=P.assignedBook(id).id;
    const e=L.save({bookId,amount:500,title:'圖片',cost:{costKind:'api',model:'A',feature:'插畫',tier:'月付',input:300,output:50,coins:20}});
    L.refund(e,{amount:80});
    L.save({bookId,type:'in',amount:950,title:'訂閱',cost:{costKind:'member',feature:'插畫',tier:'月付'}});
    const account=L.accounts()[0];
    const from=I.toEntries([[T.today(),'運費','38','現金']],{date:0,title:1,amount:2,account:3},{bookId}).out[0];
    let fail=0;
    for(const v of [{account:account.id},{projectId:'wrong'},{type:'move',account:account.id,to:account.id},{id:e.id,bookId:null}]){
      try{L.save({bookId,amount:800,...v});}catch{fail++;}
    }
    const rows=P.projectEntries({id}),sum=C.projectTotals(rows);
    return [fail,L.balance(account),L.total(L.pick()).out,sum.all.net,sum.byModel[0].input,sum.byModel[0].amount,
      sum.features[0].in,sum.tiers[0].out,sum.sales[0].label,JSON.stringify(P.projectTable(rows)).includes('私人代付'),
      P.projectEntries({id,personal:true}).length,P.startBook(id).id===bookId,from.account,from.projectId===id];
  },id);
  assert.deepEqual(checks,[4,550,50,530,300,420,950,420,'會員營收',false,1,true,null,true]);
  await p.getByText('功能損益',{exact:true}).first().waitFor();
  await btn('記成本').click();
  await p.locator('.le-add').waitFor();
  assert.equal(await p.locator('.le-add').getByText('轉帳',{exact:true}).count(),0);
  await p.getByRole('textbox',{name:'對應功能'}).first().fill('畫布');
  await p.locator('.le-amt input').click();
  for(const digit of '30')await p.locator('.le-pad').getByRole('button',{name:digit,exact:true}).click();
  await p.locator('.le-add .le-ok').click();
  await p.getByText('畫布',{exact:true}).first().waitFor();
  for(const ext of ['CSV','Excel']){
    const download=p.waitForEvent('download');
    await btn('匯出 '+ext).click();
    assert.match((await download).suggestedFilename(),/專案損益.*\.(csv|xlsx)$/);
  }
  await btn('看個人帳本的專案標記').click();
  await p.getByText('私人代付',{exact:true}).first().waitFor();
  assert.equal(await p.getByText('功能損益',{exact:true}).count(),0);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
});
