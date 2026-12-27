// 索引分批建立時仍能繼續寫筆記。還原備份時，前一輪的快照不得蓋回來。
import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/__chizu_host.html'});
  const result=await p.evaluate(async()=>{
    const [{store,ready},{kinds},S]=await Promise.all(['store','registry','search'].map(name=>import('/chizu/core/'+name+'.mjs')));
    await ready;
    kinds.set('record',{text:o=>o.body});
    kinds.set('receipt',{text:o=>o.body,noSearch:true});
    const note=(id,body)=>({id,kind:'record',body,title:'書籤 '+id});
    store.importRaw([
      note('edit','oldparagraph'),note('hide','secretparagraph'),
      ...Array.from({length:320},(_,n)=>note('bulk'+n,'整理資料與參考筆記'.repeat(100))),
      {...note('money','costamount'),kind:'receipt'}
    ]);
    // 在第一段讓出執行緒時變更資料，不靠指定手機速度或計時器猜測進度。
    let change=null;
    const original=window.requestIdleCallback;
    window.requestIdleCallback=run=>{
      if(change&&!S.searchSig.peek().ready){
        const act=change;
        change=null;
        act();
      }
      return setTimeout(run,0);
    };
    const ids=async s=>(await S.search('"'+s+'"')).map(r=>r.id);
    try{
      const out={};
      change=()=>{
        store.update('edit',{body:'freshparagraph'});
        store.update('hide',{secret:true});
        store.create('record',{id:'added',title:'newparagraph'});
      };
      const first=await S.openSearch();
      out.edited=[!change,first.has('hide'),first.has('money'),await ids('freshparagraph'),await ids('oldparagraph'),await ids('newparagraph')];
      store.importRaw([note('edit','backupone')],{overwrite:true});
      change=()=>store.importRaw([note('edit','backuptwo'),note('loaded','additionalrecord')],{overwrite:true});
      const [second,parallel]=await Promise.all([S.openSearch(),S.openSearch()]);
      out.loaded=[!change,second===parallel,second.has('loaded'),await ids('backuptwo'),await ids('backupone'),await ids('additionalrecord')];
      store.update('edit',{secret:true});
      await S.openSearch();
      out.secret=[second.has('edit'),await ids('backuptwo')];
      store.update('edit',{secret:false,title:'renameonly'});
      out.renamed=await ids('renameonly');
      return out;
    }finally{window.requestIdleCallback=original;}
  });
  assert.deepEqual(result.edited,[true,false,false,['edit'],[],['added']]);
  assert.deepEqual(result.loaded,[true,true,true,['edit'],[],['loaded']]);
  assert.deepEqual(result.secret,[false,[]]);
  assert.deepEqual(result.renamed,['edit']);
  assert.deepEqual(p.errors,[]);
  console.log('建立索引時增修、隱藏與還原備份，舊內容不再命中');
});
