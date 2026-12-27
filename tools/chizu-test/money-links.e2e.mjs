import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger',size:'phone'});
  await p.waitForSelector('.le-wallet');
  const result=await p.evaluate(async()=>{
    const [L,{store},R,Z]=await Promise.all(['modules/ledger/data','core/store','modules/ledger/recycle','modules/ledger/safe'].map(n=>import('/chizu/'+n+'.mjs')));
    const a=L.saveAcc(null,{type:'bank',title:'儲蓄',bank:{last4:'6288'},now:3000});
    const b=L.saveAcc(null,{type:'bank',title:'旅費',now:200});
    const before=()=>[L.balance(a),L.balance(b),L.total(L.pick()).net];
    const entries=[],snapshot=()=>entries.push(before());
    const move=L.moveWithFee({account:a.id,to:b.id,currency:a.currency,title:'轉帳',amount:500},{fee:3});
    snapshot();
    L.moveWithFee({...move,amount:600},{fee:5});
    snapshot();
    const record=L.save({account:b.id,type:'in',category:'pay',title:'平台收入',amount:900});
    const fee=L.save({account:b.id,type:'out',title:'平台費',category:'fee',amount:15,incomeFeeFor:record.id});
    snapshot();
    const cost=L.save({account:a.id,type:'out',category:'shop',title:'採買',amount:100});
    const extra=L.save({account:a.id,type:'out',title:'帳戶手續費',category:'fee',amount:2,bankFeeFor:cost.id});
    snapshot();
    const blocked=[];
    for(const change of [{...record,account:a.id},{...cost,type:'in'},{...fee,amount:901},{...extra,type:'move',to:b.id}]){
      try{L.save(change);blocked.push(false);}catch{blocked.push(true);}
    }
    for(const parent of [record,cost,move]){
      if(!L.drop(parent))throw Error('無法刪除相關紀錄');
      snapshot();
    }
    R.recover(fee);
    snapshot();
    for(const parent of [record,cost,move])R.recover(parent);
    snapshot();
    const partial=L.refund(extra,{amount:1});
    blocked.push(!L.drop(cost));
    snapshot();
    L.drop(partial);
    snapshot();
    const clean={...a,id:'account_'+'K'.repeat(26),pan:'secret',bank:{last4:'0824',password:'secret'},look:{art:6,key:'secret'}};
    const saved=Z.putAll({items:[clean],conf:{'ledger.aiBooks':['*'],'ledger.veil':true}});
    const valid=store.peek(clean.id);
    return {entries,blocked,saved,valid};
  });
  assert.deepEqual(result.entries,[
    [2497,700,-3],[2395,800,-5],[2395,1685,880],[2293,1685,778],
    [2293,800,-107],[2395,800,-5],[3000,200,0],[3000,200,0],
    [2293,1685,778],[2294,1685,779],[2293,1685,778]
  ]);
  assert.deepEqual(result.blocked,[true,true,true,true,true]);
  assert.equal(result.saved.add,1);
  assert.equal(result.valid.bank.last4,'0824');
  assert.doesNotMatch(JSON.stringify(result.valid),/secret/);
  assert.deepEqual(p.errors,[]);
});
