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
      assert.equal(await page.evaluate(()=>WarmthOS.depth),1);
      assert.equal(await home.evaluate(()=>window.immediate),true);
      assert.equal(await open.getAttribute('aria-expanded'),'false');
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
      assert.equal(await item('settings').isVisible(),true);
      assert.equal(await item('notes').isVisible(),false);
      await item('settings').press('Enter');
      await opened('Settings');
      await focused();
    }
    const activate=loc=>touch?loc.tap():loc.click();
    await activate(open);
    assert.ok(await search.evaluate(e=>document.activeElement!==e));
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
    await activate(close);
    assert.equal(await open.getAttribute('aria-expanded'),'false');
    assert.equal(await home.locator('.hl-pane').evaluate(e=>e.inert),true);
    await activate(open);
    await activate(item('notes'));
    await opened('Notes');
    const expected=(touch?['notes']:['settings','notes']).map(id=>({id,origin:true}));
    assert.deepEqual(await home.evaluate(()=>window.calls),expected);
    assert.deepEqual(errors,[]);
    console.log(viewport.width,'px, immediate single dispatch, origin, close and re-entry passed');
  } finally { await browser.close();srv.close(); }
}
await verify(false);
await verify(true);
