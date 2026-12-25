// Slow windows must earn their extra chances by being reopened. Check the
// number of real parked frames, eviction under pressure and the expiry timer.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

async function check(memory,capacity) {
  const {browser,page,base,srv}=await localBrowser({width:1180,height:760});
  const errors=[];
  try {
    page.setDefaultTimeout(20000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(memory=>{
      if (top!==window) return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      Object.defineProperty(navigator,'deviceMemory',{value:memory});
      Object.defineProperty(navigator,'connection',{value:null});
      localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'fast',preload:false}));
      localStorage.setItem('warmth.fx.trans','off');
      for (const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(key,'1');
      sessionStorage.setItem('warmth.intro.session','1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('yowen_session',JSON.stringify({id:'weight_test',login:'fixture',nick:'視窗測試'}));
    },memory);
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady);
    await page.clock.install();
    const parked=()=>page.evaluate(()=>[...document.querySelectorAll('.wos-win.warm')].map(el=>el.dataset.page).sort());
    const notes='Notes.dc.html';
    const others=['Album.html','WorldBook.html','Clock.dc.html','Settings.dc.html','Memory.html','Closet.html','Forum.dc.html'];
    await page.route('**/os/Notes.dc.html',async route=>{
      // Hold the HTML response for more than two 150 ms budgets.
      await page.waitForFunction(()=>performance.now()-window.launched>320);
      await route.continue();
    });
    async function visit(url) {
      const name=url.split('.')[0];
      const started=await page.evaluate(url=>{
        window.launched=performance.now();
        return WarmthOS.nav(url);
      },url);
      assert.equal(started,true);
      await page.waitForFunction(name=>document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
        !document.querySelector('.wos-moving'),name);
      const hit=await page.evaluate(()=>{
        const frame=document.querySelector('.wos-win.top.ready iframe');
        const already=!!frame.contentWindow.visited;
        frame.contentWindow.visited=true;
        WarmthOS.home();
        return already;
      });
      await page.waitForFunction(()=>WarmthOS.depth===0 && [...document.querySelectorAll('.wos-win')].every(el=>
        el.classList.contains('top')||el.classList.contains('warm')));
      const names=await parked();
      assert.ok(names.length<=capacity,names.join(','));
      assert.equal(new Set(names).size,names.length);
      return {hit,names};
    }
    // No first-use pinning, even for a characteristically slow page.
    assert.equal((await visit(notes)).hit,false);
    for (const url of others.slice(0,capacity)) await visit(url);
    assert.ok(!(await parked()).includes('Notes'));
    assert.equal((await visit(notes)).hit,false);
    assert.equal((await visit(notes)).hit,true);
    // Replace the earlier entries with unseen documents. Notes is now the oldest one.
    for (const url of others.slice(1,capacity)) assert.equal((await visit(url+'?fresh=1')).hit,false);
    for (const url of others.slice(capacity,capacity+3)) assert.ok((await visit(url)).names.includes('Notes'));
    // After three passes, an idle document loses its protection.
    assert.ok(!(await visit(others[0])).names.includes('Notes'));
    assert.equal((await visit(notes)).hit,false);
    assert.equal((await visit(notes)).hit,true);
    await page.clock.fastForward(238000);
    assert.ok((await parked()).includes('Notes'));
    await page.clock.fastForward(4000);
    assert.deepEqual(await parked(),[]);
    assert.deepEqual(errors,[]);
    console.log(memory,'GB hint,',capacity,'slots, revisit, bounded credit and four-minute virtual-time expiry passed');
  } finally {await browser.close();srv.close();}
}
await check(4,3);
await check(8,4);
