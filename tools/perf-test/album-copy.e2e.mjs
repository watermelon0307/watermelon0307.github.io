// Two generated colours and a disposable PIN. No device photos or account.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:375,height:810});
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(16500);
  await page.goto(base+'/os/Album.html');
  await page.waitForFunction(()=>window.AL?.S.ready);
  await page.evaluate(async()=>{
    const db=WarmthAlbum;
    const paint=async color=>{
      const c=document.createElement('canvas');
      c.width=76;c.height=54;
      const ctx=c.getContext('2d');
      ctx.fillStyle=color;ctx.fillRect(0,0,c.width,c.height);
      return new Promise(done=>c.toBlob(done));
    };
    await db.setLock('865248');
    await db.add(await paint('#234567'),{id:'ink',priv:true,name:'personal.png',note:'PRIVATE_NOTE',
      tags:['PRIVATE_TAG'],place:'PRIVATE_PLACE',origin:'PRIVATE_ORIGIN'});
    await db.patch('ink',r=>{r.diary='PRIVATE_DIARY';});
    await db.saveEdit('ink',await paint('#347254'),false);
    const abandoned=db.prepareVisibleCopy(db.byId('ink'));
    db.lock();
    if(!await db.unlock('865248'))throw Error('unlock');
    let refused=false;
    try{await abandoned();}catch(e){refused=e.code==='ALBUM_CHANGED';}
    if(!refused)throw Error('reused expired unlock');
    db.lock();
  });
  await page.locator('.al-nav [data-t="albums"]').click();
  await page.locator('.al-tab.on [data-go="sys:private"]').click();
  const pad=page.locator('.sheet.on:visible').filter({has:page.locator('.keys')});
  for(const n of '865248')await pad.locator('[data-k="'+n+'"]').click();
  await page.locator('.pg.on .th[data-id="ink"]').click();
  const action=async yes=>{
    await page.locator('.vw.on [data-v="more"]').first().click();
    await page.locator('.sheet.on [data-a="m:visibleCopy"]').click();
    const msg=page.locator('.sheet.on').filter({hasText:'另存到一般相簿？'});
    assert.match(await msg.innerText(),/無須密碼.*雲端/);
    await msg.locator('[data-x="'+(yes?'1':'0')+'"]').click();
    await msg.waitFor({state:'hidden'});
  };
  await action(false);
  assert.equal(await page.evaluate(async()=>(await WarmthAlbum.all()).length),1);
  await action(true);
  await page.waitForFunction(()=>document.querySelector('#al-toast')?.textContent.includes('已另存一般副本'));
  const records=await page.evaluate(async()=>(await WarmthAlbum.all()).map(x=>x.id));
  assert.equal(records.length,2);
  assert.equal(new Set(records).size,2);
  const result=await page.evaluate(async()=>{
    const db=WarmthAlbum,rows=await db.all();
    const copy=rows.find(x=>x.id!=='ink');
    const original=await db.blob('o:ink');
    const edited=await db.fullBlob('ink');
    db.lock();
    const taken=await db.fullBlob(copy.id);
    const bytes=async b=>String(new Uint8Array(await b.arrayBuffer()));
    return {secret:JSON.stringify(copy).includes('PRIVATE')||copy.name.includes('personal'),
      edited:await bytes(taken)===await bytes(edited),original:await bytes(taken)===await bytes(original),
      protected:db.byId('ink').priv&&!await db.fullBlob('ink'),private:copy.priv};
  });
  assert.deepEqual(result,{secret:false,edited:true,original:false,protected:true,private:false});
  assert.deepEqual(errors,[]);
  console.log('✓ relock invalidates a prepared copy, cancel leaves one photo, confirm keeps only edited bytes without private fields');
}finally{await browser.close();srv.close();}
