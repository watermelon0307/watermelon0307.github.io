// Real application, dialer, HTTP handlers and SQLite. Only the completion
// is controlled so it can ignore cancellation and settle out of order.
import assert from 'node:assert/strict';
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
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  const wait=fn=>home.waitForFunction(fn,null,{timeout:15000,polling:70});
  await page.evaluate(()=>{
    const app=YWVecMemApp,db=app.db,at=app.now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    for(const id of ['dial_a','dial_b']){
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        id,id,JSON.stringify({proactiveOff:true}),at,at);
    }
    const pending=window.dialModels=[];
    app.llm.get=()=>({name:'call-test',vision:false,stream(input){
      if(input.mock?.kind!=='call')throw Error('unexpected request');
      return new Promise((resolve,reject)=>pending.push({signal:input.signal,resolve,reject}));
    }});
    window.dialRows=()=>db.all("SELECT data FROM collection WHERE kind='call'")
      .map(r=>JSON.parse(r.data)).filter(r=>r.characterId.startsWith('dial_'));
  });
  await wait(()=>!!WOS.instance()?.wosPhone);
  await home.evaluate(()=>{
    const instance=WOS.instance(),api=WOS.api;
    const q=window.dialQA={starts:[],ended:0,scans:0};
    WOS.api=async function(path,opts){
      if(path==='/api/calls' && opts?.body){
        const row={signal:opts.signal};
        q.starts.push(row);
        try {
          const answer=await api.apply(this,arguments);
          row.id=answer.call?.id;
          if (q.holdAfter)await new Promise(ok=>q.release=ok);
          return answer;
        } catch (e) {row.error=e.status||e.name;throw e;}
        finally {row.settled=true;}
      }
      if(path.startsWith('/api/calls/')&&path.endsWith('/end')){
        const answer=await api.apply(this,arguments);
        q.ended++;
        return answer;
      }
      if(path==='/api/conversations'||path.endsWith('/messages?limit=8')||
        opts?.method==='DELETE'&&path.startsWith('/api/messages/'))q.scans++;
      return api.apply(this,arguments);
    };
    instance.setState({phone:true,tab:'recent'});
  });
  await wait(()=>WOS.instance().wosPhone.canDial() &&
    [...WOS.instance().wosPhone.rows.values()].some(row=>row.id==='dial_a'));
  const dial=()=>home.evaluate(()=>{
    const inst=WOS.instance();
    const [key]=[...inst.wosPhone.rows].find(([,role])=>role.id==='dial_a');
    inst.dialOut(key);
  });
  const cancel=async()=>{
    await home.evaluate(()=>WOS.instance().hangup());
    await wait(()=>!WOS.instance().state.call);
  };
  const meta=()=>page.evaluate(()=>dialRows().map(c=>[c.status,c.transcript.length]));
  // Replay a late timeout from a dismissed local ring at the exact moment
  // the actual adapter has posted its request for a different call.
  await home.evaluate(()=>{
    const i=WOS.instance(),later=i.later;
    i.later=function(ms,fn){
      if(ms===22000 || ms===2600 && !dialQA.out) {
        if(ms===22000)dialQA.miss=fn;else dialQA.out=fn;
        return -1;
      }
      return later.call(this,ms,fn);
    };
    i.dialOut(null,'001');
    i.hangup();
    i.incoming(null);
    i.decline();
    i.later=later;
  });
  await dial();
  await wait(()=>top.dialModels.length===1);
  const phases=await home.evaluate(()=>{
    const i=WOS.instance(),read=()=>i.state.call?.phase;
    const results=[read()];
    dialQA.miss();
    results.push(read());
    dialQA.out();
    results.push(read());
    return results;
  });
  console.log('Replayed ring timers',phases);
  assert.deepEqual(phases,['ring','ring','ring']);
  await cancel();
  const signals=await home.evaluate(()=>[!!dialQA.starts[0].signal?.aborted,!!top.dialModels[0].signal?.aborted]);
  console.log('Dial and provider cancellation',signals);
  assert.deepEqual(signals,[true,true]);
  await wait(()=>dialQA.starts[0].settled);
  assert.deepEqual(await meta(),[]);
  await dial();
  await wait(()=>top.dialModels.length===2);
  await page.evaluate(()=>dialModels[0].resolve('這是過期的開場'));
  await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  assert.deepEqual(await meta(),[]);
  assert.deepEqual(await home.evaluate(()=>[WOS.instance().state.call?.phase,top.dialModels[1].signal.aborted]),['ring',false]);
  // A second app cannot start a second opening for this same character.
  assert.equal(await page.evaluate(async()=>{
    const r=await fetch('/api/calls',{method:'POST',body:JSON.stringify({characterId:'dial_a'})});
    return r.status;
  }),409);
  assert.equal(await page.evaluate(()=>dialModels.length),2);
  await home.evaluate(()=>{dialQA.holdAfter=true;dialQA.scans=0;top.dialModels[1].resolve('這通還在響');});
  await wait(()=>!!dialQA.release);
  assert.deepEqual(await meta(),[['active',1]]);
  await cancel();
  await home.evaluate(()=>{dialQA.release();dialQA.holdAfter=false;});
  await wait(()=>dialQA.ended===1);
  assert.deepEqual(await meta(),[['ended',1]]);
  assert.equal(await home.evaluate(()=>dialQA.scans),0,'No scanning or deleting another message to retract a call marker');
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) n FROM messages WHERE kind='call'").n),0);
  await dial();
  await wait(()=>top.dialModels.length===3);
  await page.evaluate(()=>dialModels[2].reject(Error('test service unavailable')));
  await wait(()=>dialQA.starts[2].settled && !WOS.instance().state.call);
  assert.equal(await home.evaluate(()=>dialQA.starts[2].error),502);
  assert.deepEqual(await meta(),[['ended',1]]);
  await dial();
  await wait(()=>top.dialModels.length===4);
  await home.evaluate(()=>window.dispatchEvent(new Event('wos:park')));
  await wait(()=>dialQA.starts[3].settled && !WOS.instance().state.call);
  assert.ok(await page.evaluate(()=>dialModels[3].signal.aborted));
  await page.evaluate(()=>dialModels[3].resolve('已離開'));
  await home.evaluate(()=>window.dispatchEvent(new Event('wos:unpark')));
  await page.evaluate(async()=>{await __yuwenLocal.flush();});
  assert.deepEqual(await meta(),[['ended',1]]);
  assert.deepEqual(errors,[]);
  console.log('✓ Pending, double dial, redial, cancel after generation, failure and park');
} finally {await context.close();await browser.close();srv.close();}
