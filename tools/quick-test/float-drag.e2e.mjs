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

  const compare=process.env.FLOAT_COMPARE==='1';
  await page.evaluate(()=>{
    const Q=YWQuick;
    Q.setCfg({float:{...Q.cfg().float,on:true,drag:true,keep:true,snap:false,disp:'icon'}});
  });
  const button=page.locator('button.yq-float');
  await button.waitFor();
  const center=async()=>{
    const b=await button.boundingBox();
    assert(b);
    return [b.x+b.width/2,b.y+b.height/2];
  };
  const grab=async()=>{
    await page.mouse.move(...await center());
    await page.mouse.down();
  };
  const go=async(x,y)=>{
    await grab();
    await page.mouse.move(x,y);
    await page.mouse.up();
  };
  const saved=()=>page.evaluate(()=>YWQuick.local().fpos?.all);
  const settle=()=>page.waitForTimeout(430);
  await settle();
  await go(150,470);
  await settle();
  const prior=await saved(), where=await center();
  assert.equal(prior.s,'f');
  assert(Math.abs(where[0]-150)<3&&Math.abs(where[1]-470)<3);

  await page.evaluate(()=>{
    const read=Storage.prototype.getItem;
    const state=window.floatRest={config:0,covers:0};
    Storage.prototype.getItem=function(k){
      if(String(k).endsWith('warmth.quick.cfg'))++state.config;
      return read.apply(this,arguments);
    };
    const all=document.querySelectorAll;
    document.querySelectorAll=function(k){
      if(k==='iframe'&&String(new Error().stack).includes('covered'))++state.covers;
      return all.apply(this,arguments);
    };
  });
  await page.waitForTimeout(2700);
  const rest=await page.evaluate(()=>floatRest);
  console.log(JSON.stringify(rest));
  if(compare){ console.log('Baseline observation only'); }
  else{
    assert.equal(rest.covers,0);
    await grab();
    await page.mouse.move(270,700);
    await page.locator('.yq-zone').waitFor();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await settle();
    assert.deepEqual(await saved(),prior);
    assert.equal(await page.locator('.yq-zone').count(),0);
    const back=await center();
    assert(Math.abs(where[0]-back[0])<2&&Math.abs(where[1]-back[1])<2);

    await grab();
    await page.mouse.move(240,500);
    await page.locator('.yq-zone').waitFor();
    await button.evaluate(el=>{
      for(let i=0;i<=8;i++)if(el.hasPointerCapture(i)){el.releasePointerCapture(i);return;}
      throw Error('no pointer capture');
    });
    await page.mouse.move(220,795);
    await page.mouse.up();
    await settle();
    assert.deepEqual(await saved(),prior);
    assert.equal(await page.locator('.yq-zone').count(),0);
    assert.equal(await button.count(),1);

    await grab();
    await page.mouse.move(80,455);
    await page.evaluate(()=>YWQuick.setCfg({float:{...YWQuick.cfg().float,on:false}}));
    await page.mouse.up();
    await page.waitForTimeout(540);
    assert.equal(await page.locator('.yq-zone,button.yq-float,.yq-s.in').count(),0);
    await page.evaluate(()=>YWQuick.setCfg({float:{...YWQuick.cfg().float,on:true}}));
    await button.waitFor();
    await page.goto(base+'/index.html?from=intro');
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
    await button.waitFor();
    await settle();
    assert.deepEqual(await saved(),prior);
    const reloaded=await center();
    assert(Math.abs(reloaded[0]-where[0])<2&&Math.abs(reloaded[1]-where[1])<2);

    // No top-level pointer input or periodic scan should be needed to
    // notice a modal programmatically opened by the visible child page.
    await page.evaluate(()=>{
      const d=document.querySelector('.wos-win.top iframe').contentDocument;
      const el=d.createElement('div');
      el.setAttribute('aria-modal','true');
      el.textContent='本機測試';
      d.body.appendChild(el);
      window.dialogTest=el;
    });
    await page.waitForFunction(()=>document.querySelector('.yq-float').hasAttribute('data-tuck'));
    await page.evaluate(()=>dialogTest.remove());
    await button.waitFor();

    const keyboard=async()=>{
      await page.evaluate(()=>{
        const d=document.querySelector('.wos-win.top iframe').contentDocument;
        const el=d.createElement('textarea');
        d.body.appendChild(el);
        el.focus();
        window.inputTest=el;
      });
      await settle();
      assert((await center())[1]<250,'move out of the way of a keyboard');
      await page.evaluate(()=>inputTest.blur());
    };
    // Release across the threshold without any intermediate frame.
    await keyboard();
    await go(170,810);
    await button.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>YWQuick.cfg().float.on),false);
    assert.equal(await page.locator('.yq-zone').count(),0);
    console.log('✓ capture loss, Escape, removal mid-drag, saved position, modal, keyboard and fast drop');
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
