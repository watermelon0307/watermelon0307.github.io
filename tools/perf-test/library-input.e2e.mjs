// Exercise the real home library through keyboard, pointer and touch events.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

async function verify(touch) {
  const viewport=touch?{width:390,height:844}:{width:1440,height:960};
  const {browser,page,base,srv}=await localBrowser(viewport,[],{mobileTouch:touch});
  try {
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      if (window!==top) return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for (const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(key,'1');
      sessionStorage.setItem('warmth.intro.session','1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('yowen_session',JSON.stringify({id:'lib_test',login:'fixture',nick:'選單測試'}));
    });
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady);
    const selector='.wos-win[data-page="Home"] iframe';
    const home=await (await page.locator(selector).elementHandle()).contentFrame();
    const open=home.locator('.hl-btn:not(.hl-manor)');
    const search=home.locator('.hl-pane input');
    const item=id=>home.locator('.hl-pane .hl-app[data-id="'+id+'"]');
    await open.waitFor();
    await home.evaluate(()=>{
      window.calls=[];
      window.coverChecks=[];
      document.addEventListener('wos:covered',()=>queueMicrotask(()=>{
        const pane=document.querySelector('.hl-pane');
        coverChecks.push(pane.hidden && pane.inert && !document.documentElement.hasAttribute('data-wos-home-library'));
      }));
      const go=WOS.go;
      WOS.go=(href,button)=>{
        const rect=button.getBoundingClientRect();
        calls.push({id:button.dataset.id,origin:rect.width>0 && rect.height>0 && !!button.closest('.hl-pane.on')});
        return go(href,button);
      };
      // A click delivered from the previous hit test must never reopen the
      // dialog or enqueue a second route during its exit transition.
      document.addEventListener('click',e=>{
        if (!e.isTrusted || !e.target.closest('.hl-app')) return;
        window.immediate=top.WarmthOS.depth===1 && document.querySelector('.hl-pane').inert;
        const other=document.querySelector('.hl-app[data-id="photos"]');
        other.dispatchEvent(new MouseEvent('click',{bubbles:true}));
      });
    });
    const focused=()=>home.waitForFunction(()=>document.activeElement.matches('.hl-btn:not(.hl-manor)'));
    const opened=async name=>{
      await page.waitForFunction(name=>document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
        !document.querySelector('.wos-moving,.wos-slash'),name);
      if(name==='Chizu'){
        const host=page.frameLocator('.wos-win.top[data-page="Chizu"] iframe');
        const child=host.frameLocator('#ch-app:not([hidden]) iframe');
        const memo=child.locator('.nt-memo').getByLabel('記一則備忘',{exact:true});
        await memo.waitFor({timeout:75000});
        assert.match(await memo.evaluate(el=>el.ownerDocument.location.hash),/^#\/notes\?view=memo(?:&|$)/);
        assert.ok(await memo.isEditable());
      }
      assert.equal(await page.evaluate(()=>WarmthOS.depth),1);
      assert.equal(await home.evaluate(()=>window.immediate),true);
      assert.equal(await open.getAttribute('aria-expanded'),'false');
      assert.equal(await home.evaluate(()=>coverChecks.at(-1)),true,'finish hiding under an opaque app');
      await page.evaluate(()=>WarmthOS.home());
      await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
    };
    if (!touch) {
      await open.press('Enter');
      assert.equal(await open.getAttribute('aria-expanded'),'true');
      assert.ok(await search.evaluate(e=>document.activeElement===e));
      await search.fill('__no_such_app__');
      await home.locator('.hl-none.on').waitFor();
      await search.press('Escape');
      await focused();
      await open.press('Space');
      await search.fill('設定');
      assert.equal(await item('me').isVisible(),true);
      assert.equal(await item('notes').isVisible(),false);
      await item('me').press('Enter');
      await opened('Settings');
      await focused();
    }
    const activate=loc=>touch?loc.tap():loc.click();
    await activate(open);
    assert.ok(await search.evaluate(e=>document.activeElement!==e));
    if(touch) {
      const geometry=await item('notes').evaluate(el=>{
        const root=WOS.root(), box=el.closest('.hl-scroll');
        const x=el.getBoundingClientRect().left;
        el.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
        return [root.scrollLeft,root.scrollTop,el.getBoundingClientRect().left===x,box.scrollTop>0];
      });
      assert.deepEqual(geometry,[0,0,true,true],'centering a tile cannot scroll the launcher canvas');
    }
    const close=home.locator('.hl-close');
    // A finger down during opening must land on the same control on release.
    // Seek actual transitions, including on slow renderers, without a sleep.
    const target=await close.evaluate(el=>{
      const pane=el.closest('.hl-pane');
      const animations=pane.getAnimations();
      for (const a of animations) {a.pause();a.currentTime=0;}
      const box=el.getBoundingClientRect();
      const x=box.left+box.width/2,y=box.bottom-3;
      const down=document.elementFromPoint(x,y)===el;
      for (const a of animations) a.finish();
      const up=document.elementFromPoint(x,y)===el;
      return {down,up,large:el.offsetHeight>=44 && el.offsetWidth>=44};
    });
    assert.deepEqual(target,{down:true,up:true,large:true});
    await home.evaluate(()=>{
      window.retainedTile=document.querySelector('.hl-app[data-id="notes"]');
      window.priorInput=document.querySelector('.hl-pane input');
      document.querySelector('.hl-scroll').scrollTop=300;
    });
    await search.fill('__filtered__');
    await home.locator('.hl-none.on').waitFor();
    await activate(close);
    assert.equal(await open.getAttribute('aria-expanded'),'false');
    assert.equal(await home.locator('.hl-pane').evaluate(e=>e.inert),true);
    await activate(open);
    assert.equal(await open.getAttribute('aria-expanded'),'true');
    assert.equal(await search.inputValue(),'');
    assert.equal(await item('notes').evaluate(el=>window.retainedTile===el),true);
    assert.equal(await home.evaluate(()=>window.priorInput.isConnected),false);
    assert.equal(await home.locator('.hl-scroll').evaluate(el=>el.scrollTop),0);
    assert.equal(await home.locator('.hl-g[hidden],.hl-app[hidden],.hl-none.on').count(),0);
    // A changed launcher inventory invalidates the previous list.
    await activate(close);
    await home.evaluate(()=>{
      const inst=WOS.instance();
      window.priorOff=inst.offHome;
      inst.offHome=function(){return {...window.priorOff?.call(this),notes:true};};
    });
    await activate(open);
    assert.equal(await item('notes').count(),0);
    await activate(close);
    await home.evaluate(()=>{WOS.instance().offHome=window.priorOff;});
    await activate(open);
    assert.equal(await item('notes').count(),1);
    await search.fill('備忘錄');
    assert.equal(await item('notes').evaluate(el=>el.closest('.hl-g').dataset.g),'chizu');
    await activate(item('notes'));
    await opened('Chizu');
    const expected=(touch?['notes']:['me','notes']).map(id=>({id,origin:true}));
    assert.deepEqual(await home.evaluate(()=>window.calls),expected);
    await page.evaluate(()=>WarmthFluid.save({...WarmthFluid.config,lowMemory:true}));
    await home.waitForFunction(()=>!document.querySelector('.hl-pane').firstChild);
    await activate(open);
    assert.equal(await item('notes').count(),1);
    await search.fill('備忘錄');
    await page.evaluate(()=>WarmthFluid.save({...WarmthFluid.config,saveData:true}));
    assert.equal(await search.inputValue(),'備忘錄','changing resource mode cannot clear a visible search');
    await activate(close);
    await home.waitForFunction(()=>!document.querySelector('.hl-pane').firstChild);
    assert.deepEqual(errors,[]);
    console.log(viewport.width,'px, immediate single dispatch, origin, close and re-entry passed');
  } finally { await browser.close();srv.close(); }
}
await verify(false);
await verify(true);
