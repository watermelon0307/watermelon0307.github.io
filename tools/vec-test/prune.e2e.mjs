// Check startup maintenance in an isolated account with real SQLite and IndexedDB.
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
  // Let the automatic first pass complete before timing explicit passes.
  await page.waitForFunction(()=>window.YWVecMem?._app()===YWVecMemApp);
  await page.waitForTimeout(9000);
  const result=await page.evaluate(async()=>{
    const {db}=YWVecMemApp,V=YWVecMem,now=Date.now();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      for(let i=0;i<500;i++)db.run("INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)",
        'v'+i,'測試'+i,JSON.stringify({persona:'字'.repeat(640),proactiveOff:true}),now,now);
      db.run("INSERT INTO conversations(id,type,members,created_at) VALUES('group','group',?,?)",JSON.stringify(['v0','v1']),now);
      for(let i=0;i<10000;i++)db.run(
        "INSERT INTO messages(id,conversation_id,sender,content,created_at,deleted_at) VALUES(?,'group','user','早安',?,?)",
        'm'+i,now+i,i===3?now:null);
      for(let i=0;i<1000;i++)db.run(
        "INSERT INTO memories(id,character_id,content,created_at,retracted_at,superseded_by) VALUES(?,'v0','校刊',?,?,?)",
        'note'+i,now+i,i===2?now:null,i===3?'note4':null);
    });
    const idb=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('warmth-vecmem');
      r.onsuccess=()=>resolve(r.result);
      r.onerror=()=>reject(r.error);
    });
    const store=f=>new Promise((resolve,reject)=>{
      const tx=idb.transaction('v','readwrite');
      const r=f(tx.objectStore('v'));
      tx.oncomplete=()=>resolve(r?.result);
      tx.onabort=tx.onerror=()=>reject(tx.error);
    });
    const keys=()=>store(s=>s.getAllKeys());
    const rec=(cid,type,id)=>({cid,type,id,k:[cid,type,id].join('|'),v:new Float32Array(256)});
    const samples=[];
    const all=db.all;
    let inFlight;
    db.all=function(sql,...params){
      const rows=all.call(this,sql,...params);
      if(inFlight && /^SELECT\b/i.test(sql) && /\bFROM\s+(?:characters|messages|memories)\b/i.test(sql)){
        inFlight.read+=rows.length;
        inFlight.max=Math.max(inFlight.max,rows.length);
        inFlight.selects++;
      }
      return rows;
    };
    const run=async()=>{
      const m=inFlight={read:0,max:0,selects:0};
      const t=performance.now();
      try {m.removed=await V.prune();}
      finally {inFlight=null;}
      m.ms=Number((performance.now()-t).toFixed(2));
      samples.push(m);
    };
    const failure=rec('v0','mem','note1');
    try {
      await run();
      const keep=[rec('v1','msg','m2'),failure,...Array.from({length:200},(_,i)=>rec('v0','msg','m'+(50+i)))];
      const gone=[rec('missing','msg','m0'),rec('v0','msg','missing'),rec('v0','msg','m3'),
        rec('v0','mem','note2'),rec('v0','mem','note3'),rec('v1','mem','note5'),rec('v5','msg','m0')];
      await store(s=>{for(const v of [...keep,...gone])s.put(v);});
      await run();
      const retained=new Set(await keys());
      const correct=keep.every(v=>retained.has(v.k));
      const stale=gone.filter(v=>retained.has(v.k)).map(v=>v.k);
      await run();
      // Do not interpret an unavailable SQL source as an empty database.
      db.all=function(sql,...args){
        if(/\bFROM\s+memories\b/i.test(sql))throw Error('temporary error');
        return all.call(this,sql,...args);
      };
      let rejected=false;
      try{await V.prune();}catch{rejected=true;}
      db.all=all;
      const survived=(await keys()).includes(failure.k);
      return {seed:{characters:500,messages:10000,memories:1000},samples,correct,stale,rejected,survived};
    } finally {db.all=all;idb.close();}
  });
  result.errors=errors;
  console.log(JSON.stringify(result));
  if(process.env.PRUNE_OUT)writeFileSync(process.env.PRUNE_OUT,JSON.stringify(result,null,2)+'\n');
  assert.deepEqual(errors,[]);
  assert.equal(result.correct,true);
  if(process.env.PRUNE_BASELINE!=='1') {
    assert.equal(result.samples[0].read,0);
    assert.equal(result.samples[1].removed,7);
    assert.equal(result.samples[2].removed,0);
    assert.ok(result.samples.every(m=>m.max<=128));
    assert.deepEqual(result.stale,[]);
    assert.equal(result.rejected,true);
    assert.equal(result.survived,true);
  }
} finally {await context.close();await browser.close();srv.close();}
