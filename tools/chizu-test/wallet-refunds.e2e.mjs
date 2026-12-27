import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

await withBrowser(async({open})=>{
  const page=await open({size:'phone',path:'/chizu/#/ledger'});
  await page.waitForSelector('.le-wallet',{timeout:60000});
  const out=await page.evaluate(async()=>{
    const [L,I,C,B,{store:S},T,{ledgerTools},{recover}]=await Promise.all(['modules/ledger/data','modules/ledger/io',
      'modules/ledger/columns','modules/ledger/statements','core/store','core/time','modules/ledger/tools','modules/ledger/recycle'].map(u=>import('/chizu/'+u+'.mjs')));
    const rows=B.table([['日期','名稱','收支','金額','交易編號','原交易編號','交易狀態'],
      ['2026-10-01','書店','支出','100','T1','','已退款'],
      ['2026-10-02','退款','退款','100','T2','T1','退款成功']]);
    I.saveBatch(I.toEntries(rows.slice(1),C.mapFields(rows[0])).out);
    const list=L.pick({}),a=list.find(e=>e.type==='out');
    const answer={count:list.length,net:L.total(list).net,refund:L.refunded(a.id),dropped:L.drop(a)};
    const e=L.save({date:T.addDays(T.today(),-1),amount:200,title:'課外書',category:'study',currency:'TWD'});
    const run=(name,args)=>ledgerTools.find(t=>t.name===name).run(args);
    const errors=[];
    async function deny(fn){
      try{await fn();errors.push('missed');}catch(e){errors.push(e.message);}
    }
    const r=L.refund(e,{amount:140});
    await deny(()=>L.refund(e,{amount:61}));
    await deny(()=>L.save({...e,amount:139}));
    await deny(()=>L.save({...e,currency:'JPY'}));
    await deny(()=>L.save({...r,amount:201}));
    await deny(()=>L.save({...e,type:'in'}));
    await deny(()=>run('refund_expense',{id:e.id,amount:0.1}));
    await deny(()=>run('refund_expense',{id:e.id,amount:1,date:T.addDays(T.today(),-2)}));
    await deny(()=>run('delete_expenses',{ids:[e.id]}));
    L.drop(r);L.refund(e,{amount:100});recover(S.get(r.id));
    answer.over=!!S.peek(r.id).deletedAt;
    L.save({...e,amount:300});recover(S.get(r.id));
    answer.refunded=L.refunded(e.id);
    const fx=L.save({amount:1.215,title:'外幣',currency:'KWD'});
    await run('refund_expense',{id:fx.id,amount:1.214});
    await deny(()=>run('refund_expense',{id:fx.id,amount:0.002}));
    return {...answer,fx:L.refunded(fx.id),errors};
  });
  assert.equal(out.count,2);assert.equal(out.net,0);assert.equal(out.refund,100);
  assert.equal(out.dropped,false);assert.equal(out.over,true);assert.equal(out.refunded,240);
  assert.equal(out.fx,1.214);
  assert.equal(out.errors.length,9);assert.ok(out.errors.every(x=>x&&!/missed|undefined|not a function/.test(x)),out.errors.join(', '));
  assert.deepEqual(page.errors,[]);
  console.log('✓ 同檔沖銷、超額拒絕、日期限制、關聯刪改、回收站復原與三位小數');
});
