// Exercise real OS windows. SOAK_SECONDS=7200 SOAK_OPENS=600 for a 2h session.
// Short runs never extrapolate a two-hour result.
// SOAK_CHAT=1 isolates chat reopens. SOAK_PARKED=1 waits until the closing
// grace period ends, so a quick reopen cannot mask the cost of real parking.
// SOAK_NESTED=1 opens and closes Moments once outside the timed section
// to keep both arms comparable regardless of idle preload timing.
import {writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(resolve(root)+'/')) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
  const errors = [];
  page.on('response', r => {
    if (r.url().includes('/os/world-') && !r.ok()) errors.push(r.url());
  });
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top || !location.protocol.startsWith('http')) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v3','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}));
    localStorage.setItem('warmth.intro.seen','1');
    // Returning account. The first-run invitation legitimately captures input.
    localStorage.setItem('warmth.beta.welcome.v1','1');
    localStorage.setItem('warmth.guide.offer.v1','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:sessionStorage.getItem('testAccount')||'u_test',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  page.setDefaultTimeout(20000);
  const duration = Number(process.env.SOAK_SECONDS || 0)*1000;
  const opens = Number(process.env.SOAK_OPENS || 100);
  assert.ok(Number.isFinite(duration) && duration>=0 && Number.isInteger(opens) && opens>0);
  const routes=['Main.dc.html','Notes.dc.html','Settings.dc.html','Album.html','WorldBook.html'];
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.evaluate(()=>{window.__soakSeen = new WeakSet()});
  const started=Date.now();
  const samples=[],nav=[];
  const profiling=process.env.SOAK_PROFILE==='1';
  const perf=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(v=>[v.name,v.value]));
  if (profiling) await page.evaluate(()=>{
    window.__soakLoaf=[];
    if(!PerformanceObserver.supportedEntryTypes.includes('long-animation-frame'))return;
    new PerformanceObserver(list=>{
      for(const f of list.getEntries()){
        const scripts=f.scripts.toSorted((a,b)=>b.duration-a.duration).slice(0,4).map(s=>({
          file:s.sourceURL.split('/').pop().split('?')[0],pos:s.sourceCharPosition,
          fn:s.sourceFunctionName,duration:Math.round(s.duration),forced:Math.round(s.forcedStyleAndLayoutDuration)
        }));
        __soakLoaf.push({start:f.startTime,ms:Math.round(f.duration),
          render:f.renderStart?Math.round(f.renderStart-f.startTime):null,
          style:f.styleAndLayoutStart?Math.round(f.styleAndLayoutStart-f.startTime):null,scripts});
      }
      if(__soakLoaf.length>40)__soakLoaf.splice(0,__soakLoaf.length-40);
    }).observe({type:'long-animation-frame'});
  });
  function summary(values) {
    const v=values.toSorted((a,b)=>a-b);
    const at=p=>v[Math.ceil(p*v.length)-1];
    return {n:v.length,p50:at(.5),p95:at(.95),p99:at(.99),max:v.at(-1)};
  }
  function report() {
    const group=(warm,k="ms")=>summary(nav.filter(x=>x.warm===warm).map(x=>x[k]));
    const byRoute={};
    for (const route of routes) {
      const rows=nav.filter(x=>x.route===route);
      if (!rows.length) continue;
      byRoute[route]={};
      for(const type of ['cold','warm']){
        const subset=rows.filter(x=>x.warm===(type==='warm'));
        if(subset.length)byRoute[route][type]={
          interactive:summary(subset.map(x=>x.interactive)),
          complete:summary(subset.map(x=>x.ms))
        };
      }
    }
    const record={byRoute,seconds:(Date.now()-started)/1000, opens:nav.length, cold:group(false), warm:group(true), warmInteractive:group(true,"interactive"),coldInteractive:group(false,"interactive"),samples,errors};
    if (profiling) record.diagnostics=nav;
    else if (process.env.SOAK_DETAIL==='1') record.timings=nav;
    if (process.env.SOAK_OUT) writeFileSync(process.env.SOAK_OUT,JSON.stringify(record,null,2));
    return record;
  }
  async function collect(settled=false) {
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.collectGarbage');
    const m=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(v=>[v.name,v.value]));
    const dom=await cdp.send('Memory.getDOMCounters');
    const sample={opens:nav.length,sec:+((Date.now()-started)/1000).toFixed(1),
      frames:page.frames().length, wallpaper:await page.evaluate(()=>document.querySelector('.wos-stillwall:not(.gone)') ? 'still' :
        document.querySelector('.wos-dream iframe') ? 'scene' : 'other'),
      heapMiB:+(m.JSHeapUsedSize/1048576).toFixed(2),
      documents:dom.documents,nodes:dom.nodes,listeners:dom.jsEventListeners,
      taskSeconds:+m.TaskDuration.toFixed(2)};
    if (settled) sample.settled=true;
    samples.push(sample);
    console.log(JSON.stringify(sample));
    report();
  }
  await collect();
  try {
    for(let i=0;i<opens;i++) {
      const name=routes[i%routes.length];
      // Alternate bursts that force eviction with re-opening the same cached app.
      const route=process.env.SOAK_CHAT==='1'||i%10>=5 ? routes[0] : name;
      const before=profiling?await perf():null;
      await page.evaluate(route=>{
        window.__navStart=performance.now(); window.__interactive=null;
        WarmthOS.nav(route);
        window.__syncNav=Math.round(performance.now()-__navStart);
      },route);
      await page.waitForFunction(route=>{
        const el=document.querySelector('.wos-win.top.ready iframe');
        if(!el || !el.getAttribute('src')?.includes(route)) return false;
        if (__interactive===null && getComputedStyle(el).pointerEvents!=='none' &&
            document.elementFromPoint(innerWidth/2,innerHeight/2)===el &&
            Number(getComputedStyle(el.closest('.wos-win')).opacity)>.5)
          window.__interactive=Math.round(performance.now()-__navStart);
        return !document.querySelector('.wos-moving,.wos-slash') && __interactive!==null;
      },route);
      nav.push(await page.evaluate(route=>{
        const doc=document.querySelector('.wos-win.top.ready iframe').contentDocument;
        const warm=__soakSeen.has(doc);
        __soakSeen.add(doc);
        return {route,warm,ms:Math.round(performance.now()-__navStart),interactive:__interactive};
      },route));
      if (profiling) {
        const after=await perf();
        const row=nav.at(-1);
        const delta=key=>Math.round((after[key]-before[key])*1000);
        row.cpu={task:delta('TaskDuration'),scripts:delta('ScriptDuration'),layout:delta('LayoutDuration'),
          style:delta('RecalcStyleDuration'),layouts:after.LayoutCount-before.LayoutCount};
        Object.assign(row,await page.evaluate(()=>({sync:__syncNav,
          slow:__soakLoaf.filter(f=>f.start>=__navStart-4).map(f=>({...f,start:Math.round(f.start-__navStart)}))})));
      }
      if (i===0 && process.env.SOAK_NESTED==='1') {
        const chat=page.frames().find(f=>f.url().includes('/Main.dc.html'));
        await chat.evaluate(()=>WOS.openNested('Moments'));
        await chat.waitForFunction(()=>document.querySelector('.wos-nest iframe')?.contentWindow?.WOS?.instance()?.__live);
        assert.equal(await chat.evaluate(()=>WOS.closeNested()),true);
        await chat.waitForFunction(()=>document.querySelector('.wos-nest iframe')
          ?.contentDocument?.documentElement.classList.contains('wos-covered'));
      }
      await page.evaluate(()=>WarmthOS.home());
      await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
      if (process.env.SOAK_PARKED==='1') {
        await page.waitForFunction(()=>[...document.querySelectorAll('.wos-win')].every(win=>
          win.classList.contains('top') || win.classList.contains('warm')));
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
      }
      const left=started+duration*(i+1)/opens-Date.now();
      if(left>0) await delay(left);
      if((i+1)%10===0 || i===opens-1)await collect();
    }
    if (process.env.SOAK_SETTLE==='1') {
      // Keep the previous immediate sample. Separately wait until every
      // closing window finished parking and the compositor saw that change.
      await page.waitForFunction(()=>[...document.querySelectorAll('.wos-win')].every(win=>
        win.classList.contains('top') || win.classList.contains('warm')));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
      await collect(true);
      assert.ok(await page.evaluate(()=>document.querySelectorAll('.wos-win.warm').length<=4));
    }
    assert.ok(Date.now()-started>=duration-2);
    assert.deepEqual(errors,[]);
    const result=report();
    console.log('Finished',result.opens,'opens',result.seconds,'s',JSON.stringify({warm:result.warm,cold:result.cold}));
  } catch(error) {
    if(process.env.SOAK_OUT) await page.screenshot({path:process.env.SOAK_OUT+'.png', timeout:3000}).catch(()=>{});
    console.error(await page.evaluate(()=>({
      index:WarmthOS.depth, top:document.querySelector('.wos-win.top')?.className,
      target:document.elementsFromPoint(innerWidth/2,innerHeight/2).slice(0,8).map(el=>el.outerHTML.slice(0,150)),
      blockers:[...document.querySelectorAll('.wos-moving,.wos-slash')].map(el=>el.outerHTML.slice(0,150)),
      src:document.querySelector('.wos-win.top iframe')?.getAttribute('src'),
      frames:[...document.querySelectorAll('.wos-win')].map(el=>[el.dataset.page,el.className])
    })).catch(()=>null));
    throw error;
  } finally { report(); }
} finally {await browser.close();srv.close();}
