// Real shell and local SQLite in the disposable profile created by perf.mjs.
import assert from 'node:assert/strict';

function trackLocalReads({debug,phases}) {
  if (window!==window.top) return;
  const stats=window.startupCounts=Object.create(null);
  let bound=window.fetch;
  if(debug)window.startupSources=[];
  const now=()=>+performance.now().toFixed(1);
  // Optional timing probes use only counts and durations. Do not retain SQL,
  // arguments, serialized data, DOM nodes or a per-request stack trace.
  let attach;
  if (phases) {
    const times=window.startupPhases={exports:[],long:[],init:0,early:0};
    if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      new PerformanceObserver(list=>{
        for (const t of list.getEntries()) if(times.long.length<120) times.long.push([Math.round(t.startTime),Math.round(t.duration)]);
      }).observe({type:'longtask',buffered:true});
    }
    const ready=()=>!!window.WarmthOS?.homeReady;
    times.probe=now();
    function mark() {
      const t=now(), root=document.getElementById('root');
      if(!times.mount && root?.childElementCount)times.mount=t;
      if(!times.entry && root?.childElementCount && !root.querySelector('.cy-boot, .ui-boot, .yid-gate') && window.EventSource)times.entry=t;
      if(!times.island && document.getElementById('wos-island'))times.island=t;
      if(!times.shell && window.WarmthOS?.visible)times.shell=t;
      if(!times.home && ready())times.home=t;
      if(!times.window && document.querySelector('.wos-win iframe[src*="Home.dc"]'))times.window=t;
      if(!times.uncover && !document.documentElement.classList.contains('wos-boot') && times.window)times.uncover=t;
      if((!times.home||!times.uncover||!times.island) && t<60000)requestAnimationFrame(mark);
    }
    requestAnimationFrame(mark);
    attach=()=>{
      const db=window.YWVecMemApp?.db, sql=db?.raw?.db;
      if(!sql) return;
      attach=null;
      times.local=now();
      const dump=sql.export,run=db.run;
      sql.export=function(...args){
        const t=now(),early=!ready(),data=dump.apply(this,args);
        if(times.exports.length<100) times.exports.push({t,early,ms:+(now()-t).toFixed(1),bytes:data.byteLength});
        return data;
      };
      db.run=function(stmt,...args){
        if (/^\s*(?:INSERT|UPDATE).*?\b(?:jobs|inner_state)\b/i.test(stmt)) {
          if (!times.init) times.firstBackgroundWrite=now();
          times.init++;
          if(!ready()) times.early++;
        }
        return run.call(this,stmt,...args);
      };
    };
  }
  // The shell installs its own fetch handler during boot. Count only the
  // top-level invocation, with no cloning, serialization or artificial waits.
  Object.defineProperty(window,'fetch',{
    configurable:true,get(){return bound;},
    set(handler){
      bound=function thisFetch(input,opts) {
        const url=typeof input==='string'?input:input?.url;
        if (window.__yuwenLocal && bound===thisFetch && url && /^\/api\/(bootstrap|home\/|characters(?:\?|$)|conversations$)/.test(url)) {
          attach?.();
          const q=new URL(url,location.href), view=q.searchParams.get('view');
          const key=q.pathname+(view?'?view='+view:'');
          stats[key]=(stats[key]||0)+1;
          if (debug) startupSources.push([Math.round(performance.now()),key,new Error().stack.split('\n').slice(2,7)
            .map(line=>line.replace(/https?:\/\/[^/]+\//g,'').trim().slice(0,100))]);
        }
        return handler.call(this,input,opts);
      };
    }
  });
}
async function seed(p,n){
  await p.evaluate(async n=>{
    const {db,now}=YWVecMemApp, at=now().getTime();
    db.tx(()=>{
      db.setSetting('user',{...db.getSetting('user',{}),onboarded:true,name:'澄子',nickname:'小澄',
        gender:'她',birthday:'',occupation:'插畫',personality:'好奇',about:'測試簡介',avatar:'/uploads/owner.png',privateNote:'僅供私密驗證'});
      for (let i=0;i<n;i++) {
        const id='startup_'+i;
        const data={persona:'不外傳測試文字'+i+'字'.repeat(640),growth:{enabled:false},
          nativeLang:i===1?{code:'ja',subs:true,secret:'秘密'}:i===2?{code:'ko',subs:false}:'zh'};
        if (i===1) data.communitySource={id:'library-ref',v:2,extra:'不外傳測試文字'};
        db.run("INSERT INTO characters(id,name,avatar,kind,pinned,data,created_at,updated_at) VALUES(?,?,?,'custom',?,?,?,?)",
          id,'測試夥伴'+i,'/uploads/startup_'+i+'.jpg',Number(i===2),JSON.stringify(data),at-i,at-i);
        if(i%2===0)db.run("INSERT INTO conversations(id,type,members,pinned,last_message_at,created_at) VALUES(?,'direct',?,?,?,?)",
          'conv_'+i,JSON.stringify([id]),Number(i===4),at+i+1,at-i);
      }
      db.run("INSERT INTO conversations(id,type,members,last_message_at,created_at) VALUES('group1','group','[\"startup_1\",\"startup_2\"]',?,?)",at,at);
    });
    await window.__yuwenLocal.flush();
  },n);
}
async function reload(p,n){
  await p.goto(new URL('/index.html?from=intro',p.url()).href,{waitUntil:'domcontentloaded',timeout:90000});
  await p.waitForFunction(()=>{
    const home=document.querySelector('.wos-win.ready iframe[src*="Home.dc"]');
    return window.WarmthOS?.visible && !document.documentElement.classList.contains('wos-boot') &&
      home?.contentWindow?.WOS?.instance?.()?.A?.mail && !!document.getElementById('wos-island');
  },null,{timeout:90000}).catch(async err=>{
    console.log(await p.evaluate(()=>({url:location.pathname,active:window.WarmthOS?.visible,classes:document.documentElement.className,
      frames:Array.from(document.querySelectorAll('iframe')).map(f=>[f.getAttribute('src')?.slice(0,53),f.parentElement.parentElement.className,!!f.contentWindow?.WOS?.instance?.()?.A?.mail]),
      counts:window.startupCounts,island:!!document.getElementById('wos-island')})));
    throw err;
  });
  const visible=await p.evaluate(()=>Math.round(performance.now()));
  await p.waitForTimeout(1500); // gather delayed reads separately from first ready frame
  return p.evaluate(({visible,n})=>{
    const rows=YWVecMemApp.db.get("SELECT COUNT(*) n FROM characters WHERE id LIKE 'startup_%'").n;
    if(rows!==n) throw Error('seed missing after reload '+rows);
    const phases=window.startupPhases;
    if(phases){
      phases.dom=Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd);
      phases.captured=Math.round(performance.now());
      const res=performance.getEntriesByType('resource');
      const named=(perf,name)=>perf.getEntriesByType('resource').find(r=>r.name.split(/[?#]/)[0].endsWith('/'+name));
      const capture=r=>r && ({
        start:Math.round(r.startTime),response:Math.round(r.responseStart),end:Math.round(r.responseEnd),
        wire:r.transferSize,body:r.decodedBodySize
      });
      const stats=window.WarmthFluid?.snapshot?.()||{};
      phases.network={script:capture(named(performance,'index.app.js')),wasm:capture(named(performance,'yw-sqlite.wasm')),
        shell:capture(named(performance,'warmth-os.js')),resources:res.length,
        scripts:res.filter(r=>r.initiatorType==='script').length,
        wire:res.reduce((sum,r)=>sum+r.transferSize,0)};
      phases.catalog=stats.catalog;
      phases.paint=Object.fromEntries(performance.getEntriesByType('paint').map(p=>[p.name,Math.round(p.startTime)]));
      const h=document.querySelector('.wos-win.ready iframe[src*="Home.dc"]')?.contentWindow?.performance;
      if(h){
        const nav=h.getEntriesByType('navigation')[0];
        phases.frame={start:Math.round(h.timeOrigin-performance.timeOrigin),response:Math.round(nav.responseEnd),
          dom:Math.round(nav.domContentLoadedEventEnd),load:Math.round(nav.loadEventEnd),scripts:h.getEntriesByType('resource').filter(r=>r.initiatorType==='script').length};
      }
    }
    return {visible,calls:{...startupCounts},...(phases?{phases}:{})};
  },{visible,n});
}

export async function verifyStartup({p,errs}){
  const legacy=process.env.START_BASELINE==='1',n=Number(process.env.START_ROLES||500);
  const runs=Number(process.env.START_RUNS||3),samples=Number(process.env.START_SAMPLES||20);
  assert.ok(n>=14 && runs>0 && samples>0);
  const result={n,runs,samples,legacy,boots:[],checks:[]};
  await p.waitForFunction(()=>!!window.YWVecMemApp?.db && window.WarmthOS?.visible);
  console.log('shell ready');
  await seed(p,n);
  console.log('saved',n);
  const debug=!!process.env.START_DIAGNOSTICS;
  await p.addInitScript(trackLocalReads,{debug,phases:process.env.START_PHASES==='1'});
  const cdp=debug && await p.context().newCDPSession(p);
  if (cdp) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval',{interval:2500});
    await cdp.send('Profiler.start');
  }
  for(let i=0;i<runs;i++){
    const row=await reload(p,n);
    console.log(JSON.stringify(row));
    result.boots.push(row);
    if (cdp) {
      const {profile}=await cdp.send('Profiler.stop');
      const {writeFileSync}=await import('node:fs');
      writeFileSync(process.env.START_DIAGNOSTICS,JSON.stringify({sources:await p.evaluate(()=>startupSources),profile}));
      await cdp.send('Profiler.disable');
      return result;
    }
  }
  result.queries=await p.evaluate(async({legacy,samples})=>{
    const paths=legacy ? {start:'/api/bootstrap',pending:'/api/bootstrap',avatar:'/api/bootstrap',
      target:'/api/characters',picker:['/api/characters','/api/conversations'],
      library:['/api/characters','/api/conversations'],cloud:['/api/characters','/api/conversations','/api/bootstrap']} :
      {start:'/api/home/summary?view=start',pending:'/api/home/summary?view=pending',avatar:'/api/home/summary?view=avatar',
       target:'/api/characters?view=island&who=startup_1',picker:'/api/home/summary?view=music',
       library:'/api/characters?view=library',cloud:'/api/home/summary?view=cloud'};
    const result={};
    async function read(path){
      const res=await fetch(path);
      if(!res.ok)throw Error(path+' failed '+res.status);
      return res.json();
    }
    for(const [key,path] of Object.entries(paths)){
      const run=()=>Array.isArray(path)?Promise.all(path.map(read)):read(path);
      const data=await run(),sample=JSON.stringify(data);
      const ms=[];
      for(let i=0;i<samples;i++){
        await new Promise(r=>requestAnimationFrame(()=>r()));
        const t=performance.now();
        await run();
        ms.push(+(performance.now()-t).toFixed(1));
      }
      const ordered=ms.toSorted((a,b)=>a-b);
      result[key]={bytes:new TextEncoder().encode(sample).length,
        private:sample.includes('不外傳測試文字')||sample.includes('僅供私密驗證'),
        p50:ordered[Math.ceil(samples*.5)-1],p95:ordered[Math.ceil(samples*.95)-1],p99:ordered[Math.ceil(samples*.99)-1],ms};
    }
    return result;
  },{legacy,samples});
  console.log('bench',Object.fromEntries(Object.entries(result.queries).map(([k,{bytes,p95}])=>[k,[bytes,p95]])));
  if(!legacy) await verifyFields(p,result);
  assert.deepEqual(errs,[]);
  return result;
}

async function verifyFields(p,result){
  const passed=name=>{result.checks.push(name);console.log('✓',name);};
  const get=async path=>p.evaluate(async path=>{
    const response=await fetch(path);
    if(!response.ok) throw Error('read '+path+' '+response.status);
    return response.json();
  },path);
  const summary=view=>get('/api/home/summary?view='+view);
  for(const q of Object.values(result.queries))assert.equal(q.private,false);
  assert.ok(result.boots.every(b=>b.calls['/api/bootstrap?view=desktop']===1 && b.calls['/api/home/summary?view=start']===1));
  assert.ok(result.boots.every(b=>!b.calls['/api/bootstrap'] && !b.calls['/api/characters'] && !b.calls['/api/conversations']));
  assert.ok(result.boots.every(b=>!b.calls['/api/characters?view=island']));
  assert.ok(result.boots.every(b=>!b.calls['/api/home/catalogs']));
  passed('one desktop bootstrap, no full list or classic catalog reads on behalf of hidden clients or the idle island');
  // The old build also supports the summary endpoints. Permit pre-ready
  // work only for an explicit before/after measurement of that build.
  if (process.env.START_PHASES==='1' && process.env.START_ALLOW_EARLY!=='1') {
    assert.ok(result.boots.every(({phases:p})=>p?.local>0 && p.home>0 && p.early===0),
      'boot-time character catch-up must wait until the home window is ready');
    passed('no observed character catch-up writes before home readiness');
  }
  const desktop=await get('/api/bootstrap?view=desktop');
  assert.equal(desktop.listsDeferred,true);
  for(const key of ['characters','conversations'])assert.ok(!Object.hasOwn(desktop,key));
  const full=await get('/api/bootstrap');
  assert.ok(Array.isArray(full.conversations) && !Object.hasOwn(full,'listsDeferred'));
  assert.ok(full.characters.length>=result.n);
  assert.equal(full.user.privateNote,'僅供私密驗證');
  assert.deepEqual(await summary('start'),{user:{onboarded:true}});
  for(const [view,fields] of Object.entries({identity:'name nickname gender birthday personality occupation about',
    profile:'name nickname avatar about',names:'name nickname',avatar:'name nickname avatar'})){
    const projected=await summary(view);
    assert.deepEqual(projected,{user:Object.fromEntries(fields.split(' ').map(k=>[k,full.user[k]]))});
  }
  assert.equal(await p.evaluate(async()=>(await fetch('/api/home/summary?view=all')).status),400);
  passed('start, name, avatar, profile and identity disclose only requested fields');
  const expected={id:'ring_boot',characterId:'startup_4',reason:'打個招呼'};
  const ring=await p.evaluate(async expected=>{
    const {db}=YWVecMemApp;
    db.run("INSERT INTO collection(kind,id,data,created_at) VALUES('call',?,?,?)",
      expected.id,JSON.stringify({...expected,status:'ringing',text:'私人通話內容'}),Date.now());
    try {return await fetch('/api/home/summary?view=pending').then(r=>r.json());}
    finally {db.run("DELETE FROM collection WHERE kind='call' AND id=?",expected.id);}
  },expected);
  assert.deepEqual(ring,{pendingCall:expected});
  assert.deepEqual(await summary('pending'),{pendingCall:null});
  passed('ringing call identification without transcripts or a retained result');
  assert.deepEqual(await summary('cloud'),{
    chars:full.characters.filter(ch=>ch.kind!=='npc').length,convs:full.conversations.length,
    last:Math.max(0,...full.conversations.map(c=>c.lastMessageAt)),fresh:false
  });
  passed('cloud save summary counts exactly the visible conversations with no private fields');
  const people=new Map(full.characters.map(ch=>[ch.id,ch]));
  const direct=full.conversations.filter(c=>c.type==='direct' && people.has(c.members?.[0]))
    .map(c=>({conv:c.id,name:people.get(c.members[0]).name}));
  assert.equal(direct[0].conv,'conv_4');
  assert.equal(direct.length,Math.ceil(result.n/2));
  assert.deepEqual(await summary('music'),direct);
  assert.deepEqual(await get('/api/characters?view=frames'),full.characters.slice(0,12).map(({id,name,avatar})=>({id,name,avatar})));
  assert.deepEqual(await get('/api/characters?view=labels'),full.characters.map(({id,name})=>({id,name})));
  passed('music picker respects pinned chats and groups, frame picker and pet match legacy order');
  const library=await get('/api/characters?view=library');
  assert.equal(library.length,full.characters.length);
  const conversations=new Map(full.conversations.filter(c=>c.type==='direct').map(c=>[c.members[0],c.id]));
  assert.deepEqual(library,full.characters.map(({id})=>({id,conv:conversations.get(id)||'',
    source:id==='startup_1'?'library-ref':'',version:id==='startup_1'?2:1})));
  passed('library references contain no message, persona, source extras or group members');
  assert.equal(await get('/api/characters?view=island&who=missing'),null);
  for (const [id,subtitles] of [['startup_1',true],['startup_2',false],['startup_0',false]]){
    const {name,avatar}=people.get(id);
    assert.deepEqual(await get('/api/characters?view=island&who='+id),{id,name,avatar,subtitles});
  }
  passed('single sender with language preference, subtitles disabled and missing actor');
  await p.waitForFunction(n=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM inner_state WHERE character_id LIKE 'startup_%'").n===n,
    result.n,{polling:250,timeout:90000});
  const actors=await p.evaluate(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM characters WHERE id LIKE 'startup_%'").n);
  assert.equal(actors,result.n);
  passed('all eligible actors reach durable inner state');
  // Inner-state and proactive work have independent queues. Await both
  // before checking exact job cardinality, especially on slower devices.
  await p.waitForFunction(n=>YWVecMemApp.db.get("SELECT COUNT(DISTINCT character_id) n FROM jobs WHERE type='proactive' AND status IN ('pending','running')").n>=n,
    result.n,{polling:250,timeout:90000});
  const scheduled=await p.evaluate(()=>YWVecMemApp.db.all(`SELECT character_id AS id,COUNT(*) AS n
    FROM jobs WHERE type='proactive' AND status IN ('pending','running') GROUP BY character_id`));
  assert.equal(scheduled.length,result.n);
  assert.ok(scheduled.every(x=>x.n===1));
  assert.deepEqual(await summary('music'),direct);
  const privateWidget=await get('/api/widget/startup_1');
  assert.equal(privateWidget.conversationId,null);
  assert.equal(privateWidget.lastMessage,null);
  assert.equal(privateWidget.activity,null);
  assert.equal((await get('/api/widget/startup_1?view=activity')).activity,null);
  assert.deepEqual(await summary('music'),direct);
  assert.equal(await p.evaluate(()=>YWVecMemApp.db.get(
    "SELECT COUNT(*) n FROM daily WHERE kind='schedule' AND ref='startup_1'").n),0);
  passed('passive widget leaves a missing conversation and schedule untouched');
  const endpoint='/api/characters/startup_1/home?view=conversation';
  const [first,second]=await Promise.all([get(endpoint),get(endpoint)]);
  assert.ok(first.conversationId);
  assert.equal(first.conversationId,second.conversationId);
  assert.equal((await get('/api/widget/startup_1')).conversationId,first.conversationId);
  const opened=await summary('music');
  assert.equal(opened.length,direct.length+1);
  assert.equal(opened.filter(x=>x.conv===first.conversationId).length,1);
  passed('one job per eligible actor, no phantom chat, explicit opens share a single conversation');
  // Two messages for the same actor share the in-flight request. Renaming
  // during the read must supersede it, without exposing an old title.
  await p.evaluate(()=>{
    const send=msg=>YWVecMemApp.bus.publish(msg);
    const signal=(id,sub)=>({type:sub?'message_update':'message',message:{id,conversationId:'conv_2',
      sender:'startup_1',kind:'text',content:'こんにちは',meta:sub?{sub}:{}}});
    const previous=window.fetch;
    window.probeSender={previous,signal,send,calls:0};
    window.fetch=async(url,opts)=>{
      if (typeof url==='string' && url.startsWith('/api/characters?view=island&who=startup_1')) {
        probeSender.calls++;
        if (probeSender.calls===1) {
          probeSender.first=opts.signal;
          const r=await previous(url,opts);
          await new Promise(resolve=>probeSender.release=resolve);
          return r;
        }
      }
      return previous(url,opts);
    };
    send(signal('msg_test_1'));
    send(signal('msg_test_2'));
  });
  await p.waitForFunction(()=>!!window.probeSender?.release);
  assert.equal(await p.evaluate(()=>probeSender.calls),1);
  await p.evaluate(()=>{
    YWVecMemApp.db.run("UPDATE characters SET name='新稱呼' WHERE id='startup_1'");
    probeSender.send({type:'refresh',scope:'characters:startup_1'});
  });
  await p.waitForFunction(()=>probeSender.first.aborted && probeSender.calls===2);
  await p.evaluate(()=>{
    probeSender.release();
    probeSender.send(probeSender.signal('msg_test_1','午安'));
    probeSender.send(probeSender.signal('msg_test_2','午安'));
  });
  await p.waitForFunction(()=>document.querySelector('#wos-island .isl')?.getAttribute('aria-label')?.includes('新稱呼：午安'));
  assert.equal(await p.evaluate(()=>probeSender.calls),2);
  passed('notification read deduplicated, late response discarded, new name and translated message displayed');
  await p.evaluate(()=>{
    const previous=probeSender.previous;
    window.fetch=async(url,opts)=>{
      const response=await previous(url,opts);
      if (typeof url==='string' && url.startsWith('/api/characters?view=island&who=startup_5')) {
        probeSender.late=opts.signal;
        await new Promise(resolve=>probeSender.end=resolve);
      }
      return response;
    };
    probeSender.send({type:'message',message:{id:'late',sender:'startup_5',conversationId:'conv_4',kind:'image',meta:{caption:'私人相片'}}});
  });
  await p.waitForFunction(()=>!!probeSender.end);
  await p.evaluate(()=>{
    document.dispatchEvent(new CustomEvent('yw:owner-leaving'));
    probeSender.end();
    window.fetch=probeSender.previous;
  });
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  assert.ok(await p.evaluate(()=>probeSender.late.aborted && document.querySelector('#wos-island')?.hidden &&
    !document.querySelector('#wos-island').textContent && !document.querySelector('.isl-live').textContent));
  passed('owner change cancels pending notification and clears the previous title and live region');
}
