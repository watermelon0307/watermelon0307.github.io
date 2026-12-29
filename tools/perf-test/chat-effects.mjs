// ROOM_CASE=effects node tools/perf-test/chat-recovery.e2e.mjs
// Inspect computed styles, including theme rules that arrive after bridge.css.
import assert from 'node:assert/strict';

export async function verifyEffects(frame) {
  const result=await frame.evaluate(async()=>{
    const fluid=top.WarmthFluid,original=fluid.config;
    const samples=[];
    function install(doc) {
      const style=doc.createElement('style'),test=doc.createElement('span');
      test.id='late-theme-probe';
      test.setAttribute('aria-hidden','true');
      style.textContent=`
        html body #late-theme-probe,html body #late-theme-probe::after{
          position:fixed;left:0;top:0;width:2px;height:2px;pointer-events:none;
          content:'';background:rgb(87 102 120 / 50%);
          -webkit-backdrop-filter:blur(19px)!important;backdrop-filter:blur(19px)!important;
          animation-duration:2s!important;transition-duration:1s!important;
        }
        html body #late-theme-probe::before {
          content:'';animation-delay:2s!important;transition-delay:1s!important;
        }`;
      doc.head.append(style);
      doc.body.append(test);
      return {test,remove:()=>{style.remove();test.remove();}};
    }
    const probe=install(document),parent=install(top.document);
    const bars=()=>Array.from(document.querySelectorAll('.cr-room .cr-top,.cr-room .cr-inbar'));
    const values=(node,pseudo)=>{
      const css=node.ownerDocument.defaultView.getComputedStyle(node,pseudo);
      return {filter:css.backdropFilter||css.webkitBackdropFilter||'none',
        ad:parseFloat(css.animationDelay),td:parseFloat(css.transitionDelay),
        duration:parseFloat(css.animationDuration),transition:parseFloat(css.transitionDuration)};
    };
    const snap=async(mode,override={})=>{
      if(!fluid.save({...fluid.preset(mode),...override}))throw Error('cannot set preference');
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const html=document.documentElement;
      const out={mode,glass:fluid.policy.glass,move:fluid.policy.motion,
        clear:html.hasAttribute('data-fluid-clear'),still:html.hasAttribute('data-fluid-still'),
        bars:bars().map(el=>values(el).filter),
        delayed:[probe,parent].map(({test})=>values(test,'::before')),
        probes:[probe,parent].flatMap(({test})=>[values(test),values(test,'::after')])};
      samples.push(out);
    };
    try {
      await snap('fast');
      await snap('ultra');
      await snap('eco');
      await snap('ultra',{glass:false});
      await snap('ultra',{motion:false});
      await snap('ultra');
    } finally {
      probe.remove();
      parent.remove();
      fluid.save(original);
    }
    return samples;
  });
  for(const [n,s] of result.entries()) {
    assert.equal(s.glass,[1,4,5].includes(n),JSON.stringify(s));
    assert.equal(s.move,![2,4].includes(n));
    assert.equal(s.clear,!s.glass);
    assert.equal(s.still,!s.move);
    assert.equal(s.bars.length,2);
    if(s.clear)assert.deepEqual(s.bars,['none','none'],s.mode);
    for(const t of s.probes) {
      assert.equal(t.filter==='none',s.clear,JSON.stringify(s));
      assert.ok(s.still ? t.duration<.001 && t.transition===0 : t.duration===2 && t.transition===1,JSON.stringify(t));
    }
    for(const t of s.delayed) {
      assert.deepEqual([t.ad,t.td],s.still?[0,0]:[2,1]);
    }
  }
  assert.deepEqual(result[1].bars,result.at(-1).bars);
  assert.deepEqual(result[1].bars,result[4].bars);
  console.log('PASS fast and battery modes, independent motion and blur preferences, late theme rules in shell and chat');
  const page=frame.page();
  const prefs=await frame.evaluate(()=>({layout:WCS.get(),cfg:top.WarmthFluid.config}));
  const setMode=mode=>page.evaluate(mode=>WarmthFluid.save(WarmthFluid.preset(mode)),mode);
  const glass=()=>frame.waitForFunction(()=>{
    const state=document.documentElement.getAttribute('data-lg');
    return state?.startsWith('on')&&document.querySelector('#msglist [style*="--gx"]');
  });
  try {
    assert.ok(await setMode('ultra'));
    assert.ok(await frame.evaluate(()=>WCS.set('liquid')));
    await glass();
    assert.ok(await setMode('fast'));
    await frame.waitForFunction(()=>document.documentElement.dataset.lg==='film');
    assert.equal(await frame.locator('#msglist [style*="--gx"]').count(),0);
    assert.ok(await setMode('ultra'));
    await glass();
    await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
    await page.waitForFunction(()=>{
      const m=document.querySelector('.wos-win[data-page="Main"] iframe')?.contentDocument;
      return document.querySelector('.wos-win.top.ready[data-page="Notes"]') &&
        m?.documentElement.classList.contains('wos-covered') &&
        !m.documentElement.hasAttribute('data-lg') && !m.querySelector('#msglist [style*="--gx"]');
    });
    await page.evaluate(()=>WarmthOS.back());
    await glass();
  } finally {
    await frame.evaluate(({layout,cfg})=>{WCS.set(layout);top.WarmthFluid.save(cfg);},prefs);
  }
  await frame.waitForFunction(()=>!document.documentElement.hasAttribute('data-lg'));
  console.log('PASS live chat theme, resource mode, cover, return and theme removal');
}
