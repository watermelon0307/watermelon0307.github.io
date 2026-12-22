// Real local board, deterministic first roll. No external account, network, or GL requirement.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page:p,browser,base,srv}=await localBrowser({width:390,height:844},['--disable-webgl'],{mobileTouch:true});
const errors=[],resources=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
p.on('request',r=>resources.push(r.url()));
const tap=s=>p.locator(s).first().tap();
const action=a=>tap('[data-a="'+a+'"]');
const pick=v=>tap('#tySheet.on [data-v="'+v+'"]');
const shot=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/ty-'+name+'.png',scale:'css'})};
const auto=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('tycoon-v3')).S);
const roll='[data-a=opt][data-v=roll]';
const board=base+'/os/Tycoon.html#board';
try {
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.goto(base+'/os/Play.html');
  await tap('.quick [data-id=Tycoon]');
  await p.waitForURL(board);
  await p.waitForFunction(()=>document.querySelectorAll('.pv img.on').length===3);
  await tap('[data-a=world][data-v=rose]');
  await action('start'); await p.waitForSelector(roll);
  assert.equal(resources.some(u=>u.includes('tycoon-3d.js')),false);
  assert.equal(await p.locator('[data-tile]').count(),88);
  assert.equal(await p.locator('.ty-m-tile.reach').count(),11);
  assert.equal(await p.evaluate(()=>__dice.stage),null);
  // An implicit transition on width/inset can briefly collapse the board
  // when a tablet switches between horizontal and vertical player bars.
  assert.ok(await p.evaluate(()=>['#tyPls','#tyBar','.ty-m-board','.ty-m-grid'].every(q=>{
    const s=getComputedStyle(document.querySelector(q));
    return s.transitionProperty==='none' || s.transitionDuration.split(',').every(v=>parseFloat(v)===0);
  })), 'Reduced motion keeps tablet layout measurements synchronous');
  for(const [width,height] of [[390,844],[320,568],[568,320],[844,390],[820,1180],[1280,780],[820,1180],[1280,780]]) {
    await p.setViewportSize({width,height});
    await p.waitForFunction(w=>innerWidth===w,width);
    await p.waitForFunction(()=>document.querySelector(".ty-m-board").offsetWidth > 190);
    await p.waitForFunction(()=>document.querySelector(".ty-m-tile").offsetWidth >= 72);
    const result=await p.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const rect=q=>document.querySelector(q).getBoundingClientRect();
      const bar=rect('#tyBar'),grid=rect('.ty-m-scroll'),btn=rect('[data-v=roll]'),tile=rect('[data-tile="0"]');
      return [grid.height>=100, grid.width>190, tile.width>=44,tile.height>=44,btn.height>=44,
        (grid.right<=bar.left+1 || grid.bottom<=bar.top+1),grid.left>=0,btn.bottom<=innerHeight+1,
        document.querySelector('.ty-m-scroll').scrollWidth<=grid.width+1];
    });
    assert.ok(result.every(Boolean),width+' layout '+result);
    await shot('map-'+width);
  }
  await p.setViewportSize({width:390,height:844});
  await tap('[data-tile="2"]');
  await p.waitForSelector('.ty-panel.deed .ty-deed'); await shot('info');
  await tap('#tySheet .ty-x');
  await tap('[data-a=view][data-v=top]');
  await p.locator('#tySheet .ty-opts [data-v]').last().tap();
  await p.waitForFunction(()=>document.querySelector('.ty-m-scroll').scrollTop>50);
  await tap('[data-a=view][data-v=follow]');
  await p.waitForFunction(()=>document.querySelector('.ty-m-scroll').scrollTop===0);
  await p.evaluate(()=>{
    const S=__tycoon.S;
    for(let i=0;i<9999;i++) {
      const copy=JSON.parse(JSON.stringify(S));
      copy.r=i;
      TycoonEngine.act(copy,'roll');
      if(copy.pending?.k==='buy'&&!copy.dbl){S.r=i;return}
    }
    throw Error('No deterministic opening');
  });
  await tap(roll); await p.waitForSelector('#tySheet.on [data-v=buy]');
  const offer=(await auto()).pending;
  assert.equal(offer.k,'buy');
  await shot('buy');
  await p.reload();
  await action('resume');
  await pick('buy');
  await p.waitForSelector('[data-a=opt][data-v=end]');
  assert.equal((await auto()).B.rose.own[offer.i],0);
  assert.equal(await p.locator('.ty-m-tile.owned').count(),1);
  await action('gmenu'); await pick('slot:1');
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('tycoon-slot-1')).S.B.rose.own.includes(0)),true);
  await action('gmenu'); await pick('slot:1'); await tap('.ty-opts [data-close]');
  await action('gmenu'); await pick('quit');
  await p.waitForSelector('[data-a=resume]');
  await tap('[data-a=world][data-v=rose]'); await action('start');
  await tap('.ty-opts [data-close]'); await action('menu');
  await action('resume');
  await p.waitForSelector('[data-a=opt][data-v=end]');
  assert.equal((await auto()).B.rose.own[offer.i],0);
  await tap('[data-a=opt][data-v=end]');
  await p.waitForFunction(()=>__tycoon.S.turn!==0);
  await p.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:cover')));
  const paused=await auto();
  await p.waitForTimeout(800);
  assert.deepEqual(await auto(),paused);
  await p.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:uncover')));
  await p.waitForFunction(r=>__tycoon.S.r!==r,paused.r);
  await p.goto(base+'/os/Tycoon.html#dice');
  await p.waitForSelector('#btnRoll');
  const previous = await auto();
  await tap('#btnRoll');
  await p.waitForFunction(()=>!__dice.rolling && __dice.PREF.hist[0]?.v.every(v=>v>=1&&v<=6));
  await tap('#tabMono');
  await p.waitForSelector('.ty-m-board');
  assert.equal((await auto()).B.rose.own[offer.i],previous.B.rose.own[offer.i]);
  // Old preferences can request GPU rendering on a new device. The game must recover.
  await p.route('**/tycoon-3d.js*',route=>route.abort());
  for(const [world,n] of [['ocean',96],['neon',168]]){
    await p.goto(base+'/os/Tycoon.html?test='+world+'#dice');
    await p.waitForFunction(()=>!__dice.rolling);
    await p.evaluate(()=>localStorage.removeItem('tycoon-v3'));
    await tap('#tabMono');
    await tap('[data-a=dot][data-v='+world+']');
    await tap('[data-a=world][data-v='+world+']');
    await p.selectOption('[data-a=renderer]','3d');
    await action('start');await p.waitForSelector(roll);
    assert.equal(await p.locator('[data-tile]').count(),n);
    await shot(world+'-mobile');
    await p.evaluate(()=>TycoonApp.save());
    assert.equal((await auto()).worlds[0],world);
    await p.reload();
  }
  assert.deepEqual(errors,[]);
  console.log('Tycoon · 3 worlds, 6 viewports, Play shortcut, no GPU, map, dice, purchase, saves, resume and pause passed.');
} finally {await browser.close();srv.close()}
