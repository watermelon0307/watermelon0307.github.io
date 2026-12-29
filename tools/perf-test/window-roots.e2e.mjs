// Probe the production DC templates and actual viewports. Geometry reads from
// the old fallback are counted independently of first-load network timing.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const report={browser:browser.version(),routes:[],errors:[]};
const sizes=[[390,844],[320,692],[768,1024],[1440,960],[390,844]];
try{
  page.setDefaultTimeout(25000);
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.addInitScript(()=>{
    if(top!==window){
      window.rootProbe={width:0,height:0};
      for(const [key,name] of [['width','offsetWidth'],['height','offsetHeight']]){
        const desc=Object.getOwnPropertyDescriptor(HTMLElement.prototype,name);
        Object.defineProperty(HTMLElement.prototype,name,{...desc,get(){
          if(this.tagName==='DIV' && this.isConnected &&
             /\bfindRoot(?:@| \()/.test((new Error()).stack||''))rootProbe[key]++;
          return desc.get.call(this);
        }});
      }
      return;
    }
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_layout',login:'fixture',nick:'排版測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const common=['Home','Main','Notes','Settings','Moments','FirstChat'];
  const groups={
    common,
    personal:['Clock','Closet','Diary','Forum','Keyboard'],
    studio:['Letters','Messages','Mood','Studio','StudioPro'],
    legacy:['Arrival','Components','Music']
  };
  const routes=groups[process.env.WINDOW_GROUP||'common'];
  assert.ok(Array.isArray(routes),'unknown layout group');
  for(const name of routes){
    if(name!=='Home')await page.evaluate(name=>WarmthOS.nav(name+'.dc.html'),name);
    await page.waitForFunction(name=>document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
      !document.querySelector('.wos-moving,.wos-slash'),name);
    const frame=await (await page.locator('.wos-win.top.ready iframe').first().elementHandle()).contentFrame();
    await frame.waitForFunction(()=>window.WOS?.root()?.isConnected);
    const result=await frame.evaluate(()=>{
      const el=WOS.root();
      const resources=performance.getEntriesByType('resource');
      const skins=[...document.querySelectorAll('link[rel="preload"][href^="skin/"]')].map(link=>({
        file:link.getAttribute('href'),
        loads:resources.filter(entry=>entry.name===link.href).length,
        applied:[...document.querySelectorAll('link[rel="stylesheet"],script[src]')].some(node=>
          node.src===link.href||node.href===link.href&&!!node.sheet)
      }));
      return {page:WOS.page,root:el.dataset.wosRoot||null,reads:rootProbe,
        real:el.matches('#dc-root > .sc-host > div.wos-fit'),skins,views:[]};
    });
    report.routes.push(result);
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const view=await frame.evaluate(()=>{
        const el=WOS.root(),b=el.getBoundingClientRect();
        return {width:innerWidth,height:innerHeight,canvas:[b.x,b.y,b.width,b.height].map(Math.round),
          unique:document.querySelectorAll('.wos-fit').length===1,
          centered:Math.abs(b.x+b.width/2-innerWidth/2)<=1,
          fitted:Math.abs(b.y)<=1&&Math.abs(b.height-innerHeight)<=1&&b.width<=innerWidth+1,
          active:el.contains(document.elementFromPoint(innerWidth*.5,innerHeight*.5))};
      });
      result.views.push({viewport:[width,height],...view});
    }
    console.log(name,JSON.stringify(result.reads),result.root,result.views.filter(x=>x.fitted&&x.unique&&x.centered&&x.active).length);
    if(name!=='Home'){
      await page.evaluate(()=>WarmthOS.home());
      await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
    }
  }
  assert.deepEqual(report.errors,[]);
  for(const r of report.routes){
    assert.equal(r.page,r.root);
    assert.ok(r.real,r.page);
    if(['Notes','Settings'].includes(r.page)){
      assert.equal(r.skins.length,4);
      for(const asset of r.skins){
        assert.equal(asset.loads,1,r.page+' '+asset.file+' should be fetched once');
        assert.ok(asset.applied,r.page+' '+asset.file+' should be used');
      }
    }
    assert.equal(r.reads.height+r.reads.width,0,r.page+' should not force layout to find its root');
    for(const v of r.views)assert.ok(v.fitted&&v.unique&&v.centered&&v.active,r.page+JSON.stringify(v));
  }
}finally{
  if(process.env.WINDOW_OUT)await writeFile(process.env.WINDOW_OUT,JSON.stringify(report,null,2)+'\n');
  await browser.close();
  srv.close();
}
