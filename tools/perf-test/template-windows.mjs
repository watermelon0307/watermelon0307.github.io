// Cold openings and parked windows, with real WARMTH frames. Compare
// only template files from a trusted checkout in alternating order in one
// local Chromium process. Every pass has a new profile. No service workers,
// external HTTP requests, real accounts or media are needed.
// TEMPLATE_BASE=/path/to/baseline TEMPLATE_PAIRS=8 node tools/perf-test/template-windows.mjs
// "ms" measures nav -> ready + a rendered template, including frame polling.
// "bytes" is the change in V8 + embedder heap after GC, not process RSS.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const before=process.env.TEMPLATE_BASE, count=Number(process.env.TEMPLATE_PAIRS||1);
assert.ok(Number.isInteger(count)&&count>=1&&count<=60);
const pages=['Main','Settings','Moments','Notes','Studio'];
const pick=new Set(['os/lib/dc-runtime.js',...pages.map(p=>'os/'+p+'.dc.html')]);
// Neither side should pay for a disk read while its navigation is timed.
const copies=root=>new Map(Array.from(pick,p=>[p,readFileSync(join(root,p))]));
const old=before?copies(before):null, current=before?copies('.'):null;
let control=false, requests;
assert.ok(!process.env.CHECK_WEBKIT,'template-windows requires Chromium CDP');
const {browser,base,srv}=await localBrowser(undefined,[],{
  serve(_req,res,path,type){
    const name=path.replace(/^\//,'');
    if(!pick.has(name))return false;
    requests.add(name);
    if(!old)return false;
    res.writeHead(200,{'content-type':type}).end((control?old:current).get(name));
    return true;
  }
});
try{
 for(let i=0;i<count;i++)for(const flag of (old?(i%2?[false,true]:[true,false]):[false])){
  control=flag;
  requests=new Set();
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  const errors=[];
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message.slice(0,115)));
  page.setDefaultTimeout(20000);
  await page.addInitScript(()=>{
    if(top!==window||location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
    for(const name of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(name,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'fast',preload:false}));
    localStorage.setItem('warmth.fx.trans','off');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'template_test',login:'fixture',nick:'量測'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&WarmthOS.visible);
  const cdp=await ctx.newCDPSession(page);
  async function usage(){
    for(let k=0;k<2;k++)await cdp.send('HeapProfiler.collectGarbage');
    const {usedSize,embedderHeapUsedSize}=await cdp.send('Runtime.getHeapUsage');
    const {nodes}=await cdp.send('Memory.getDOMCounters');
    return {bytes:usedSize+embedderHeapUsedSize,nodes};
  }
  const baseline=await usage();
  const results=[], warm=[];
  const visit=async(name,again)=>{
    const previous=await page.evaluate(name=>{
      const frame=Array.from(document.querySelectorAll('.wos-win')).find(w=>w.dataset.page===name)?.querySelector('iframe');
      if(frame?.contentWindow)frame.contentWindow.__openedFlag=true;
      return !!frame;
    },name);
    assert.ok(await page.evaluate(name=>{
      window.launched=performance.now();
      return WarmthOS.nav(name+'.dc.html');
    },name),name);
    const result=await page.waitForFunction(name=>{
      const win=document.querySelector('.wos-win.top.ready');
      if(win?.dataset.page!==name||document.querySelector('.wos-moving'))return false;
      const child=win.querySelector('iframe')?.contentDocument;
      if(!child?.querySelector('[data-dc-tpl]'))return false;
      return {name,ms:Math.round(performance.now()-launched),reused:!!child.defaultView.__openedFlag,live:child.querySelectorAll('[data-dc-tpl]').length};
    },name).then(h=>h.jsonValue()).catch(async err=>{
      console.error('failed',name,errors,await page.evaluate(()=>[...document.querySelectorAll('.wos-win')].map(w=>[w.dataset.page,w.className])));
      throw err;
    });
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving') && [...document.querySelectorAll('.wos-win')].every(el=> el.classList.contains('top')||el.classList.contains('warm')));
    (again?warm:results).push({...result,previous});
  };
  for(const name of pages)await visit(name,false);
  const parked=await page.evaluate(()=>[...document.querySelectorAll('.wos-win.warm')].map(e=>e.dataset.page));
  const finish=await usage();
  for(const name of parked) await visit(name,true);
  assert.ok(parked.length>0 && warm.every(item=>item.previous&&item.reused),'expected retained app documents');
  const record={i,control,results,parked,warm,bytes:finish.bytes-baseline.bytes,nodes:finish.nodes-baseline.nodes};
  console.log('TPL_OPEN',JSON.stringify(record));
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,pick);
  await ctx.close();
 }
} finally{await browser.close();srv.close()}
