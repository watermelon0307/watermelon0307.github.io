// Large role searches in the real library. Synthetic local records only.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,srv,page,base}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));
try {
  await page.goto(base+'/os/Library.html#my');
  await page.waitForFunction(()=>window.YWHub && !YWHub.loading() && YWHub.S.st.cm!=='loading');
  // Standalone Library also runs without the app shell. Supply its normal
  // engine explicitly so the sheet handoff is covered in both browsers.
  if (!await page.evaluate(()=>!!window.WarmthMotion)) await page.addScriptTag({url:base+'/os/motion-engine.js'});
  await page.evaluate(()=>{
    const {S}=YWHub;
    S.list=Array.from({length:520},(_,index)=>YWHubData.fromMine({
      id:'role-'+index,name:'角色 '+String(index+1).padStart(3,'0'),kind:'custom',
      data:{occupation:'茶點師',tagline:index%3?'今天想試試什麼點心？':'替大家準備下午茶，烤了剛出爐的蘋果派。'}
    }));
    S.byId=Object.fromEntries(S.list.map(c=>[c.id,c]));
    S.tab='search';S.cat='mine';S.mode='card';S.shown=40;
    YWHub.render();
  });
  const grid=page.locator('#hbgrid');
  const state=()=>grid.evaluate(g=>({
    rows:g.children.length,live:g.querySelectorAll('.hb-card').length,
    unique:new Set([...g.children].map(el=>el.dataset.id)).size,
    top:YWHub.mainEl.scrollTop, height:YWHub.mainEl.scrollHeight
  }));
  assert.equal((await state()).rows,40);
  await page.locator('#hbmore').evaluate(el=>el.click());
  await page.waitForFunction(()=>document.querySelectorAll('#hbgrid .hb-slot').length>15);
  assert.equal((await state()).rows,80);
  assert.equal((await state()).unique,80);
  const jump=async(index)=>{
    await grid.evaluate((g,i)=>g.children[i].scrollIntoView({block:'center',behavior:'instant'}),index);
    await page.waitForFunction(i=>document.getElementById('hbgrid').children[i].querySelector('.hb-cover'),index);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  };
  await jump(79);
  await page.waitForFunction(()=>YWHub.S.shown===120);
  assert.equal((await state()).rows,120);
  assert.equal((await state()).unique,120);
  console.log('✓ Manual and automatic pagination, stable ordering and distinct slots');
  for (const mode of ['card','list','detail']){
    await page.evaluate(key=>{
      YWHub.mainEl.scrollTop=0;
      YWHub.S.shown=520;
      YWHub.S.mode=key;
      YWHub.render();
    },mode);
    const ids=await grid.evaluate(el=>Array.from(el.children,c=>c.dataset.id));
    assert.equal(ids.length,520);
    for (const i of [0,240,519,8,321,0]){
      await jump(i);
      const snapshot=await state();
      assert.equal(snapshot.unique,520);
      assert.ok(snapshot.live>0 && snapshot.live<75,JSON.stringify({mode,i,snapshot}));
      assert.equal(await grid.evaluate((g,j)=>g.children[j].querySelector('.hb-cover').dataset.id,i),ids[i]);
      const visible=await grid.evaluate((g,j)=>{
        const r=g.children[j].getBoundingClientRect(),p=YWHub.mainEl.getBoundingClientRect();
        return r.bottom>p.top && r.top<p.bottom;
      },i);
      assert.ok(visible,JSON.stringify({mode,i,snapshot}));
    }
    // Focus a named slot outside the viewport, then scroll away. It must
    // remain on a real control instead of being dropped during recycling.
    const id=await grid.evaluate(g=>{
      const off=g.children[294];
      if (!off.classList.contains('hb-slot')) throw Error('Expected a virtualized result');
      off.focus();
      return document.activeElement.closest('.hb-card')?.dataset.id;
    });
    assert.equal(id,ids[294]);
    await jump(0);
    assert.equal(await page.evaluate(()=>document.activeElement.closest('.hb-card')?.dataset.id),id);
    await page.evaluate(()=>document.activeElement.blur());
    await page.waitForFunction(()=>document.getElementById('hbgrid').children[294].classList.contains('hb-slot'));
    const stats=await state();
    console.log('✓',mode,stats.live,'mounted out of',stats.rows,'after jumping in both directions and preserving focus');
  }
  await page.evaluate(()=>{
    YWHub.S.mode='masonry';
    YWHub.S.shown=80;
    YWHub.mainEl.scrollTop=0;
    YWHub.render();
  });
  assert.equal((await state()).live,80);
  await page.evaluate(()=>{ YWHub.S.mode='list';YWHub.render();YWHub.S.tab='home';YWHub.render(); });
  assert.equal(await grid.count(),0);
  await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  const race=await page.evaluate(async()=>{
    const H=YWHub,layer=document.getElementById('hblayer');
    const open=()=>H.layer('<div class="hb-dim"></div><div class="hb-bs"><div class="hb-fhead">篩選</div><p>角色</p></div>');
    open();H.layerClose();open();
    const sheet=layer.querySelector('.hb-bs'),grip=sheet.querySelector('.hb-fhead');
    const fire=(type,clientY)=>grip.dispatchEvent(new PointerEvent(type,{bubbles:true,clientX:125,
      clientY,pointerId:21,isPrimary:true,pointerType:'touch'}));
    const entrance=sheet.getAnimations().find(a=>a.animationName==='hbUp');
    const duration=entrance.effect.getTiming().duration;
    entrance.pause();entrance.currentTime=96;
    await new Promise(resolve=>setTimeout(resolve,350));
    const rect=sheet.getBoundingClientRect(),before=rect.top;
    const rest=layer.getBoundingClientRect().bottom-rect.height;
    fire('pointerdown',390);fire('pointermove',420);
    const dy=sheet.getBoundingClientRect().top-before;
    fire('pointercancel',420);
    await Promise.allSettled(sheet.getAnimations().map(a=>a.finished));
    const reset=sheet.getBoundingClientRect().top-rest;
    fire('pointerdown',390);fire('pointermove',520);fire('pointerup',520);
    const dismissing=layer.classList.contains('out');
    H.modal('新的選單','內容','');
    await new Promise(resolve=>setTimeout(resolve,500));
    return {duration,dy,reset,dismissing,retained:!layer.hidden && !!layer.querySelector('.hb-modal')};
  });
  assert.equal(race.duration,380);
  assert.ok(Math.abs(race.dy-30)<1 && Math.abs(race.reset)<1 && race.dismissing && race.retained,JSON.stringify(race));
  console.log('✓ Reopening a layer survives an older timeout or swipe completion');
  assert.deepEqual(errors,[]);
  console.log('✓ Native masonry, switching views and discarding queued observations');
}finally{
  await browser.close();srv.close();
}
