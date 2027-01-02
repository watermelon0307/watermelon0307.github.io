// Exercise the real Home template and pointer capture in an empty profile.
// Chromium supports trusted touch cancellation via CDP. WebKit uses real
// mouse inputs plus lostpointercapture. No external accounts or requests.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
import {pathToFileURL} from 'node:url';

export async function verifyHomeDrag({touch=false,width=390,folder:onlyFolders=false,both=false,search=false,flow=false}={}) {
  const {page,browser,context,base,srv}=await localBrowser({width,height:844},[],{mobileTouch:touch});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const root='warmth.home.layout';
  let frame;
  try {
    const cdp=touch?await context.newCDPSession(page):null;
    await page.addInitScript(()=>{
      if (window!==top) return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      sessionStorage.setItem('warmth.intro.session','1');
      for(const [key,value] of Object.entries({
        'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
        'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
        'warmth.home.duo':'1','warmth.ost':'{"on":false}',
        yowen_session:JSON.stringify({id:'u_desktest',login:'local',nick:'測試'})
      }))localStorage.setItem(key,value);
      if(!localStorage.getItem('warmth.home.widgets'))localStorage.setItem('warmth.home.widgets',JSON.stringify({
        v:1,seq:7,list:[{id:'w5',k:'clock',sz:'s',p:0},{id:'w6',k:'date',sz:'s',p:0}]
      }));
    });
    page.setDefaultTimeout(13000);
    async function open(){
      await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible);
      frame=page.frames().find(f=>f.url().includes('/Home.dc.html'));
      assert.ok(frame);
      await frame.waitForFunction(()=>window.WOS?.instance()?.canHoldMenu && document.querySelector('#hmroot'));
      await frame.evaluate(()=>{
        const i=WOS.instance();
        const fn=i.renderVals;
        window.probe={renders:0,moves:0};
        i.renderVals=function(...args){probe.renders++;return fn.apply(this,args);};
        document.addEventListener('pointermove',()=>probe.moves++,true);
      });
    }
    const snapshot=()=>frame.evaluate(()=>{
      const i=WOS.instance(),s=i.state;
      return {L:s.L,F:s.F,page:s.page,edit:s.edit,fo:s.fo,mode:i.g?.mode||'',merge:s.dr?.tg?.merge,
        dragging:document.querySelectorAll('[data-hm-drag],[data-hm-lift]').length,
        draggingWidget:s.wdr?.p,widgets:s.wl.map(w=>[w.id,w.p]),...probe};
    });
    const stored=()=>frame.evaluate(key=>localStorage.getItem(key),root);
    const wait=fn=>frame.waitForFunction(fn,null,{timeout:10000});
    const tick=()=>frame.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
    // State changes before the compositor finishes returning to the old
    // page. Verify the actual hit targets before starting another long press.
    // Do not force a click through a different app or the closing menu.
    const returned=async()=>{
      await wait(()=>{
        const grid=document.getElementById('hmgrid');
        const layers=['hmgrid','hmwidgets'].map(id=>document.getElementById(id));
        if (!grid || layers.some(el=>!el||(getComputedStyle(el).transform!=='none' && Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m41)>.4))) return false;
        return ['forum','closet'].every(id=>{
          const tile=grid.querySelector('[data-app="'+id+'"] .tile');
          if(!tile) return false;
          const r=tile.getBoundingClientRect();
          return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-app]')?.getAttribute('data-app')===id;
        });
      });
    };
    const box=async selector=>{
      const rect=await frame.locator(selector).first().boundingBox();
      assert.ok(rect,selector);
      return rect;
    };
    const point=async id=>{
      const b=await box('[data-app="'+id+'"] .tile');
      return {x:b.x+b.width/2,y:b.y+b.height/2};
    };
    const input=async(type,p)=>{
      if (cdp) return cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,
        touchPoints:type==='End'||type==='Cancel'?[]:[{id:1,x:p.x,y:p.y,radiusX:2,radiusY:2}]});
      if (type==='Start') { await page.mouse.move(p.x,p.y);return page.mouse.down(); }
      if (type==='Move') return page.mouse.move(p.x,p.y);
      if (type==='Cancel') {
        await frame.evaluate(()=>{
          const g=WOS.instance().g;
          document.getElementById('hmroot').releasePointerCapture(g.pid);
        });
        await page.mouse.move(p.x-1,p.y);
      }
      await page.mouse.up();
    };
    const hold=async(p,menu)=>{
      await input('Start',p);
      if (menu) await frame.locator('dialog.warmth-context[open]').waitFor();
      else await wait(()=>WOS.instance().g?.mode==='drag' && WOS.instance().state.edit);
    };
    const move=async(start,end,steps=7)=>{
      for(let j=1;j<=steps;j++)await input('Move',{x:start.x+(end.x-start.x)*j/steps,y:start.y+(end.y-start.y)*j/steps});
      await tick();
    };
    const stop=()=>wait(()=>{const i=WOS.instance();return !i.g&&!i.state.dr&&!i.state.wdr&&!document.querySelector('[data-hm-drag],[data-hm-lift]');});
    await open();
    if (flow) {
      const {verifyHomeFlow}=await import('./home-flow.mjs');
      await verifyHomeFlow({open,home:()=>frame,page,wait,stored,input,tick,stop,snapshot,errors});
      return;
    }
    if (search) {
      await returned();
      const {verifySearchPull}=await import('./home-search.mjs');
      await verifySearchPull({page,frame,width,stored,point,input,tick,stop,snapshot,errors});
      return;
    }
    if (onlyFolders) {
      const {verifyFolders}=await import('./home-folders.mjs');
      await verifyFolders({assert,open,home:()=>frame,snapshot,wait,input,move,point,hold,stored,stop,box,tick,errors});
      return;
    }
    const old=await snapshot(),raw=await stored();
    assert.deepEqual(old.L.pages[0].slice(0,2),['forum','closet']);
    await returned();
    if (both) {
      // Both pages are visible. Crossing the middle must not start the timer
      // for leaving the screen, or put a right-hand drop on the first page.
      const scene=await box('#hmroot');
      assert.ok(scene.width>=779);
      const left=await point('forum'),right=await point('travel');
      await hold(left);
      await move(left,right,12);
      await wait(()=>WOS.instance().state.dr?.tg?.merge==='travel');
      await frame.waitForTimeout(720);
      assert.equal((await snapshot()).page,0,'holding over a visible neighbour must not flip');
      await input('Cancel',right);
      await stop(); await returned();
      assert.equal(await stored(),raw);

      await hold(left);
      await move(left,right);
      await wait(()=>WOS.instance().g?.mode==='drag');
      await page.setViewportSize({width:390,height:844});
      await stop();
      await input('End',left);
      assert.equal(await stored(),raw);
      await page.setViewportSize({width,height:844});
      await wait(()=>document.getElementById('hmroot').offsetWidth>=780);
      await returned();

      const transfer=async(dest,expected)=>{
        const tile=await box('[data-wg="w5"]');
        const from={x:tile.x+tile.width/2,y:tile.y+tile.height/2};
        const to={x:scene.x+dest,y:scene.y+243};
        await hold(from,true);
        await move(from,to,12);
        await frame.waitForFunction(p=>WOS.instance().state.wdr?.p===p,expected);
        assert.equal((await snapshot()).page,0);
        await input('End',to); await stop();
        await open();
        const after=await snapshot();
        assert.equal(after.widgets.find(([id])=>id==='w5')[1],expected);
        assert.equal(after.widgets.filter(([id])=>id==='w5').length,1);
        assert.equal((await box('[data-wg="w5"]')).x>scene.x+390,expected===1);
        assert.deepEqual(after.L.pages.flat().sort(),old.L.pages.flat().sort());
      };
      await transfer(500,1);
      await transfer(105,0);
      // A release on an empty row on the other visible page must survive
      // a real reload, even if no further pointer move was delivered.
      const from=await point('closet'),to={x:scene.x+539,y:scene.y+532};
      await hold(from);
      await move(from,to);
      await input('End',to);
      await stop();await open();
      const after=await snapshot();
      assert.equal(after.L.pages[1].includes('closet'),true);
      // A tablet has one centred Dock. Both halves accept drops, while the
      // blank area beside the tray stays part of the correct desktop page.
      const tray=await box('[data-guide-dock]');
      assert.ok(Math.abs(tray.width-350)<1);
      assert.ok(Math.abs(tray.x+tray.width/2-scene.x-scene.width/2)<1);
      for (const [i,id] of after.L.dock.entries()) {
        const center=await point(id);
        assert.ok(Math.abs(center.x-tray.x-(i+.5)*87.5)<2,id+' must be inside its slot');
      }
      const targets=await frame.evaluate(()=>{
        const h=WOS.instance();
        h.g={wide:true};
        try {return [90,264,528,695].map(x=>h.targetAt(x,750,'forum')); }
        finally {h.g=null;}
      });
      assert.deepEqual(targets.map(t=>t.z==='dock'&&t.full?'full':t.p),[0,'full','full',1]);
      const last=after.L.dock.at(-1);
      const donate=await point(last), rightSpace={x:scene.x+680,y:scene.y+550};
      await hold(donate);
      await move(donate,rightSpace);
      await input('End',rightSpace);await stop();await open();
      assert.ok((await snapshot()).L.pages[1].includes(last));
      const back=await point(last), finalSlot={x:tray.x+306,y:tray.y+46};
      await hold(back);
      await move(back,finalSlot);
      await input('End',finalSlot);await stop();await open();
      assert.deepEqual((await snapshot()).L,after.L,'drop into the right half of the Dock, then reload');
      assert.deepEqual(after.L.pages.flat().sort(),old.L.pages.flat().sort());
      assert.deepEqual(errors,[]);
      console.log('✓ Direct transfer between two visible pages, release, cancel and reload',width,touch?'touch':'mouse');
      return;
    }
    const a=await point('forum'),b=await point('closet');
    await hold(a);
    // Wait past the secondary menu's old hold timer without moving.
    await page.waitForTimeout(220);
    assert.equal((await snapshot()).mode,'drag');
    await frame.locator('.hm-first').waitFor();
    assert.ok((await frame.locator('.hm-first').textContent()).includes('合併'));
    assert.equal(await frame.locator('dialog.warmth-context[open]').count(),0);
    assert.deepEqual(await frame.locator('.hm-edit button').evaluateAll(buttons=>buttons.map(b=>b.textContent.trim()||b.ariaLabel)),['新增','桌布','完成']);
    assert.equal(await frame.locator('#ync:visible, .hmood, .hl-btn:visible, .addt, .pgd').count(),0);
    assert.equal(await frame.locator('#hm-pages [data-current]').count(),1);
    await move(a,b,15);
    await wait(()=>WOS.instance().state.dr?.tg?.merge==='closet');
    assert.equal(await frame.locator('dialog.warmth-context[open]').count(),0);
    const begin=await snapshot();
    for(let j=0;j<20;j++)await input('Move',{x:b.x+Math.sin(j)*4,y:b.y+j%4});
    await tick();
    const end=await snapshot();
    assert.ok(end.moves>begin.moves);
    assert.ok(end.renders-begin.renders < end.moves-begin.moves,'do not rebuild the desktop for every move');
    assert.equal(end.dragging,1);
    await input('Cancel',b);
    await stop();
    assert.equal(await stored(),raw);
    assert.deepEqual((await snapshot()).L,old.L);
    assert.equal((await snapshot()).edit,false);
    const host=await box('#hmroot');
    const edge={x:host.x+host.width*.964,y:host.y+host.height*.47};
    await hold(a);
    await move(a,edge);
    await wait(()=>WOS.instance().state.page===1);
    await input('Cancel',edge);
    await stop();
    assert.deepEqual((await snapshot()).page,old.page);
    assert.equal(await stored(),raw);
    assert.deepEqual((await snapshot()).L,old.L);
    console.log('✓ Shortcuts, interrupted merge and edge rollback',{moves:end.moves-begin.moves,renders:end.renders-begin.renders});
    await returned();
    const wg=await box('[data-wg="w5"]');
    const wp={x:wg.x+wg.width/2,y:wg.y+wg.height/2};
    const widgets=await frame.evaluate(()=>localStorage.getItem('warmth.home.widgets'));
    await hold(wp,true);
    await move(wp,edge);
    await wait(()=>WOS.instance().state.wdr?.p===1);
    await input('Cancel',edge);
    await stop();
    assert.equal(await frame.evaluate(()=>localStorage.getItem('warmth.home.widgets')),widgets);
    assert.deepEqual((await snapshot()).widgets,old.widgets);
    assert.equal((await snapshot()).page,old.page);
    await returned();
    console.log('✓ Interrupted widget move across pages retains both original positions');
    await hold(a);
    await move(a,b,14);
    await wait(()=>WOS.instance().state.dr?.tg?.merge==='closet');
    await input('End',b);
    await stop();
    await wait(()=>!!WOS.instance().state.fo);
    const fid=(await snapshot()).fo;
    const hint=()=>frame.locator('.hm-first');
    await hint().waitFor();
    assert.ok((await hint().textContent()).includes('點名稱改名'));
    assert.ok(await frame.locator('#hmroot').evaluate(el=>el.inert));
    assert.deepEqual((await snapshot()).F[fid].apps,['closet','forum']);
    const name=frame.locator('#fdname');
    if (touch) await name.tap(); else await name.click();
    assert.equal(await hint().count(),0);
    assert.equal(await name.evaluate(el=>el.selectionEnd-el.selectionStart===el.value.length),true);
    await name.fill('保留原名');
    await name.press('Escape');
    assert.equal(await name.inputValue(),(await snapshot()).F[fid].n);
    assert.equal(await frame.locator('#hmfolder .pin, #hmfolder .fd-tools').count(),0);
    const longTitle='📚親友與生活閱讀筆記清單';
    await name.fill(longTitle+'超出');
    assert.equal(await name.inputValue(),longTitle,'12 graphemes including emoji');
    await name.dispatchEvent('keydown',{key:'Enter',isComposing:true});
    assert.equal(await name.evaluate(el=>el===document.activeElement),true);
    await name.fill('  生活  ');
    await name.press('Enter');
    await wait(()=>WOS.instance().state.F[WOS.instance().state.fo]?.n==='生活');
    assert.equal(await frame.evaluate(()=>document.activeElement?.id),'hmfolder');
    await name.fill('撤銷');
    await name.press('Escape');
    await wait(()=>document.activeElement?.id==='hmfolder');
    assert.equal(await name.inputValue(),'生活');
    assert.equal((await snapshot()).F[fid].n,'生活');
    assert.equal((await snapshot()).fo,fid);
    await frame.locator('#fdwell').click({position:{x:156,y:9}});
    await wait(()=>!WOS.instance().state.fo);
    await frame.locator('.hm-edit .ebd').click();
    await frame.locator('[data-app="'+fid+'"] .app').click();
    await frame.locator('#fdwell').waitFor();
    assert.equal(await hint().count(),0);
    await frame.getByRole('button',{name:'關閉資料夾',exact:true}).click({position:{x:21,y:180}});
    await wait(()=>!WOS.instance().state.fo);
    await open();
    assert.deepEqual((await snapshot()).F[fid].apps,['closet','forum']);
    assert.equal((await snapshot()).F[fid].n,'生活');
    const folder=await point(fid),mood=await point('mood');
    await hold(mood);
    assert.equal(await hint().count(),0,'edit hint stays dismissed after a reload');
    await move(mood,folder,13);
    await frame.waitForFunction(id=>WOS.instance().state.dr?.tg?.merge===id,fid);
    await input('End',folder);
    await stop();
    assert.deepEqual((await snapshot()).F[fid].apps,['closet','forum','mood']);
    await open();
    await frame.locator('[data-app="'+fid+'"] .app').click();
    await wait(()=>!!WOS.instance().pressFolder);
    assert.equal(await hint().count(),0,'folder hint stays dismissed after a reload');
    // Check before waiting for the animation. Delaying this keystroke can
    // hide a first-frame focus failure on mobile and fall back to the body.
    assert.equal(await frame.evaluate(()=>document.activeElement?.id),'hmfolder');
    await frame.locator('[data-fd-id=mood] .app').press('Shift+ArrowUp');
    await wait(()=>WOS.instance().state.F[WOS.instance().state.fo]?.apps.length===2);
    assert.equal(await frame.evaluate(()=>document.activeElement?.closest('[data-fd-id]')?.dataset.fdId),'forum');
    // Leave a two-app folder by just a few pixels. The other icon
    // replaces the folder, with no need for a second edit operation.
    await frame.locator('#fdwell').evaluate(async el=>{
      await Promise.allSettled(el.getAnimations().map(a=>a.finished));
    });
    const cell=await box('[data-fd-id=forum] .tile'), panel=await box('#fdwell');
    const inside={x:cell.x+cell.width/2,y:cell.y+cell.height/2}, outside={x:inside.x,y:panel.y+panel.height+4};
    await input('Start',inside);
    await wait(()=>WOS.instance().g?.mode==='arrange');
    await move(inside,outside,4);
    await input('End',outside);
    await stop();
    await wait(()=>!WOS.instance().state.fo);
    if(touch){
      // On Chromium the first toolbar tap after a drop can end without
      // a compatibility click. A tap must act exactly once, a swipe never.
      const done=frame.locator('.hm-edit .ebd');
      await done.evaluate(el=>{
        window.probe.done=0;
        el.addEventListener('click',()=>window.probe.done++);
      });
      await done.tap();
      await wait(()=>!WOS.instance().state.edit);
      await done.waitFor({state:'hidden'});
      assert.equal((await snapshot()).done,1);
      await returned();
      const anchor=await point('forum');
      await hold(anchor);await input('End',anchor);await stop();
      await done.waitFor();
      const btn=await box('.hm-edit .ebd');
      const finger={x:btn.x+btn.width/2,y:btn.y+btn.height/2};
      const away={x:finger.x-80,y:finger.y+44};
      await input('Start',finger);await move(finger,away,4);
      await input('End',away);await tick();
      assert.equal((await snapshot()).done,1);
      assert.ok((await snapshot()).edit);
      await done.press('Enter');
      await wait(()=>!WOS.instance().state.edit);
      assert.equal((await snapshot()).done,2);
    }
    await open();
    const final=await snapshot();
    assert.equal(final.F[fid],undefined);
    const apps=({L})=>[...L.pages.flat(),...L.dock].sort();
    assert.deepEqual(apps(final),apps(old));
    assert.equal(new Set(apps(final)).size,apps(final).length);
    assert.deepEqual(errors,[]);
    console.log('✓ Merge, rename, add to existing folder, automatic dissolution and reload',browser.browserType().name(),width,touch?'touch':'mouse');
  } catch (e) {
    if (frame)console.error(await frame.evaluate(()=>{
      const i=WOS.instance(),s=i.state,g=i.g;
      return {pressed:g?.mode,who:g?.id,widget:g?.wid,page:s.page,edit:s.edit,fo:s.fo,icons:s.L.pages,
        dragging:s.dr,wdrag:s.wdr,menu:!!document.querySelector('dialog.warmth-context[open]'),
        lift:document.querySelector('[data-hm-lift]')?.outerHTML.slice(0,160),...probe};
    }).catch(()=>null),errors);
    throw e;
  } finally {
    await browser.close();
    srv.close();
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  await verifyHomeDrag({touch:process.env.DRAG_TOUCH==='1',width:Number(process.env.DRAG_WIDTH||390),folder:process.env.DRAG_FOLDER==='1',both:process.env.DRAG_BOTH==='1',search:process.env.DRAG_SEARCH==='1',flow:process.env.DRAG_FLOW==='1'});
}
