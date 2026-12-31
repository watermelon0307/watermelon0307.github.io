// Actual local store and viewer. Only synthetic colour swatches in a fresh profile.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
try{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.addInitScript(()=>{
    window.made=0;
    const urls=window.liveMedia=new Set();
    const make=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    URL.createObjectURL=blob=>{ const u=make(blob);urls.add(u);made++;return u; };
    URL.revokeObjectURL=u=>{urls.delete(u);return revoke(u);};
  });
  await page.goto(base+'/os/Album.html');
  await page.locator('.al-tab.on .empty').first().waitFor();
  await page.addScriptTag({url:base+'/os/motion-engine.js'});
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    canvas.width=64;canvas.height=72;
    for(let i=0;i<10;i++){
      ctx.fillStyle='rgb('+i*21+',130,80)';
      ctx.fillRect(0,0,64,72);
      const file=await new Promise(ok=>canvas.toBlob(ok));
      await WarmthAlbum.add(file,{name:i+'.png',note:'Sample '+i});
    }
  });
  await page.waitForFunction(()=>document.querySelectorAll('.al-tab.on .th').length===10);
  const wait=ms=>page.waitForTimeout(ms);
  const first='.al-tab.on .th';
  await page.locator(first).first().click();
  await page.waitForFunction(()=>document.querySelector('.vw.on .slide[data-k="0"] img')?.naturalWidth===64);
  const read=()=>page.evaluate(()=>document.querySelector('.vw.on .vt small')?.textContent.trim().match(/\d+ \/ \d+$/)?.[0]||'closed');
  const steady=async (expected)=>{
    await page.waitForFunction(expected=>document.querySelector('.vw.on .vt small')?.textContent?.trim().endsWith(expected),expected);
    await page.waitForFunction(()=>document.querySelector('.vw.on .slide[data-k="0"] img')?.naturalWidth===64);
    assert.equal(await read(),expected);
  };
  await wait(420);
  assert.equal(await read(),'1 / 10');
  await page.evaluate(()=>{
    const dispatch=(target,type,id,x,y)=>target.dispatchEvent(new PointerEvent(type,{
      pointerId:id,pointerType:'touch',button:0,clientX:x,clientY:y,bubbles:true,cancelable:true
    }));
    window.poke=(type,x,y,id=1)=>dispatch(document.querySelector('.vw.on .track'),type,id,x,y);
    window.stroke=(x,y,final='pointerup')=>{
      poke('pointerdown',230,340);
      poke('pointermove',x,y);
      poke(final,x,y);
    };
    window.card=i=>document.querySelectorAll('.al-tab.on .th')[i].click();
  });
  await page.setViewportSize({width:320,height:568});
  assert.ok(await page.getByRole('button',{name:'上一張'}).isDisabled());
  await page.getByRole('button',{name:'下一張'}).click();
  await steady('2 / 10');
  await page.getByRole('button',{name:'上一張'}).click();
  await steady('1 / 10');
  assert.equal(await page.evaluate(()=>document.querySelector('.vw.on .vt').scrollWidth>innerWidth),false);
  await page.setViewportSize({width:640,height:320});
  await page.waitForFunction(()=>innerWidth===640);
  assert.ok(await page.evaluate(()=>{
    const cover=document.querySelector('.vw.on .vb').getBoundingClientRect();
    const header=document.querySelector('.vw.on .vt').getBoundingClientRect();
    return cover.top>innerHeight/2+30 && header.bottom<innerHeight/2-30;
  }),'short landscape keeps the centre clear');
  await page.setViewportSize({width:390,height:844});
  // With motion tracking off, a swipe can still page once. Do not animate
  // the track or use a velocity threshold while that preference is active.
  await page.evaluate(()=>WarmthMotion.save({gestures:false}));
  const optOut=await page.evaluate(async()=>{
    const tr=document.querySelector('.vw.on .track'),before=tr.style.transform;
    poke('pointerdown',240,333);poke('pointermove',40,333);
    await new Promise(ok=>requestAnimationFrame(ok));
    const stable=before===tr.style.transform;
    poke('pointerup',40,333);
    return stable;
  });
  assert.equal(optOut,true);
  assert.equal(await read(),'2 / 10');
  await page.evaluate(()=>WarmthMotion.save({gestures:true}));
  // Use a real pointer so the renderer must honour capture even outside the photo.
  await page.mouse.move(128,340);
  await page.mouse.down();
  await page.mouse.move(364,340,{steps:6});
  await page.mouse.up();
  await steady('1 / 10');
  // A system takeover must not advance a photo or close a sheet.
  await page.evaluate(()=>stroke(20,333,'pointercancel'));
  await wait(450);
  const cancel=await read();
  await page.evaluate(()=>{document.querySelector('.vw.on [data-v=close]').click();card(0);});
  await page.locator('.vw.on .track').waitFor();
  await wait(425);
  await page.evaluate(()=>{
    stroke(30,348);
    document.querySelector('.vw.on [data-v=close]').click();
    card(4);
  });
  await page.locator('.vw.on .track').waitFor();
  await wait(470);
  const cross=await read();
  console.log('Cancelled swipe and close/reopen before previous animation ends',cancel,cross);
  assert.deepEqual([cancel,cross],['1 / 10','5 / 10']);
  const center='.vw.on .slide[data-k="0"] img';
  await steady('5 / 10');
  await page.evaluate(()=>stroke(244,557,'pointercancel'));
  await wait(440);
  assert.equal(await read(),'5 / 10');
  await page.evaluate(()=>{
    const el=document.querySelector('.vw.on');
    poke('pointerdown',230,340);
    poke('pointermove',30,340);
    el.dispatchEvent(new PointerEvent('lostpointercapture',{pointerId:1,bubbles:true}));
    poke('pointerup',30,340);
  });
  await wait(430);
  assert.equal(await read(),'5 / 10');
  const edits=await page.evaluate(async()=>{
    const tr=document.querySelector('.vw.on .track');
    const observer=new MutationObserver(()=>{});
    observer.observe(tr,{attributes:true,attributeFilter:['style']});
    poke('pointerdown',230,340);
    for(let i=1;i<64;i++)poke('pointermove',230-i,340);
    const writes=observer.takeRecords().length;
    observer.disconnect();
    await new Promise(ok=>requestAnimationFrame(ok));
    const follows=Math.abs(new DOMMatrixReadOnly(getComputedStyle(tr).transform).m41+tr.getBoundingClientRect().width+63)<1;
    poke('pointercancel',167,340);
    return {writes,follows};
  });
  assert.deepEqual(edits,{writes:0,follows:true});
  await page.evaluate(()=>{
    poke('pointerdown',110,330,2);
    poke('pointerdown',190,330,3);
    poke('pointermove',270,330,3);
    poke('pointerup',270,330,3);
    poke('pointerup',110,330,2);
  });
  assert.ok((await page.locator(center).evaluate(el=>el.style.transform)).includes('scale(2)'));
  assert.equal(await read(),'5 / 10');
  await page.evaluate(()=>{
    poke('pointerdown',170,340);
    poke('pointerup',170,340);
    poke('pointerdown',170,340);
    poke('pointerup',170,340);
  });
  const readyAll=()=>page.waitForFunction(()=>{
    const list=document.querySelectorAll('.vw.on .track img');
    return list.length===3 && [...list].every(im=>im.naturalWidth===64 && getComputedStyle(im).visibility==='visible');
  });
  await readyAll();
  await page.evaluate(()=>{
    window.oldNext=document.querySelector('.vw.on [data-k="1"] img');
    window.startCount=made;
    stroke(54,340);
  });
  await steady('6 / 10');
  await readyAll();
  const reuse=await page.evaluate(()=>({
    urls:made-startCount,kept:oldNext===document.querySelector('.vw.on [data-k="0"] img') && liveMedia.has(oldNext.src)
  }));
  console.log('One advance while the next image is loaded',reuse);
  assert.deepEqual(reuse,{urls:1,kept:true});
  await page.evaluate(()=>{stroke(40,340);stroke(45,338);});
  await steady('8 / 10');
  // Two pages in a row from the keyboard rather than the pointer.
  await page.locator('.vw.on').press('ArrowLeft');
  await page.locator('.vw.on').press('ArrowLeft');
  await steady('6 / 10');
  const before=await page.evaluate(()=>liveMedia.size);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  await page.evaluate(()=>{
    for(let j=0;j<6;j++)stroke(380,340);
  });
  assert.equal(await read(),'1 / 10');
  await page.evaluate(()=>{ for(let j=0;j<11;j++)stroke(20,340); });
  await steady('10 / 10');
  await wait(330);
  assert.ok(await page.evaluate(n=>liveMedia.size<=n+1,before));
  assert.ok(await page.getByRole('button',{name:'下一張'}).isDisabled());
  // Delay dispatch of a real IndexedDB operation until the original viewer has been
  // closed. It must not remove the newly opened photo in a separate viewer.
  const intent=await page.evaluate(()=>{
    const db=WarmthAlbum;
    const trash=db.trash;
    const id=document.querySelector('.vw.on [data-k="0"] img').dataset.vi;
    db.trash=ids=>new Promise((ok,fail)=>{
      window.drop=()=>trash(ids).then(ok,fail);
    });
    const expected=document.querySelectorAll('.al-tab.on .th')[2].dataset.id;
    document.querySelector('.vw.on [data-v="del"]').click();
    document.querySelector('.vw.on [data-v="close"]').click();
    card(2);
    return {id,expected};
  });
  await steady('3 / 10');
  await page.evaluate(()=>drop());
  await steady('3 / 9');
  assert.equal(await page.locator(center).getAttribute('data-vi'),intent.expected);
  assert.ok(await page.evaluate(id=>WarmthAlbum.byId(id).del>0,intent.id));
  console.log('Pointer cancellation, double tap, pinch, swipe reversal, repeated keys, release and delayed trash',edits);
  await page.locator('.vw.on').press('Escape');
  await page.locator('.vw.on').waitFor({state:'detached'});
  // Force an actual revision change in the shared database without a
  // storage event, as when a renderer has yet to receive that notification.
  await page.evaluate(()=>card(1));
  await steady('2 / 9');
  await readyAll();
  const adjacent=await page.evaluate(async()=>{
    const next=document.querySelector('.vw.on [data-k="1"] img'), id=next.dataset.vi;
    const conn=await new Promise((ok,fail)=>{
      const req=indexedDB.open('warmth-album');
      req.onsuccess=()=>ok(req.result);
      req.onerror=()=>fail(req.error);
    });
    try{
      await new Promise((ok,fail)=>{
        const tx=conn.transaction('photos','readwrite'),store=tx.objectStore('photos');
        const req=store.get(id);
        req.onsuccess=()=>store.put({...req.result,priv:true});
        tx.onabort=()=>fail(tx.error);
        tx.oncomplete=ok;
      });
    }finally{conn.close();}
    const source=next.src;
    stroke(30,340);
    return {id,source};
  });
  await page.waitForFunction(({source,id})=>!liveMedia.has(source) && !document.querySelector('.vw.on') &&
    !AL.S.P.some(p=>p.id===id),adjacent,{timeout:4000});
  assert.equal(await page.evaluate(id=>WarmthAlbum.byId(id)?.priv,adjacent.id),true);
  await page.evaluate(()=>card(0));
  await steady('1 / 8');
  await page.waitForFunction(()=>document.querySelector('.vw.on [data-k="1"] img')?.naturalWidth===64);
  const local=await page.evaluate(async()=>{
    const next=document.querySelector('.vw.on [data-k="1"] img'), id=next.dataset.vi;
    const source=next.src;
    await WarmthAlbum.patch([id],p=>{p.priv=true;});
    return {id,source};
  });
  await steady('1 / 7');
  assert.equal(await page.evaluate(({source,id})=>liveMedia.has(source)||
    [...document.querySelectorAll('.vw .track img')].some(img=>img.dataset.vi===id),local),false);
  console.log('Local and cross-tab privacy changes retired the right images.');
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close();}
