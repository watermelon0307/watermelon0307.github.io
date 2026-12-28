// Inspect the real login screen on loopback without entering credentials.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser(undefined,[],{mobileTouch:true});
const errors=[],unexpected=[];
page.setDefaultTimeout(30000);
page.on('pageerror',err=>errors.push(err.message));
page.on('console',msg=>{
  if(/Unavailable opening theme|Opening failed/.test(msg.text()))errors.push(msg.text().slice(0,160));
});
await context.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(request.resourceType()==='media'||request.method()!=='GET'||/\.(?:mp3|m4a|wav|aac|ogg)$/i.test(url.pathname)){
    unexpected.push(request.resourceType());
    return route.abort();
  }
  return route.fallback();
});
await page.addInitScript(()=>{
  sessionStorage.removeItem('warmth.intro.session');
  localStorage.setItem('warmth.lang','zh-Hant');
  localStorage.setItem('warmth.intro.v3','1');
  localStorage.setItem('warmth.intro.settings',JSON.stringify({
    v:3,theme:'abyss',quality:'low',intro:'full',reduce:false,sound:false
  }));
  // Swapping a blurred mask above the fallback surface previously
  // terminated the page about one second AFTER opening the password pane.
  Object.defineProperty(HTMLCanvasElement.prototype,'transferControlToOffscreen',{value:undefined});
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
    return /webgl/i.test(kind)?null:get.call(this,kind,...args);
  };
});

const pass='[data-am="pass"]',code='[data-am="code"]',eye='[data-eye="pwInput"]';
const frame=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
async function visible(selector,scroll=true){
  const item=page.locator(selector);
  if(scroll)await item.evaluate(node=>node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
  await frame();
  const state=await item.evaluate(node=>{
    const r=node.getBoundingClientRect(),v=window.visualViewport;
    const x=r.left+r.width/2,y=r.top+r.height/2;
    const surface=document.elementFromPoint(x,y);
    return {hit:node.contains(surface),surface:surface?.id||surface?.tagName,
      top:r.top-v.offsetTop,bottom:r.bottom-v.offsetTop,width:r.width,height:r.height,
      x:x-v.offsetLeft,y:y-v.offsetTop,viewport:v.height,scale:v.scale,
      fits:r.left>=v.offsetLeft-1&&r.right<=v.offsetLeft+v.width+1,
      text:parseFloat(getComputedStyle(node).fontSize)};
  });
  const msg=selector+' '+JSON.stringify(state);
  assert.ok(state.hit,msg);
  assert.ok(state.x>=0&&state.y>=0&&state.y<=state.viewport,msg);
  if(state.scale===1)assert.ok(state.top>=-1&&state.bottom<=state.viewport+1&&state.fits,msg);
  return state;
}
async function pinch(selector){
  // WebKit automation has no OS pinch. Chromium receives two real touch
  // contacts, moving apart over the control, not a forced zoom level.
  const initial=await visible(selector);
  if(browser.browserType().name()!=='chromium')return;
  const c=await context.newCDPSession(page);
  const points=d=>[1,2].map(id=>({id,x:initial.x+(id===1?-d:d),y:initial.y,radiusX:3,radiusY:3}));
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(32)});
  for(let d=38;d<=80;d+=6){
    await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(d)});
    await page.waitForTimeout(46);
  }
  await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>visualViewport.scale>1.25,null,{timeout:3000});
  const magnified=await visible(selector,false);
  console.log('pinched',selector,magnified.scale);
  assert.ok(Math.abs(initial.width-magnified.width)<=1&&Math.abs(initial.height-magnified.height)<=1);
  await page.evaluate(()=>document.addEventListener('touchstart',e=>window.lastTarget=e.target.id,{once:true,capture:true}));
  await page.touchscreen.tap(magnified.x,magnified.y);
  console.log('zoom target',selector,await page.evaluate(()=>window.lastTarget));
  assert.equal(await page.evaluate(()=>window.lastTarget),selector.slice(1));
  await c.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
  await page.waitForFunction(()=>visualViewport.scale===1);
  await c.detach();
}
async function resize(width,height){
  await page.setViewportSize({width,height});
  await frame();
}
async function verifyKeyboard(){
  // Model a browser where the layout viewport stays fixed as the keyboard
  // slides up. Exercise offset moves as well as keyboard dismissal.
  await page.locator('#pwInput').focus();
  for(const [height,top] of [[244,0],[194,85],[300,40],[196,0]]){
    await page.evaluate(([height,top])=>{
      Object.defineProperty(visualViewport,'height',{configurable:true,value:height});
      Object.defineProperty(visualViewport,'offsetTop',{configurable:true,value:top});
      visualViewport.dispatchEvent(new Event('resize'));
      visualViewport.dispatchEvent(new Event('scroll'));
    },[height,top]);
    await frame();
    await visible('#pwInput',false);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'pwInput');
    await visible('#pwGo');
    await visible(eye);
  }
  await page.evaluate(()=>{
    delete visualViewport.height;
    delete visualViewport.offsetTop;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await frame();
  await visible('#pwInput',false);
  assert.ok(await page.locator('#auth').evaluate(el=>el.clientHeight===innerHeight));
}
try{
  await page.goto(base+'/intro/index.html?next=%2Fdocs%2Fwarmth-recore.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__ready&&document.querySelector('#app').dataset.state==='gate');
  assert.doesNotMatch(await page.locator('meta[name="viewport"]').getAttribute('content'),/maximum-scale|user-scalable\s*=\s*no/i);
  await visible('#gear',false);
  assert.equal(await page.locator('#emailInput').evaluate(node=>getComputedStyle(node).visibility),'hidden');
  await pinch('#gateQuiet');
  if(browser.browserType().name()!=='chromium')await page.locator('#gateQuiet').tap();
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='intro');
  await page.evaluate(()=>window.WarmthIntro.skip());
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='auth');
  await page.locator(pass).click();
  await page.locator('#pwEmail').waitFor({state:'visible'});
  await page.waitForTimeout(1600);
  for(const selector of ['#gateQuiet','#soundBtn'])assert.equal(
    await page.locator(selector).evaluate(node=>getComputedStyle(node).visibility),'hidden');
  await pinch('#pwInput');
  await verifyKeyboard();
  for(const [width,height] of [[568,320],[844,390],[390,240],[320,568],[820,720]]){
    await resize(width,height);
    for(const selector of [code,pass,'#pwEmail','#pwInput',eye,'#pwGo','#forgotLink']){
      const rect=await visible(selector);
      assert.ok(rect.height>=43.5&&rect.width>=43.5,selector);
      if(selector==='#pwEmail'||selector==='#pwInput')assert.ok(rect.text>=16);
    }
    await visible('#agreeRow .box');
    await visible('#agreeRow [data-doc="terms"]');
    console.log('password, recovery and agreement reachable',width,height);
  }
  await resize(568,320);
  await page.locator(eye).tap();
  assert.equal(await page.locator('#pwInput').getAttribute('type'),'text');
  await page.locator(eye).tap();
  assert.equal(await page.locator('#pwInput').getAttribute('type'),'password');
  await page.locator('#forgotLink').tap();
  await page.waitForTimeout(700);
  for(const selector of ['#fgEmail','#fgGo','#pane-forgot [data-back-pass]'])await visible(selector);
  await page.locator('#pane-forgot [data-back-pass]').tap();
  await page.waitForTimeout(650);
  for(let i=0;i<3;i++){
    await page.locator(code).tap();
    await page.waitForTimeout(770);
    await visible('#emailInput');
    await visible('#sendCode');
    await page.locator(pass).tap();
    await page.waitForTimeout(1150);
    await visible('#pwInput');
    await visible('#pwGo');
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
}finally{
  await browser.close();
  srv.close();
}
