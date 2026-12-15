// PERF_ONLY=park PERF_RAM=8 node tools/perf-test/perf.mjs
// Use the real local account, character, draft and OS navigation. Only device
// memory is overridden. The probe animations exercise the shared bridge.
import assert from 'node:assert/strict';

export async function verifyPark({p,mf,cid,errs,ram}){
  const home=p.frames().find(f=>f.url().includes('/Home.dc'));
  const sel='.wos-win[data-page="Main"]';
  const url=await p.locator(sel+' iframe').first().getAttribute('src');
  const editor=mf.locator('#draft');
  const text='明天的排練還沒寫完…';
  await editor.fill(text);
  await mf.evaluate(()=>{
    window.originalDocument=document;
    window.parks=0;
    window.wakes=0;
    document.addEventListener('wos:hidden',()=>window.parks++);
    document.addEventListener('wos:shown',()=>window.wakes++);
  });
  async function effects(frame) {
    await frame.evaluate(()=>{
      const style=document.createElement('style');
      style.textContent='@keyframes checkPause{to{transform:translateX(1px)}}'+
        '#motionProbe,#motionProbe::after,#manualPause{position:fixed;bottom:0;left:0;width:2px;height:2px;pointer-events:none;animation:checkPause 2s linear infinite}'+
        '#motionProbe::after{content:""}#manualPause{animation-play-state:paused}';
      document.head.append(style);
      for (const id of ['motionProbe','manualPause']) {
        const el=document.createElement('i');el.id=id;document.body.append(el);
      }
    });
    await frame.waitForFunction(()=>document.querySelector('#motionProbe').hasAttribute('data-wos-motion'));
  }
  async function check(frame,paused){
    const expected=paused?'paused':'running';
    await frame.waitForFunction(expected=>{
      const el=document.getElementById('motionProbe');
      return getComputedStyle(el).animationPlayState===expected &&
        getComputedStyle(el,'::after').animationPlayState===expected &&
        getComputedStyle(document.getElementById('manualPause')).animationPlayState==='paused';
    },expected);
  }
  const close=async()=>{
    await p.evaluate(()=>WarmthOS.home());
    await p.waitForFunction(sel=>WarmthOS.depth===0 && document.querySelector(sel+'.warm.hid'),sel);
  };
  const open=async()=>{
    await p.evaluate(url=>WarmthOS.nav(url),url);
    await p.waitForFunction(sel=>!document.querySelector('.wos-moving,.wos-slash') &&
      !!document.querySelector(sel+'.top.ready:not(.warm):not(.hid)'),sel);
    assert.equal(await mf.evaluate(cid=>window.originalDocument===document&&WOS.instance().__viewingConv()===cid,cid),true);
    assert.equal(await editor.inputValue(),text);
    await editor.focus();
    assert.equal(await editor.evaluate(el=>document.activeElement===el),true);
  };
  const parked=()=>p.locator(sel+'.warm').evaluate(el=>{
    const s=getComputedStyle(el);
    return {inert:el.inert,display:s.display,content:s.contentVisibility,visibility:s.visibility,
      hit:el.contains(document.elementFromPoint(innerWidth/2,innerHeight/2)),
      support:CSS.supports('content-visibility','hidden')};
  });
  const mode=async mode=>{
    assert.equal(await p.evaluate(mode=>WarmthFluid.save(WarmthFluid.preset(mode)),mode),true);
  };

  await effects(mf);
  await check(mf,false);
  await close();
  await effects(home);
  await check(home,false);
  const first=await parked();
  assert.ok(first.inert&&!first.hit);
  assert.equal(first.visibility,'hidden');
  const keeps=ram>=4&&first.support;
  if(keeps){
    assert.equal(first.display,'block');
    assert.equal(first.content,'hidden');
    await check(mf,true);
  } else assert.equal(first.display,'none');
  await mode('eco');
  assert.equal((await parked()).display,'none');
  await mode('balanced');
  assert.deepEqual(await parked(),first);
  await open();
  await check(mf,false);
  await check(home,true);
  for(const width of [820,1365,390]){
    await close();
    await check(home,false);
    await p.setViewportSize({width,height:width===390?844:960});
    await open();
    await check(mf,false);
    await check(home,true);
  }
  const counts=await mf.evaluate(()=>[window.parks,window.wakes]);
  assert.deepEqual(counts,[4,4]);
  assert.deepEqual(errs,[]);
  const result={ram,first,counts,draftPreserved:true,focusRestored:true};
  console.log(JSON.stringify(result));
  return result;
}
