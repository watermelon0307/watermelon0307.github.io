// Only the disposable test profile is modified. Exercise the public app
// controls and actual IndexedDB transactions, including a late abort.
import {strict as assert} from 'node:assert';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.visible,null,{timeout:45000});
  await page.evaluate(()=>{
    const {db,llm}=YWVecMemApp;
    llm.forceMock=true;
    localStorage.setItem('warmth.gallery.intro','1');
    for(const [i,name] of ['拾月'].entries()){
      const id='room_'+i;
      const data=JSON.stringify({personality:{humor:20+i*30},persona:'這是測試專用的私有設定'});
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,1,1)",id,name,data);
    }
    sessionStorage.setItem('warmth.gallery.char','room_0');
    localStorage.setItem('warmth.gallery',JSON.stringify({hall:'sculpture'}));
    localStorage.setItem('warmth.gallery.perf','static');
    WarmthOS.nav('Gallery.html',{});
  });
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>
    f.src.includes('Gallery.html')&&f.contentWindow?.IGX?.S?.snap?.characterId==='room_0'),null,{timeout:60000});
  const frame=page.frames().find(f=>f.url().includes('Gallery.html'));

  await frame.waitForFunction(()=>window.IG3D && IGX.S.snap?.values?.length,null,{timeout:45000});
  await frame.evaluate(async()=>{
    const {archive:a}=IGX;
    window.allRows=async()=>{
      const names=['coll','snaps','presets','series'];
      const db=await a.db();
      const transaction=db.transaction(names);
      return Object.fromEntries(await Promise.all(names.map(n=>new Promise((res,rej)=>{
        const req=transaction.objectStore(n).getAll();
        req.onsuccess=()=>res([n,req.result]);
        req.onerror=()=>rej(req.error);
      }))));
    };
    window.seed=async(items)=>{
      const db=await a.db();
      await new Promise((res,rej)=>{
        const transaction=db.transaction(['coll','snaps','presets','series'],'readwrite');
        transaction.oncomplete=res;
        transaction.onabort=()=>rej(transaction.error);
        for(const n of ['coll','snaps','presets','series'])transaction.objectStore(n).clear();
        for(const x of items)transaction.objectStore('coll').add(x);
        transaction.objectStore('snaps').add({snapshotId:'S',characterId:'room_0',values:[4,6]});
        transaction.objectStore('presets').add({presetId:'P',galleryType:'sculpture'});
        transaction.objectStore('series').add({id:'series1',name:'展覽'});
      });
    };
    window.saved=(id,extra={})=>({id,artworkId:id,cid:'room_0',artworkName:'作品 '+id,charName:'拾月',
      hall:'sculpture',createdAt:1720000000000,at:1720000000000,snapshotId:'S',presetId:'P',...extra});
    window.failAt=(name,ops,skip=0)=>{
      let armed=true;
      for(const key of ops){
        const call=IDBObjectStore.prototype[key];
        IDBObjectStore.prototype[key]=function(...args){
          const req=call.apply(this,args);
          if(armed&&this.name===name&&skip--===0){
            armed=false;
            req.addEventListener('success',()=>req.transaction.abort(),{once:true});
          }
          return req;
        };
      }
    };
    window.pressSave=async()=>{
      const el=document.getElementById('igtoast');
      el.textContent='';
      IGX.over.favorite();IGX.over.favorite();
      await new Promise(resolve=>{
        const observer=new MutationObserver(()=>{if(el.textContent){observer.disconnect();resolve();}});
        observer.observe(el,{childList:true,subtree:true});
        if(el.textContent){observer.disconnect();resolve();}
      });
      return el.textContent;
    };
  });
  // Old mobile storage, including an ID collision with a newer work.
  // An interrupted migration must leave its source intact and retry once.
  const restored=await frame.evaluate(async()=>{
    const {archive:a}=IGX,key='warmth.gallery.coll';
    const old=[{id:'first',cid:'room_0',name:'原圖',at:11,hall:'sculpture',v:[4,13]},
      {id:'mobile',cid:'room_0',name:'第二件',at:12,hall:'sculpture',v:[14,21]}];
    const raw=JSON.stringify(old);
    await seed([saved('first',{locked:true})]);
    localStorage.setItem(key,raw);
    failAt('coll',['add'],1);
    const before=await a.count().then(()=>false,()=>true);
    const safe=localStorage.getItem(key)===raw&&(await allRows()).coll.length===1;
    const [items,n]=await Promise.all([a.list(),a.count()]);
    // Simulate a lost acknowledgement just after the transaction.
    localStorage.setItem(key,raw);
    const retry=(await a.list()).length;
    const newer=(await a.get('coll','first')).locked;
    const source=localStorage.getItem(key);
    const copies=items.filter(x=>x.legacy).map(x=>[x.name,x.v]);
    return {before,safe,n,retry,newer,source,copies};
  });
  assert.deepEqual(restored,{before:true,safe:true,n:3,retry:3,newer:true,source:null,
    copies:[['原圖',[4,13]],['第二件',[14,21]]]});
  console.log({restored});
  const first=await frame.evaluate(async()=>{
    const family=[saved('first'),saved('second')];
    await seed(family);
    localStorage.setItem('warmth.gallery.no','17');
    const before=await allRows();
    failAt('coll',['add','put']);
    const msg=await pressSave();
    const after=await allRows();
    const rolledBack=JSON.stringify(before)===JSON.stringify(after);
    const next=IGX.archive.peekNo();
    await seed(Array.from({length:60},(_,i)=>saved('item'+i,{createdAt:100+i})));
    const full=await pressSave();
    const kept=(await allRows()).coll;
    await seed([saved('first'),saved('second')]);
    IGX.over.coll();
    return {msg,rolledBack,next,full,preserved:kept.length===60&&kept.every(x=>x.id.startsWith('item'))};
  });
  const action=name=>frame.locator('[data-g="'+name+'"]');
  const work=id=>frame.locator('[data-g=ar-open][data-v="'+id+'"]');
  const waitGrid=()=>frame.waitForFunction(()=>!!document.querySelector('[data-g=ar-multi]'),null,{timeout:30000});
  const remove=async id=>{
    await work(id).click({timeout:30000});
    await action('ar-del').click({timeout:30000});
    await action('ar-del-ok').click({timeout:30000});
    await waitGrid();
  };
  await remove('first');
  const counts=()=>frame.evaluate(async()=>Object.fromEntries(Object.entries(await allRows()).map(([k,v])=>[k,v.length])));
  const shared=await counts();
  await remove('second');
  const orphan=await counts();
  const setup=async()=>{
    await frame.evaluate(async()=>{
      await seed([saved('first'),saved('second')]);
      IGX.settings.open();
    });
    await frame.waitForFunction(()=>document.getElementById('igs-dm')?.textContent.includes('2 件'));
  };
  await setup();
  await frame.evaluate(()=>failAt('presets',['clear']));
  await action('dm-clear').click({timeout:30000});
  await action('dm-clear-ok').click({timeout:30000});
  await action('dm-clear-ok').waitFor({state:'detached'});
  const clear=await counts();
  console.log({first,shared,orphan,clear});
  assert.equal(first.rolledBack,true);
  assert.equal(first.next,18);
  assert.equal(first.preserved,true);
  assert.match(first.full,/60/);
  assert.deepEqual(shared,{coll:1,snaps:1,presets:1,series:1});
  assert.deepEqual(orphan,{coll:0,snaps:0,presets:0,series:1});
  assert.deepEqual(clear,{coll:2,snaps:1,presets:1,series:1});
  // Hold the confirmation open across a second connection's change.
  await action('dm-clear').click();
  await action('dm-clear-ok').waitFor();
  await frame.evaluate(async()=>{
    window.otherWrite=async item=>{
      const d=await new Promise((res,rej)=>{
        const q=indexedDB.open('warmth-gallery',2);
        q.onerror=()=>rej(q.error);
        q.onsuccess=()=>res(q.result);
      });
      try {
        await new Promise((res,rej)=>{
          const t=d.transaction('coll','readwrite');
          t.oncomplete=res;t.onabort=()=>rej(t.error);
          t.objectStore('coll').put(item);
        });
      } finally { d.close(); }
    };
    await otherWrite(saved('later',{locked:true}));
  });
  await action('dm-clear-ok').click();
  await action('dm-clear-ok').waitFor({state:'detached'});
  assert.deepEqual(await counts(),{...clear,coll:3});
  await action('dm-clear').click();
  await action('dm-clear-ok').waitFor();
  assert.equal(await action('dm-clear-ok').isDisabled(),true);
  await frame.locator('#igs-cf input').fill('清空收藏');
  await action('dm-clear-ok').click();
  await action('dm-clear-ok').waitFor({state:'detached'});
  assert.deepEqual(await counts(),{coll:0,snaps:0,presets:0,series:0});

  // Only committed edits can change an item. Selecting 2 works should
  // not re-read a collection or lose keyboard focus to a rebuilt grid.
  await frame.evaluate(async()=>{
    await seed([saved('first'),saved('second')]);
    IGX.over.coll();
  });
  const selectBoth=async()=>{
    if (!await action('ar-bfolder').count()) await action('ar-multi').click();
    await action('ar-bfolder').waitFor();
    for(const id of ['first','second']){
      const item=work(id);
      if (await item.getAttribute('aria-pressed')!=='true') await item.click();
      await frame.waitForFunction(id=>document.querySelector('[data-g=ar-open][data-v="'+id+'"]')?.getAttribute('aria-pressed')==='true',id);
    }
  };
  await action('ar-multi').click();
  await action('ar-bfolder').waitFor();
  await frame.evaluate(()=>{
    window.reads=0;
    const getAll=IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll=function(...args){
      if(this.name==='coll')reads++;
      return getAll.apply(this,args);
    };
  });
  await selectBoth();
  const selectionReads=await frame.evaluate(()=>reads);
  assert.equal(selectionReads,0);
  await action('ar-bseries').click();
  await frame.locator('#iga-bs').fill('空間');
  await frame.evaluate(()=>failAt('coll',['put'],1));
  await action('ar-bseries-new').click();
  await frame.locator('#iga-bs').waitFor({state:'detached'});
  assert.deepEqual(await counts(),clear);
  assert.deepEqual(await frame.evaluate(async()=>(await allRows()).coll.map(x=>x.series||'')),['','']);
  await selectBoth();
  await action('ar-bfolder').click();
  await frame.locator('#iga-bf').fill('範例');
  await frame.evaluate(()=>otherWrite(saved('second',{tags:['同步']})));
  await action('ar-bfolder-ok').click();
  await action('ar-bfolder').waitFor({state:'detached'});
  assert.deepEqual(await frame.evaluate(async()=>(await allRows()).coll.map(x=>[x.folder,x.tags])),
    [['範例',[]],['範例',['同步']]]);
  // A new lock on the second row rolls back deletion of the first.
  await selectBoth();
  await action('ar-bdel').click();
  await frame.evaluate(async()=>{
    const row=await IGX.archive.get('coll','second');
    await otherWrite({...row,locked:true});
  });
  await action('ar-bdel-ok').click();
  await action('ar-bdel-ok').waitFor({state:'detached'});
  assert.deepEqual(await counts(),clear);
  await action('ar-multi').click();
  await action('ar-bfolder').waitFor({state:'detached'});
  await work('first').click();
  const name=frame.locator('[data-f=a-name]');
  await name.waitFor();
  await frame.evaluate(async()=>{
    const row=await IGX.archive.get('coll','first');
    await otherWrite({...row,artworkName:'另一頁修改'});
    await IGX.hook['ar-fav']();
  });
  await frame.waitForFunction(()=>document.querySelector('[data-f=a-name]')?.value==='另一頁修改');
  assert.equal(await frame.evaluate(async()=>(await IGX.archive.get('coll','first')).fav),true);
  await frame.evaluate(async()=>{
    await IGX.archive.del('coll','first');
    IGXarSet('artworkName','舊版修改');
  });
  await frame.waitForFunction(()=>document.getElementById('igtoast')?.textContent.includes('未儲存'));
  assert.equal(await frame.evaluate(()=>IGX.archive.get('coll','first')),null);

  // An interrupted save must still be retryable. A repeated tap while
  // pending creates one new row; exercise sharing and ID collisions too.
  const inserted=await frame.evaluate(async()=>{
    await seed([]);
    const a=IGX.archive;
    localStorage.setItem('warmth.gallery.no','17');
    const message=await pressSave();
    const [first]=(await allRows()).coll;
    const before=await a.get('snaps',first.snapshotId);
    await pressSave();
    const after=await allRows();
    const same=after.coll.every(x=>x.snapshotId===first.snapshotId&&x.presetId===first.presetId);
    IGX.S.snap={...IGX.S.snap,values:IGX.S.snap.values.map(x=>x+1),snapshotId:first.snapshotId};
    await pressSave();
    const changed=await allRows(), last=changed.coll.find(x=>x.no===20);
    return {message,after:after.coll.length,same,forked:last.snapshotId!==first.snapshotId,
      kept:JSON.stringify(before)===JSON.stringify(await a.get('snaps',first.snapshotId)),
      n:changed.coll.length,next:a.peekNo()};
  });
  assert.match(inserted.message,/018/);
  assert.deepEqual({...inserted,message:''},{message:'',after:2,same:true,forked:true,kept:true,n:3,next:21});
  console.log({selectionReads,inserted,staleClear:'preserved',newLock:'preserved'});
  // A normal account switch may occur after the write request but
  // before completion. Check the original transaction, not a new profile.
  const switched=await frame.evaluate(async()=>{
    const a=IGX.archive;
    await a.put('daily',{k:'room_0|20220110',cid:'room_0',day:20220110,img:'old'});
    await a.put('daily',{k:'room_01|20220110',cid:'room_01',day:20220110,img:'neighbor'});
    const day=(await a.daily('room_0')).find(x=>x.day===20220110);
    if(day?.img!=='old'||(await a.daily('room_0')).some(x=>x.cid!=='room_0'))throw Error('daily isolation');
    const n=await a.count();
    const original=IDBObjectStore.prototype.add;
    let outcome='not-called',finished;
    IDBObjectStore.prototype.add=function(){
      const rq=original.apply(this,arguments);
      if (this.name==='coll') {
        const t=this.transaction;
        finished=new Promise(resolve=>{
          t.addEventListener('abort',()=>resolve('aborted'),{once:true});
          t.addEventListener('complete',()=>resolve('committed'),{once:true});
        });
        rq.addEventListener('success',()=>{
          top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'other-profile'}}));
        },{once:true});
      }
      return rq;
    };
    await IGX.over.favorite();
    IDBObjectStore.prototype.add=original;
    if (finished) outcome=await finished;
    return {outcome,n};
  });
  assert.deepEqual(switched,{outcome:'aborted',n:3});
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
