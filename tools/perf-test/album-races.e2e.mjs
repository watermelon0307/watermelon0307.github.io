// Real, ephemeral browser stores only. Both documents start with a public colour swatch.
// The second document represents a paused tab that has not seen a storage notification yet.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser();
const errors=[];
try{
  const stale=await context.newPage();
  for(const p of [page,stale]){
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(base+'/offline.html');
    if(p===stale)await p.evaluate(()=>window.addEventListener('storage',event=>event.stopImmediatePropagation(),true));
    await p.addScriptTag({url:base+'/os/album-store.js'});
  }
  await page.evaluate(async()=>{
    const db=WarmthAlbum;
    const canvas=document.createElement('canvas');canvas.width=60;canvas.height=44;
    const g=canvas.getContext('2d');g.fillStyle='#74a8cc';g.fillRect(0,0,60,44);
    const src=await new Promise(resolve=>canvas.toBlob(resolve));
    for(const id of ['note','tag','restore','destroy','copy','edit','gone','atomic','other','url']){
      await db.add(src,{id,note:'orig'});
    }
    await db.trash('restore');
    await db.setLock('102938');
  });
  await stale.evaluate(async()=>{
    const db=WarmthAlbum;
    await db.all();
    window.rows=Object.fromEntries((await db.all()).map(p=>[p.id,p]));
    window.raw=await db.fullBlob('copy');
    await db.url('url');
  });
  await page.evaluate(async()=>{
    const db=WarmthAlbum;
    await db.patch(['note','tag','copy','url','atomic'],p=>{p.priv=true;p.note='new';});
    await db.patch('edit',p=>{p.note='changed';});
    await db.restore('restore');
    await db.trash(['gone','destroy']);
    await db.destroy(['gone','destroy']);
  });
  const result=await stale.evaluate(async()=>{
    const db=WarmthAlbum,errs={};
    async function attempt(k,fn){try{await fn();errs[k]='ok';}catch(e){errs[k]=e.code||e.name;}}
    await attempt('url',async()=>{if(!await db.url('url'))throw Error('not visible');});
    await attempt('note',()=>db.put({...rows.note,fav:true}));
    await attempt('tag',()=>db.patch('tag',p=>p.tags.push('todo')));
    await attempt('edit',()=>db.put({...rows.edit,stars:2}));
    await attempt('gone',()=>db.put({...rows.gone,fav:true}));
    await attempt('destroy',()=>db.patch('destroy',p=>{p.note='text';}));
    await attempt('copy',()=>db.saveEdit('copy',raw,true));
    await attempt('restore',()=>db.destroy('restore'));
    await attempt('atomic',()=>db.put([{...rows.other,fav:true},{...rows.atomic,fav:true}]));
    return errs;
  });
  await page.reload();
  await page.addScriptTag({url:base+'/os/album-store.js'});
  const after=await page.evaluate(async()=>{
    const db=WarmthAlbum,rows=await db.all();
    return {n:rows.length,priv:rows.filter(p=>p.priv).map(p=>p.id).sort(),
      original:db.byId('edit')?.note,deleted:['gone','destroy'].every(id=>!db.byId(id)),
      restored:!!db.byId('restore')&&!db.byId('restore')?.del,partial:!!db.byId('other')?.fav,
      exposed:!!await db.archiveThumb('note'),visible:(await db.stillPage()).items.map(p=>p.id).sort()};
  });
  console.log(browser.version(),result,after);
  assert.deepEqual(after,{n:8,priv:['atomic','copy','note','tag','url'],original:'changed',deleted:true,
    restored:true,partial:false,exposed:false,visible:['edit','other','restore']});
  assert.ok(Object.values(result).every(x=>x!=='ok'));
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
