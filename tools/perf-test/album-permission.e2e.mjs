// Real Album controls with a single generated colour and a disposable local lock.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv,context}=await localBrowser();
const errors=[];
try{
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/os/Album.html');
  await page.waitForFunction(()=>window.WarmthAlbum);
  const id='teal';
  await page.evaluate(async id=>{
    const c=document.createElement('canvas');
    c.width=96;c.height=56;
    const g=c.getContext('2d');g.fillStyle='#1f8275';g.fillRect(0,0,96,56);
    await WarmthAlbum.add(await new Promise(r=>c.toBlob(r)),{id,note:'小風鈴'});
  },id);
  const tile=page.locator('.th[data-id=teal]').first();
  await tile.click();
  const viewer=page.locator('.vw.on');
  const act=k=>viewer.locator('[data-v="'+k+'"]').first().click();
  const modal=page.locator('.sheet.on:visible').filter({has:page.locator('.keys')});
  const pad=async digits=>{
    await modal.waitFor();
    for(const n of digits)await modal.locator('[data-k="'+n+'"]').click();
  };
  const proceed=async()=>{
    await act('more');
    await page.locator('.sheet.on [data-a="m:priv"]').click();
    await modal.waitFor();
  };
  const flag=()=>page.evaluate(()=>WarmthAlbum.byId('teal').priv);
  await act('fav');
  await page.waitForFunction(()=>WarmthAlbum.byId('teal').fav===true);
  await proceed();
  await pad('39x');
  await modal.waitFor({state:'hidden'});
  assert.equal(await flag(),false);
  assert.equal(await page.evaluate(()=>WarmthAlbum.hasLock()),false);
  await proceed();
  await pad('324857');
  await modal.getByText('再輸入一次',{exact:true}).waitFor();
  assert.equal(await flag(),false);
  await pad('324857');
  await page.waitForFunction(()=>WarmthAlbum.byId('teal').priv);
  await viewer.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>WarmthAlbum.hasLock()),true);
  assert.equal(await page.evaluate(()=>WarmthAlbum.isUnlocked()),true);
  assert.equal(await page.evaluate(async()=>!!await WarmthAlbum.archiveThumb('teal')),false);
  assert.equal(await page.evaluate(async()=>{
    const verify=WarmthAlbum.permission('teal');
    await verify();
    window.before=verify;
    return !!await WarmthAlbum.fullBlob('teal');
  }),true);
  // A changed credential in a different tab invalidates both the read
  // and the pre-conversion permission even if storage events are delayed.
  const peer=await context.newPage();
  await peer.goto(base+'/offline.html');
  await peer.addScriptTag({url:base+'/os/album-store.js'});
  await peer.evaluate(async()=>{
    if(!await WarmthAlbum.unlock('324857'))throw Error('TEST PIN');
    await WarmthAlbum.setLock('866205');
  });
  await page.waitForFunction(()=>!WarmthAlbum.isUnlocked());
  const check=await page.evaluate(async()=>{
    const db=WarmthAlbum;
    const hidden=!await db.fullBlob('teal');
    let denied=false;
    try{await db.patch('teal',p=>p.priv=false);}catch(e){denied=e.code==='ALBUM_CHANGED';}
    const unlocked=await db.unlock('866205');
    let old=false;
    try{await window.before();}catch(e){old=e.code==='ALBUM_CHANGED';}
    const state=(await db.all()).find(p=>p.id==='teal');
    return {denied,hidden,old,unlocked,private:state.priv,favorite:state.fav};
  });
  assert.deepEqual(check,{hidden:true,denied:true,old:true,unlocked:true,private:true,favorite:true});
  assert.deepEqual(errors,[]);
  console.log('✓',browser.version(),'cancelled move, confirmed PIN, private image, changed lock and stale release');
}finally{await browser.close();srv.close();}
