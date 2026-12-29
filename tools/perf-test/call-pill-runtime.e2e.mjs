// Use the actual shell and local documents. No external accounts or app actions.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.setDefaultTimeout(25000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    const repeat=window.setInterval;
    window.callIntervals=0;
    window.setInterval=function(fn,delay,...args){
      if (fn?.name==='watch' && delay===1200) callIntervals++;
      return repeat(fn,delay,...args);
    };
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_multitask',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  await page.evaluate(()=>{
    const original=window.fetch;
    const calls=window.callsForPill=[];
    window.fetch=function(input,init){
      const url=String(input);
      if (!/^\/api\/(?:calls|characters)\/test-pill-/.test(url)) return original.apply(this,arguments);
      // Intentionally allow a delayed response to outlive abort, as local
      // transports can complete synchronously or asynchronously.
      return new Promise(resolve=>{
        calls.push({url,init,finish:body=>resolve(new Response(JSON.stringify(body),{status:200}))});
      });
    };
    window.pillAnswer=(n,name)=>{
      calls[n].finish({status:'active',characterId:'test-pill-role',startedAt:Date.now()-12000,transcript:[{text:name,who:'npc'}]});
    };
    window.switchCall=name=>history.replaceState(history.state,'', '#/call/test-pill-'+name);
  });
  assert.equal(await page.evaluate(()=>callIntervals),0);
  const answer=(index,name)=>page.evaluate(([n,label])=>pillAnswer(n,label),[index,name]);
  const select=name=>page.evaluate(label=>switchCall(label),name);
  const pending=n=>page.waitForFunction(size=>callsForPill.length>=size,n);
  await select('a');
  await pending(1);
  assert.equal(await page.evaluate(()=>{
    for (let n=0;n<30;n++) {
      WarmthCallPill.track("test-pill-a");
      window.dispatchEvent(new Event("wos:call-route"));
    }
    return callsForPill.length;
  }),1);
  await page.waitForTimeout(1750);
  assert.equal(await page.evaluate(()=>callsForPill.length),1);
  await select('b'); await pending(2);
  await select('a'); await pending(3);
  assert.deepEqual(await page.evaluate(()=>callsForPill.map(c=>[c.url,c.init.signal.aborted])),
    [['/api/calls/test-pill-a',true],['/api/calls/test-pill-b',true],['/api/calls/test-pill-a',false]]);
  await answer(0,'舊紀錄'); await answer(1,'另一通');
  assert.equal(await page.evaluate(()=>WarmthCallPill.current()),null);
  await answer(2,'新的紀錄');
  await pending(4);
  assert.equal(await page.evaluate(()=>WarmthCallPill.current().last),'新的紀錄');
  assert.equal(await page.evaluate(()=>callsForPill[3].url),'/api/characters/test-pill-role');
  await page.evaluate(()=>callsForPill[3].finish({name:'青檸'}));
  const pill=page.locator('#wos-callpill');
  await pill.getByText('青檸',{exact:true}).waitFor();
  await page.evaluate(()=>Promise.all(document.querySelector('#wos-callpill').getAnimations()
    .filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished)));
  // A touch can leave the pill before the first animation frame. One visual
  // update is sufficient and a cancelled drag must not commit its destination.
  const position=()=>pill.evaluate(el=>[Math.round(el.getBoundingClientRect().top),localStorage.getItem('warmth.callpill.y')]);
  const before=await position();
  const drag=async(commit)=>{
    await pill.evaluate(el=>{
      const target=el.querySelector('.go');
      const send=(type,y)=>target.dispatchEvent(new PointerEvent(type,{pointerId:71,clientY:y,isPrimary:true,bubbles:true}));
      send('pointerdown',115);
      for(let y=116;y<=195;y++)send('pointermove',y);
    });
    await page.waitForFunction(y=>Math.abs(document.querySelector('#wos-callpill').getBoundingClientRect().top-y-80)<2,before[0]);
    await pill.evaluate((el,k)=>el.querySelector('.go').dispatchEvent(new PointerEvent(k,{pointerId:71,clientY:195,isPrimary:true,bubbles:true})),commit?'pointerup':'pointercancel');
  };
  await drag(false);
  assert.deepEqual(await position(),before);
  await drag(true);
  assert.deepEqual(await position(),[before[0]+80,String(before[0]+80)]);
  const hide=async(on)=>page.evaluate(value=>{
    if(value)Object.defineProperty(document,'hidden',{value:true,configurable:true});
    else delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    return callsForPill.length;
  },on);
  const count=await hide(true);
  await page.waitForTimeout(1850);
  assert.deepEqual(await page.evaluate(()=>[callsForPill.length,WarmthCallPill.visible]),[count,false]);
  await hide(false);
  await pending(count+1);
  await answer(count,'回來了');
  await pill.getByText('回來了',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>[WarmthCallPill.current().name,callsForPill.filter(c=>c.url.includes('/characters/')).length]),['青檸',1]);
  await select('c');
  await page.waitForFunction(()=>callsForPill.at(-1)?.url.endsWith('test-pill-c'));
  const total=await page.evaluate(()=>{
    document.dispatchEvent(new Event('yw:owner-leaving'));
    callsForPill.at(-1).finish({status:'active',transcript:[{text:'舊帳號'}]});
    switchCall('z');
    return callsForPill.length;
  });
  await page.waitForTimeout(1650);
  assert.deepEqual(await page.evaluate(()=>[WarmthCallPill.current(),callsForPill.length,callsForPill.at(-1).init.signal.aborted,document.querySelector('#wos-callpill .tx').textContent.trim()]),[null,total,true,'']);
  assert.deepEqual(errors,[]);
  console.log('✓ No idle poll, serialized call reads, stale A→B→A replies ignored, cancellable drag, no hidden or retired account activity');
}finally{
  await browser.close();
  srv.close();
}
