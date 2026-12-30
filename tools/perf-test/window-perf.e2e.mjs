// Sample actual same-origin app frames, including a window created mid-run.
// No model, outbound request, user transcript or device record is needed.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,srv,base}=await localBrowser(undefined,[],{
  serve(req,res,path) {
    if(path!=='__sample.txt')return;
    res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});
    res.end('x'.repeat(1024));return true;
  }
});
const errors=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_diagnostic',login:'fixture',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.YWDiag && !document.querySelector('.wos-moving'));
  const toggle=()=>page.evaluate(async()=>{
    await window.YWDiag.performance();
    const el=document.getElementById('yw-perf');
    el.querySelector('button').click();
    return el.querySelector('output').textContent;
  });
  const read=(name,n)=>page.evaluate(async ([name,n])=>{
    const frame=document.querySelector('.wos-win[data-page="'+name+'"] iframe.wos-frame');
    const w=frame.contentWindow;
    for(let i=0;i<n;i++)await (await w.fetch('/__sample.txt?secret_perf='+i)).text();
  },[name,n]);
  await page.evaluate(()=>{
    WarmthOS.setAppNames({Home:'secret_perf',Notes:'secret_perf'});
    const frame=document.querySelector('.wos-win[data-page="Home"] iframe.wos-frame');
    const w=frame.contentWindow;
    window.openProbes=0;
    w.PerformanceObserver=class extends w.PerformanceObserver{
      observe(opt){
        super.observe(opt);
        if(opt.entryTypes?.includes('resource') && !this.active){this.active=true;top.openProbes++}
      }
      disconnect(){super.disconnect();if(this.active){this.active=false;top.openProbes--}}
    };
  });
  await read('Home',5);
  await toggle();
  await read('Home',2);
  await page.evaluate(()=>{
    window.ywMeasureSQL('all',17);
    window.ywMeasureSQL('secret_perf',40);
    WarmthOS.nav('Notes.dc.html');
  });
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready')?.dataset.page==='Notes' &&
    !document.querySelector('.wos-moving,.wos-slash'));
  await read('Notes',2);
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
  await read('Home',1);
  const output=await toggle();
  console.log(output);
  const n=(text,label)=>Number(text.match(new RegExp(label+' · (\\d+) 筆'))?.[1]||0);
  assert.ok(n(output,'主畫面')>=3 && n(output,'備忘錄')>=2);
  assert.match(output,/P75 .*P95/);
  assert.doesNotMatch(output,/secret_perf|__sample|SELECT|http:/);
  assert.equal(await page.evaluate(()=>openProbes===0 && !window.ywMeasureSQL),true);
  // Repeated runs must not count buffered entries belonging to an older run.
  await toggle();
  assert.equal(await page.evaluate(()=>openProbes),1);
  const fresh=await page.evaluate(()=>{
    const w=document.querySelector('.wos-win[data-page="Home"] iframe.wos-frame').contentWindow;
    return w.performance.now();
  });
  await read('Home',1);
  const second=await toggle();
  const count=await page.evaluate(start=>{
    const w=document.querySelector('.wos-win[data-page="Home"] iframe.wos-frame').contentWindow;
    return w.performance.getEntriesByType('resource').filter(x=>x.startTime>=start).length;
  },fresh);
  assert.ok(n(second,'主畫面')>=1 && n(second,'主畫面')<=count+1,second);
  assert.equal(await page.evaluate(()=>openProbes),0);
  await toggle();
  const lost=await page.evaluate(()=>{
    const key='yowen_session';
    window.dispatchEvent(new StorageEvent('storage',{key,oldValue:'{"id":"u_diagnostic"}',newValue:'{"id":"u_diagnostic","nick":"secret_perf"}'}));
    if(!window.ywMeasureSQL)throw Error('Same owner metadata must not stop measurement');
    document.dispatchEvent(new Event('yw:owner-leaving'));
    const el=document.getElementById('yw-perf');
    return {open:el.open,probe:!!window.ywMeasureSQL,active:openProbes,text:el.querySelector('output').textContent};
  });
  assert.deepEqual(lost,{open:false,probe:false,active:0,text:'尚無量測紀錄'});
  assert.deepEqual(errors,[]);
  console.log('PASS app resources, warm reuse, current interval only, owner release and private labels');
}finally{
  await browser.close();
  srv.close();
}
