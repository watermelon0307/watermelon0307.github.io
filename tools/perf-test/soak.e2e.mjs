// Exercise real OS windows. SOAK_SECONDS=7200 SOAK_OPENS=600 for a 2h session.
// Short runs never extrapolate a two-hour result.
// SOAK_RELEASE=1 requests collection and tracks discarded frames with WeakRef.
// These counts report reachable wrappers, not a memory leak verdict.
// SOAK_WEBKIT=1 exercises WebKit. Sample connected nodes in accessible documents
// only. WebKit has no CDP heap, listener, detached-node, or CPU counters.
// SOAK_CHAT=1 isolates chat reopens. SOAK_PARKED=1 waits until the closing
// grace period ends, so a quick reopen cannot mask the cost of real parking.
// SOAK_NESTED=1 opens and closes Moments once outside the timed section
// to keep both arms comparable regardless of idle preload timing.
// SOAK_LIBRARY=1 times trusted clicks from the Home app library. Each route
// runs twice in succession. Keep this separate from direct navigation.
// SOAK_CONTROLS=1 adds a stricter reading for a visible, hit-testable action
// inside each app. SOAK_TOUCH=1 uses a phone-sized viewport and real tap input.
import {writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const useWebKit=process.env.SOAK_WEBKIT==='1';
assert.ok(!useWebKit || process.env.SOAK_PROFILE!=='1','SOAK_PROFILE requires Chromium CDP');
const {chromium,webkit} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(resolve(root)+'/')) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = useWebKit ? await webkit.launch() : await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const controls=process.env.SOAK_CONTROLS==='1',touch=process.env.SOAK_TOUCH==='1';
  const viewport=touch?{width:390,height:844}:{width:1440,height:960};
  const page = await browser.newPage({viewport,serviceWorkers:'block',
    ...(touch?{hasTouch:true,isMobile:true,deviceScaleFactor:2}:{})});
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
  const release=process.env.SOAK_RELEASE==='1';
  if (release) await page.evaluate(()=>{
    // Observe each real app instance just once. The probe itself must never
    // hold a discarded frame, document, listener or component strongly.
    const records=[];
    const stamp=r=>()=>{r.discard=performance.now();};
    window.__trackRelease=(el,route)=>{
      const r={route,frame:new WeakRef(el),doc:new WeakRef(el.contentDocument)};
      const app=el.contentWindow.WOS?.instance?.();
      if (app && typeof app==='object')r.app=new WeakRef(app);
      records.push(r);
      el.contentWindow.addEventListener('wos:discard',stamp(r),{once:true});
    };
    window.__releases=()=>{
      const counts={opened:records.length,discarded:0,aged:0,documents:0,frames:0,apps:0,byRoute:{}};
      const now=performance.now();
      for(const r of records) {
        if (r.discard==null)continue;
        counts.discarded++;
        if (now-r.discard<1000)continue;
        counts.aged++;
        const doc=!!r.doc.deref(),frame=!!r.frame.deref(),app=!!r.app?.deref();
        counts.documents+=Number(doc);counts.frames+=Number(frame);counts.apps+=Number(app);
        if (doc||frame||app) counts.byRoute[r.route]=(counts.byRoute[r.route]||0)+1;
      }
      return counts;
    };
  });
  const library=process.env.SOAK_LIBRARY==='1';
  // The library shortcut enters 芝芝. Keep legacy Notes in the direct navigation workload.
  const routes=['Main.dc.html',library?'Chizu.html':'Notes.dc.html','Settings.dc.html','Album.html','WorldBook.html'];
  if (controls || touch) assert.ok(library,'Control and touch runs require SOAK_LIBRARY=1');
  if (touch) assert.ok(controls,'Touch runs require SOAK_CONTROLS=1');
  if(library) {
    assert.notEqual(process.env.SOAK_CHAT,'1');
    assert.equal(opens%10,0,'Use complete pairs for all five apps');
  }
  if (controls) await page.evaluate(()=>{
    const actions={
      'Home.dc.html':'.hl-btn:not(.hl-manor)',
      'Main.dc.html':'#wx-q',
      'Chizu.html':'.nt-memo input[aria-label]',
      'Settings.dc.html':'.sh-search input',
      'Album.html':'button[data-a="search"]',
      'WorldBook.html':'[data-action="create"]'
    };
    window.__controlVisible=(el,route)=>{
      const win=el.closest('.wos-win'), launch=win.querySelector('.wos-launch');
      if (document.querySelector('.wos-slash:not(.lite)') || win.inert) return false;
      const overlay=launch?Number(getComputedStyle(launch).opacity):0;
      const opacity=Number(getComputedStyle(el).opacity)*Number(getComputedStyle(win).opacity);
      if (opacity*(1-overlay)<=.5) return false;
      // A ready host can still be displaying the launcher or covering its nested app.
      const child=route==='Chizu.html'?el.contentDocument?.querySelector('#ch-app:not([hidden]) iframe'):el;
      const target=child?.contentDocument?.querySelector(actions[route]);
      if (!target || target.matches(':disabled,[readonly]')) return false;
      const r=target.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      let x=r.x+r.width/2,y=r.y+r.height/2,alpha=opacity*(1-overlay);
      for (let node=target;node!==el;){
        const doc=node.ownerDocument;
        if (node.closest('[inert],[aria-hidden=true]') || !node.contains(doc.elementFromPoint(x,y))) return false;
        for (let n=node;n;n=n.parentElement) alpha*=Number(doc.defaultView.getComputedStyle(n).opacity);
        if (alpha<=.5) return false;
        node=doc.defaultView.frameElement;
        if (!node?.clientWidth || !node.clientHeight) return false;
        const frame=node.getBoundingClientRect();
        x=frame.x+x*frame.width/node.clientWidth;
        y=frame.y+y*frame.height/node.clientHeight;
      }
      return document.elementFromPoint(x,y)===el;
    };
  });
  async function clickApp(route) {
    const id=['chat','notes','me','photos','sc_book'][routes.indexOf(route)];
    const home=page.frameLocator('.wos-win.top.ready iframe');
    const activate=el=>touch?el.tap():el.click();
    await activate(home.locator('.hl-btn:not(.hl-manor)'));
    const button=home.locator('.hl-pane.on .hl-app[data-id="'+id+'"]');
    await page.evaluate(()=>{window.__navStart=null;window.__interactive=null;});
    await button.evaluate((el,touch)=>{
      if (touch) el.addEventListener('touchend',event=>{
        if (event.isTrusted) top.__released=performance.timeOrigin-top.performance.timeOrigin+event.timeStamp;
      },{capture:true,once:true,passive:true});
      el.addEventListener('click',event=>{
        if(!event.isTrusted)return;
        // Translate the event's frame clock to the OS window's time origin.
        top.__navStart=performance.timeOrigin-top.performance.timeOrigin+event.timeStamp;
      },{capture:true,once:true});
    },touch);
    if (controls) await page.evaluate(route=>{
      const s=window.__stages={};
      window.__released=null;
      const observer=new MutationObserver(()=>{
        if (__navStart===null) return;
        const el=document.querySelector('.wos-win.top iframe');
        if (!el?.getAttribute('src')?.includes(route)) return;
        const t=Math.round(performance.now()-__navStart);
        s.front??=t;
        if (el.closest('.wos-win').classList.contains('ready')) {
          s.ready=t;
          observer.disconnect();
        }
      });
      observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
    },route);
    await activate(button);
    assert.ok(await page.evaluate(()=>Number.isFinite(__navStart) && __navStart>0 && __navStart<=performance.now()+1));
  }
  const cdp=useWebKit?null:await page.context().newCDPSession(page);
  if (cdp) await cdp.send('Performance.enable');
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
    record.engine=browser.version();
    record.browser=browser.browserType().name();
    record.counters=cdp?'chromium-cdp':release?'visible-and-hidden-documents-requested-gc':'visible-and-hidden-documents-no-gc';
    if(library){
      record.source=controls?(touch?'library-tap-controls':'library-click-controls'):'library-click-pairs';
      if (controls) {
        record.viewport=viewport;
        record.usable=summary(nav.map(row=>row.usable));
        record.home=summary(nav.map(row=>row.home).filter(Number.isFinite));
        if (touch) record.fromRelease=summary(nav.map(row=>row.fromRelease));
      }
    }
    if (profiling) record.diagnostics=nav;
    else if (controls || process.env.SOAK_DETAIL==='1') record.timings=nav;
    if (process.env.SOAK_OUT) writeFileSync(process.env.SOAK_OUT,JSON.stringify(record,null,2));
    return record;
  }
  async function collect(settled=false) {
    let m,dom,connected;
    if(release && !cdp) {
      await page.requestGC();
      await page.requestGC();
    }
    if (cdp) {
      await cdp.send('HeapProfiler.collectGarbage');
      await cdp.send('HeapProfiler.collectGarbage');
      m=await perf();
      dom=await cdp.send('Memory.getDOMCounters');
    } else {
      // Count the frame tree at one instant without retaining elements or handles.
      // These can show accumulation of parked frames, not unreachable objects.
      connected=await page.evaluate(()=>{
        let attachedDocs=0,attachedNodes=0,inaccessibleFrames=0;
        const visit=doc=>{
          if(!doc){inaccessibleFrames++;return;}
          attachedDocs++;
          const walk=doc.createTreeWalker(doc,NodeFilter.SHOW_ALL);
          attachedNodes++; // document itself
          for(let el=walk.nextNode();el;el=walk.nextNode()){
            attachedNodes++;
            if (el.localName==='iframe') visit(el.contentDocument);
          }
        };
        visit(document);
        return {attachedDocs,attachedNodes,inaccessibleFrames};
      });
    }
    const sample={opens:nav.length,sec:+((Date.now()-started)/1000).toFixed(1),
      frames:page.frames().length, wallpaper:await page.evaluate(()=>document.querySelector('.wos-stillwall:not(.gone)') ? 'still' :
        // html.wos-dream is a theme class. Its descendants also include
        // ordinary apps such as Home, even with all live scenes disabled.
        document.querySelector('.wos-opening iframe') ? 'scene' : 'other'),
      heapMiB:m?+(m.JSHeapUsedSize/1048576).toFixed(2):null,
      documents:dom?.documents??null,nodes:dom?.nodes??null,listeners:dom?.jsEventListeners??null,
      taskSeconds:m?+m.TaskDuration.toFixed(2):null,...connected};
    if (release)sample.released=await page.evaluate(()=>__releases());
    if (settled) sample.settled=true;
    samples.push(sample);
    console.log(JSON.stringify(sample));
    report();
  }
  await collect();
  try {
    for(let i=0;i<opens;i++) {
      const name=routes[(library?Math.floor(i/2):i)%routes.length];
      // Alternate bursts that force eviction with re-opening the same cached app.
      const route=!library && (process.env.SOAK_CHAT==='1'||i%10>=5) ? routes[0] : name;
      const before=profiling?await perf():null;
      if(library) await clickApp(route);
      else await page.evaluate(route=>{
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
        if (window.__controlVisible && __interactive!==null && __stages.usable===undefined &&
            __controlVisible(el,route)) {
          const now=performance.now();
          __stages.usable=Math.round(now-__navStart);
          if (Number.isFinite(__released)) __stages.fromRelease=Math.round(now-__released);
        }
        return !document.querySelector('.wos-moving,.wos-slash') && __interactive!==null &&
          (!window.__controlVisible || __stages.usable!==undefined);
      },route);
      nav.push(await page.evaluate(route=>{
        const el=document.querySelector('.wos-win.top.ready iframe');
        const doc=el.contentDocument;
        const warm=__soakSeen.has(doc);
        if(!warm)window.__trackRelease?.(el,route);
        __soakSeen.add(doc);
        return {route,warm,ms:Math.round(performance.now()-__navStart),interactive:__interactive,...window.__stages};
      },route));
      if (controls) {
        const {front,ready,interactive,usable,fromRelease,ms}=nav.at(-1);
        assert.ok(front>=0 && ready>=front && interactive>=ready && usable>=interactive && ms>=usable,
          JSON.stringify(nav.at(-1)));
        if (touch) assert.ok(fromRelease>=usable);
      }
      if (profiling) {
        const after=await perf();
        const row=nav.at(-1);
        const delta=key=>Math.round((after[key]-before[key])*1000);
        row.cpu={task:delta('TaskDuration'),scripts:delta('ScriptDuration'),layout:delta('LayoutDuration'),
          style:delta('RecalcStyleDuration'),layouts:after.LayoutCount-before.LayoutCount};
        Object.assign(row,await page.evaluate(()=>({sync:window.__syncNav,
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
      if (controls) {
        // This separate clock starts at the shell's Home command, not a tap.
        const start=await page.evaluate(()=>{
          const now=performance.now();
          WarmthOS.home();
          return now;
        });
        const elapsed=await page.waitForFunction(start=>{
          const el=document.querySelector('.wos-win.top.ready[data-page="Home"] iframe');
          if (WarmthOS.depth || !el || document.querySelector('.wos-moving,.wos-slash') ||
              !__controlVisible(el,'Home.dc.html')) return false;
          return Math.max(1,Math.round(performance.now()-start));
        },start);
        nav.at(-1).home=await elapsed.jsonValue();
        await elapsed.dispose();
      } else {
        await page.evaluate(()=>WarmthOS.home());
        await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
      }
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
