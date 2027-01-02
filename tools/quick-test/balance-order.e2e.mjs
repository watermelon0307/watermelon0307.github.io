// Local guest. The fixture blocks external network calls, including model requests.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {srv,browser,page,base}=await localBrowser();
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.ost','{"on":false}');
    localStorage.setItem('yowen_session',JSON.stringify({id:'profile_local',login:'demo',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  await page.waitForFunction(()=>window.YWQuickHub&&window.YWVecMemApp);

  // Only the two read methods return controlled test values. No real
  // identity, credit, network request or transaction is involved.
  const results=await page.evaluate(async()=>{
    const h=YWQuickHub, Q=YWQuick, state=h.__w;
    let id='reader-a', incoming=900, today=20, calls=0, claims=0, gate=null;
    const service=Object.create(YWOfficial,{
      accountId:{get:()=>id},base:{get:()=>'/test'},signedIn:{get:()=>!!id},
      wallet:{value:async()=>{
        ++calls;
        const coins=incoming, note=id;
        if(gate)await gate;
        return {coins,tx:[{note,amount:-30,created_at:new Date().toISOString()}]};
      }},
      usageInfo:{value:async()=>{
        ++claims;
        const rcToday=today;
        if(gate)await gate;
        return {rcToday};
      }}
    });
    Object.defineProperty(window,'YWOfficial',{value:service,configurable:true});
    const refresh=()=>h.__sync(true);
    const pay=detail=>dispatchEvent(new CustomEvent('yw-len-paid',{detail}));
    const wait=()=>new Promise(ok=>setTimeout(ok,0));
    function hold(){
      let release;
      gate=new Promise(r=>{release=r;});
      return ()=>{gate=null;release();};
    }
    const results={};
    await refresh();
    Q.setCfg({float:{...Q.cfg().float,on:true,disp:'full',day:true,low:false}});
    results.initial=state.coins;
    const at=calls;
    const release=hold(), pending=Array.from({length:10},refresh);
    await wait();
    results.parallel=calls-at;
    incoming=750; today=170;
    pay({rc:150,coins:750});
    results.receipt=state.coins;
    release();
    await Promise.all(pending);
    results.after=[state.coins,state.today];
    // Credits share the balance but do not spend chat points. A previous
    // in-flight read must not restore the old total or old activity.
    const resume=hold(), stale=refresh();
    await wait();
    incoming=795;
    dispatchEvent(new CustomEvent('yw-official-wallet-updated',{detail:{coins:795,rc:45}}));
    resume(); await stale;
    results.reward=[state.coins,state.today,state.tx];
    await refresh();

    const unlock=hold(), before=refresh();
    await wait();
    id='reader-b'; incoming=350; today=42;
    dispatchEvent(new Event('yw-official-account'));
    results.changed=[state.coins,state.today,state.tx];
    unlock();
    await before;
    results.reverted=state.coins===750||state.tx?.[0]?.note==='reader-a';
    await refresh();
    results.newOwner=[state.coins,state.today,state.tx?.[0]?.note];

    const unseal=hold(), late=refresh();
    await wait();
    dispatchEvent(new Event('yw-official-settlement-pending'));
    unseal();await late;
    results.pending=state.coins===null&&state.tx===null&&state.err.includes('待確認');
    await refresh();
    const visual=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())));
    Q.setCfg({float:{...Q.cfg().float,on:true,priv:false,pages:true,disp:'full'}});
    await visual();
    const float=document.querySelector('button.yq-float');
    if(!float||float.hidden||float.hasAttribute('data-tuck'))throw Error('balance should be visible at home');
    let renders=0;
    const obs=new MutationObserver(list=>renders+=list.length);
    obs.observe(float,{childList:true});
    const entries=()=>Array.from(document.querySelectorAll('.yq-bump'),n=>n.textContent);
    for(let step=1;step<=24;step++)pay({rc:1,coins:350-step});
    results.liveBalance=state.coins;
    await visual();
    obs.disconnect();
    results.burst={renders,labels:entries(),text:float.innerText};
    pay({rc:1,coins:325});
    Q.setCfg({float:{...Q.cfg().float,priv:true}});
    await visual();
    results.cancelled=entries();
    Q.setCfg({float:{...Q.cfg().float,priv:false}});
    await refresh();
    await visual();
    h.open('balance');
    await state.busy;
    await visual();
    pay({rc:40,coins:310});
    incoming=310; today=82;
    await visual();
    results.popup=[document.querySelector('.yq-float')?.hasAttribute('data-tuck'),document.querySelectorAll('.yq-bump').length];
    results.live=document.querySelector('.yq-bal strong')?.textContent;
    Q.setCfg({float:{...Q.cfg().float,priv:true}});
    await wait();
    results.mask=[document.querySelector('.yq-bal strong')?.textContent,document.querySelector('.yq-float')?.getAttribute('aria-label')?.includes('310'),document.querySelectorAll('.yq-bump').length];
    id='';
    dispatchEvent(new Event('yw-official-auth'));
    await refresh();
    results.cleared=[state.coins,state.today,state.tx,document.querySelectorAll('.yq-bal').length];
    results.sameReads=calls===claims;
    return results;
  });
  console.log(JSON.stringify(results));
  assert.equal(results.initial,900);
  assert.equal(results.parallel,1);
  assert.equal(results.receipt,750);
  assert.deepEqual(results.after,[750,170]);
  assert.deepEqual(results.reward,[795,170,null]);
  assert.deepEqual(results.changed,[null,null,null]);
  assert.equal(results.reverted,false);
  assert.deepEqual(results.newOwner,[350,42,'reader-b']);
  assert.equal(results.pending,true);
  assert.equal(results.liveBalance,326);
  assert.match(results.burst.text,/326/);
  assert.deepEqual(results.burst.labels,['−24']);
  assert.equal(results.burst.renders,1);
  assert.deepEqual(results.cancelled,[]);
  assert.equal(results.live,'310');
  assert.deepEqual(results.popup,[true,0],'no balance or payment overlay outside the wallet');
  assert.deepEqual(results.mask,['•••••',false,0]);
  assert.deepEqual(results.cleared,[null,null,null,0]);
  assert(results.sameReads);
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
