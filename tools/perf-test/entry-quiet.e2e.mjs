// Exercise real entry controls without downloading media or signing in.
// Hold the opening script to test queued taps, then simulate an unresponsive media server.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser(undefined,[],{mobileTouch:true});
const errors=[],unexpected=[];
page.on('pageerror',err=>errors.push(err.message));
await context.route('**/*',route=>{
  const r=route.request();
  if(r.resourceType()==='media'||/\.(mp3|wav|m4a|aac|ogg)$/i.test(new URL(r.url()).pathname)){
    unexpected.push(r.resourceType());
    return route.abort();
  }
  if(r.method()!=='GET')return route.abort();
  return route.fallback();
});
await page.addInitScript(()=>{
  if(window!==top)return;
  const mode=new URL(location.href).searchParams.get('case');
  sessionStorage.removeItem('warmth.intro.session');
  localStorage.setItem('warmth.intro.v3','1');
  localStorage.setItem('warmth.intro.settings',JSON.stringify({
    v:3,theme:'abyss',quality:'auto',intro:mode==='wall'?'off':'full',
    sound:mode!=='mute',reduce:mode==='reduced'
  }));
  localStorage.setItem('warmth.fluid.v1',JSON.stringify({saveData:mode==='local'}));
  if(mode==='slow')Object.defineProperty(navigator,'connection',{value:{effectiveType:'slow-2g'}});
  if(mode==='save')Object.defineProperty(navigator,'connection',{value:{saveData:true}});
  // Isolate the entry state machine from WebGL startup time.
  Object.defineProperty(HTMLCanvasElement.prototype,'transferControlToOffscreen',{value:undefined});
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...options){
    return /webgl/i.test(kind)?null:original.call(this,kind,...options);
  };
  const localFetch=window.fetch;
  window.mediaProbe={assigned:0,requested:0,aborted:0};
  const src=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'src');
  Object.defineProperty(HTMLMediaElement.prototype,'src',{...src,set(){
    window.mediaProbe.assigned++;
  }});
  window.fetch=function(url,options){
    if(!/\.(mp3|wav|m4a|aac|ogg)(?:\?|$)/i.test(String(url)))return localFetch.call(window,url,options);
    window.mediaProbe.requested++;
    return new Promise((_,reject)=>options?.signal?.addEventListener('abort',()=>{
      window.mediaProbe.aborted++;
      reject(new DOMException('aborted','AbortError'));
    },{once:true}));
  };
});
async function read(){
  return page.evaluate(()=>({
    ...mediaProbe,
    state:document.querySelector('#app')?.dataset.state,
    sound:JSON.parse(localStorage.getItem('warmth.intro.settings')).sound,
    pending:!!window.__ywGatePend,quiet:!!window.__ywGateQuiet
  }));
}
async function queued(path,mode="early"){
  let release;
  const hold=new Promise(r=>{release=r});
  const pause=async route=>{await hold;return route.fallback()};
  const key='**/crystal-boot.js*';
  await page.route(key,pause);
  try{
    await page.goto(base+'/'+path+'?case='+mode,{waitUntil:'commit'});
    await page.waitForFunction(()=>typeof window.__ywGateMain==='function');
    const quiet=page.locator('#gateQuiet');
    await quiet.tap();
    await quiet.tap();
    assert.ok((await read()).quiet);
  }finally{release()}
  await page.waitForLoadState('domcontentloaded');
  await page.unroute(key,pause);
  await page.waitForFunction(()=>window.__ready);
  const result=await read();
  assert.deepEqual(result,{state:mode==='reduced'?'auth':'intro',assigned:0,requested:0,aborted:0,pending:false,quiet:false,sound:false},path);
  await page.evaluate(()=>document.querySelector('#soundBtn').click());
  assert.equal((await read()).assigned,1,'one on-demand source when the user re-enables sound');
  await page.evaluate(()=>document.querySelector('#soundBtn').click());
  assert.equal((await read()).assigned,1);
  console.log(path,'early silent double-tap consumed once without waiting for media');
}
try{
  for(const path of ['intro/index.html','os/Abyss.html'])await queued(path);
  await queued('intro/index.html','reduced');
  for(const mode of ['mute','save','local','slow','reduced','wall']){
    await page.goto(base+'/'+(mode==='wall'?'os/Abyss.html':'intro/index.html')+'?case='+mode,{waitUntil:'domcontentloaded'});
    const before=await read();
    assert.equal(before.assigned+before.requested,0,mode+' during loading');
    if(before.state==='boot')assert.equal(await page.evaluate(()=>document.documentElement.dataset.openingLoading==='true'||!!window.__ready),true);
    await page.waitForFunction(()=>window.__ready);
    const r=await read();
    assert.equal(r.state,mode==='wall'?'desktop':mode==='reduced'?'auth':'gate',mode);
    assert.equal(r.requested+r.assigned,0,mode);
    assert.equal(r.sound,mode!=='mute',mode);
  }
  await page.goto(base+'/intro/index.html?case=abort',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__ready);
  assert.equal((await read()).requested,1);
  await page.locator('#gateQuiet').tap();
  const result=await read();
  assert.equal(result.state,'intro');
  assert.equal(result.aborted,1);
  assert.equal(result.assigned,0);
  assert.equal(result.sound,false);
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(errors,[]);
  console.log('Mute, limited data, reduced motion and wallpaper defer media. A late quiet tap aborts the slow download.');
}finally{
  await browser.close();
  srv.close();
}
