// Real private and group launchers. Hold only local assets and keep both
// ordinary chat and its drafts usable while the stage is unavailable.
import assert from 'node:assert/strict';
import {withAngel,prepareAngel} from './angel-fixture.mjs';
import {makeRooms,holdAsset} from './vn-fixture.mjs';

await withAngel(async (page,base)=>{
  page.setDefaultTimeout(30000);
  const {open,move}=await makeRooms(page);
  const events=[];
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if (/\/os\/vn(?:-[\w-]+)?\.(?:css|js)$/.test(path)) events.push(path.split('/').at(-1));
  });
  const count=asset=>events.filter(name=>name===asset).length;
  const hold=asset=>holdAsset(page,asset);
  const start=frame=>frame.evaluate(()=>{
    window.started=[WarmthVN.open(),WarmthVN.open()];
    return !!started[0] && started[0]===started[1];
  });
  const done=frame=>frame.evaluate(async()=>{
    await Promise.all(started);
    return {active:WarmthVN.active,choice:WarmthVN.prefs().on};
  });
  const exit=async frame=>{
    await frame.evaluate(()=>WarmthVN.close());
    await frame.waitForFunction(()=>!WarmthVN.active&&!document.querySelector('.vn'));
  };
  const home=async()=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  };
  for(const group of [false,true]){
    events.length=0;
    const kind=group?'group':'direct', draft=group?'#gdraft':'#draft';
    const frame=await open(group);
    await move(frame,group,1);
    assert.deepEqual(await frame.evaluate(()=>[
      !!WarmthI18n.chatDate(Date.now(),'time'),
      WarmthI18n.t('chat.found')!=='chat.found',
      WarmthI18n.t('gcall.entry')!=='gcall.entry',
      performance.getEntriesByType('resource').some(e=>new URL(e.name).pathname.endsWith('/i18n.js'))
    ]),[true,true,true,false]);
    const input=frame.locator(draft);
    await input.fill('第一間的文字');
    assert.equal(count('vn-entry.js'),1);
    assert.equal(count('vn.js'),0);
    assert.equal(count('vn.css'),0);
    assert.equal(count('vn-art.js'),0);
    assert.equal(await frame.evaluate(()=>typeof window.YWCreateVNStage),'undefined');

    const slow=await hold('vn.js');
    try {
      assert.ok(await start(frame),'double activation shares one load');
      await slow.found;
      await move(frame,group,2);
      await input.fill('第二間的文字');
    } finally {slow.release();}
    const late=await done(frame);
    assert.equal(late.active,false);
    assert.equal(late.choice[kind+'1'],undefined);
    assert.equal(late.choice[kind+'2'],undefined);
    assert.equal(count('vn.js'),1);
    assert.equal(count('vn-art.js'),0);
    assert.equal(await input.inputValue(),'第二間的文字');
    const art=await hold('vn-art.js');
    try {
      assert.ok(await start(frame));
      await art.found;
      await frame.evaluate(()=>WarmthVN.close());
    } finally {art.release();}
    assert.equal((await done(frame)).active,false,'cancel while opening the stage');
    assert.equal(await input.inputValue(),'第二間的文字');
    await frame.evaluate(()=>WarmthVN.open());
    await frame.waitForFunction(()=>WarmthVN.active);
    assert.equal(count('vn.js'),1);
    assert.equal(count('vn.css'),1);
    assert.equal(await frame.evaluate(key=>WarmthVN.prefs().on[key],kind+'2'),true);
    await exit(frame);
    await move(frame,group,1);
    assert.equal(await input.inputValue(),'第一間的文字');
    await home();
    console.log('✓',kind,'ordinary chat, coalesced launch, room switch, cancellation and draft separation');
  }

  assert.equal(await page.evaluate(()=>sim.calls),0);
  await page.evaluate(()=>{
    const name='warmth.vn.v1', p=JSON.parse(localStorage.getItem(name));
    p.on.direct1=true;
    localStorage.setItem(name,JSON.stringify(p));
  });
  events.length=0;
  await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible);
  await prepareAngel(page);
  await page.route('**/os/vn.js*',r=>r.fulfill({status:503,body:''}),{times:1});
  const f=await open(false);
  await move(f,false,1);
  await f.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/vn.js')) &&
    !document.querySelector('script[src="vn.js"]'));
  assert.equal(count('vn.js'),1);
  assert.equal(await f.evaluate(()=>WarmthVN.active),false);
  await f.locator('#draft').fill('重試前');
  await f.evaluate(()=>WarmthVN.open());
  await f.waitForFunction(()=>WarmthVN.active);
  assert.equal(count('vn.js'),2);
  await move(f,false,2);
  await f.waitForFunction(()=>!WarmthVN.active);
  await move(f,false,1);
  await f.waitForFunction(()=>WarmthVN.active);
  assert.equal(count('vn.js'),2);
  await exit(f);
  assert.equal(await f.locator('#draft').inputValue(),'重試前');
  assert.equal(await page.evaluate(()=>sim.calls),0);
  await home();
  console.log('✓ Auto-open respects the selected room. A failed download keeps ordinary chat and the saved preference.');

  // A pending request belongs only to this visible frame and owner.
  for (const logout of [false,true]) {
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
    await prepareAngel(page);
    events.length=0;
    const g=await open(false);
    await move(g,false,2);
    const button=g.locator('.vn-chipbtn');
    await button.waitFor({state:'visible'});
    await g.evaluate(()=>window.addEventListener('wos:closing',()=>{window.closingNotified=true;},{once:true}));
    assert.equal(count('vn.js'),0);
    const blocked=await hold('vn.js');
    try {
      await button.evaluate(b=>b.click());
      await blocked.found;
      assert.ok(await start(g),'actual button and public open reuse a load');
      if (logout) await page.evaluate(()=>document.dispatchEvent(new Event('yowen:logout')));
      else {
        await page.evaluate(()=>WarmthOS.home());
        await g.waitForFunction(()=>window.closingNotified===true);
      }
    } finally { blocked.release(); }
    if (!g.isDetached()) {
      const result=await done(g);
      assert.equal(result.active,false);
      assert.notEqual(result.choice.direct2,true);
      assert.equal(await g.evaluate(()=>!!document.querySelector('.vn')),false);
    }
    if (!logout) await page.waitForFunction(()=>!WarmthOS.depth);
    assert.equal(count('vn-art.js'),0);
    assert.equal(count('vn.js'),1);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    console.log('✓ Delayed assets stay closed after '+(logout?'sign out':'going home'));
  }
},{width:390,height:844},null,{mobileTouch:true});
