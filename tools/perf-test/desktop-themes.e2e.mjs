// Exercise the real Studio selector, shell, saved preferences and live frames.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const palette=JSON.parse(readFileSync(new URL('../../design-system/theme-index.json',import.meta.url),'utf8')).themes.filter(x=>x.desktop);
const current=['aero','lagoon','sakura','mint','amber','ocean','violet','graphite','mist'];
const legacy=process.env.THEME_BASELINE==='1';
if(!legacy) assert.equal(palette.length,9);
const extra=legacy?[]:palette.map(t=>t.id);
const sizes=process.env.THEME_WIDTHS?.split(',').map(Number)||[390,820,1365];
const report=[];
const input=process.env.THEME_INPUT==='1';
const interactions=[];

// Opt-in separate pass, using real pointer input and Event Timing. The
// duration threshold is 16 ms in Chromium. Missing entries remain null.
// Two rAF callbacks give a fallback scheduling interval, not display latency.
async function measureClicks(studio,width,tones) {
  await studio.evaluate(()=>{
    const samples=window.inputSamples=[], events=window.inputEvents=[];
    const home=Array.from(top.document.querySelectorAll('iframe')).find(f=>f.src.includes('/Home.dc'));
    if(!home?.contentDocument) throw Error('Home frame missing');
    const capture=e=>{
      const el=e.target.closest('[data-tone]');
      if(!e.isTrusted || !el) return;
      const row={tone:el.dataset.tone,start:e.timeStamp,delay:performance.now()-e.timeStamp};
      samples.push(row);
      // Feedback and propagation are different. Measure both rather than
      // assuming all three documents have applied the theme on first paint.
      const ready=()=>{
        if([document,top.document,home.contentDocument].every(d=>d.documentElement.dataset.wosTone===row.tone)){
          row.propagated=performance.now()-row.start;
          requestAnimationFrame(()=>{row.afterSwitchFrame=performance.now()-row.start;});
        }else requestAnimationFrame(ready);
      };
      requestAnimationFrame(ready);
      requestAnimationFrame(()=>requestAnimationFrame(()=>{row.twoFrames=performance.now()-row.start;}));
    };
    document.addEventListener('click',capture,true);
    const read=entries=>{
      for(const e of entries) if(e.name==='click') events.push({start:e.startTime,ms:e.duration});
    };
    const observer=new PerformanceObserver(list=>read(list.getEntries()));
    observer.observe({type:'event',durationThreshold:16});
    window.endSample=()=>{
      document.removeEventListener('click',capture,true);
      read(observer.takeRecords());
      observer.disconnect();
      return samples.map(s=>({
        tone:s.tone,delay:+s.delay.toFixed(1),twoFrames:+s.twoFrames.toFixed(1),
        propagated:+s.propagated.toFixed(1),afterSwitchFrame:+s.afterSwitchFrame.toFixed(1),
        event:events.find(e=>Math.abs(e.start-s.start)<1)?.ms??null
      }));
    };
  });
  for(const tone of tones) {
    await studio.locator('[data-tone="'+tone+'"]').click({timeout:12000});
    await studio.waitForFunction(k=>window.inputSamples.at(-1)?.tone===k &&
      window.inputSamples.at(-1)?.twoFrames!==undefined && window.inputSamples.at(-1)?.afterSwitchFrame!==undefined &&
      document.querySelector('[data-tone="'+k+'"]').getAttribute('aria-checked')==='true',tone);
  }
  const samples=await studio.evaluate(()=>window.endSample());
  assert.deepEqual(samples.map(s=>s.tone),tones);
  interactions.push({width,samples});
  console.log('Input',width,samples.map(s=>s.event));
}
const {browser,context,page,base,srv}=await localBrowser();
try {
  const errors=[];
  let profileLoads=0; page.on("request",r=>{if(r.url().endsWith("/design-system/desktop.css"))profileLoads++;});
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    if(window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
        'warmth.guide.offer.v1':'1','warmth.create.auto':'off','yowen_session':JSON.stringify({id:'u_test',login:'tester',nick:'測試'})}))localStorage.setItem(key,value);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const home=page.frames().find(f=>f.url().includes('/Home.dc'));
  await home.waitForSelector('.hroot.wdef');
  assert.equal(profileLoads,0,'default appearance does not load optional frame CSS');
  await page.evaluate(()=>WarmthOS.nav('Studio.dc.html#tone'));
  await page.frameLocator('iframe[src*="Studio.dc"]').locator('[data-tone="aero"]').waitFor();
  const studio=page.frames().find(f=>f.url().includes('/Studio.dc'));
  const hint=page.locator('.ywt-hint [data-h="x"]');
  if(await hint.isVisible()) await hint.click();
  // Change the actual button token without applying it. The active project
  // and the independent system appearance must survive one another.
  await studio.evaluate(()=>WOS.instance().edit(t=>{t.btn='square';},'test',{noFork:true}));
  await studio.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.studio.draft')||'null')?.tok?.btn==='square');
  const before=await studio.evaluate(()=>{
    const s=WOS.instance();
    window.qaStudio=s;
    const setState=s.setState;
    window.toneQA={inClick:false,editorUpdates:0};
    s.setState=function(...args){
      if(window.toneQA.inClick) window.toneQA.editorUpdates++;
      return setState.apply(this,args);
    };
    return JSON.stringify(s.state.tok);
  });
  const homeHandle=await home.evaluateHandle(()=>WOS.instance());
  const choose=async tone=>{
    const t=await studio.evaluate(k=>{
      const button=document.querySelector('[data-tone="'+k+'"]');
      if(!button) throw Error('Missing tone '+k);
      const start=performance.now();
      window.toneQA.inClick=true;
      try {button.click();} finally {window.toneQA.inClick=false;}
      return new Promise(resolve=>requestAnimationFrame(()=>{
        resolve({ms:+(performance.now()-start).toFixed(1),color:getComputedStyle(document.documentElement).getPropertyValue('--wk-acc').trim()});
      }));
    },tone);
    await page.waitForFunction(k=>document.documentElement.dataset.wosTone===k,tone);
    await home.waitForFunction(k=>document.documentElement.dataset.wosTone===k,tone);
    await studio.waitForFunction(k=>document.documentElement.dataset.wosTone===k &&
      document.querySelector('[data-tone="'+k+'"]').getAttribute('aria-checked')==='true',tone);
    assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.ui.tone')),tone==='mist'?null:tone);
    return t;
  };
  for(const width of sizes) {
    await page.setViewportSize({width,height:width===820?1060:844});
    await studio.waitForFunction(w=>innerWidth>0 && document.querySelector('.tone-grid').offsetWidth>0,width);
    const row={width,original:{},added:{}};
    for(const tone of current) row.original[tone]=(await choose(tone)).ms;
    const distinct=new Set();
    for(const entry of (legacy?[]:palette)) {
      const tone=entry.id;
      const applied=await choose(tone);
      row.added[tone]=applied.ms;
      const expected=entry.accent.toLowerCase();
      for(const frame of [studio,home,page]) {
        await frame.waitForFunction(color=>getComputedStyle(document.documentElement).getPropertyValue('--wk-acc').trim().toLowerCase()===color,expected,{timeout:3500}).catch(async e=>{
          console.log('tone failed',tone,expected,await frame.evaluate(()=>({
            path:location.pathname,tone:document.documentElement.dataset.wosTone,classes:document.documentElement.className,
            color:getComputedStyle(document.documentElement).getPropertyValue('--wk-acc'),css:!!document.getElementById('wos-profile')?.sheet
          })));
          throw e;
        });
        assert.equal(await frame.evaluate(()=>document.documentElement.classList.contains('wk-night')),entry.defaultMode==='dark');
      }
      const preview=await studio.evaluate(k=>{
        const el=document.querySelector('[data-tone="'+k+'"]');
        const pv=getComputedStyle(el.querySelector('[data-tpv]'));
        const btn=el.getBoundingClientRect(), grid=el.closest('.tone-grid').getBoundingClientRect();
        return {accent:pv.getPropertyValue('--wk-acc').trim().toLowerCase(),fill:pv.backgroundImage,
          inGrid:btn.left>=grid.left-1 && btn.right<=grid.right+1,active:document.querySelectorAll('[data-tone][aria-checked=true]').length};
      },tone);
      assert.equal(preview.active,1);
      assert.ok(preview.inGrid);
      assert.equal(preview.accent,expected);
      distinct.add(preview.fill);
      if(process.env.THEME_SHOTS && tone==='animeglass'){
        if(await hint.isVisible()) {await hint.click();await hint.waitFor({state:'hidden'});}
        const button=studio.locator('[data-tone="animeglass"]');
        await button.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
        // Keep the snapshot readable after the live confirmation fades.
        await studio.waitForFunction(()=>!document.querySelector('.wos-toast.on') &&
          [...document.querySelectorAll('.wos-toast')].every(el=>getComputedStyle(el).opacity==='0'));
        await page.screenshot({path:process.env.THEME_SHOTS+'/palette-'+width+'.png'});
      }
    }
    if(input) await measureClicks(studio,width,[...current,...extra]);
    assert.equal(distinct.size,extra.length);
    assert.equal(await home.evaluate(s=>WOS.instance()===s,homeHandle),true);
    assert.ok(await studio.evaluate(saved=>window.qaStudio===WOS.instance() && JSON.stringify(WOS.instance().state.tok)===saved,before));
    console.log(JSON.stringify(row)); report.push(row);
  }
  const editorUpdates=await studio.evaluate(()=>window.toneQA.editorUpdates);
  console.log('Editor setState calls during tone clicks',editorUpdates);
  if(!legacy) {
    assert.equal(editorUpdates,0);
    assert.ok(profileLoads<=3,'one stylesheet per active document');
    const last=studio.locator('[data-tone="snow"]');
    await last.focus();await last.press('Home');
    await studio.waitForFunction(()=>document.activeElement.dataset.tone==='mist' && document.activeElement.getAttribute('aria-checked')==='true');
    await studio.locator('[data-tone="mist"]').press('ArrowRight');
    await studio.waitForFunction(()=>document.activeElement.dataset.tone==='aero' && document.activeElement.tabIndex===0);
    assert.equal(await studio.locator('.tone-grid [data-tone][tabindex="0"]').count(),1);
    await studio.locator('[data-tone="aero"]').press('ArrowDown');
    await studio.waitForFunction(()=>document.activeElement.dataset.tone && document.activeElement.dataset.tone!=='aero' &&
      document.activeElement.getAttribute('aria-checked')==='true');
    await page.keyboard.press('ArrowUp');
    await studio.waitForFunction(()=>document.activeElement.dataset.tone==='aero' && document.activeElement.getAttribute('aria-checked')==='true');
    const saved=await studio.evaluate(()=>{
      const s=WOS.instance(), original=s.ls;
      try {
        s.ls=()=>({setItem(){throw new DOMException('full','QuotaExceededError');}});
        s.pickTone('pixel');
        return {stored:s.curTone(),selected:document.querySelector('[data-tone][aria-checked=true]').dataset.tone};
      } finally {s.ls=original;}
    });
    assert.deepEqual(saved,{stored:'aero',selected:'aero'});
    const missing=await studio.evaluate(()=>{
      document.querySelector('#wos-profile').remove();
      WOS.instance().pickTone('deardiary');
      return WOS.instance().curTone();
    });
    assert.equal(missing,'aero');
    await studio.waitForFunction(()=>!!document.querySelector('#wos-profile')?.sheet);
    await choose('deardiary');
    const wallpaper=JSON.stringify({v:2,id:'custom',bg:'linear-gradient(#fffaef,#effefa)',blur:0,dim:0,orb:false});
    await page.evaluate(w=>localStorage.setItem('warmth.wallpaper',w),wallpaper);
    await choose('darkroom');await choose('pixel');
    assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.wallpaper')),wallpaper);
    const first=studio.locator('[data-tone="animeglass"]');
    await first.scrollIntoViewIfNeeded();
    await first.click({timeout:5000});
    await page.waitForFunction(()=>document.documentElement.dataset.wosTone==='animeglass');
  }
  if (!legacy) {
    assert.ok(await page.evaluate(()=>WarmthFluid.save({mode:'eco'})));
    for (const frame of [page,studio,home]) {
      await frame.waitForFunction(()=>document.documentElement.hasAttribute('data-fluid-clear') &&
        getComputedStyle(document.documentElement).getPropertyValue('--wk-glass-blur').trim()==='none');
    }
    assert.ok(await page.evaluate(()=>WarmthFluid.save({mode:'balanced'})));
    await page.setViewportSize({width:390,height:844});
    await home.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'));
    await page.evaluate(()=>{
      for(const title of ['第一首','第二首','最後一首']){
        localStorage.setItem('warmth.np',JSON.stringify({title,playing:false}));
      }
    });
    await home.waitForFunction(()=>WOS.instance()._widgetDirty);
    assert.notEqual(await home.evaluate(()=>WOS.instance().state.np?.title),'最後一首');
  }
  const rapid=extra.length?extra:current;
  const end=rapid.at(-1);
  await studio.evaluate(ids=>{
    for(let round=0;round<3;round++)for(const k of ids)document.querySelector('[data-tone="'+k+'"]').click();
  },rapid);
  await page.waitForFunction(k=>document.documentElement.dataset.wosTone===k,end);
  await home.waitForFunction(k=>document.documentElement.dataset.wosTone===k,end);
  await studio.waitForFunction(k=>document.documentElement.dataset.wosTone===k,end);
  if (!legacy) {
    await page.evaluate(()=>{ WarmthOS.home(); });
    await home.waitForFunction(()=>!document.documentElement.classList.contains('wos-covered') &&
      !WOS.instance()._widgetDirty && WOS.instance().state.np?.title==='最後一首' &&
      WOS.instance().state.wall.id==='photo' && !document.querySelector('.hroot').classList.contains('wdef'));
    assert.equal(await home.evaluate(s=>WOS.instance()===s,homeHandle),true);
    assert.equal(await home.evaluate(()=>WOS.instance().state.wall.bg),'linear-gradient(#fffaef,#effefa)');
    console.log('Covered Home suspends widget reads and resumes with latest song and custom wallpaper');
  }
  await homeHandle.dispose();
  // Match the offline signed-in fixture used by windows.e2e.mjs. A bare
  // reload with no session is intentionally redirected to the intro page.
  await page.evaluate(()=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({refresh_token:'offline-test-only'})));
  await page.reload({waitUntil:'domcontentloaded',timeout:60000});
  const state=()=>page.evaluate(()=>({path:location.pathname,os:!!window.WarmthOS,home:window.WarmthOS?.homeReady,theme:document.documentElement.dataset.wosTone,classes:document.documentElement.className,frames:[...document.querySelectorAll('iframe')].map(el=>el.getAttribute('src')?.slice(0,40))}));
  await page.waitForFunction(k=>window.WarmthOS?.homeReady && document.documentElement.dataset.wosTone===k,end,{timeout:45000}).catch(async e=>{console.log(await state(),errors);throw e;});
  const reopened=page.frames().find(f=>f.url().includes('/Home.dc'));
  await reopened.waitForFunction(k=>document.documentElement.dataset.wosTone===k,end);
  if(!legacy) await reopened.waitForFunction(c=>getComputedStyle(document.documentElement).getPropertyValue('--wk-acc').trim().toLowerCase()===c,palette.at(-1).accent.toLowerCase());
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.studio.draft')).tok.btn),'square');
  assert.deepEqual(errors,[]);
  if(process.env.THEME_OUT) writeFileSync(process.env.THEME_OUT,JSON.stringify({legacy,report,...(input?{interactions}:{}),editorUpdates,rapid:rapid.length*3,reopened:end},null,2)+'\n');
  console.log('Studio, desktop and home kept their documents, live draft and final setting.');
} finally {await context.close();await browser.close();srv.close();}
