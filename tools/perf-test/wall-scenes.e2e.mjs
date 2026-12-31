// Requires real WebGL (software GL is fine). Run both ART_THEME=abyss and
// ART_THEME=amethyst. Only the local renderer is exercised, no remote models.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const {page,srv,base,browser}=await localBrowser({width:370,height:740},[],{
  serve(req,res,path){
    if(/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(path)){res.writeHead(410);res.end();return true;}
  }
});
page.setDefaultTimeout(95000);
const theme=process.env.ART_THEME||'abyss';
assert.ok(['abyss','amethyst'].includes(theme));
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,96)));
try{
  await page.addInitScript(theme=>{
    if(top!==window)return;
    if(location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme,quality:'low',sound:false}));
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_live',login:'live',nick:'測試'}));
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  },theme);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const entry=await page.evaluate(()=>{
    const base=window.fetch;
    window.profile=[];
    window.fetch=(path,...args)=>{
      if(typeof path==='string'&&/^\/api\/(providers|characters)$/.test(path))profile.push(path);
      return base.call(window,path,...args)
    };
    const intro=WarmthOS.dreamTheme;
    localStorage.setItem('warmth.wallpaper',JSON.stringify({v:2,id:'dream:'+intro}));
    WarmthOS.setLiveWall(true);
    window.scene=()=>document.querySelector('.wos-opening-frame')?.contentWindow;
    return {intro,layer:!!scene(),live:WarmthOS.liveWall,quality:WarmthFluid.config.mode};
  });
  assert.equal(entry.intro,theme);
  await page.waitForFunction(()=>WarmthOS.liveWallActive,null,{polling:200}).catch(async e=>{
    console.log('wall state',await page.evaluate(()=>[scene()?.__ready,!!scene()?.document.querySelector('#gl'),scene()?.document.getElementById('app')?.dataset.state,document.querySelector('.wos-opening')?.className,profile]),errors);throw e;
  });
  const live=await page.evaluate(()=>{
    const s=scene();
    window.framesSeen=0;
    function beat(){framesSeen++;s.requestAnimationFrame(beat)}
    s.requestAnimationFrame(beat);
    return [s.__ready,s.document.location.pathname,profile];
  });
  assert.deepEqual(live,[true,theme==='abyss'?'/os/Abyss.html':'/os/Amethyst.html',[]]);
  await page.waitForFunction(()=>framesSeen>=2);
  await page.evaluate(()=>{WarmthOS.nav('Settings.dc.html');});
  await page.waitForFunction(()=>WarmthOS.depth>0 && scene()?.document.documentElement.classList.contains('wos-covered'));
  const n=await page.evaluate(()=>framesSeen);
  await page.waitForTimeout(800);
  assert.equal(await page.evaluate(()=>framesSeen),n);
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(n=>WarmthOS.depth===0 && framesSeen>n,n);
  assert.deepEqual(await page.evaluate(()=>profile),[],'no full provider or roster reads');
  await page.evaluate(()=>WarmthOS.setLiveWall(false));
  await page.waitForFunction(()=>!scene());
  console.log('✓',theme,'active, covered, resumed, released');
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close()}
