import assert from 'node:assert/strict';

export async function seedPhotos(page) {
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const bytes=new Uint8Array(await (await fetch('/os/art/bluu-192.webp')).arrayBuffer());
    const original=top.fetch;
    const calls=[],aborts=[];
    window.photoStats={calls,aborts};
    top.fetch=function(path,init){
      const m=String(path).match(/^\/uploads\/room-sample-(\d+)\.webp$/);
      if(m){
        const id=+m[1];
        calls.push(id);
        if(photoStats.fail?.[id]>0){
          photoStats.fail[id]--;
          return Promise.resolve(new Response(null,{status:503}));
        }
        init?.signal?.addEventListener('abort',()=>aborts.push(id),{once:true});
      }
      return original.call(this,path,init);
    };
    window.sampleSize=bytes.length;
    db.tx(()=>{
      for(let room=1;room<=4;room++) for(let j=1;j<=149;j++){
        if(room!==2 && j%2===0 || room===2 && j%10===0)continue;
        const id=room*1000+j;
        const path='/uploads/room-sample-'+id+'.webp';
        __yuwenLocal.files.set('/data'+path,bytes);
        db.run("UPDATE messages SET kind='image', content=?,meta=? WHERE id=?",
          path,JSON.stringify(room===2?{}:{caption:'照片 '+id}),'read_'+room+'_'+j);
      }
    });
  });
}

export async function installPhotoProbe(page) {
  await page.addInitScript(()=>{
    if(window===top)return;
    const live=new Set();
    const create=URL.createObjectURL,release=URL.revokeObjectURL;
    URL.createObjectURL=function(blob){
      const url=create.call(this,blob);
      if(blob.size===top.sampleSize)live.add(url);
      return url;
    };
    URL.revokeObjectURL=function(url){live.delete(url);return release.call(this,url);};
    window.imageProbe={live,read(){
      const {calls}=top.photoStats;
      const i=WOS.instance(),list=document.getElementById('msglist');
      const rows=[...list.querySelectorAll('.xp-pic:not(.pk-p3)')];
      const r=list.getBoundingClientRect();
      const visible=rows.filter(el=>{
        const b=el.getBoundingClientRect();
        return b.height && b.bottom>r.top && b.top<r.bottom;
      });
      return {loaded:i.state.threads[i.state.who]?.filter(m=>m.pic).length,
        live:live.size,reads:calls.length,distinct:new Set(calls).size,
        mounted:rows.length,visible:visible.length,
        painted:visible.filter(el=>getComputedStyle(el).backgroundImage.includes('blob:')).length,
        height:list.scrollHeight,gap:Math.round(list.scrollHeight-list.scrollTop-list.clientHeight)};
    }};
  });
}

export async function verifyPhotos(page,frame,select,baseline) {
  const result=[];
  async function read(){
    await frame.waitForFunction(()=>{
      const snap=imageProbe.read();
      return snap.visible>0&&snap.visible===snap.painted;
    },null,{timeout:8000}).catch(()=>{});
    await frame.waitForTimeout(400);
    const snap=await frame.evaluate(()=>imageProbe.read());
    console.log(JSON.stringify(snap));
    result.push(snap);
    assert.ok(snap.visible>0);
    assert.equal(snap.visible,snap.painted);
    if (!baseline) {
      assert.ok(snap.reads < result.reduce((n,s)=>n+s.loaded,0)/2);
      assert.equal(snap.reads,snap.distinct);
    }
  }
  for(const n of [1,2,3,4]){
    await select(frame,n);
    await read();
  }
  if (!baseline) await pressure(page,frame,select);
  return result;
}

async function pressure(page,frame,select) {
  const state=()=>frame.evaluate(()=>imageProbe.read());
  const list=frame.locator('#msglist');
  const box=await list.boundingBox();
  await page.mouse.move(box.x+box.width*.42,box.y+box.height*.45);
  const initial=await state();
  await page.mouse.wheel(0,-480);
  await frame.waitForFunction(()=>imageProbe.read().gap>25,null,{timeout:4300});
  // WebKit delivers a wheel gesture in several asynchronous scroll events.
  await frame.waitForFunction(n=>imageProbe.read().reads>n,initial.reads,{timeout:2500});
  await frame.waitForTimeout(160);
  await frame.waitForFunction(()=>{
    const s=imageProbe.read();
    return s.visible>0&&s.visible===s.painted;
  });
  const scrolled=await state();
  console.log('after wheel',scrolled);
  assert.ok(scrolled.reads>initial.reads && scrolled.reads-initial.reads<9);
  assert.ok(scrolled.gap>25);
  await frame.evaluate(()=>WOS.chatScroll.force());
  await frame.waitForFunction(()=>Math.abs(imageProbe.read().gap)<2);
  await frame.locator('#msglist .xp-pic').last().click();
  const img=frame.locator('.xp-view-in img');
  await img.waitFor();
  await frame.waitForFunction(()=>document.querySelector('.xp-view-in img')?.naturalWidth>0);
  const src=await img.evaluate(im=>im.src);
  assert.match(src,/^blob:/);
  assert.equal(await frame.locator('.xp-view-save').getAttribute('href'),src);
  // Exercise the compact budget with 125 actual reads from the local file
  // store. An open full-screen image must survive eviction of older URLs.
  const stats=await frame.evaluate(async src=>{
    Object.defineProperty(navigator,'deviceMemory',{configurable:true,value:2});
    window.dispatchEvent(new CustomEvent('wos:fluid'));
    const files=top.__yuwenLocal.files;
    const sample=files.get('/data/uploads/room-sample-4149.webp');
    for(let i=0;i<125;i++) {
      const k='/uploads/room-sample-'+(9000+i)+'.webp';
      files.set('/data'+k,sample);
      const url=await new Promise(done=>WOS.watchUpload(k,done));
      if (!url) throw Error('missing local file');
    }
    const response=await fetch(src);
    return {live:imageProbe.live.size,pinned:imageProbe.live.has(src),
      bytes:(await response.arrayBuffer()).byteLength,expected:top.sampleSize};
  },src);
  console.log('under pressure',stats);
  assert.equal(stats.bytes,stats.expected);
  assert.ok(stats.pinned&&stats.live<=40);
  await frame.locator('.xp-view [data-x="close"]').click();
  await frame.locator('.xp-view').waitFor({state:'detached'});
  // Check that previously evicted rows can obtain fresh URLs and that the
  // temporary preview is never used as an HTTP path by the image element.
  // Fail once, then verify that neither a resize nor a new style triggers
  // an automatic retry. A reconnect retries visible failures only.
  await page.evaluate(()=>{ photoStats.fail={1147:1,1149:3}; });
  await select(frame,1);
  await page.waitForFunction(()=>photoStats.fail[1149]===2 && !photoStats.fail[1147]);
  await frame.waitForTimeout(260);
  const beforeReconnect=await state();
  assert.equal(beforeReconnect.painted,beforeReconnect.visible-2);
  await frame.evaluate(()=>window.dispatchEvent(new Event('online')));
  await frame.waitForFunction(()=>{
    const s=imageProbe.read();
    return s.visible>1 && s.painted===s.visible-1;
  });
  assert.equal((await state()).reads,beforeReconnect.reads+2);
  // A second failed read in the full-screen view must offer a retry without
  // an invalid download. Its eventual success repairs the bubble as well.
  await frame.locator('#msglist .xp-pic').last().click();
  await frame.locator('.xp-view-retry').waitFor();
  assert.ok(await frame.locator('.xp-view-save').isHidden());
  await frame.locator('.xp-view-retry').click();
  await frame.waitForFunction(()=>document.querySelector('.xp-view-in img')?.naturalWidth>0);
  assert.ok(await frame.locator('.xp-view-save').isVisible());
  await frame.locator('.xp-view [data-x="close"]').click();
  await frame.locator('.xp-view').waitFor({state:'detached'});
  await frame.waitForFunction(()=>{
    const s=imageProbe.read();
    return s.visible>0 && s.visible===s.painted;
  });
  const beforeHide=await state();
  await page.evaluate(()=>WarmthOS.home());
  await frame.waitForFunction(()=>imageProbe.read().painted===0);
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  await frame.waitForFunction(()=>{
    const s=imageProbe.read();
    return s.visible>0 && s.visible===s.painted;
  });
  assert.equal((await state()).reads,beforeHide.reads);
  const stillLive=await frame.evaluate(()=>{
    const before=imageProbe.live.size;
    window.dispatchEvent(new StorageEvent('storage',{key:'yowen_session'}));
    return before>0 && imageProbe.live.size===before && imageProbe.read().painted>0;
  });
  assert.ok(stillLive);
  const retired=await frame.evaluate(()=>{
    // This isolated profile is disposed after the test. Simulate a login in
    // another tab and require pending jobs and preview URLs to be retired.
    localStorage.setItem('yowen_session',JSON.stringify({id:'other'}));
    window.dispatchEvent(new StorageEvent('storage',{key:'yowen_session'}));
    return {live:imageProbe.live.size,styles:document.querySelectorAll('#msglist .xp-pic[style*="blob:"]').length};
  });
  assert.deepEqual(retired,{live:0,styles:0});
  console.log('scrolled, reopened, disposed',scrolled.reads-initial.reads,retired);
}
