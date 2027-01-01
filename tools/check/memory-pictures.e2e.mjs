// Real local files and SQLite. Only delay the shell's reader or interrupt it once.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const front=name=>page.waitForFunction(name=>WarmthOS.current===name &&
    document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
    !document.querySelector('.wos-moving,.wos-slash'),name);
  const sent=[];
  page.on('request',r=>{if(new URL(r.url()).pathname.includes('/uploads/'))sent.push(r.url())});
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp, files=__yuwenLocal.files;
    const bytes=new Uint8Array(await (await fetch('/os/art/bluu-192.webp')).arrayBuffer());
    if(bytes.length<1000)throw Error('missing public image');
    for(const who of ['april','may'])angelAdd(who,{proactiveOff:true});
    db.tx(()=>{
      for(let i=0;i<24;i++){
        // Two cards share the first image. A simultaneous read must join it.
        const path='/uploads/mm-fold-'+Math.max(0,i-1)+'.webp';
        files.set('/data'+path,bytes);
        db.run("INSERT INTO memories(id,character_id,content,source,created_at,image,image_name) VALUES(?,'april',?,'user',?,?,?)",
          'card'+i,'觀察手記 '+i,Date.now()-i*86400000,path,'第 '+i+' 張');
      }
    });
    sessionStorage.setItem('warmth.memory.char','april');
    const original=top.fetch;
    const probe=window.pictures={calls:[],aborts:[],pause:true,held:[],fail:22};
    top.fetch=async function(path,opt){
      const m=String(path).match(/^\/uploads\/mm-fold-(\d+)\.webp$/);
      if(m){
        const n=Number(m[1]);
        probe.calls.push(n);
        opt.signal.addEventListener('abort',()=>probe.aborts.push(n),{once:true});
        if(probe.pause)await new Promise(ok=>probe.held.push(ok));
        opt.signal.throwIfAborted?.();
        if(n===probe.fail){probe.fail=-1;throw Error('interrupted read')}
      }
      return original.call(this,path,opt);
    };
    WarmthOS.nav('Memory.html',{});
  });
  await front('Memory');
  const hall=page.frames().find(f=>f.url().includes('/os/Memory.html'));
  await hall.waitForFunction(()=>window.MM?.S.active.length===24 && !MM.S.loading);
  await hall.evaluate(()=>{
    window.pictures=top.pictures;
    MM.go('gallery');
  });
  const stamp=()=>hall.evaluate(()=>({
    calls:pictures.calls,aborts:pictures.aborts,loaded:document.querySelectorAll('.mm-thumb img[src]').length
  }));
  const turn=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))));
  const aim=async i=>{
    await hall.locator('[data-m="mem"][data-id="card'+i+'"] .mm-thumb').evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
    await turn();
  };
  const ready=i=>hall.waitForFunction(n=>document.querySelector('[data-m="mem"][data-id="card'+n+'"] img')?.naturalWidth>0,i);
  const release=()=>hall.evaluate(()=>{pictures.pause=false;for(const done of pictures.held.splice(0))done()});
  await aim(0);
  await hall.waitForFunction(()=>pictures.calls.includes(0));
  await turn();
  const seen=await stamp();
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html',{}));
  await front('Settings');
  await hall.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'));
  const off=await stamp();
  console.log('COVER',JSON.stringify({initial:seen.calls.length,started:off.calls.length,aborted:off.aborts.length}));
  assert.equal(seen.calls.filter(i=>i===0).length,1);
  assert.ok(seen.calls.length<12 && !seen.calls.includes(22));
  assert.deepEqual(off.aborts.slice().sort(),off.calls.slice().sort());
  await release();
  await turn();
  assert.deepEqual(await stamp(),off);
  await page.evaluate(()=>{WarmthOS.back()});
  await front('Memory');
  await aim(0); await ready(0); await ready(1);
  const current=await stamp();
  assert.equal(current.calls.filter(i=>i===0).length,2);
  assert.ok(current.loaded>1 && current.loaded<12);
  await aim(23);
  const last=hall.locator('[data-m="mem"][data-id="card23"]');
  await last.getByText('圖片不在了').waitFor();
  assert.equal((await stamp()).calls.filter(i=>i===22).length,1);
  await hall.evaluate(()=>window.dispatchEvent(new Event('online')));
  await ready(23);
  assert.doesNotMatch(await last.innerText(),/圖片不在了/);
  assert.equal((await stamp()).calls.filter(i=>i===22).length,2);
  await hall.evaluate(()=>{pictures.pause=true});
  await aim(12);
  await hall.waitForFunction(()=>pictures.held.length>0);
  const held=await stamp();
  await hall.locator('[data-m="who"]').click();
  await hall.locator('[data-m="pick-char"][data-id="may"]').click();
  await hall.waitForFunction(()=>!MM.S.loading && MM.S.cid==='may');
  await turn();
  const changed=await stamp();
  assert.ok(changed.aborts.length>held.aborts.length);
  await release();
  await turn();
  assert.equal(await hall.locator('img[data-pic]').count(),0);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM memories WHERE character_id='april' AND image LIKE '/uploads/mm-fold-%'").n),24);
  assert.deepEqual(sent,[]);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ Local photos load near the viewport, share reads, pause offscreen and recover without leaving the profile.');
});
