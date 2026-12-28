// Isolated browser profile, no external services. Count actual paints on
// the two classic background canvases, not timers scheduled by other apps.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

let standalone=false;
const {page,browser,srv,base}=await localBrowser(undefined,[],{
  async serve(_req,res,path){
    if(!standalone||path!=='warmth-os.js')return false;
    res.writeHead(200,{'Content-Type':'text/javascript'}).end(
      'document.documentElement.classList.add("wos-legacy");document.documentElement.classList.remove("wos-boot")');
    return true;
  }
});
const errors=[];
page.on('pageerror',error=>errors.push(error.name));
await page.addInitScript(()=>{
  if(top!==window)return;
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
  sessionStorage.setItem('warmth.intro.session','1');
  for(const [key,value] of Object.entries({
    'warmth.intro.v2':'1','warmth.guide.offer.v1':'1','warmth.intro.seen':'1',
    'warmth.beta.welcome.v1':'1','warmth.create.auto':'off','warmth.fluid.v1':'{"mode":"ultra"}',
    'warmth.lang':'zh-Hant',yowen_session:'{"id":"classic_motion","login":"fixture","nick":"測試"}',
    yowen_supabase_auth_v1:'{"refresh_token":"fixture","user":{"id":"classic_motion"}}'
  }))localStorage.setItem(key,value);
  const ctx=CanvasRenderingContext2D.prototype;
  window.paints={clearRect:0,fillText:0,drawImage:0};
  for(const operation of Object.keys(paints)){
    const original=ctx[operation];
    ctx[operation]=function(...args){
      if(this.canvas.parentElement?.matches('.cy-backdrop,.ui-backdrop'))paints[operation]++;
      return original.apply(this,args);
    };
  }
});
const frames=async count=>page.evaluate(count=>new Promise(done=>{
  let n=0;
  function frame(){if(++n>=count)done();else requestAnimationFrame(frame)}
  requestAnimationFrame(frame);
}),count);
const saved=()=>page.evaluate(()=>paints);
const stopped=async()=>{
  await page.waitForSelector('#root [data-paused="true"]>canvas',{state:'attached'});
  await frames(2);
  const before=await saved();
  await frames(5);
  assert.deepEqual(await saved(),before);
};
const moving=async()=>{
  const before=await saved();
  await page.waitForFunction(n=>paints.clearRect>n+2,before.clearRect);
};
const configure=mode=>page.evaluate(mode=>WarmthFluid.save({mode}),mode);
try{
  const start=base+'/index.html?from=intro&skipOnboarding';
  await page.goto(start,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok,null,{timeout:30000});
  standalone=true;
  await page.goto(start+'#/character/new',{waitUntil:'domcontentloaded'});
  await configure('ultra');
  await page.waitForSelector('#root .topbar');
  await moving();
  const t=Date.now(), before=await saved();
  await frames(18);
  const active=await saved();
  console.log('18 frames',Date.now()-t,'ms, canvas text draws',active.fillText-before.fillText);
  assert.equal(active.fillText,0);
  assert.ok(active.drawImage>before.drawImage);
  assert.equal(await configure('eco'),true);
  await stopped();
  assert.equal(await configure('ultra'),true);
  await moving();
  await page.emulateMedia({reducedMotion:'reduce'});
  await stopped();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await moving();
  await page.evaluate(()=>document.documentElement.classList.remove('wos-legacy'));
  await stopped();
  await page.evaluate(()=>document.documentElement.classList.add('wos-legacy'));
  await moving();
  await page.evaluate(()=>{document.documentElement.dataset.ui='night';});
  await page.waitForSelector('#root .ui-backdrop canvas');
  await moving();
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await stopped();
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
  await moving();
  assert.equal(await page.locator('#root :is(.cy-backdrop,.ui-backdrop) canvas').count(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS classic wallpaper, reduced motion, power saving, shell, theme and visibility changes');
}catch(error){
  console.log(await page.evaluate(()=>[location.hash,document.documentElement.className,document.documentElement.dataset.ui,WarmthFluid.policy,document.getElementById('root')?.childElementCount,paints]).catch(()=>errors));
  throw error;
}finally{await browser.close();srv.close()}
