// Verify clock cadence, hidden state and lazy Home panels in an isolated account with real SQLite and IndexedDB.
// No provider, network, existing profile or production data is required.
// The second part runs the Clock app's alarms on a fake clock: saved alarms survive a reload, ring from the shell while
// the Clock app is closed, ring once per minute, respect repeat days, stop when deleted, and TA's alarms never enter
// the user's store. The ringing screen shows only the label, the time and who set it: a design demo character's written
// line is marked 範例, a user-created character gets none, and the header stays under it.
// CLOCK_SHOTS=<dir> also saves screenshots at 390x844 and 820x1180.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const CK='warmth.clock.alarms.v1';
// Monday 2026-06-01 in Taipei; at(day,h,m,s) is a Taipei wall-clock time `day` days later.
const at=(day,h,m,s=0)=>Date.UTC(2026,5,1+day,h-8,m,s);
async function alarmCase(browser,base,viewport,shots,full) {
  // Reduced motion: the shell starts window fades at performance.now(), which the fake clock moves ahead of the real
  // document timeline, so an animated close would never finish after a jump.
  const context=await browser.newContext({viewport,locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base ? route.continue() : route.abort());
  await context.clock.install({time:at(0,7,27)});
  const page=await context.newPage(),errors=[],out={};
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  const snap=async name=>{ if(shots) await page.screenshot({path:`${shots}/clock-${name}-${viewport.width}x${viewport.height}.png`}); };
  const boot=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible && window.YWPhoneAgent?.clock,null,{timeout:45000});
  };
  const store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),CK);
  const jump=async t=>{ const now=await page.evaluate(()=>Date.now()); assert.ok(t>now,'time only moves forward'); await page.clock.fastForward(t-now); };
  const card=()=>page.locator('.ywp-alarm');
  const quiet=async ms=>{ await page.clock.runFor(ms); await page.evaluate(()=>YWPhoneAgent.tick()); await page.waitForTimeout(400); return card().count(); };
  async function openClock() {
    await page.evaluate(()=>WarmthOS.nav('Clock.dc.html'));
    await page.waitForFunction(()=>WarmthOS.current==='Clock');
    let frame=null;
    for(let i=0;i<100 && !frame;i++){ frame=page.frames().find(f=>f.url().includes('Clock.dc.html')); if(!frame) await page.waitForTimeout(100); }
    assert.ok(frame,'Clock frame');
    await frame.waitForFunction(()=>!!window.WOS?.instance()?.state);
    await frame.locator('[data-wk-capsule="clock-tabs"] button',{hasText:'鬧鐘'}).click();
    await frame.waitForFunction(()=>WOS.instance().state.tab===1);
    await page.waitForTimeout(600);
    return frame;
  }
  async function closeClock() {
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.current!=='Clock');
  }
  async function addAlarm(frame,h,m,days,label) {
    const add=frame.locator('button.pbtn',{hasText:'新增鬧鐘'});   // the empty state's button, else the header's ＋
    if(await add.count()) await add.click(); else await frame.locator('button.gls[aria-label="新增鬧鐘"]').click();
    const dialog=frame.getByRole('dialog',{name:'新增鬧鐘'});
    await frame.waitForFunction(()=>!!WOS.instance().state.ed);
    await page.waitForTimeout(120);
    await frame.evaluate(([h,m])=>{ for(const [id,v] of [['whAH',h],['whAM',m]]){ const el=document.getElementById(id); el.scrollTop=v*40; el.dispatchEvent(new Event('scroll')); } },[h,m]);
    await frame.waitForFunction(([h,m])=>WOS.instance().state.ed.h===h && WOS.instance().state.ed.m===m,[h,m]);
    for(const d of ['日','一','二','三','四','五','六']){
      const b=dialog.getByRole('button',{name:'星期'+d,exact:true});
      const want=days.includes('日一二三四五六'.indexOf(d)), on=(await b.getAttribute('aria-pressed'))==='true';
      if(want!==on) await b.click();
    }
    await dialog.getByLabel('標籤').fill(label);
    await dialog.getByLabel('標籤').dispatchEvent('change');
    await dialog.getByRole('button',{name:'儲存',exact:true}).click();
    await frame.waitForFunction(()=>!WOS.instance().state.ed);
  }

  // 1) Nothing set: the list is empty, no sample alarms, and the empty state explains what happens.
  await boot();
  let frame=await openClock();
  out.empty=await frame.evaluate(()=>({alarms:WOS.instance().state.alarms.length,text:document.body.innerText.includes('還沒有鬧鐘'),button:!!document.querySelector('button.pbtn')}));
  assert.deepEqual(out.empty,{alarms:0,text:true,button:true});
  assert.equal(await store(),null,'opening the Clock writes nothing');
  await snap('empty');

  // 2) Add a daily 07:30 alarm and a Sunday-only 07:29 alarm through the editor.
  await addAlarm(frame,7,30,[0,1,2,3,4,5,6],'起床');
  await addAlarm(frame,7,29,[0],'週日');
  let st=await store();
  assert.deepEqual(st.list.map(a=>[a.h,a.m,a.rep.join(''),a.label,a.on]).sort(),[[7,29,'0','週日',true],[7,30,'0123456','起床',true]]);
  const daily=st.list.find(a=>a.m===30).id;

  // 3) TA sets an alarm (phone-agent's own store). Reload: your alarms are still there, TA's is listed as TA's.
  await page.evaluate(t=>{ const s=JSON.parse(localStorage.getItem('yw_phone_v1')||'{}'); s.alarms=[{id:'alTA',at:t,label:'喝水',by:'wc',name:'日光'}]; localStorage.setItem('yw_phone_v1',JSON.stringify(s)); },at(0,9,15));
  await boot();
  assert.equal((await store()).list.length,2,'alarms survive a reload');
  frame=await openClock();
  await frame.waitForFunction(()=>WOS.instance().state.alarms.some(a=>a.ta));
  out.list=await frame.evaluate(()=>WOS.instance().renderVals().alarms.map(a=>a.t+' '+a.desc));
  assert.deepEqual(out.list,['09:15 日光 幫你設的 · 今天 · 喝水','07:29 週日 · 週日','07:30 起床 · 每天']);
  await snap('list');
  // Turning TA's alarm off and on changes TA's alarm, never your store.
  const taSwitch=frame.getByRole('switch',{name:'09:15 鬧鐘開關'});
  await taSwitch.click();
  await frame.waitForFunction(()=>WOS.instance().state.alarms.find(a=>a.ta).on===false);
  assert.equal(await page.evaluate(()=>YWPhoneAgent.alarms()[0].off),true);
  await taSwitch.click();
  await frame.waitForFunction(()=>WOS.instance().state.alarms.find(a=>a.ta).on===true);
  st=await store();
  assert.equal(st.list.length,2);
  assert.ok(!JSON.stringify(st).includes('喝水') && !st.list.some(a=>a.ta),'TA alarms stay out of the user store');

  // 4) Clock closed: the shell rings 「你設的鬧鐘」 at 07:30 (not the Sunday-only 07:29), once in that minute.
  await closeClock();
  await jump(at(0,7,30,2));
  await card().waitFor();
  await page.waitForFunction(()=>document.querySelector('.ywp-alarm.on'));
  out.card=await card().innerText();
  assert.match(out.card,/你設的鬧鐘/);
  assert.match(out.card,/07:30/);
  assert.match(out.card,/起床/);
  await snap('shell-ring');
  st=await store();
  assert.equal(st.fired[daily],at(0,7,30));
  assert.equal(Object.keys(st.fired).length,1,'the Sunday-only alarm did not ring on Monday');
  await card().getByRole('button',{name:'關掉'}).click();
  await page.waitForFunction(()=>!document.querySelector('.ywp-alarm'));
  assert.equal(await quiet(20000),0,'rings once in that minute');
  await boot();   // a reload within the same minute does not ring it again
  assert.equal(await quiet(16000),0,'no second ring after a reload');

  // 5) Clock in front: the Clock app rings it itself and the shell stays quiet; snooze makes a one-off alarm.
  frame=await openClock();
  // Resume after suspension with the shell scheduled first. A fast-forward
  // alone makes this order depend on the browser's frame timer scheduling.
  await page.clock.pauseAt((await page.evaluate(()=>Date.now()))+3000);
  await page.clock.setSystemTime(at(1,7,30,1));
  const wake=await page.evaluate(()=>{
    const front=YWPhoneAgent.clock.front();
    YWPhoneAgent.tick();
    YWPhoneAgent.tick();
    return {front,now:Date.now()};
  });
  assert.deepEqual(wake,{front:true,now:at(1,7,30,1)});
  assert.equal((await store()).fired[daily],at(1,7,30));
  await page.clock.resume();
  await frame.waitForFunction(()=>WOS.instance().state.ring?.kind==='alarm',null,{timeout:8000});
  out.ring=await frame.evaluate(()=>{ const r=WOS.instance().renderVals().rg; return {title:r.title,name:r.name,snz:r.snzTxt}; });
  assert.equal(out.ring.title,'起床');
  assert.equal(await card().count(),0,'the shell does not ring while the Clock is in front');
  await page.waitForTimeout(700);
  await snap('clock-ring');
  await frame.getByRole('button',{name:'稍後提醒 · 9 分鐘'}).click();
  await frame.waitForFunction(()=>!WOS.instance().state.ring);
  st=await store();
  const tmp=st.list.find(a=>a.tmp);
  assert.ok(tmp && tmp.src===daily && tmp.h===7 && tmp.m===39 && tmp.rep.length===0,'snooze saved as a one-off alarm');
  assert.equal(st.fired[daily],at(1,7,30));
  await closeClock();
  await jump(at(1,7,39,1));
  await card().waitFor();
  assert.match(await card().innerText(),/稍後提醒/);
  await card().getByRole('button',{name:'關掉'}).click();
  await page.waitForFunction(()=>!document.querySelector('.ywp-alarm'));
  assert.ok(!(await store()).list.some(a=>a.tmp),'the snooze alarm is gone after it rang');

  // 6) TA's alarm missed while the app was away is reported, not rung late; deleting your alarm stops it for good.
  frame=await openClock();
  await frame.getByRole('button',{name:'編輯 07:30 的鬧鐘'}).click();
  await frame.getByRole('dialog',{name:'編輯鬧鐘'}).getByRole('button',{name:'刪除鬧鐘'}).click();
  await frame.waitForFunction(()=>!WOS.instance().state.alarms.some(a=>a.h===7 && a.m===30));
  assert.deepEqual((await store()).list.map(a=>a.label),['週日']);
  await closeClock();
  await jump(at(2,7,30,1));
  assert.equal(await quiet(16000),0,'a deleted alarm never rings');
  assert.equal((await page.evaluate(()=>YWPhoneAgent.alarms())).length,0,'TA alarm cleared after its time');

  if(full) {
    // 7) Repeat days: the Sunday-only alarm rings on Sunday 2026-06-07.
    await jump(at(6,7,29,1));
    await card().waitFor();
    assert.match(await card().innerText(),/週日/);
    await card().getByRole('button',{name:'關掉'}).click();
  }

  // 8) The ringing screen shows the label, the time and who set it. 沈硯 (one of the design's demo characters) keeps
  //    the design's written line, marked 範例; 日光 (a user-created character) gets no line made up for TA. The ringing
  //    screen covers the Clock header: no header button shows through or takes the tap.
  await page.evaluate(()=>{
    const {db}=YWVecMemApp,t=Date.now();
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('cyan','沈硯','custom','{}',?,?)",t,t);
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('csun','日光','custom','{}',?,?)",t,t);
  });
  frame=await openClock();
  await frame.evaluate(()=>location.reload());   // a Clock frame kept from earlier still holds the old character list
  await frame.waitForFunction(()=>{ const i=window.WOS?.instance(); if(!i?.WHO || !i.state) return false; const n=Object.values(i.WHO).map(w=>w.n); return n.includes('沈硯') && n.includes('日光'); });
  await frame.locator('[data-wk-capsule="clock-tabs"] button',{hasText:'鬧鐘'}).click();
  await frame.waitForFunction(()=>WOS.instance().state.tab===1);
  await page.waitForTimeout(600);
  out.who={};
  for(const name of ['沈硯','日光']) {
    await frame.locator('button.gls[aria-label="新增鬧鐘"]').click();
    const dialog=frame.getByRole('dialog',{name:'新增鬧鐘'});
    await frame.waitForFunction(()=>!!WOS.instance().state.ed);
    await dialog.getByRole('button',{name}).click();
    await frame.waitForFunction(n=>WOS.instance().WHO[WOS.instance().state.ed.who]?.n===n,name);
    await dialog.getByLabel('標籤').fill('出門');
    await dialog.getByLabel('標籤').dispatchEvent('change');
    const ed=await frame.evaluate(()=>{ const e=WOS.instance().renderVals().ed; return {line:e.hasLine,note:e.note}; });
    await dialog.getByRole('button',{name:'試響一次'}).click();
    const ring=frame.getByRole('alertdialog',{name:'出門 · 試響'});
    await ring.waitFor();
    await page.waitForTimeout(700);
    const r=await frame.evaluate(()=>{
      const box=document.querySelector('[role=alertdialog]'), v=WOS.instance().renderVals().rg;
      const cover=[...document.querySelectorAll('a[aria-label="回主畫面"],button[aria-label="新增鬧鐘"]')].map(el=>{ const b=el.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2); return !!hit && box.contains(hit); });
      return {name:v.name,line:v.hasLine,smp:box.querySelectorAll('.smp').length,text:box.innerText,cover};
    });
    out.who[name]={editorLine:ed.line,editorNote:!!ed.note,name:r.name,line:r.line,smp:r.smp};
    assert.ok(r.cover.length===2 && r.cover.every(Boolean),'the ringing screen covers the header buttons');
    assert.match(r.text,/出門 · 試響/);
    await snap('ring-'+(name==='沈硯'?'demo':'own'));
    await ring.getByRole('button',{name:'或點這裡停止'}).click();
    await frame.waitForFunction(()=>!WOS.instance().state.ring);
    await dialog.getByRole('button',{name:'取消'}).click();
    await frame.waitForFunction(()=>!WOS.instance().state.ed);
  }
  assert.deepEqual(out.who,{
    '沈硯':{editorLine:true,editorNote:false,name:'你設的鬧鐘 · 沈硯',line:true,smp:1},
    '日光':{editorLine:false,editorNote:true,name:'你設的鬧鐘 · 日光',line:false,smp:0}
  });
  await closeClock();
  out.errors=errors;
  await context.close();
  return out;
}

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
      nodes:document.querySelectorAll('#dc-root *').length,items:document.querySelectorAll('.dk-w').length};
  });
  console.log(JSON.stringify(result));
  if (!baseline) {
    assert.ok(result.updates.length<=1);
    assert.equal(result.items,0);
    assert.ok(!result.scripts.includes('duo-cfg.js'));
    await frame.evaluate(()=>WOS.instance().openDesk('w'));
    const library=frame.getByRole('dialog',{name:'新增到主畫面'});
    await library.waitFor();
    assert.ok(await library.locator('.dk-w').count()>10);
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
    // Keep the board applied through uncover, which rechecks storage.
    const before=localStorage.getItem('warmth.cs');
    localStorage.setItem('warmth.cs',JSON.stringify({v:1,home:['desk'],boards:[{id:'desk',items:[]}]}));
    await i.csCheckBoards();
    await patch({page:i.state.L.pages.length});
    const board=i.csHomeBoard();
    if (board?.id!=='desk') throw Error('board did not mount');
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
    if(before==null)localStorage.removeItem('warmth.cs');else localStorage.setItem('warmth.cs',before);
    await i.csCheckBoards();
    await patch({page:0});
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
  if (process.env.CLOCK_SHOTS) mkdirSync(process.env.CLOCK_SHOTS,{recursive:true});
  result.alarms=await alarmCase(browser,base,{width:390,height:844},process.env.CLOCK_SHOTS,true);
  console.log(JSON.stringify(result.alarms));
  assert.deepEqual(result.alarms.errors,[]);
  if (process.env.CLOCK_SHOTS) {
    await alarmCase(browser,base,{width:820,height:1180},process.env.CLOCK_SHOTS,false);
  }
  result.errors=errors;
  console.log(JSON.stringify(result));
  if (process.env.HOME_CLOCK_OUT) writeFileSync(process.env.HOME_CLOCK_OUT,JSON.stringify(result,null,2)+'\n');
  assert.deepEqual(errors,[]);
} finally {await context.close();await browser.close();srv.close();}
