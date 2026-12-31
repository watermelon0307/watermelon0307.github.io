// A large local collection, with no user files, remote data or generated content.
// Exercise both a single long day and many nonuniform groups.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const n=Number(process.env.ALBUM_GRID_COUNT||5000);
assert.ok(Number.isInteger(n)&&n>=1800&&n<=30000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  page.setDefaultTimeout(20000);
  await page.addInitScript(()=>{
    const urls=window.liveMedia=new Set();
    const make=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    URL.createObjectURL=blob=>{ const u=make(blob);urls.add(u);return u; };
    URL.revokeObjectURL=u=>{urls.delete(u);return revoke(u);};
  });
  await page.goto(base+'/os/Album.html');
  await page.locator('.al-tab.on .empty').first().waitFor();
  await page.evaluate(async n=>{
    const db=WarmthAlbum;
    const t=new Date(2026,3,7,16,0).getTime();
    const rows=Array.from({length:n+2},(_,i)=>({
      id:'photo'+i,at:t-86400000*Math.max(0,Math.ceil((i-1000)/5))-i,
      name:'Sample '+i,note:'Card '+i,stars:i%6,kind:['daily'],chars:[],tags:[],albums:[],
      priv:i===n,del:i===n+1?Date.now():0
    }));
    await db.put(rows);
    // Directly seed the archive's existing byte format. This exercises
    // decoding and URL lifetimes without creating thousands of files.
    const canvas=document.createElement('canvas');
    canvas.width=43;canvas.height=61;
    canvas.getContext('2d').fillRect(0,0,43,61);
    const blob=await new Promise(done=>canvas.toBlob(done));
    const data={format:'warmth.album/bytes-1',bytes:await blob.arrayBuffer(),
      size:blob.size,type:blob.type};
    const idb=await new Promise((ok,fail)=>{
      const open=indexedDB.open('warmth-album');
      open.onsuccess=()=>ok(open.result);
      open.onerror=()=>fail(open.error);
    });
    try{
      await new Promise((ok,fail)=>{
        const tx=idb.transaction('blobs','readwrite'),store=tx.objectStore('blobs');
        tx.oncomplete=ok;
        tx.onabort=()=>fail(tx.error);
        for(const i of [...Array(450).keys(),n-1,n,n+1]) {
          store.put(data,'t:photo'+i);
          store.put(data,'o:photo'+i);
        }
      });
    }finally{idb.close();}
  },n);
  await page.reload();
  const tab=page.locator('.al-tab.on[data-tab="photos"]');
  const sample=async()=>tab.evaluate(el=>({
    mounted:el.querySelectorAll('.th[data-id]').length, nodes:el.querySelectorAll('*').length,
    height:el.scrollHeight,top:Math.round(el.scrollTop),ms:Math.round(performance.now())
  }));
  await tab.locator('.th[data-id="photo0"]').waitFor();
  const before=await sample();
  console.log('Mounted gallery',n,before);
  assert.ok(before.mounted>0&&before.mounted<250,'bounded thumbnail DOM');
  assert.ok(before.height>100000);
  assert.equal(await tab.locator('[data-id="photo'+n+'"],[data-id="photo'+(n+1)+'"]').count(),0);
  const tile=(i,where=tab)=>where.locator('.th[data-id="photo'+i+'"]');
  const move=async(where,ratio)=>where.evaluate(async(el,ratio)=>{
    el.scrollTop=ratio*el.scrollHeight;
    for(let i=0;i<4;i++)await new Promise(r=>requestAnimationFrame(r));
    const bound=el.getBoundingClientRect();
    const all=Array.from(el.querySelectorAll('.th'));
    const live=all.filter(btn=>{
      const r=btn.getBoundingClientRect();
      return r.top<bound.bottom&&r.bottom>bound.top;
    });
    return {mounted:all.length,live:live.length,
      first:live[0]?.dataset.id,last:live.at(-1)?.dataset.id,
      ids:all.map(btn=>btn.dataset.id)};
  },ratio);
  const check=report=>{
    assert.ok(report.live>0&&report.mounted<380,'viewport '+report.first+' '+report.live+' of '+report.mounted);
    assert.equal(new Set(report.ids).size,report.ids.length);
    assert.ok(report.ids.every(id=>+id.slice(5)<n),'private/trash tile');
  };
  // Keep one genuine blob read pending across unmount. Neither a stale URL
  // nor an offscreen image should survive scrolling to a different day.
  const decoded=id=>page.waitForFunction(id=>
    document.querySelector('.al-tab.on .al-window [data-t="'+id+'"]')?.naturalWidth===43,id);
  await decoded('photo0');
  const firstURL=await tile(0).locator('img').getAttribute('src');
  assert.ok(await page.evaluate(u=>liveMedia.has(u),firstURL));
  const atStart=await page.evaluate(()=>liveMedia.size);
  await page.evaluate(()=>{
    const db=WarmthAlbum,read=db.previewBlob;
    window.delayedTile=null;
    db.previewBlob=async(id,kind)=>{
      const blob=await read(id,kind);
      if(!window.delayedTile&&kind==='t'&&/^photo1\d\d$/.test(id)){
        window.delayedTile=document.querySelector('.al-tab.on .al-window [data-t="'+id+'"]');
        window.releaseReadDone=new Promise(ok=>{
          window.releaseReadDoneResolve=ok;
        });
        await new Promise(ok=>{window.releaseRead=ok;});
        window.releaseReadDoneResolve();
      }
      return blob;
    };
  });
  await move(tab,3100/before.height);
  await page.waitForFunction(()=>!!window.releaseRead);
  const end=await move(tab,1);check(end);
  await decoded('photo'+(n-1));
  const retired=await page.evaluate(async u=>{
    releaseRead();
    await releaseReadDone;
    await new Promise(ok=>requestAnimationFrame(ok));
    return !delayedTile.isConnected && !delayedTile.hasAttribute('src') && !liveMedia.has(u);
  },firstURL);
  assert.ok(retired);
  for(let i=0;i<4;i++){
    await move(tab,0);
    await decoded('photo0');
    for(const px of [4100,9250,2700]) check(await move(tab,px/before.height));
    await move(tab,1);
    await decoded('photo'+(n-1));
  }
  const afterSweep=await page.evaluate(()=>liveMedia.size);
  assert.ok(afterSweep<atStart+40,'a thumbnail URL escaped its gallery band');
  const checked=await page.evaluate(async n=>{
    const db=WarmthAlbum;
    const visible=await db.previewBlob('photo0','o');
    const locked=await db.previewBlob('photo'+n,'t');
    return {stored:visible instanceof Blob && visible.size>0,locked:!!locked};
  },n);
  assert.deepEqual(checked,{stored:true,locked:false});
  console.log('Decoded swatches, first and last live URL counts, delayed result retired',atStart,afterSweep,retired);
  assert.equal(end.last,'photo'+(n-1));
  assert.equal(await tile(0).count(),0);
  await tile(n-1).click();
  await page.locator('.vw.on').waitFor();
  assert.ok((await page.locator('.vw.on .vt small').textContent()).endsWith(n+' / '+n));
  await page.locator('.vw.on [data-v="close"]').click();
  await page.locator('.vw').waitFor({state:'detached'});
  for (const ratio of [.13,.066,.84,.53,.011,.25,.95,.72])check(await move(tab,ratio));
  assert.equal((await sample()).height,before.height);
  const middle=await move(tab,.5);
  const number=+middle.first.slice(5);
  await page.setViewportSize({width:820,height:745});
  await page.waitForFunction(id=>{
    const r=document.querySelector('.al-tab.on [data-id="'+id+'"]')?.getBoundingClientRect();
    return r?.bottom>0 && r.top<innerHeight;
  },middle.first);
  check(await move(tab,1));
  await page.setViewportSize({width:390,height:844});
  await move(tab,0);
  await tile(0).focus();
  await move(tab,.83);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.id),'photo1');
  await move(tab,0);
  await tab.locator('[data-a="selmode"]').click();
  await tile(0).click();
  const actualN=()=>page.evaluate(()=>AL.S.sel?.ids.size);
  assert.equal(await actualN(),1);
  check(await move(tab,1));
  await tile(n-1).click();
  assert.equal(await actualN(),2);
  await move(tab,0);
  assert.equal(await tile(0).evaluate(b=>b.classList.contains('sel')),true);
  await page.locator('[data-a=sAll]').click();
  assert.equal(await actualN(),n);
  await move(tab,.6);
  assert.equal(await tab.locator('.th:not(.sel)').count(),0);
  await page.locator('[data-a="endSel"]').click();
  await move(tab,0);
  for(const mode of ['month','year','day']){
    await tab.locator('[data-a=zoom][data-z="'+mode+'"]').click();
    await tab.locator('[data-z="'+mode+'"][aria-pressed=true]').waitFor();
    check(await move(tab,.4));
    const last=await move(tab,1);
    check(last);
    assert.equal(last.last,'photo'+(n-1));
    await move(tab,0);
  }
  await tab.locator('[data-go="smart:daily"]').click();
  const daily=page.locator('.pg.on[data-key="smart:daily"]');
  await daily.waitFor();
  check(await move(daily,.64));
  assert.equal((await move(daily,1)).last,'photo'+(n-1));
  await move(daily,0);
  await daily.locator('[data-a="back"]').click();
  await daily.waitFor({state:'detached'});
  await page.evaluate(async n=>{
    const db=WarmthAlbum;
    await db.patch(['photo'+(n-1)],p=>{p.priv=true;});
  },n);
  await page.waitForFunction(n=>!AL.S.P.some(p=>p.id==='photo'+(n-1)),n);
  assert.equal((await move(tab,1)).last,'photo'+(n-2));
  console.log('Scroll, rotate, keyboard, public selection, revocation and end of list',number,(await sample()).mounted);
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close();}
