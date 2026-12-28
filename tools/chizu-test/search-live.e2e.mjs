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
      // 大量同名筆記都在其他資料夾，不能先截斷結果才檢查範圍。
      const old='2002-01-12T09:00:00+08:00';
      store.importRaw([
        ...Array.from({length:260},(_,n)=>({...note('outside'+n,'同一件事'),title:'專案預算',updatedAt:old})),
        {...note('inFolder','專案預算'),updatedAt:old},
        {...note('hidden','專案預算'),secret:true,updatedAt:old}
      ]);
      const within=o=>o.id==='inFolder'||o.id==='hidden';
      out.folder=(await S.search('專案預算',{limit:80,filter:within})).map(r=>r.id);
      out.justFilter=(await S.search('before:2003',{limit:1,filter:within})).map(r=>r.id);
      // 不讓最新一篇筆記的時間代表今天。連未來才改過的匯入檔也不應改變「本週」的分界。
      store.importRaw([{...note('future','irrelevant'),updatedAt:'2199-12-25T10:00:00+08:00'}]);
      store.create('record',{id:'realToday',title:'todaykeyword'});
      out.today=(await S.search('todaykeyword after:今天')).map(r=>r.id);
      return out;
    }finally{window.requestIdleCallback=original;}
  });
  assert.deepEqual(result.edited,[true,false,false,['edit'],[],['added']]);
  assert.deepEqual(result.loaded,[true,true,true,['edit'],[],['loaded']]);
  assert.deepEqual(result.secret,[false,[]]);
  assert.deepEqual(result.renamed,['edit']);
  assert.deepEqual(result.folder,['inFolder']);
  assert.deepEqual(result.justFilter,['inFolder']);
  assert.deepEqual(result.today,['realToday']);
  assert.deepEqual(p.errors,[]);
  console.log('建立索引時增修、隱藏與還原備份，舊內容不再命中，資料夾內的搜尋範圍與今天的日期正確');

  const screen=await open({path:'/chizu/#/today',size:'phone'});
  await screen.waitForSelector('.cz-page');
  const notes=await screen.evaluate(async()=>{
    const [{store},{makeNote},{mdToBlocks}]=await Promise.all(['core/store','modules/notes/data','fmt/md'].map(n=>import('/chizu/'+n+'.mjs')));
    const folderId=store.create('folder',{title:'讀書筆記'}).id;
    const note=(title,text,folder=folderId)=>makeNote({title,blocks:mdToBlocks(text,{keepTitle:true}).blocks,folderId:folder}).id;
    for(let i=0;i<7;i++)note('平常記錄'+i,'參考資料');
    const first=note('舊筆記','藍色月台 alphastation');
    const next=note('新筆記','一起散步');
    const other=note('另外的筆記','同日 alphastation',null);
    location.hash='#/notes/folder/'+folderId;
    return {first,next,other,folderId};
  });
  const rows=screen.locator('.nt-list .nt-row');
  const only=async id=>{
    await screen.waitForFunction(id=>{
      const all=document.querySelectorAll('.nt-list .nt-row');
      return all.length===1&&all[0].dataset.nid===id;
    },id,{timeout:6000});
    assert.equal(await rows.first().getAttribute('data-nid'),id);
  };
  await screen.fill('.nt-find input','alphastation');
  await only(notes.first);
  await screen.evaluate(async({first,next})=>{
    const {setBlocks}=await import('/chizu/modules/notes/data.mjs');
    const {mdToBlocks}=await import('/chizu/fmt/md.mjs');
    const edit=(id,s)=>setBlocks(id,mdToBlocks(s,{keepTitle:true}).blocks);
    edit(first,'另有安排');
    edit(next,'換個月台 alphastation');
  },notes);
  await only(notes.next);
  assert.ok(!(await rows.first().innerText()).includes('藍色月台'));
  await screen.evaluate(async({next,other,folderId})=>{
    const {store}=await import('/chizu/core/store.mjs');
    store.tx('換資料夾',()=>{
      store.update(next,{folderId:null});
      store.update(other,{folderId});
    });
  },notes);
  await only(notes.other);
  await screen.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.update(id,{secret:true}),notes.other);
  await screen.getByText('沒有符合的筆記',{exact:true}).waitFor({timeout:6000});
  assert.equal(await rows.count(),0);
  assert.equal(await screen.inputValue('.nt-find input'),'alphastation');

  // 關鍵字超出首段摘要，巢狀表格、圖說與音訊標記也要能搜尋。摘要不重複當成正文。
  const nested=await screen.evaluate(async()=>{
    const [{store},S,{makeNote,setBlocks}]=await Promise.all(['core/store','core/search','modules/notes/data'].map(n=>import('/chizu/'+n+'.mjs')));
    const blocks=[
      {type:'paragraph',content:'散步紀錄'.repeat(88)},
      {type:'columns',cols:[{blocks:[{type:'table',rows:[['物品','單價'],['海**鹽**明信片','45']]}]},{blocks:[{type:'image',caption:'車站合影'}]}]},
      {type:'audio',title:'雨後',marks:[{text:'公園鳥鳴'}]}
    ];
    const id=makeNote({title:'週末出遊',blocks}).id;
    const find=async q=>(await S.search('"'+q+'"',{kinds:['note']})).some(x=>x.id===id);
    const got=await Promise.all(['海鹽明信片','車站合影','公園鳥鳴'].map(find));
    setBlocks(id,[{type:'paragraph',content:'月台汽笛'}]);
    got.push(await find('公園鳥鳴'),await find('月台汽笛'));
    // 早期備份中可能有未更新的摘要。只收錄可見的最新版正文。
    store.update(id,{excerpt:'過期摘要'});
    got.push(await find('過期摘要'),await find('月台汽笛'));
    const legacy=store.create('note',{title:'純文字匯入',excerpt:'原文只剩摘要'}).id;
    got.push((await S.search('"原文只剩摘要"')).some(x=>x.id===legacy));
    return got;
  });
  assert.deepEqual(nested,[true,true,true,false,true,false,true,true]);
  assert.deepEqual(screen.errors,[]);
  console.log('輸入框保留搜尋詞，內容對調、交換資料夾與上鎖後結果同步更新');
});
