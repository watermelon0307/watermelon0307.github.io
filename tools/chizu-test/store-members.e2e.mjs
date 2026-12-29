import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

await withBrowser(async ({open})=>{
  const page=await open({path:'/chizu/DEV.md'});
  const results=await page.evaluate(async()=>{
    const {store,ready,flush}=await import('./core/store.mjs');
    const {hasSamples}=await import('./core/samples.mjs');
    await ready;
    const kinds=['note','task','expense','event','chat','open-test'];
    const matches=[];
    function compare(where) {
      const live=store.everything(), trash=store.everything({trash:true});
      const ok=kinds.every(kind=>{
        const eq=(source,flags)=>{
          const rows=source.filter(o=>o.kind===kind);
          const got=store.all(kind,flags);
          return rows.length===got.length && rows.every((r,i)=>r===got[i]);
        };
        return eq(live) && eq(trash,{trash:true}) && eq(live.filter(o=>!o.archived),{archived:false});
      });
      if(!ok||hasSamples()!==live.some(o=>o.sample))throw Error('索引與實際資料不符 '+where);
      matches.push(where);
    }
    compare('空白');
    const data=Array.from({length:300},(_,i)=>({id:'n'+i,kind:kinds[i%kinds.length],title:'測試 '+i,version:3,
      deletedAt:i%7===4?'2026-12-02':null,archived:i%9===0,links:[]}));
    store.importRaw(data);
    compare('匯入');
    store.update('n1',{sample:true});
    compare('標記範例');
    store.remove('n1'); compare('移到垃圾桶');
    store.restore('n1'); compare('放回');
    store.update('n1',{sample:false}); compare('不再是範例');
    store.update('n3',{archived:true});
    store.remove('n2');
    compare('編輯');
    store.undo(); compare('復原');
    store.redo(); compare('重做');
    store.importRaw([{...data[1],kind:'event',version:5},{...data[28],kind:'task',version:6}],{overwrite:true});
    compare('同編號更換類型並保留順序');
    try {
      store.tx('出錯',()=>{
        store.create('task',{id:'t1',title:'不該留下',sample:true});
        store.update('n1',{archived:true});
        store.remove('n20');
        throw Error('中斷');
      });
    } catch {}
    compare('失敗回復');
    if(store.has('t1'))throw Error('沒有回復');
    store.create('task',{title:'甲'});const a=store.lastTx;
    store.create('event',{title:'另一欄的工作'});
    store.create('task',{title:'乙'});const b=store.lastTx;
    if(store.joinRecent('甲乙',[a,b])!==null)throw Error('不該合併另一欄的修改');
    store.create('task',{title:'丙'}); const c=store.lastTx;
    if(!store.joinRecent('乙丙',[b,c]))throw Error('沒有合併');
    if(store.undo()!=='乙丙')throw Error('復原標題錯誤');
    compare('只合併連續的動作');
    if(!store.all('event').some(o=>o.title==='另一欄的工作'))throw Error('錯誤復原');
    await flush();
    return matches;
  });
  assert.equal(results.length,12);
  await page.reload();
  const reloaded=await page.evaluate(async()=>{
    // 刻意在資料回來前查一次，不能一直停在空清單。
    const {db}=await import('./core/db.mjs');
    const prior=db.all.bind(db);
    let allow;
    const gate=new Promise(r=>{allow=r;});
    db.all=async (...args)=>{await gate;return prior(...args)};
    const {store,ready}=await import('./core/store.mjs');
    const before=store.count('task');
    allow(); await ready;
    return {before,after:store.count('task'),actual:store.everything().filter(o=>o.kind==='task').length};
  });
  assert.equal(reloaded.before,0);
  assert.ok(reloaded.after>0);
  assert.equal(reloaded.after,reloaded.actual);
  assert.deepEqual(page.errors,[]);
  console.log('✓ 逐筆核對所有類型、封存、垃圾桶、範例、匯入、更改類型、復原與重新載入');
});
