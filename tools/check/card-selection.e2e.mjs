// Local, seeded hands created by the real engines. Both tap and keyboard paths use the game controller.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const {page:p,browser,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
const action=a=>p.locator('[data-a="'+a+'"]').first().tap();
const shot=async name=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/choice-'+name+'.png',scale:'css'});};
const card=id=>p.locator('.hc[data-id="'+id+'"]');
const run=()=>p.evaluate(()=>window.testGame.state().run.s);
try{
  await p.emulateMedia({reducedMotion:'reduce'});
  for(const name of ['CardClub','CatPanic']){
    const cc=name==='CardClub', key='warmth.'+name.toLowerCase()+'.live';
    await p.goto(base+'/os/'+name+'.html');
    await action('quick');
    await p.waitForSelector('.hc');
    await p.reload();
    await action('quick');
    const before=await p.evaluate(k=>localStorage.getItem(k),key);
    await action('keep');
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),before);
    const ids=await p.evaluate(({cc,key,name})=>{
      window.testGame=window[name];
      const E=cc?ChromaEngine:PanicEngine;
      const live=JSON.parse(localStorage.getItem(key));
      for(let seed=1;seed<2000;seed++){
        const s=E.create({players:live.seats.map(({id,name})=>({id,name})),seed,rules:live.s.rules});
        if(s.turn!==0)continue;
        const hand=s.players[0].hand, legal=E.legal(s,0);
        const single=hand.find(c=>c.k===(cc?'num':'dayoff') && legal.some(a=>a.id===c.id));
        const pair=!cc && legal.find(a=>a.t==='combo'&&a.ids.length===2);
        const no=hand.find(c=>cc?!legal.some(a=>a.id===c.id):c.k==='calm');
        if(!single || !no || (!cc&&!pair))continue;
        live.s=s;live.room.timer=60;live.turnFor=null;live.turnEnd=0;
        localStorage.setItem(key,JSON.stringify(live));
        return {chosen:single.id,no:no.id,pair:pair?.ids?.[0]};
      }
      throw Error('Unable to find hand fixture');
    },{cc,key,name});
    await action('resume');
    await action('spread');
    await p.waitForSelector('.spread .hc');
    const initial=await run();
    await card(ids.no).tap();
    assert.equal(await p.locator('.wh-commit').count(),0);
    await action('inspect');
    await p.waitForSelector('main[inert]');
    await p.waitForSelector('[aria-label=手牌說明]');
    await shot(name+'-detail');
    assert.ok(await p.evaluate(()=>testGame.state().run.paused));
    await p.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
    await p.keyboard.press('Escape');
    await p.waitForSelector('main:not([inert])');
    assert.ok(await p.evaluate(()=>testGame.state().run.paused),'preview must not resume in background');
    await p.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
    await p.waitForFunction(()=>!testGame.state().run.paused);
    await action('deselect');
    if(!cc){
      await card(ids.pair).tap();
      await action('matchpair');
      assert.equal(await p.locator('.hc.sel').count(),2);
      await shot('pair');
      await action('combo');
      await p.waitForSelector('.cp-seat.target,[data-a=seattap].target');
      await action('cancel'); await action('deselect');
    }
    assert.deepEqual((await run()).players[0].hand,initial.players[0].hand);
    await card(ids.chosen).focus();
    await p.keyboard.press('Enter');
    await p.waitForSelector('.wh-commit');
    for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[768,1024],[1180,820]]){
      await p.setViewportSize({width,height});
      await p.waitForFunction(h=>innerHeight===h&&document.querySelector('.wh-selection').getBoundingClientRect().bottom<=h,height);
      await p.waitForTimeout(260);
      const fits=await p.evaluate(()=>{
        const bar=document.querySelector('.wh-selection');
        return bar.scrollWidth<=bar.clientWidth+1&&[...bar.querySelectorAll('button')].every(b=>{
          const r=b.getBoundingClientRect();
          return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5
            && b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        });
      });
      await shot(name+'-'+width);
      if(!fits) console.log(await p.evaluate(()=>[...document.querySelectorAll('.wh-selection button')].map(b=>{
        const r=b.getBoundingClientRect();return [b.className,r.toJSON(),document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.className];
      })));
      assert.ok(fits,name+' controls at '+width);
    }
    await p.setViewportSize({width:568,height:320});
    await action('playsel');
    assert.equal((await run()).players[0].hand.some(c=>c.id===ids.chosen),false);
    assert.equal(await p.locator('.wh-selection').count(),0);
    if(!cc)continue;
    await p.setViewportSize({width:390,height:844});
  }
  assert.deepEqual(errors,[]);
  console.log('Card games · selection, pairing, inspection, pause, cancellation, legal play, save protection and six sizes passed.');
}finally{await browser.close();srv.close()}
