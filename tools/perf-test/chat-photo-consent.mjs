import assert from 'node:assert/strict';

// Real storage and UI, no external service. Delay one lookup and interrupt a
// send before the model so we can inspect exactly what a retry would share.
export async function verifyPhotoConsent(frame) {
  await frame.evaluate(async()=>{
    await WOS.loadScript('album-store.js');
    const db=WarmthAlbum;
    await db.all();
    await db.setLock('124789');
    const canvas=document.createElement('canvas');
    const add=async(id,size)=>{
      canvas.width=size;
      const blob=await new Promise(done=>canvas.toBlob(done,'image/png'));
      await db.add(blob,{id,at:Date.now()-size*86400000,name:'色票 '+id,note:'私下的備註 '+id});
    };
    await add('sample1',80);
    await add('sample2',120);
    const i=WOS.instance(), kit=i.__xpKit, api=WOS.api,upload=kit.upload;
    const log=window.photoLog={uploads:0,lookups:0,posts:[],delayed:[]};
    kit.upload=async blob=>{log.uploads++;return upload(blob);};
    WOS.api=function(path,options){
      if(path.includes('/photo-context?')){
        log.lookups++;
        return new Promise(done=>log.delayed.push(()=>done({lines:[{id:'old',t:'太遲的回覆'}]})));
      }
      if(path.endsWith('/messages')&&options?.body?.images) {
        log.posts.push(options.body);
        return Promise.reject(Error('連線中斷'));
      }
      return api.apply(this,arguments);
    };
  });
  const show=async()=>{
    await frame.evaluate(()=>{
      const i=WOS.instance();
      i.__pics.open(i.state.who,'');
    });
    await frame.locator('.pk-sheet.xp-in').waitFor();
  };
  const pick=async id=>{
    await frame.click('.pk-sheet [data-x="lib"]');
    await frame.click('.pk-lib.xp-in [data-id="'+id+'"]');
    await frame.click('.pk-lib.xp-in [data-x="ok"]');
  };
  const sheet=frame.locator('.pk-sheet.xp-in'),toggle=sheet.locator('.pk-sw');
  const submit=sheet.locator('[data-x="send"]');
  const state=()=>frame.evaluate(()=>{
    const {uploads,lookups,posts}=photoLog;
    return {uploads,lookups,posts:posts.length};
  });
  const zero={uploads:0,lookups:0,posts:0};
  await show();
  await frame.evaluate(()=>{
    const read=WarmthAlbum.fullBlob;
    WarmthAlbum.fullBlob=async id=>{
      const blob=await read(id);
      WarmthAlbum.fullBlob=read;
      return new Promise(done=>{photoLog.finish=()=>done(blob);});
    };
  });
  await pick('sample1');
  await frame.waitForFunction(()=>!!photoLog.finish);
  await frame.locator('.pk-lib').press('Escape');
  await frame.evaluate(()=>photoLog.finish());
  await frame.locator('.pk-lib').waitFor({state:'detached'});
  assert.equal(await sheet.locator('.pk-c img').count(),0,'cancelled file must not be added');
  await pick('sample1');
  await toggle.waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  assert.deepEqual(await state(),zero);
  await sheet.locator('#xp-cap').fill('保留說明');
  await frame.evaluate(()=>WarmthAlbum.patch('sample1',p=>{p.priv=true;}));
  await frame.waitForFunction(()=>!document.querySelector('.pk-sheet .pk-c img'));
  assert.ok(await submit.isDisabled(),'revoked image removed before submission');
  assert.deepEqual(await state(),zero);
  assert.equal(await sheet.locator('#xp-cap').inputValue(),'保留說明');
  await pick('sample2');
  await toggle.waitFor();
  const control=await toggle.elementHandle();
  await toggle.click();
  await frame.waitForFunction(()=>photoLog.lookups===1);
  assert.ok(await submit.isDisabled());
  await toggle.click();
  assert.ok(await control.evaluate(el=>el.isConnected && el.getAttribute('aria-checked')==='false'));
  await frame.evaluate(()=>photoLog.delayed.shift()());
  assert.ok(await submit.isEnabled());
  assert.doesNotMatch(await sheet.innerText(),/太遲的回覆|私下的備註/);
  await submit.click();
  await frame.waitForFunction(()=>photoLog.posts.length===1);
  const sent=await frame.evaluate(()=>photoLog.posts[0]);
  assert.equal(sent.text,'保留說明');
  assert.equal(sent.images.length,1);
  assert.ok(!('album' in sent.images[0]));
  assert.doesNotMatch(JSON.stringify(sent),/私下的備註|太遲的回覆/);
  await frame.waitForFunction(()=>{
    const i=WOS.instance();
    return i.state.threads[i.state.who].some(m=>m.failBody?.pics);
  });
  await frame.evaluate(async()=>{
    await WarmthAlbum.trash(['sample2']);
    const i=WOS.instance(), who=i.state.who;
    const failed=i.state.threads[who].find(m=>m.failBody?.pics);
    try { await i.__resend(who,failed.id); } catch { /* denied */ }
  });
  assert.deepEqual(await state(),{uploads:1,lookups:1,posts:1});
  console.log('cancel, privacy change, opt-in, late result and revoked retry passed');
}
