// Keep both entry buttons tappable before account restoration. A delayed
// provider adapter must not swallow the first silent tap or move its target.
// The independent SDK hold is covered by entry-dependency.e2e.mjs.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const sizes=[[390,844],[320,568],[568,320],[844,390],[820,1180]];
const fixture=await localBrowser(undefined,['--use-gl=swiftshader','--enable-unsafe-swiftshader'],{mobileTouch:true});
const {browser,context,page,base,srv}=fixture;
const blocked=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
await context.route('**/*',route=>{
  const req=route.request();
  if(req.method()!=='GET'){
    blocked.push(req.method());
    return route.abort();
  }
  if(req.resourceType()==='media'||/\.(?:mp3|m4a|wav|ogg|aac)$/i.test(new URL(req.url()).pathname))return route.abort();
  return route.fallback();
});
await context.addInitScript(()=>{
  localStorage.setItem('warmth.lang',new URL(location.href).searchParams.get('testLang')||'zh-Hant');
  localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,intro:'full',theme:'abyss',sound:false,quality:'auto'}));
});
async function positions(ready) {
  const readings=[];
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await page.waitForFunction(([w,h])=>Math.abs(innerWidth-w)<=1&&Math.abs(innerHeight-h)<=1,[width,height]);
    const buttons=await page.evaluate(async live=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const nodes=['#gateSound','#gateQuiet'];
      if(live)nodes.push('#gate > .yw-lang');
      return nodes.map(selector=>{
        const el=document.querySelector(selector),b=el.getBoundingClientRect();
        const x=b.x+b.width/2,y=b.y+b.height/2;
        return {selector,x,y,width:b.width,height:b.height,inBounds:b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight,
          hit:el.contains(document.elementFromPoint(x,y))};
      });
    },ready);
    for(const b of buttons){
      assert.ok(b.inBounds&&b.hit,JSON.stringify({width,height,ready,b}));
      if(b.selector.startsWith('#gate')&&!b.selector.includes('lang'))assert.ok(b.height>=44,JSON.stringify(b));
    }
    readings.push(buttons);
  }
  return readings;
}
async function verify(lang,tap){
  const desired=tap?'/docs/warmth-recore.html':'//invalid.example';
  let release,started=false;
  const wait=new Promise(done=>{release=done;});
  const adapter='**/yowen-supabase.js';
  const delay=async route=>{
    started=true;
    await wait;
    return route.fallback();
  };
  await page.route(adapter,delay);
  let early;
  try{
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/intro/index.html?testLang='+lang+'&next='+encodeURIComponent(desired),{waitUntil:'commit'});
    await page.waitForFunction(()=>typeof window.__ywGateMain==='function');
    await page.locator('#gateQuiet').waitFor({state:'visible'});
    assert.ok(started);
    assert.ok(await page.evaluate(()=>!window.WARMTH_INTRO&&!document.querySelector('#pane-pass')));
    if(tap){
      await page.locator('#gateQuiet').tap();
      assert.deepEqual(await page.evaluate(()=>[window.__ywGatePend,window.__ywGateQuiet]),[1,1]);
      await page.locator('#gateQuiet').tap();
      assert.deepEqual(await page.evaluate(()=>[window.__ywGatePend,window.__ywGateQuiet]),[1,1]);
    }else early=await positions(false);
  }finally{
    release();
  }
  await page.waitForLoadState('domcontentloaded');
  await page.unroute(adapter,delay);
  await page.waitForSelector('#gate > .yw-lang',{state:'attached'});
  const result=await page.evaluate(()=>{
    const intro=window.WARMTH_INTRO;
    return {next:intro.next,auth:!!intro.provider&&intro.need()===intro.provider,
      official:document.documentElement.classList.contains('official'),password:!!document.querySelector('#pane-pass'),
      lang:document.querySelector('#gate > .yw-lang [aria-pressed="true"]')?.getAttribute('data-l'),
      count:document.querySelectorAll('#gate > .yw-lang').length};
  });
  assert.deepEqual(result,{next:tap?desired:'/',auth:true,official:true,password:true,lang,count:1});
  if(tap){
    await page.waitForSelector('#gate.out',{state:'attached'});
    assert.deepEqual(await page.evaluate(()=>[window.__ywGatePend,window.__ywGateQuiet,JSON.parse(localStorage.getItem('warmth.intro.settings')).sound]),[0,0,false]);
  }else{
    await page.waitForFunction(()=>!document.getElementById('gateSound').hasAttribute('aria-disabled'));
    const late=await positions(true);
    for(let i=0;i<early.length;i++)for(let k=0;k<2;k++){
      const from=early[i][k],to=late[i][k];
      assert.ok(Math.hypot(from.x-to.x,from.y-to.y)<=1,JSON.stringify({lang,size:sizes[i],from,to}));
    }
  }
}
try{
  await verify('zh-Hant',false);
  await verify('zh-Hans',false);
  await verify('zh-Hant',true);
  assert.deepEqual(errors,[]);
  assert.deepEqual(blocked,[]);
  console.log('Entry stays in place at five sizes in both languages, retains an early tap, restores the real login provider, and validates the return path.');
}finally{
  await browser.close();
  srv.close();
}
