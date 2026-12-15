// Role state in the real local app. Measure only the responses used by the
// state engine. Data generation and assertions are outside the timed interval.
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.visible,null,{timeout:45000});
  const baseline=process.env.STATE_BASELINE==='1';
  await page.evaluate(()=>{
    const {db,llm}=YWVecMemApp;
    llm.forceMock=true;
    const cid='state_target',now=Date.now(),personality={rational:61,humor:22,empathy:72,clingy:18,candor:86};
    const data=JSON.stringify({personality,persona:'本機的私有測試欄位。'.repeat(140)});
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",cid,'日光',data,now,now);
      db.run(`WITH RECURSIVE c(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM c WHERE n<499)
        INSERT INTO characters(id,name,kind,data,created_at,updated_at)
        SELECT 'state_peer_'||n,'本機角色'||n,'custom',?,?,? FROM c`,data,now,now);
      db.run(`WITH RECURSIVE m(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM m WHERE n<2000)
        INSERT INTO memories(id,character_id,kind,content,importance,created_at,source)
        SELECT 'state_m_'||n,?,'event','僅限本人閱讀的手記 '||n,3,
        CASE WHEN n<=3 THEN ?-n ELSE ?-n END,'user' FROM m`,cid,now-1000,now-86400000);
      for(const [id,owner,retracted] of [['skip',cid,now],['other','state_peer_1',null]]){
        db.run("INSERT INTO memories(id,character_id,kind,content,importance,created_at,source,retracted_at) VALUES(?,?,'event','不應計入',3,?,'user',?)",id,owner,now,retracted);
      }
    });
    const log=window.stateResults=[],record=window.signalData={};
    // Preserve the real fetch and JSON decoding. Capture sizes, no response contents in output.
    window.WOS={async api(path){
      const start=performance.now();
      const response=await fetch(path);
      const text=await response.text();
      const data=JSON.parse(text);
      const kind=path==='/api/characters'||path.includes('?view=persona')?'profile':
        path.split('/').at(-1).split('?')[0];
      log.push({kind,offset:+(start-window.signalStart).toFixed(2),status:response.status,chars:text.length,ms:+(performance.now()-start).toFixed(2)});
      if(response.ok)record[kind]=data;
      else throw Error('route '+response.status);
      return data;
    }};
  });
  // Avoid overlapping fixture writes with the first read.
  await page.evaluate(()=>window.__yuwenLocal.flush());
  await page.addScriptTag({url:base+'/os/state-engine.js'});
  const result=await page.evaluate(async before=>{
    const {db}=YWVecMemApp,cid='state_target',ws=WarmthState;
    const check=(ok,reason)=>{if(!ok)throw Error(reason)};
    const readings=[],checks=[];
    const verify=(ok,reason)=>{check(ok,reason);checks.push(reason)};
    const cursor=IDBObjectStore.prototype.openCursor;
    let read=null;
    IDBObjectStore.prototype.openCursor=function(...args){
      const q=cursor.apply(this,args);
      if(this.name==='snaps'&&args[1]==='prev'){
        const mark=read;
        mark.openMs=+(performance.now()-window.signalStart).toFixed(2);
        q.addEventListener('success',()=>{mark.readyMs=+(performance.now()-window.signalStart).toFixed(2)});
      }
      return q;
    };
    try{for(let i=0;i<4;i++){
      stateResults.length=0;
      read={};
      const start=window.signalStart=performance.now(),snap=await ws.compute(cid),ms=performance.now()-start;
      const paths=stateResults.map(x=>({...x}));
      check(read.readyMs>=read.openMs,'latest snapshot read');
      readings.push({ms:+ms.toFixed(2),latest:read,chars:paths.reduce((a,b)=>a+b.chars,0),paths});
      check(paths.every(p=>p.status===200),'signal unavailable');
      check(snap.persona.humor===.22&&snap.persona.candor===.86,'wrong profile');
      check(snap.characterId===cid&&snap.values.length===24,'expected a complete state');
      const actual=signalData.memories;
      const old=before?actual:(i===3?await (await fetch('/api/characters/'+cid+'/memories')).json():null);
      if(old){
        check(old.memories.length===2000,'wrong number of active memories');
        const derived=ws.derive({st:signalData.state,inner:signalData.inner,rel:signalData.relationship,mem:old},snap.at);
        check(JSON.stringify(snap.raw)===JSON.stringify(derived.values),'state dimensions changed');
      }
      check(snap.sources.flat().includes('記得 2000 件事')&&snap.sources.flat().includes('最近一天新記下 3 件事'),'count sources changed');
      if(!before){
        check(actual.activity.total===2000&&actual.activity.fresh===3,'summary mismatch');
        check(Object.keys(actual).join()==='activity'&&Object.keys(actual.activity).sort().join()==='fresh,total','memory content exposed');
        const ch=signalData.profile;
        check(ch.id===cid&&ch.name==='日光'&&Object.keys(ch).sort().join()==='data,id,name'&&
          Object.keys(ch.data).join()==='personality'&&Object.keys(ch.data.personality).length===5,'profile shape');
      }
    }}finally{IDBObjectStore.prototype.openCursor=cursor}
    verify(readings.length===4,'24 signals and 2,000 active memories');
    db.run("UPDATE characters SET name='月色',data=? WHERE id=?",JSON.stringify({personality:{humor:94}}),cid);
    const edited=await ws.profile(cid);
    verify(before?edited.name==='日光'&&edited.persona.humor===.22:edited.name==='月色'&&edited.persona.humor===.94,
      before?'observed stale profile':'updated profile on next read');
    db.run("UPDATE memories SET retracted_at=? WHERE id='state_m_1'",Date.now());
    const changed=await ws.capture(cid,'本機測試');
    verify(changed.sources.flat().includes('記得 1999 件事')&&changed.sources.flat().includes('最近一天新記下 2 件事'),'retraction');
    const history=await ws.history(cid);
    verify(changed.saved&&history.length===1&&JSON.stringify(history[0].v)===JSON.stringify(changed.values),'history');
    verify(!(await ws.latest('state_peer_1')),'separate history');
    if(!before){
      const root='/api/characters/state_peer_1';
      const count=()=>db.get("SELECT count(*) AS n FROM conversations WHERE members=?",JSON.stringify(['state_peer_1'])).n;
      const n=count();
      const peer=await (await fetch(root+'/memories?view=activity')).json();
      verify(peer.activity.total===1&&peer.activity.fresh===1&&n===0&&count()===0,'isolated counts without conversation creation');
      const missing=await fetch('/api/characters/state_missing/memories?view=activity');
      verify(missing.status===404,'missing character');
      const idn=window.YWIdn,guard=idn.isCurrent;
      // A failed request must not turn fallback values into a new snapshot.
      const api=WOS.api,put=IDBObjectStore.prototype.put,role='state_peer_2';
      try{
        WOS.api=path=>path.endsWith('/memories?view=activity')?Promise.reject(Error('offline')):api(path);
        const partial=await ws.capture(role,'中斷測試');
        verify(partial.incomplete&&!partial.saved&&!await ws.latest(role),'partial data not saved');
      }finally{WOS.api=api}
      let aborted=0,warnings=0;
      WOS.toast=text=>{if(text.includes('未能儲存'))warnings++};
      try{
        IDBObjectStore.prototype.put=function(...args){
          const op=put.apply(this,args);
          if(this.name==='snaps'&&args[0]?.cid===role){
            op.addEventListener('success',()=>{this.transaction.abort();aborted++});
          }
          return op;
        };
        const failed=await ws.capture(role,'取消交易');
        verify(aborted===1&&warnings===1&&failed.saveFailed&&!failed.saved&&!await ws.latest(role),'aborted after write success');
      }finally{IDBObjectStore.prototype.put=put}
      const retried=await ws.capture(role,'儲存重試');
      verify(retried.saved&&(await ws.history(role)).length===1&&
        (await ws.latest(role))?.sid===retried.snapshotId&&warnings===1,'one confirmed snapshot after retry');
      ws.setMode('static');
      const fixed=await ws.capture(role,'靜態');
      verify(fixed.at===retried.at&&(await ws.history(role)).length===1,'static view reuses snapshot');
      ws.setMode('realtime');
      try{
        idn.isCurrent=()=>false;
        const blocked=await Promise.all(['?view=persona','/memories?view=activity'].map(s=>fetch(root+s)));
        verify(blocked.every(r=>r.status===409),'stale account blocked');
      }finally{idn.isCurrent=guard;}
    }
    return {readings,checks};
  },baseline);
  assert.deepEqual(errors,[]);
  const report={engine:browser.version(),baseline,roles:500,memories:2000,...result,errors};
  console.log('state',result.readings.map(r=>[r.ms,r.chars]),result.checks.length);
  if(process.env.STATE_OUT)writeFileSync(process.env.STATE_OUT,JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();srv.close();}
