// Inspect the real login screen on loopback without entering credentials.
// Hold the optional renderer while a real quiet tap and DCL arrive.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const gpu=process.env.ENTRY_GL==='1';
const {browser,context,page,base,srv}=await localBrowser(undefined,
  gpu?['--use-gl=swiftshader','--enable-unsafe-swiftshader']:[],{mobileTouch:true});
const errors=[],chunks=[],unexpected=[];
page.setDefaultTimeout(30000);
page.on('pageerror',err=>errors.push(err.message));
page.on('console',msg=>{
  if(/Unavailable opening theme|Opening failed/.test(msg.text())||gpu&&/WebGL unavailable/.test(msg.text()))errors.push(msg.text().slice(0,160));
});
await context.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(request.resourceType()==='media'||request.method()!=='GET'||/\.(?:mp3|m4a|wav|aac|ogg)$/i.test(url.pathname)){
    unexpected.push(request.resourceType());
    return route.abort();
  }
  if(url.pathname.startsWith('/os/opening/'))chunks.push(url.pathname.split('/').pop());
  return route.fallback();
});
await page.addInitScript(gpu=>{
  sessionStorage.removeItem('warmth.intro.session');
  localStorage.setItem('warmth.lang','zh-Hant');
  localStorage.setItem('warmth.intro.v3','1');
  const from=new URL(location.href).searchParams;
  localStorage.setItem('warmth.intro.settings',JSON.stringify({
    v:3,theme:from.get('pick')||'abyss',quality:'low',intro:'full',reduce:false,sound:false
  }));
  window.draws=0;
  if(!gpu){
    Object.defineProperty(HTMLCanvasElement.prototype,'transferControlToOffscreen',{value:undefined});
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      return /webgl/i.test(kind)?null:get.call(this,kind,...args);
    };
  }else{
    for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const proto=WebGL2RenderingContext.prototype,draw=proto[key];
      proto[key]=function(...args){
        if(this.canvas.id==='gl')window.draws++;
        return draw.apply(this,args);
      };
    }
  }
},gpu);
const intro='intro/index.html',os='os/Abyss.html';
const path=(theme,doc=intro,extra='')=>base+'/'+doc+'?pick='+theme+'&next=%2Fdocs%2Fwarmth-recore.html'+extra;
const settled=async()=>page.waitForFunction(()=>window.__ready&&document.querySelector('#app').dataset.state==='gate');
const details=()=>page.evaluate(()=>{
  const d=document.documentElement.dataset;
  return {theme:d.theme,loading:d.openingLoading||'',fallback:d.openingFallback||'',
    stored:JSON.parse(localStorage.getItem('warmth.intro.settings')).theme};
});
async function check(theme,doc,extra='',expected=theme){
  chunks.length=0;
  await page.goto(path(theme,doc,extra),{waitUntil:'domcontentloaded'});
  await settled();
  assert.deepEqual(await details(),{theme:expected,stored:theme,loading:'',fallback:''});
  const wanted=expected==='abyss'?[]:expected==='vapor'?['vapor.mjs']:[expected+'.mjs','season.mjs'];
  assert.deepEqual(chunks.sort(),wanted.sort());
  if(gpu){
    await page.waitForFunction(()=>draws>1);
    const first=await page.evaluate(()=>draws);
    await page.waitForFunction(before=>draws>before,first);
  }
  console.log(doc,expected,'optional request count',chunks.length,'GPU draws',await page.evaluate(()=>draws));
}
async function delay(mode){
  let release;
  const wait=new Promise(r=>{release=r});
  const hold=async route=>{
    if(mode==='failure')return route.fulfill({status:503,body:''});
    await wait;
    return route.fallback();
  };
  const target='**/os/opening/gothic.mjs';
  await page.route(target,hold);
  try{
    await page.goto(path('gothic'),{waitUntil:'domcontentloaded'});
    if(mode!=='failure'){
      assert.equal((await details()).loading,'true');
      assert.ok(await page.locator('#gateSound').evaluate(btn=>btn.textContent.indexOf('重新載入')===-1));
      await page.locator('#gateQuiet').tap();
      assert.equal(await page.evaluate(()=>window.__ywGateQuiet),1);
      if(mode==='late')await page.waitForFunction(()=>window.__ready);
    }
  }finally{release()}
  await page.waitForFunction(()=>window.__ready);
  await page.unroute(target,hold);
  const ok=mode==='delay';
  assert.deepEqual(await details(),{theme:ok?'gothic':'abyss',stored:'gothic',loading:'',fallback:ok?'':'gothic'});
  if(mode==='failure')await page.locator('#gateQuiet').tap();
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='intro');
  await page.evaluate(()=>window.WarmthIntro.skip());
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='auth');
  await page.locator('[data-am="pass"]').click();
  await page.locator('#pwEmail').waitFor({state:'visible'});
  assert.ok(await page.evaluate(()=>window.WARMTH_INTRO.next==='/docs/warmth-recore.html'&&
    document.querySelectorAll('#authMethod').length===1&&window.__warmthAuthUI));
  assert.equal((await details()).theme,ok?'gothic':'abyss','late arrival cannot replace an active login form');
  console.log(mode,'real password form and return path available, preference kept');
}
try{
  if(!gpu){
    for(const theme of ['vapor','abyss'])await check(theme,intro);
    await check('christmas',os,'&theme=vapor','vapor');
    await check('abyss',os,'&theme=valentine','valentine');
  }
  if(gpu)await check('vapor',intro);
  for(const [name,doc] of [['gothic',intro],['christmas',os],['valentine',intro]])await check(name,doc);
  if(!gpu)for(const mode of ['delay','failure','late'])await delay(mode);
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
}finally{
  await browser.close();
  srv.close();
}
