// Exercise both native Blob and structured byte rows with actual IndexedDB.
// No real media, remote sync or photo library access. A forced transaction
// abort must leave the previous metadata, full image and thumbnail together.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  await page.evaluate(()=>WarmthOS.nav('Stage.html'));
  const f=await (await page.locator('.wos-win.top.ready[data-page=Stage] iframe').elementHandle()).contentFrame();
  await f.locator('[data-op=new]').waitFor();
  const result=await f.evaluate(async()=>{
    const db=WarmthAlbum,checks=[];
    const ok=(a,key)=>{if(!a)throw Error(key);checks.push(key);};
    const file=async color=>{
      const c=document.createElement('canvas');c.width=120;c.height=60;
      const g=c.getContext('2d');
      g.fillStyle=color;g.fillRect(0,0,120,60);
      return new File([await new Promise(y=>c.toBlob(y))],'local.png',{type:'image/png'});
    };
    const digest=async b=>{
      if(!b)return '';
      const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()));
      return [b.type,b.size,...bytes].join(',');
    };
    const [one,two]=await Promise.all([file('#196433'),file('#2d56bb')]);
    const a=await digest(one),b=await digest(two);
    const id='art-one';
    await db.all();
    const raw=await new Promise((y,n)=>{
      const r=indexedDB.open('warmth-album');
      r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error);
    });
    const stored=(name,store='blobs')=>new Promise((y,n)=>{
      const r=raw.transaction(store).objectStore(store).get(name);
      r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error);
    });
    try{
      const meta=await db.add(one,{id});
      const original=await stored('o:'+id);
      const native=original instanceof Blob;
      ok(native||original.format==='warmth.album/bytes-1','readable backing');
      ok(await digest(await db.blob('o:'+id))===a,'original');
      ok(await digest(await db.stillSource(id,meta.mt))===a,'visible image');
      const thumb=await digest(await db.archiveThumb(id));
      ok(!!thumb,'archive');
      const originalSize=await db.usage();
      ok(originalSize===one.size+(await db.blob('t:'+id)).size,'usage');
      let duplicates=0;
      try{await db.add(two,{id});}catch{duplicates++;}
      ok(duplicates===1&&await digest(await db.fullBlob(id))===a,'reject duplicate id');
      const mt=meta.mt,real=IDBObjectStore.prototype.put;
      let fault=0;
      IDBObjectStore.prototype.put=function(...values){
        const req=real.apply(this,values);
        if(this.name==='photos'&&values[0].id===id){fault++;this.transaction.abort();}
        return req;
      };
      try{await db.replaceImage(id,two,mt);}catch{}finally{IDBObjectStore.prototype.put=real;}
      ok(fault===1&&(await stored(id,'photos')).mt===mt&&!(await stored('e:'+id))&&
        await digest(await db.archiveThumb(id))===thumb&&await db.usage()===originalSize,'rollback');
      await db.replaceImage(id,two,mt);
      ok(await digest(await db.fullBlob(id))===b&&await digest(await db.blob('o:'+id))===a,'replace');
      ok(!(await db.stillSource(id,mt)),'reject old reference');
      try{await db.replaceImage(id,one,mt);}catch{}
      ok(await digest(await db.fullBlob(id))===b,'stale edit refused');
      await db.revert(id);
      const tiny=await stored('t:'+id);
      ok(tiny?.format==='warmth.album/bytes-1' && tiny.size===tiny.bytes.byteLength &&
        await digest(await db.blob('o:'+id))===a && await digest(await db.archiveThumb(id))===thumb,
        'revert refreshes the thumbnail without a native blob write');
      ok(await digest(await db.fullBlob(id))===a&&!await db.blob('e:'+id),'revert');
      await db.saveEdit(id,two,false);
      ok(await digest(await db.fullBlob(id))===b,'save edit');
      const copy=await db.saveEdit(id,one,true);
      ok(copy.id!==id&&await digest(await db.fullBlob(copy.id))===a,'save copy');
      await db.patch([id],x=>x.priv=true);
      ok(!await db.archiveThumb(id)&&!await db.stillSource(id,db.byId(id).mt),'private denied');
      let denied=false;try{await db.saveEdit(id,one,false);}catch{denied=true;}
      ok(denied,'private edit denied');
      await db.trash([copy.id]);
      ok(!(await db.stillPage()).items.length,'private and trashed hidden');
      const imported=await db.addRemote({...meta,id:'imported',mt:500,priv:false,del:null},one,two);
      ok(await digest(await db.fullBlob(imported.id))===b,'remote format');
      const restored=await db.addRemote({...imported,mt:501},one,null);
      ok(await digest(await db.stillSource(restored.id,501))===a,'remote reversion');
      // A second format may coexist after a browser upgrade.
      const pack={format:'warmth.album/bytes-1',type:one.type,size:one.size,bytes:await one.arrayBuffer()};
      await new Promise((y,n)=>{
        const tx=raw.transaction('blobs','readwrite');
        tx.oncomplete=y;tx.onabort=()=>n(tx.error);
        tx.objectStore('blobs').put(pack,'o:'+restored.id);
      });
      ok(await digest(await db.fullBlob('imported'))===a,'packed read');
      const total=await db.usage();
      await db.setLock('378456');
      await db.trash(id);
      await db.destroy([id,copy.id]);
      ok(await db.usage()<total,'release');
      return {native,checks};
    }finally{raw.close();}
  });
  assert.equal(result.checks.length,21);
  await f.goto(f.url(),{waitUntil:'domcontentloaded'});
  await f.locator('[data-op=new]').waitFor();
  const f2=await f.evaluate(async()=>{
    const db=WarmthAlbum;
    await db.all();
    return [db.byId('imported')?.mt,(await db.fullBlob('imported'))?.type,(await db.stillPage()).items.map(x=>x.id)];
  });
  assert.deepEqual(f2,[501,'image/png',['imported']]);
  console.log('Atomic album',result.native?'Blob and bytes':'bytes',result.checks.length,'checks plus reload');
},{width:390,height:844});
