// Force the common partial-support case. Offscreen transfer works but
// workers cannot obtain WebGL2. Use the actual page renderer after failure.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser(undefined,
  ['--use-gl=swiftshader','--enable-unsafe-swiftshader'],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
await context.route('**/*',r=>{
  const req=r.request();
  return req.method()!=='GET'||req.resourceType()==='media'||/\.(mp3|m4a|wav|ogg)$/i.test(new URL(req.url()).pathname)?r.abort():r.fallback();
});
// The title can be much slower than the background on older hardware.
// "native" exercises a real browser with no WebGL2 in transferred workers.
const mode=process.env.FALLBACK_SCENE||'forced';
assert.ok(['forced','slow','silent','native'].includes(mode));
await page.addInitScript(mode=>{
  sessionStorage.removeItem('warmth.intro.session');
  localStorage.setItem('warmth.intro.v3','1');
  localStorage.setItem('warmth.intro.settings',JSON.stringify({
    v:3,theme:'abyss',intro:'full',quality:'low',sound:false,reduce:false
  }));
  const s=window.probe={failed:0,front:0,lake:0,ready:0,active:0,worst:0};
  const Native=window.Worker;
  window.Worker=class extends Native{
    constructor(url,params){
      super(url,params);
      if(!['WarmthLake','WarmthCrystal'].includes(params?.name))return;
      const front=params.name==='WarmthCrystal';
      if(mode==='native'){
        this.addEventListener('message',({data})=>{ if(data.failed) s.failed++; });
        return;
      }
      this.postMessage=({canvas})=>{
        if(!canvas)return;
        if(front&&mode==='silent') { s.silent=true; return; }
        setTimeout(()=>{
          s.failed++;
          this.dispatchEvent(new MessageEvent('message',{data:{failed:true,message:'unsupported in worker'}}));
        },front&&mode==='slow'?1900:10);
      };
    }
  };
  let previous;
  for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
    const proto=WebGL2RenderingContext.prototype,draw=proto[name];
    proto[name]=function(...args){
      if(this.canvas.id==='gl'){
        s.lake++;
        if(document.documentElement.classList.contains('cb-on'))s.raced=true;
      }
      if(this.canvas.closest?.('#cb')){
        const at=performance.now();
        s.front++;
        s.width=this.canvas.width;
        s.css=this.canvas.clientWidth;
        if(!s.active)s.active=Math.round(at);
        if(previous)s.worst=Math.max(s.worst,Math.round(at-previous));
        previous=at;
      }
      return draw.apply(this,args);
    };
  }
  window.addEventListener('warmth:crystal-ready',()=>s.ready++);
},mode);
page.setDefaultTimeout(50000);
try{
  for(const path of ['intro/index.html','os/Abyss.html']){
    await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>probe.failed===(probe.silent?1:2)&&probe.ready&&document.querySelector('#gateSound:not(.wait)'));
    const start=await page.evaluate(()=>Math.round(performance.now()));
    assert.equal(await page.evaluate(()=>probe.lake),0,'no invisible lake yet');
    await page.locator('#gateQuiet').tap();
    await page.waitForFunction(()=>probe.front>0&&document.querySelector('#cb.live'));
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>probe.lake>0&&!window.__ywGLHold&&
      ['login','auth','welcome'].includes(document.querySelector('#app').dataset.state));
    const result=await page.evaluate(()=>({...probe,now:Math.round(performance.now())}));
    console.log(path,start,result.active-start,JSON.stringify(result));
    assert.ok(result.width>0&&result.width<=result.css+1,'low effects resolution');
    assert.equal(!!result.raced,false,'avoid competing WebGL draws');
    assert.equal(result.ready,1);
    assert.equal(result.failed,mode==='silent'?1:2);
    if (mode==='silent') assert.ok(start<12000,'worker silence must not stall the opening');
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
