// Real desktop, disposable local account. Count only the shell pet's work.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const baseline=process.env.PET_BASELINE==='1';
const offline=process.env.PET_FAULT==='1';
const {browser,page,base,srv}=await localBrowser();
const errors=[],assets=[];
const show=visible=>page.waitForFunction(want=>window.WarmthPet.visible===want,visible);
async function sample(name,ms) {
  await page.evaluate(()=>window.resetPetCount());
  await page.waitForTimeout(ms);
  const result=await page.evaluate(()=>({...petCount,visible:WarmthPet.visible}));
  console.log(name,ms,result);
  return result;
}
async function begin(){
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{
    const file=new URL(req.url()).pathname;
    if(/^\/os\/pet-.*\.m?js$/.test(file)) assets.push(file);
  });
  await page.addInitScript(()=>{
    if(top!==window) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'pettest',login:'pettest',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
    window.resetPetCount=()=>window.petCount={scans:0,reads:0,frames:0,wakeups:0};
    resetPetCount();
    const fromPet=()=>/\/os\/pet(?:-desktop\.mjs|\.js)/.test(new Error().stack);
    const scan=document.querySelectorAll, get=Storage.prototype.getItem, clear=CanvasRenderingContext2D.prototype.clearRect;
    document.querySelectorAll=function(key) {
      if(key==='iframe'&&fromPet()) petCount.scans++;
      return scan.apply(this,arguments);
    };
    Storage.prototype.getItem=function(k) {
      if(k==='warmth.pet2.cfg') petCount.reads++;
      if(k==='warmth.fx'&&fromPet()) petCount.wakeups++;
      return get.apply(this,arguments);
    };
    CanvasRenderingContext2D.prototype.clearRect=function(){
      if(this.canvas.closest?.('#wos-pets')) petCount.frames++;
      return clear.apply(this,arguments);
    };
    window.seedPet=()=>{
      const now=Date.now();
      const p={id:'demo',name:'測試兔',sp:'mimi',form:'mimi01',comp:0,desk:true,pers:'chill',seen:now,born:now};
      localStorage.setItem('warmth.pet2',JSON.stringify({v:2,pets:[p],active:'demo',hatched:1}));
      localStorage.setItem('warmth.pet2.cfg',JSON.stringify({sz2:1,move:'stay',avoidBtn:false,homeOnly:true,avoidKb:true}));
      WarmthPet.reload();
    };
    window.setPet=pet=>{
      const cfg=JSON.parse(localStorage.getItem('warmth.fx')||'{}');
      localStorage.setItem('warmth.fx',JSON.stringify({...cfg,pet}));
      WarmthPet.reload();
    };
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible && window.__yuwenLocal?.ok && window.WarmthPet);
}
async function verify(){
  const idle=await sample('before adoption',3000);
  assert.deepEqual(assets,[]);
  if(!baseline) assert.equal(idle.scans+idle.wakeups,0);
  await page.evaluate(()=>seedPet());
  await show(true);
  assert.equal(assets.length,6);
  await page.waitForTimeout(650);
  const active=await sample('home',2000);
  assert.equal(active.visible,true);
  assert(active.frames>0);
  if(!baseline){
    assert(active.frames<=53);
    assert(active.reads<12);
    assert.equal(active.scans,0);
  }
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  await page.waitForFunction(()=>WarmthOS.current==='Notes');
  await show(false);
  await page.waitForTimeout(650);
  const covered=await sample('covered',2000);
  assert.equal(covered.frames,0);
  if(!baseline) assert.equal(covered.scans+covered.wakeups,0);
  await page.evaluate(()=>WarmthOS.back());
  await show(true);
  await page.evaluate(()=>PetStore.setCfg({reduced:true}));
  await page.waitForTimeout(320);
  const still=await sample('reduced motion',1550);
  if(!baseline) assert(still.frames<3);
  await page.evaluate(()=>setPet(false));
  await show(false);
  const stopped=await sample('disabled',2050);
  assert.equal(stopped.frames,0);
  if(!baseline) assert.equal(stopped.scans+stopped.wakeups,0);
}

async function exercise(){
  await page.evaluate(()=>setPet(true));
  await show(true);
  await page.evaluate(()=>{
    PetStore.setCfg({reduced:false});
    WarmthFluid.save(WarmthFluid.preset('ultra'));
  });
  const hit=page.locator('#wos-pets .wpt-hit').first();
  await hit.press('ArrowLeft');
  const readPos=()=>page.evaluate(()=>PetStore.cfg().pos.demo);
  const pos=await readPos();
  assert(pos.fx>0 && pos.fx<1 && pos.fy>0 && pos.fy<1);
  await hit.press('Enter');
  await page.locator('#wos-pet-menu:not([hidden])').waitFor();
  await page.keyboard.press('Escape');
  await page.evaluate(()=>{
    const input=d=>d.body.appendChild(d.createElement('input'));
    const frame=Array.from(document.querySelectorAll('.wos-win.top iframe')).find(f=>f.contentDocument?.body);
    if(!frame) throw Error('home frame missing');
    window.editors=[input(frame.contentDocument),input(frame.contentDocument),input(document)];
    editors[0].focus();
  });
  await show(false);
  await page.evaluate(()=>editors[1].focus());
  await page.waitForTimeout(210);
  assert.equal(await page.evaluate(()=>WarmthPet.visible),false);
  await page.evaluate(()=>editors[1].blur());
  await show(true);
  await page.evaluate(()=>editors[2].focus());
  await show(false);
  await page.evaluate(()=>{editors[2].blur(); editors.forEach(e=>e.remove());});
  await show(true);
  const box=await hit.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x-70,box.y+20,{steps:6});
  await page.mouse.up();
  const moved=await readPos();
  assert(moved.fx<pos.fx);
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    for(let i=0;i<20;i++) WarmthPet.busy('test',!!(i%2));
    PetStore.setCfg({size:68});
  });
  await show(false);
  const bg=await sample('background',1300);
  assert.equal(bg.frames+bg.scans+bg.wakeups,0);
  await page.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    WarmthPet.busy('test',false);
  });
  await show(true);
  assert.deepEqual(await readPos(),moved);
  const before=await page.evaluate(()=>PetStore.pet('demo').comp);
  await page.evaluate(()=>{
    const pet=document.querySelector('.wpt-hit');
    pet.dispatchEvent(new PointerEvent('pointerdown',{pointerId:7,button:0,bubbles:true}));
    setPet(false);
  });
  await show(false);
  assert.equal(await page.evaluate(()=>document.getElementById('wos-pets').style.pointerEvents),'');
  await page.evaluate(()=>{for (let i=0;i<25;i++) setPet(i%2===0);});
  await show(true);
  assert.equal(await page.evaluate(()=>PetStore.pet('demo').comp),before);
  assert.deepEqual(await readPos(),moved);
  assert.equal(await page.locator('.wpt-hit').count(),1);
  const running=await sample('resumed',1400);
  assert(running.frames>2 && running.frames<40);
  await page.evaluate(()=>PetStore.update('demo',{away:Date.now()+1300}));
  await show(false);
  const waiting=await sample('away',580);
  assert.equal(waiting.frames,0);
  await show(true);
  assert.equal(await page.evaluate(()=>PetStore.pet('demo').log.filter(item=>item.src==='back').length),1);
  await page.evaluate(()=>WarmthFluid.save(WarmthFluid.preset('eco')));
  await page.waitForTimeout(250);
  const eco=await sample('eco',1050);
  assert(eco.frames<=1);
  await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  await show(false);
  await page.evaluate(()=>WarmthPet.reload());
  assert.equal(await page.evaluate(()=>WarmthPet.visible),false);
  assert.deepEqual(assets.slice().sort(),Array.from(new Set(assets)).sort());
}
async function fault(){
  const file=process.env.PET_FAULT_FILE || 'pet-rig.js';
  const path='/os/'+file;
  let interrupted=0;
  await page.route(base+path,async route=>{
    if(++interrupted===1) return route.abort('failed');
    return route.continue();
  });
  const first=page.waitForEvent('requestfailed',req=>new URL(req.url()).pathname===path);
  await page.evaluate(()=>seedPet());
  await first;
  await page.waitForTimeout(360);
  assert.equal(await page.evaluate(()=>WarmthPet.visible),false);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await show(true);
  assert.equal(interrupted,2);
  for(const asset of new Set(assets))
    assert.equal(assets.filter(f=>asset===f).length,asset===path ? 2 : 1,asset);
  await page.evaluate(()=>PetStore.setCfg({size:80}));
  await page.waitForTimeout(250);
  assert(await page.locator('.wpt-hit').count()===1);
  console.log(file,'interrupted once, resumed');
}
try {
  await begin();
  if(offline) await fault();
  else { await verify(); if(!baseline) await exercise(); }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  srv.close();
}
