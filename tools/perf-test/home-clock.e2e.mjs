// Verify clock cadence, hidden state and lazy Home panels in an isolated account with real SQLite and IndexedDB.
// No provider, network, existing profile or production data is required.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const baseline=process.env.HOME_BASELINE==='1';
  const frame=page.frames().find(f=>f.url().includes('Home.dc.html'));
  const wait=fn=>frame.waitForFunction(fn,null,{timeout:15000});
  await wait(()=>!!WOS.instance()?.wosMail);
  const result=await frame.evaluate(async()=>{
    const i=WOS.instance(),render=i.renderVals,set=i.setState;
    const started=performance.now();
    const updates=[], flags=i.state.wl.map(w=>w.k);
    let renders=0;
    i.setState=function(delta,...args){
      if (delta && Object.hasOwn(delta,'now')) updates.push(Math.round(performance.now()-started));
      return set.call(this,delta,...args);
    };
    i.renderVals=function(...args){ renders++;return render.apply(this,args); };
    await new Promise(r=>setTimeout(r,6200));
    i.renderVals=render; i.setState=set;
    clearInterval(i.tick);
    return {flags,renders,updates,duration:Math.round(performance.now()-started),
      scripts:[...document.querySelectorAll('script[data-wos-src]')].map(s=>s.dataset.wosSrc),
      nodes:document.querySelectorAll('#dc-root *').length,items:document.querySelectorAll('#dc-root .wli').length};
  });
  console.log(JSON.stringify(result));
  if (!baseline) {
    assert.ok(result.updates.length<=1);
    assert.equal(result.items,0);
    assert.ok(!result.scripts.includes('duo-cfg.js'));
    await frame.evaluate(()=>WOS.instance().setState({libOn:true}));
    const library=frame.getByRole('dialog',{name:'新增到主畫面'});
    await library.waitFor();
    assert.ok(await library.locator('.wli').count()>10);
    await library.getByRole('button',{name:'關閉',exact:true}).click();
    await wait(()=>!WOS.instance().state.libOn);
    result.tick=await frame.evaluate(async()=>{
      const i=WOS.instance(),t=Date.UTC(2026,5,1,1,1,0);
      const patch=v=>new Promise(resolve=>i.setState(v,resolve));
      const turn=()=>new Promise(requestAnimationFrame);
      const times={};
      const test=async(kind,ms,c={},extra={})=>{
        const w=i.wMk(kind,'s',0,'wTick');
        w.c={...w.c,...c};
        await patch({wl:[w],page:0,now:t,rec:[],np:null,call:null,...extra});
        const start=performance.now();
        i.updateHomeTime(t+ms,true);
        await turn();
        if (kind==='clock' && c.sec && ms===2000) {
          // An animation-frame callback can precede a pending React commit.
          // Require the actual rendered seconds before the next second.
          const frames=times.clockFrames=[];
          do {
            const text=document.querySelector('#dc-root .ckd .cks')?.textContent;
            frames.push([Math.round(performance.now()-start),text]);
            if (text==='02') break;
            await turn();
          } while(performance.now()-start<1000);
        }
        return i.state.now-t;
      };
      times.minuteBefore=await test('date',59000);
      times.minute=await test('date',60000);
      times.analog=await test('clock',1000,{face:'analog',sec:false});
      times.seconds=await test('clock',2000,{face:'digital',sec:true});
      times.sShown=document.querySelector('#dc-root .ckd .cks')?.textContent;
      times.noSeconds=await test('clock',2000,{face:'digital',sec:false});
      times.sms=await test('sms',4000);
      times.status=await test('status',6000);
      times.missed=await test('date',1000,{}, {rec:[{dir:'missed',at:t-3599000}]});
      times.player=await test('date',1000,{}, {np:{t:'本機音訊',at:t-1199000}});
      const root=document.documentElement;
      root.classList.add('wos-covered');
      times.covered=await test('clock',60000,{face:'digital',sec:true});
      const old=i.state.now;
      root.classList.remove('wos-covered');
      document.dispatchEvent(new Event('wos:uncovered'));
      await turn();
      times.resumed=i.state.now!==old && Math.abs(i.state.now-Date.now())<3000;
      await patch({now:t,call:{phase:'live',dir:'out',num:'測試'},secs:2});
      i.updateHomeTime(t+1000,true);
      i.updateHomeTime(t+1000);
      await turn();
      times.live=i.state.secs;
      await patch({now:Date.now(),call:null,secs:0,wl:i.wDefault()});
      return times;
    });
    console.log(JSON.stringify(result.tick));
    const {clockFrames,...ticks}=result.tick;
    assert.ok(clockFrames.at(-1)[0]<1000);
    assert.deepEqual(ticks,{minuteBefore:0,minute:60000,analog:1000,seconds:2000,sShown:'02',
      noSeconds:0,sms:4000,status:6000,missed:1000,player:1000,covered:0,resumed:true,live:3});
    await page.evaluate(()=>{
      const {db}=YWVecMemApp,t=Date.now();
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('wc','日光','custom','{}',?,?)",t,t);
      db.run("INSERT INTO conversations(id,type,members,last_message_at,created_at) VALUES('pair','direct','[\"wc\"]',?,?)",t,t);
    });
    await frame.evaluate(()=>{
      const i=WOS.instance(),api=WOS.api;
      window.pairCalls=0;
      WOS.api=async (path,opts)=>{
        const data=await api(path,opts);
        if (path.startsWith('/api/home/pair') && ++pairCalls===1) {
          window.pairSignal=opts.signal;
          await new Promise(r=>window.latePair=r);
        }
        return data;
      };
      i.setState({wl:[i.wMk('duo','m',0,'duo')]});
    });
    await wait(()=>!!window.latePair);
    await frame.evaluate(()=>WOS.instance().setState({wl:[]}));
    await wait(()=>pairSignal.aborted);
    await frame.evaluate(()=>latePair());
    assert.equal(await frame.evaluate(()=>WOS.instance().wosDuo),null);
    await frame.evaluate(()=>{
      const i=WOS.instance();
      i.setState({wl:[i.wMk('aff','m',0,'aff')]});
    });
    await wait(()=>WOS.instance().wosAff?.id==='wc');
    result.pair=await frame.evaluate(()=>({requests:pairCalls,publicName:WOS.instance().wosDuo?.ch.name,aborted:pairSignal.aborted}));
    assert.deepEqual(result.pair,{requests:2,publicName:'日光',aborted:true});
  }
  // Real analyser, no microphone or speaker. Only the dedicated visual
  // refresh may be suspended. A covered timer must still be settled.
  result.meter=await frame.evaluate(async()=>{
    const i=WOS.instance(),doc=document.documentElement;
    const patch=x=>new Promise(resolve=>i.setState(x,resolve));
    const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const d=i.csDef(),board=i.csNormBoard({id:'desk',items:[]},'local'),saved=i.state.csD;
    d.boards=[board]; d.home=[board.id];
    await patch({page:i.state.L.pages.length,csD:d});
    const ctx=new OfflineAudioContext(1,4096,48000);
    const an=i._csan=ctx.createAnalyser(),read=an.getByteFrequencyData.bind(an);
    const buffers=new WeakSet();
    let reads=0,allocations=0;
    an.getByteFrequencyData=bytes=>{
      reads++; if (!buffers.has(bytes)) { buffers.add(bytes);allocations++; }
      return read(bytes);
    };
    i.csLvStart();
    await sleep(730);
    const visible=reads;
    doc.classList.add('wos-covered');
    document.dispatchEvent(new Event('wos:covered'));
    const coveredTimer=!!i._csLvT;
    const prev=i.state.csNow;
    i.csTick(board,true);
    await sleep(730);
    const covered=reads-visible, changed=prev!==i.state.csNow;
    await patch({csAu:{...i.state.csAu,nz:'rain',nzEnd:Date.now()-100}});
    i.csTick(board,true);
    const expired=await new Promise(resolve=>requestAnimationFrame(()=>resolve(i.state.csAu.nz==='')));
    i.csLvStart();
    doc.classList.remove('wos-covered');
    document.dispatchEvent(new Event('wos:uncovered'));
    await sleep(730);
    const resumed=reads-visible-covered;
    await patch({page:0,csD:saved});
    const last=reads;
    await sleep(440);
    const offPage=reads-last;
    i.csLvStop();i._csan=null;
    return {visible,covered,changed,coveredTimer,resumed,offPage,allocations,expired,stopped:!i._csLvT};
  });
  console.log(JSON.stringify(result.meter));
  const m=result.meter;
  assert.ok(m.visible>0 && m.resumed>0 && m.expired && m.stopped);
  if(!baseline) {
    assert.equal(m.covered,0);
    assert.equal(m.coveredTimer,false);
    assert.equal(m.changed,false);
    assert.equal(m.offPage,0);
    assert.ok(m.allocations<=2);
  }
  result.errors=errors;
  console.log(JSON.stringify(result));
  if (process.env.HOME_CLOCK_OUT) writeFileSync(process.env.HOME_CLOCK_OUT,JSON.stringify(result,null,2)+'\n');
  assert.deepEqual(errors,[]);
} finally {await context.close();await browser.close();srv.close();}
