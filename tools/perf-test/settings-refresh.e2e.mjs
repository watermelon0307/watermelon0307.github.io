// A disposable local profile. Exercise the real settings frame and local API.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,srv,base}=await localBrowser();
const errors=[],requests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.url().includes('brief.test'))requests.push(r.method());});
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_brief',login:'local-strict',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
    sessionStorage.setItem('warmth.notice.shown','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMem?._app(),null,{timeout:45000});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible);
  const initial=await page.evaluate(async()=>{
    const snap=async()=>await (await fetch('/api/providers?view=label')).json();
    const empty=await snap();
    const original=window.fetch.bind(window);

    const q=window.testBrief={reads:[],hits:0,status:503,
      async change(name) {
        const res=await original('/api/providers',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({kind:'openai',name,baseUrl:'https://brief.test/v1',
            apiKey:'synthetic-local-fixture',model:name+'-model',makeDefault:true})});
        if(!res.ok) throw Error('Cannot store provider');
      }
    };
    await q.change('First');
    const configured=await snap();
    window.fetch=async(input,init)=>{
      const url=new URL(input.url||input,location.href);
      const path=url.pathname+url.search;
      const brief=path==='/api/providers?view=label';
      if(path.startsWith('/api/proactive')) q.contactView=path;
      if (brief || path==='/api/providers' || path==='/api/settings/voice') q.reads.push(path);
      if (brief && q.legacy) return original('/api/providers',init);
      if (brief && q.status) return new Response('{}',{status:q.status});
      const res=await original(input,init);
      if(brief){
        if (q.hold) {
          q.hold=false;
          await new Promise(resolve=>{q.release=resolve;});
        }
        q.hits++;
      }
      return res;
    };
    return {empty,configured};
  });
  assert.deepEqual(initial.empty,{provider:null});
  assert.deepEqual(initial.configured,{provider:{name:'First',model:'First-model'}});
  const open=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
    await page.waitForFunction(()=>{
      const el=document.querySelector('.wos-win.top.ready iframe[src*="Settings.dc.html"]');
      return !!(el?.contentWindow?.WOS?.instance()?.renderVals && el.contentDocument.querySelector('.sh-search input'));
    });
    return page.frames().find(f=>f.url().includes('Settings.dc.html'));
  };
  const f=await open();
  const waitForLabel=(name)=>f.waitForFunction((name)=>{
    const v=WOS.instance().renderVals();
    return v.prov?.row===name+' · '+name+'-model';
  },name,{timeout:18000});
  await f.waitForFunction(()=>WOS.instance().renderVals().prov.row===WarmthI18n.t('set.ai.unavailable'));
  await page.evaluate(()=>{testBrief.status=0;});
  await f.evaluate(()=>dispatchEvent(new StorageEvent('storage',{key:'warmth.ai.rev'})));
  await waitForLabel('First');
  await page.waitForFunction(()=>testBrief.contactView);
  assert.equal(await page.evaluate(()=>testBrief.contactView),'/api/proactive?view=count');
  await f.waitForFunction(()=>document.querySelector('.me-av')?.firstChild);
  await f.evaluate(()=>{
    const app=WOS.instance(),update=app.setState;
    window.savedNode=document.querySelector('.me-av').firstChild;
    window.emptyUpdates=0;
    app.setState=function(part,...args){
      if(part && typeof part==='object' && Object.keys(part).length===0) ++emptyUpdates;
      return update.call(this,part,...args);
    };
    window.revise=()=>dispatchEvent(new StorageEvent('storage',{key:'warmth.ai.rev'}));
  });
  const reset=()=>page.evaluate(()=>{testBrief.reads=[];testBrief.hits=0;});
  const reads=()=>page.evaluate(()=>testBrief.reads);
  const settle=()=>f.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>document.querySelector('.wos-win.warm iframe[src*="Settings.dc.html"]'));
  await reset();
  await f.evaluate(()=>revise());
  assert.deepEqual(await reads(),[]);
  assert.equal(await open()===f,true);
  await page.waitForFunction(()=>testBrief.hits>=1);
  await settle();
  assert.deepEqual(await reads(),['/api/providers?view=label']);
  assert.equal(await f.evaluate(()=>emptyUpdates),0);
  assert.equal(await f.evaluate(()=>savedNode===document.querySelector('.me-av').firstChild),true);
  // Two updates while the original result is in flight. The newer value wins.
  await reset();
  await page.evaluate(async()=>{await testBrief.change('Stale');testBrief.hold=true;});
  await f.evaluate(()=>{revise();revise();revise();});
  await page.waitForFunction(()=>!!testBrief.release);
  assert.deepEqual(await reads(),['/api/providers?view=label']);
  await page.evaluate(()=>testBrief.change('New'));
  await f.evaluate(()=>revise());
  await waitForLabel('New');
  await page.evaluate(()=>testBrief.release());
  await page.waitForFunction(()=>testBrief.hits===2);
  await settle();
  await waitForLabel('New');
  // A transient error must not trigger a second read or lose the previous label.
  await reset();
  await page.evaluate(()=>{testBrief.status=503;});
  await f.evaluate(()=>revise());
  await settle();
  assert.deepEqual(await reads(),['/api/providers?view=label']);
  await waitForLabel('New');
  // An old shell ignores the label query and returns a full list.
  await reset();
  await page.evaluate(async()=>{testBrief.status=0;testBrief.legacy=true;await testBrief.change('Legacy');});
  await f.evaluate(()=>revise());
  await waitForLabel('Legacy');
  assert.deepEqual(await reads(),['/api/providers?view=label']);
  // Compare the summary with the full settings page across consent states.
  const summary=await page.evaluate(async()=>{
    const {db}=YWVecMem._app(), when=Date.now()-3600000;
    const flags=[
      {},{proactiveOff:true},{blocked:{at:when}},{blockedMe:{at:when}},
      {blockedMe:{at:when,until:when+50}},{rel:{unfriend:true}},
      {rel:{restrict:{dm:false}}},{rel:{restrict:{proactive:false}}},
      {rel:{pause:{at:when,autoResume:false}}},{sandbox:true},{activeness:0},
      {rel:{mute:true}},{rel:{hidden:true}}
    ];
    for(let i=0;i<260;++i){
      const id='test-contact-'+i;
      db.run("INSERT INTO characters(id,kind,name,avatar,data,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
        id,i===259?'npc':'custom','測試 '+i,'x'.repeat(1200),JSON.stringify(flags[i%flags.length]),when,when);
      if (i<90) {
        const room='test-direct-'+i;
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          room,JSON.stringify([id]),when+1,when+1,when);
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'user','text','test',?,?)",
          'test-entry-'+i,room,JSON.stringify(i%3===0?{recalled:true}:{}),when+1);
      }
    }
    const out=[];
    for(const mode of ['all','chatted','none']){
      db.setSetting('yw:initMode',mode);
      db.setSetting('user',{...db.getSetting('user',{}),aiChats:mode==='chatted'});
      const start=performance.now();
      const raw=await (await fetch('/api/proactive')).text();
      const mid=performance.now();
      const text=await (await fetch('/api/proactive?view=count')).text();
      const end=performance.now();
      const response=await fetch('/api/proactive?view=presence');
      const lean=await response.text();
      const done=performance.now(), full=JSON.parse(raw);
      if(!response.ok || !/no-store/.test(response.headers.get('Cache-Control')))throw Error('presence cache');
      out.push({mode,expected:full.chars.filter(c=>c.ok).length,summary:JSON.parse(text),presence:JSON.parse(lean),
        bytes:[raw,text,lean].map(s=>new Blob([s]).size),
        ms:[mid-start,end-mid,done-end].map(n=>Math.round(n*10)/10)});
    }
    return out;
  });
  for(const {mode,expected,summary:data,presence,bytes} of summary){
    assert.deepEqual(data,{count:expected,mode,aiChats:mode==='chatted'});
    assert.deepEqual(presence,{mode,previous:mode==='none'?null:mode,paused:false});
    assert.ok(bytes[2]<=60 && bytes[0]>bytes[2]);
  }
  // No malformed, stale or mixed-purpose writes may turn contacts on.
  const invalid=await page.evaluate(async()=>{
    const put=async body=>(await fetch('/api/proactive?view=presence',{method:'PUT',
      headers:{'content-type':'application/json'},body:JSON.stringify(body)})).status;
    const first={mode:'chatted',before:'none',previous:null};
    return [await put({mode:'all'}),await put({...first,aiChats:true}),
      await put({...first,before:'all'}),await put({...first,previous:'all'}),
      await (await fetch('/api/proactive?view=presence')).json()];
  });
  assert.deepEqual(invalid,[400,400,409,409,{mode:'none',previous:null,paused:false}]);
  const switched=await f.evaluate(async()=>{
    const prefs=window.YWPreferences;
    const [presence,count]=await Promise.all([prefs.proactive(null,'presence'),prefs.proactive(null,'count')]);
    if(presence.stale || count.stale || presence.data.mode!==count.data.mode)throw Error('unrelated refresh discarded presence');
    if(!prefs.save({onlinePrev:'chatted'}))throw Error('legacy preference not stored');
    const sequence=[];
    for(const [on,current] of [[true,'none'],[false,'chatted'],[true,'none']]){
      const r=await prefs.online(on,current);
      if(!r.data || r.stale)throw Error('permission not acknowledged');
      sequence.push(r.data);
    }
    return sequence;
  });
  assert.deepEqual(switched,['chatted','none','chatted'].map(mode=>({mode,paused:false,previous:'chatted'})));
  assert.ok(summary[0].expected>summary[1].expected && summary[1].expected>0);
  assert.equal(summary[2].expected,0);
  console.log('✓ Proactive contact totals and privacy',summary);
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  console.log('✓ Settings summary, foreground refresh, retained DOM, late response and legacy shell');
} finally {
  await browser.close();
  srv.close();
}
