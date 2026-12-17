// Synthetic entries only. The purge may touch only attachments belonging to the
// selected trashed note and its versions after a successful local commit.
import assert from 'node:assert/strict';
import {withNotes} from './notes-fixture.mjs';
const width=Number(process.env.NOTE_WIDTH||390);
const probe=process.env.NOTE_PURGE_PROBE==='1';
async function beforeLaunch(page){
  await page.evaluate(()=>{
    const db=JSON.parse(localStorage.getItem('warmth.notes'));
    const img=id=>({id:'b_'+id,t:'img',src:'img:'+id});
    const ver=(...ids)=>({s:JSON.stringify({title:'先前版本',blocks:ids.map(img)})});
    // Photos also appear in other notebooks, their previous versions, user
    // templates and private trash. None of these four may be collected.
    const active=db.notes[0], remove=db.notes[3];
    remove.del=Date.now()-860000;
    remove.blocks.push(...['sole','shared','private','template','history'].map(img));
    active.blocks.push(img('shared'));
    db.notes[2].blocks.push(img('private'));
    db.tpls.push({id:'tpl1',name:'樣式',blocks:[img('template')]});
    db.vers={probe_0:[ver('history')],probe_3:[ver('old','sole')]};
    db.notes.push({...remove,id:'expired',blocks:[img('expired'),img('shared')],del:Date.now()-31*86400000});
    db.vers.expired=[ver('expired-old')];
    for(const key of ['sole','shared','private','template','history','old','unrelated','expired','expired-old'])
      localStorage.setItem('warmth.notes.img.'+key,'fixture_'+key);
    localStorage.setItem('warmth.notes',JSON.stringify(db));
  });
}
await withNotes({count:6,width,privacy:true,beforeLaunch},async({page,frame})=>{
  const trash=frame.locator('button[aria-label^="最近刪除"].nrow');
  const remove=frame.getByRole('button',{name:'永久刪除',exact:true});
  const read=()=>page.evaluate(()=>{
    const book=JSON.parse(localStorage.getItem('warmth.notes'));
    const photos=['sole','shared','private','template','history','old','unrelated','expired','expired-old'];
    return {ids:book.notes.map(n=>n.id), versions:Object.keys(book.vers||{}),
      kept:photos.filter(k=>localStorage.getItem('warmth.notes.img.'+k)==='fixture_'+k)};
  });
  const initial=await read();
  const dialogs=[];
  let accept=probe;
  page.on('dialog',async dialog=>{
    dialogs.push([dialog.type(),dialog.message()]);
    if(accept)await dialog.accept();
    else await dialog.dismiss();
  });
  await trash.click();
  await remove.waitFor();
  assert.equal(await remove.count(),1);
  await remove.click();
  if(probe) {
    await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('warmth.notes')).notes.some(n=>n.id==='probe_3'));
    console.log(JSON.stringify({dialogs:dialogs.length,after:await read()}));
    return;
  }
  assert.equal(dialogs[0]?.[0],'confirm');
  assert.match(dialogs[0][1],/版本/);
  assert.deepEqual(await read(),initial);
  // The same callback cannot be used to purge a live or locked note.
  await frame.evaluate(()=>{
    const e=WOS.instance();
    e.purge('probe_0'); e.purge('probe_2');
  });
  assert.equal(dialogs.length,1);
  assert.deepEqual(await read(),initial);
  accept=true;
  // Simulate a write failure before the deletion. No picture may be removed.
  await frame.evaluate(()=>{
    const store=Storage.prototype;
    const put=store.setItem,remove=store.removeItem;
    window.fault='write';
    store.setItem=function(key,value){
      if(window.fault==='write'&&String(key).endsWith('warmth.notes'))
        throw new DOMException('test full','QuotaExceededError');
      return put.call(this,key,value);
    };
    store.removeItem=function(key){
      if(window.fault==='remove'&&String(key).endsWith('warmth.notes.img.sole'))
        throw new DOMException('test denied','SecurityError');
      return remove.call(this,key);
    };
  });
  await remove.click();
  assert.equal(dialogs.length,2);
  await frame.locator('[role="status"]').filter({hasText:'未刪除'}).waitFor();
  assert.deepEqual(await read(),initial);
  assert.equal(await remove.count(),1);
  await frame.evaluate(()=>window.fault='remove');
  await remove.click();
  assert.equal(dialogs.length,3);
  await frame.getByRole('alert').filter({hasText:'圖片'}).waitFor();
  const after=await read();
  assert.deepEqual(after,{
    ids:initial.ids.filter(k=>!['probe_3','expired'].includes(k)),versions:['probe_0'],
    kept:['sole','shared','private','template','history','unrelated']
  });
  assert.equal(await remove.count(),0);
  await frame.evaluate(()=>window.fault=null);
  await frame.getByRole('button',{name:'重試',exact:true}).click();
  await frame.getByRole('alert').waitFor({state:'detached'});
  const final={...after,kept:after.kept.slice(1)};
  assert.deepEqual(await read(),final);
  await frame.goto(frame.url(),{waitUntil:'domcontentloaded'});
  await frame.waitForFunction(()=>!!window.WOS?.instance()?.state?.db);
  assert.deepEqual(await read(),final);
  assert.equal(await frame.evaluate(()=>WOS.instance().note('probe_3')??null),null);
  console.log('Confirmed purge, cancel, protected rows, write failure, expiry, references, retry and reload passed at',width);
});
