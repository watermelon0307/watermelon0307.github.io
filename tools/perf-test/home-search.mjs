// DRAG_SEARCH=1 node tools/perf-test/home-drag.e2e.mjs
// Share the live desktop's fixture, pointer input and layout snapshot.
import assert from 'node:assert/strict';

export async function verifySearchPull({page,frame,width,stored,point,input,tick,stop,snapshot,errors}) {
  const glass=frame.locator('.hl-btn[aria-haspopup="dialog"]');
  const panel=frame.locator('.hl-pane');
  const saved=await stored();
  const start=await point('forum');
  if(width>=820)assert.ok((await frame.locator('#hmroot').evaluate(el=>el.offsetWidth))>=780);
  const down=dy=>({x:start.x+3,y:start.y+dy});
  const pull=async dy=>{
    await input('Start',start);
    await input('Move',down(14));
    await input('Move',down(dy));
    await tick();
  };
  const clean=async()=>{
    await stop();
    assert.equal(await panel.isVisible(),false);
    assert.equal(await glass.getAttribute('aria-expanded'),'false');
    assert.equal(await glass.evaluate(el=>el.style.transform),'');
    assert.equal(await stored(),saved);
    assert.equal((await snapshot()).page,0);
    assert.deepEqual(errors,[]);
  };
  await page.evaluate(async()=>{
    const file=await fetch('/api/core/files',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op:'create',id:crypto.randomUUID(),kind:'text',title:'聊天訪談清單',text:'測試資料'})});
    if(!file.ok)throw Error('Missing local search fixture '+file.status);
    const original=window.fetch;
    window.readGroups=[];
    window.fetch=function(path,init){
      if(String(path)==='/api/core/find'){
        const req=JSON.parse(init.body);
        if(req.op==='search')readGroups.push(req.group);
      }
      return original.apply(this,arguments);
    };
  });
  await frame.evaluate(()=>{
    probe.search=0;
    document.addEventListener('wos:library',()=>probe.search++);
  });
  await pull(100);
  assert.equal((await snapshot()).mode,'search','a downward swipe from the icon grid should track Spotlight');
  assert.ok(await glass.evaluate(el=>!!el.style.transform),'show drag feedback on the magnifier');
  assert.equal(await panel.isVisible(),false,'do not load results while pulling');
  // A burst in one frame should not render the desktop repeatedly.
  const moves=await frame.evaluate(async()=>{
    const inst=WOS.instance(), g=inst.g, root=document.getElementById('hmroot');
    const before=probe.renders, writes=[];
    const observer=new MutationObserver(records=>writes.push(...records));
    observer.observe(document.querySelector('.hl-btn[aria-haspopup="dialog"]'),{attributes:true,attributeFilter:['style']});
    for(let n=1;n<=48;++n)root.dispatchEvent(new PointerEvent('pointermove',{
      bubbles:true, pointerId:g.pid, clientX:g.x0, clientY:g.y0+100+n, buttons:1, isPrimary:true
    }));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    observer.disconnect();
    return {writes:writes.length,renders:probe.renders-before};
  });
  assert.equal(moves.writes,1,'one magnifier paint per burst');
  assert.ok(moves.renders<5,'leave desktop layout alone when following a gesture');
  await input('Cancel',down(100));
  await clean();
  await pull(24);
  await input('End',down(24));
  await clean();
  await pull(96);
  await input('Move',down(5));
  await input('End',down(5));
  await clean();
  await pull(90);
  await frame.evaluate(()=>document.dispatchEvent(new Event('wos:covered')));
  await input('End',down(90));
  await clean();
  await frame.evaluate(()=>document.dispatchEvent(new Event('wos:uncovered')));
  assert.equal(await frame.evaluate(()=>probe.search),0,'cancelled pulls must never open a panel');
  await pull(110);
  await input('End',down(110));
  await panel.locator('input').waitFor();
  const field=panel.locator('input');
  assert.equal(await field.evaluate(el=>el===document.activeElement),true,'direct keyboard entry');
  assert.equal(await glass.getAttribute('aria-expanded'),'true');
  assert.equal(await frame.evaluate(()=>probe.search),1);
  await field.fill('聊天');
  await panel.locator('button.hl-app:not([hidden])').first().waitFor();
  await panel.locator('.hl-choice[data-find="apps"][aria-pressed="true"]').waitFor();
  assert.deepEqual(await page.evaluate(()=>readGroups),[],'a swipe or app filter must not scan private content');
  await panel.locator('.hl-choice[data-find="files"]').click();
  await panel.locator('.hl-hit').filter({hasText:'聊天訪談清單'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>readGroups),['files'],'read only the scope selected');
  await field.press('Escape');
  await panel.waitFor({state:'hidden'});
  await clean();
  await pull(114);
  await page.emulateMedia({reducedMotion:'reduce'});
  await frame.waitForFunction(()=>!WarmthMotion.gestures() && !WOS.instance().g);
  await input('End',down(114));
  await clean();
  await pull(112);
  await input('End',down(112));
  await clean();
  await glass.click();
  await panel.locator('input').waitFor();
  assert.equal(await frame.evaluate(()=>probe.search),2,'ordinary search remains available');
  assert.deepEqual(errors,[]);
  console.log('PASS search swipe, drag feedback, capture loss, reversal, hide, live search, motion preference and preserved layout');
}
