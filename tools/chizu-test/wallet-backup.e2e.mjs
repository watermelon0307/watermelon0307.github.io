import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger',size:'phone'});
  p.setDefaultTimeout(60000);
  await p.waitForSelector('.le-wallet');
  const result=await p.evaluate(async()=>{
    const [{store:S},{blobs:B},Z,L,trash,registry,A,K]=await Promise.all(['core/store','core/blobs','modules/ledger/safe','modules/ledger/data','modules/trash/data','core/registry','modules/ledger/assets','modules/ledger/lock'].map(s=>import('/chizu/'+s+'.mjs')));
    const png=await new Promise(ok=>document.createElement('canvas').toBlob(ok));
    const id=await B.put(png,{name:'receipt.png'}),other=await B.put(png,{name:'else.png'});
    const a=L.saveAcc(null,{type:'cash',currency:'TWD',title:'零錢包',now:500});
    const e=L.save({title:'本機購物紀錄',amount:75,category:'shop',receipt:id,note:other,account:a.id});
    S.create('moneyday',{photos:[id],caption:'手帳照片'});
    A.assetSnapshot(L.worth());
    const key='local test fixture', bytes=await Z.sealAll(key,{photos:true});
    const j=await Z.openAll(bytes,key);
    const included=j.files.map(x=>x.id);
    await B.remove(id);S.remove(e.id);
    // 新增和還原任何一筆之前先驗全批。照片損壞也不能覆蓋本機紀錄。
    const faults=[];
    for(const bad of [
      {...j,items:[...j.items,{...e,id:e.id+'_other',date:'2026-02-31'}]},
      {...j,files:[{...j.files[0],body:btoa('this is not an image')}]},
      {...j,files:[...j.files,...j.files]},
      {...j,files:[{...j.files[0],id:other}]},
      {...j,conf:{'ledger.first':-1}}
    ]){
      let failed=false;
      try{await Z.restoreAll(bad);}catch{failed=true;}
      faults.push(failed&&!await B.get(id)&&!!S.peek(e.id).deletedAt);
    }
    const hidden=!trash.dead().some(x=>x.id===e.id);
    const listing=await registry.runTool('list_trash',{}, {source:'user'});
    const res=await Z.restoreAll(j);
    const restored=await B.blob(id),same=restored&&restored.size===png.size&&restored.type===png.type;
    const snap=S.all('assetshot')[0];
    S.remove(e.id);
    const after=S.all('assetshot')[0].net;
    const book=S.create('lbook',{guard:true,me:'a',members:[{id:'a',name:'A'},{id:'b',name:'B'}]});
    await K.setPin('2580');
    let denied=false;
    try{await Z.sealAll(key);}catch{denied=true;}
    await K.drop();
    return {included,hidden,res,same,id,listing,after,before:snap.net,denied,faults};
  });
  assert.deepEqual(result.included,[result.id]);
  assert.equal(result.denied,true);
  assert.deepEqual(result.faults,Array(5).fill(true));
  assert.equal(result.hidden,true);
  assert.doesNotMatch(JSON.stringify(result.listing),/本機購物紀錄/);
  assert.equal(result.res.photos,1);assert.equal(result.res.upd,1);
  assert.equal(result.same,true);
  assert.equal(result.before,425);assert.equal(result.after,425);
  await p.evaluate(()=>location.hash='#/ledger/recycle');
  await p.getByText('本機購物紀錄',{exact:true}).first().waitFor();
  assert.deepEqual(await overflow(p),[]);
  await p.getByRole('button',{name:'放回錢包'}).first().click();
  await p.getByText('目前沒有可以復原的紀錄').waitFor();
  assert.equal(await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('expense').length),1);
  assert.deepEqual(p.errors,[]);
});
