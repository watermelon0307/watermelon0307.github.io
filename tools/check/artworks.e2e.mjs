// Real WARMTH routes, private IndexedDB projects, browser downloads and
// home settings. A clean profile, loopback only. No artwork upload.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';
const kit=process.env.CHECK_WEBKIT==='1';
const width=+(process.env.ART_WIDTH||390);
const {browser,page,context,base,srv}=await localBrowser({width,height:width<350?658:850});
const errors=[],network=[];
const url=base+'/index.html?from=intro';
const art='dialog.ts-art:not(.art-prompt)[open]';
const click=selector=>page.locator(selector).first().click();
const visible=selector=>page.locator(selector+':visible').first();
const act=(key,plus='')=>visible(art+' [data-act="'+key+'"]'+plus).click();
const field=name=>visible(art+' [data-field="'+name+'"]');
const here=async()=>page.evaluate(()=>window.__warmthThemeStudio.draft.artboards.filter(b=>b.kind==='warmth.scene'));
const saved=()=>page.waitForFunction(()=>{const s=window.__warmthThemeStudio;return s?.draft.revision===s?.autosaver.savedRevision;});
const state=()=>page.evaluate(()=>[localStorage.getItem('warmth.wallpaper'),localStorage.getItem('warmth.home.scenes.v1')]);
const see=async(name)=>{
  if(!process.env.ART_SHOTS)return;
  await mkdir(process.env.ART_SHOTS,{recursive:true});
  await page.screenshot({path:process.env.ART_SHOTS+'/'+name+'-'+width+'-'+(kit?'wk':'chromium')+'.png',scale:'css'});
};
const fits=async()=>{
  const data=await page.locator(art).evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return {
      wide:rect.width>window.innerWidth+1||rect.height>window.innerHeight+1,
      overflow:[el,...el.querySelectorAll('.art-head,.art-body,.art-work,.art-inspect,.art-tools,.art-time,.art-starters,.art-keys,.art-templates')].filter(e=>e.scrollWidth>e.clientWidth+2).map(x=>x.className),
      small:Array.from(el.querySelectorAll('button')).filter(x=>x.getClientRects().length).filter(x=>{
        const a=x.getBoundingClientRect();return a.height<43.5||a.width<43.5;
      }).map(x=>x.dataset.act)
    };
  });
  assert.deepEqual(data,{wide:false,overflow:[],small:[]});
};
const start=async()=>{
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:40000});
};
const quick=async()=>{
  await page.evaluate(()=>WarmthOS.openApp('#/studio?art=1'));
  await page.locator(art).waitFor({timeout:25000});
};
const quit=async()=>{
  await act('close');
  await page.goBack();
  await page.waitForFunction(()=>WarmthOS.visible&&!window.__warmthThemeStudio);
};
const apply=async(auto=false)=>{
  await act('activate');
  const yes=page.locator('.art-prompt [data-yes]');
  if(auto)await page.locator('.art-prompt [data-auto]').check();
  await see('preview');
  await yes.click();
  await yes.waitFor({state:'detached'});
};
const move=async(value)=>{
  const bar=field('at');
  await bar.fill(String(value));
  assert.equal(await bar.inputValue(),String(value));
};
const surface=async(format,playing)=>{
  await page.waitForFunction(({format,playing})=>{
    const home=document.querySelector('.wos-win[data-page="Home"] iframe')?.contentDocument;
    const a=document.querySelector('.wos-artwork');
    return a?.dataset.format===format&&home?.documentElement.dataset.wosScene===document.documentElement.dataset.wosScene&&
      !!document.documentElement.dataset.wosScene&&!!a.getAnimations({subtree:true}).length===playing;
  },{format,playing},{timeout:13000});
};
try {
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith(base)&&/^https?:/.test(r.url()))network.push(r.url());});
  await context.addInitScript(()=>{
    if(top!==self)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.livewall':'on',
      yowen_session:JSON.stringify({id:'u_studio_art',login:'editor',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await start();
  const [wall,prior]=await state();
  assert.equal(prior,null);
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#look'));
  const settings=page.frameLocator('.wos-win.top[data-page="Settings"] iframe');
  await settings.locator('[data-wos="artboards"]').click({timeout:22000});
  await page.locator(art+' .art-starters').waitFor();
  await fits();await see('start');
  await field('start').selectOption('phone');
  await act('create','[data-id=inlet]');
  await fits();await see('art');
  const [port]=await here();
  assert.equal(port.format,'phone');
  assert.equal((await state())[1],null);
  await move(27);
  await act('add-key');
  const actor=port.layers.findIndex(l=>l.shape==='boat');
  const keys=async()=>(await here())[0].layers[actor].keys;
  assert.deepEqual((await keys()).map(k=>k.at),[0,27,50]);
  await act('drop-key');assert.deepEqual(await keys(),port.layers[actor].keys);
  await move(0);
  assert.ok(await page.locator('[data-act="drop-key"]').isDisabled());
  await move(38);
  const canvas=visible('.art-paper');
  await canvas.scrollIntoViewIfNeeded();
  const r=await canvas.boundingBox();
  assert.ok(Math.abs(r.width/r.height-390/844)<.005);
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
  await page.mouse.down();
  await page.mouse.move(r.x+r.width*.7,r.y+r.height*.6,{steps:4});await page.mouse.up();
  const drag=(await keys()).find(k=>k.at===38);
  assert.ok(drag&&drag.x>=58&&drag.x<=64&&drag.y===port.layers[actor].keys[0].y+10,JSON.stringify(drag));
  await canvas.focus();await canvas.press('ArrowLeft');
  assert.equal((await keys())[1].x,drag.x-1);
  await act('undo');assert.deepEqual((await keys())[1],drag);
  await act('redo');assert.equal((await keys())[1].x,drag.x-1);
  await page.locator('[data-attr="alpha"]').fill('38');
  assert.equal((await keys())[1].alpha,38);
  await field('jump').selectOption('50');assert.equal(await field('at').inputValue(),'50');
  await act('play');await page.waitForFunction(()=>document.querySelector('.art-paper')?.getAnimations({subtree:true}).length>=1);
  await page.waitForFunction(()=>document.querySelector('[data-position]').textContent!=='50%');
  await act('play');
  assert.equal(await canvas.evaluate(e=>e.getAnimations({subtree:true}).length),0);
  await act('new-layer');await field('shape').selectOption('leaf');
  assert.equal((await here())[0].layers.at(-1).shape,'leaf');
  assert.equal(await page.locator('[data-act="new-layer"]').isDisabled(),true);
  await act('lower');assert.equal((await here())[0].layers.at(-2).shape,'leaf');
  await act('remove-layer');
  await act('tab','[data-id=colour]');
  await fits();await see('colour');
  const css=field('css');
  await css.fill('--sky:url("https://test.invalid/unsafe")');
  await act('css');
  assert.ok(await page.locator('.art-feedback.bad').isVisible());
  assert.equal((await here())[0].palette.sky,port.palette.sky);
  await css.fill('--sky:#173757; --land:#165561');
  await act('css');
  assert.equal((await here())[0].palette.land,'#165561');
  assert.ok(!network.some(u=>u.includes('test.invalid')));
  console.log('✓ Settings to private studio, templates, pointer and keyboard motion, keyframes, undo and CSS validation');
  await act('tab','[data-id=boards]');
  const privateTitle='<b>私人的名字</b>';
  await field('title').fill(privateTitle);
  await field('duration').click();
  assert.ok(await field('duration').evaluate(el=>document.activeElement===el));
  assert.equal((await here())[0].title,privateTitle);
  assert.equal(await page.locator('.art-meta b b').count(),0);
  await field('motion').selectOption('linear');
  await field('duration').fill('19');
  await act('copy');
  assert.equal((await here()).length,2,'A click leaving the duration field should still copy');
  await field('format').selectOption('desktop');
  await field('ink').selectOption('dark');
  await act('new');await field('start').selectOption('tablet');await act('create','[data-id=paper]');
  await act('tab','[data-id=boards]');await fits();
  await act('remove');await click('.art-prompt [data-no]');
  assert.equal((await here()).length,3);
  await act('remove');await click('.art-prompt [data-yes]');
  assert.equal((await here()).length,2);
  await act('undo');
  const boards=await here();
  assert.equal(boards.length,3);
  assert.equal(boards[0].smooth,false);
  assert.equal(boards[1].duration,19);
  assert.deepEqual(boards.map(x=>x.format),['phone','desktop','tablet']);
  await saved();
  await act('activate');
  await page.evaluate(()=>localStorage.setItem('warmth.wallpaper','{"id":"test-other-tab"}'));
  await click('.art-prompt [data-yes]');
  await page.waitForFunction(()=>!!document.querySelector('.art-prompt [role="alert"]')?.textContent);
  assert.equal((await state())[1],null);
  await click('.art-prompt [data-no]');
  await page.evaluate(w=>w===null?localStorage.removeItem('warmth.wallpaper'):localStorage.setItem('warmth.wallpaper',w),wall);
  await apply(true);
  const [preserved,active]=await state();
  assert.equal(wall,preserved);
  assert.ok(!active.includes('私人'));
  assert.equal(JSON.parse(active).boards.length,3);
  if(!kit){
    const [result]=await Promise.all([page.waitForEvent('download',{timeout:16000}),act('export')]);
    const buffer=await readFile(await result.path());
    assert.match(result.suggestedFilename(),/\.warmththeme$/);
    await act('close');
    const id=await page.evaluate(()=>__warmthThemeStudio.draft.id);
    await page.locator('[data-theme-studio] [data-file]').setInputFiles({name:result.suggestedFilename(),buffer,mimeType:'application/zip'});
    await click('[data-confirm-import]');
    await page.waitForFunction(id=>__warmthThemeStudio.draft.id!==id&&!__warmthThemeStudio.switching,id);
    assert.deepEqual(await here(),boards);
    await page.goBack();await page.waitForFunction(()=>WarmthOS.visible&&!window.__warmthThemeStudio);
  }else await quit();
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>WarmthOS.depth===0);
  await start();
  const device=width>=1000?'desktop':width>=600?'tablet':'phone';
  await surface(device,true);
  await see('home');
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  await surface(device,false);
  await page.evaluate(()=>WarmthOS.home());
  await surface(device,true);
  await page.emulateMedia({reducedMotion:'reduce'});await surface(device,false);
  await page.emulateMedia({reducedMotion:'no-preference'});await surface(device,true);
  if(!kit)for(const [w,h,f] of [[1160,720,'desktop'],[820,1050,'tablet'],[320,658,'phone']]){
    await page.setViewportSize({width:w,height:h});await surface(f,true);
    assert.equal(await page.evaluate(()=>document.querySelectorAll('.wos-artwork').length),1);
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.wosScene),f==='phone'?'light':'dark');
  }
  await quick();
  assert.deepEqual(await here(),boards);
  await act('activate');await click('[data-restore]');await click('.art-prompt [data-yes]');
  await page.waitForFunction(()=>!document.querySelector('.wos-artwork'));
  assert.deepEqual(await state(),[wall,null]);
  await quit();
  await page.evaluate(()=>localStorage.setItem('warmth.home.scenes.v1','{"version":8}'));
  await start();
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.wos-artwork').count(),0);
  assert.equal((await state())[1],'{"version":8}');
  assert.deepEqual(errors,[]);
  console.log('✓ 3 boards, safe title, theme round trip, stale write guard, responsive wallpaper, motion limits and restoration',width,kit?'WebKit':'Chromium');
} catch(error) {
  await see('failure').catch(()=>{});
  console.error(await page.evaluate(()=>[location.hash,window.WarmthOS?.depth,
    document.querySelector('[data-saved]')?.textContent,document.querySelector('.art-feedback')?.textContent,
    document.querySelector('.art-prompt [role="alert"]')?.textContent,
    document.querySelector('.wos-artwork')?.dataset.format,
    document.querySelector('.wos-artwork')?.getAnimations({subtree:true}).length,
    document.querySelector('.ts-toast')?.textContent]).catch(()=>[]),errors);
  throw error;
} finally {await browser.close();srv.close();}
