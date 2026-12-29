// Real local SQLite messages and SQLite revisions. No calls to a remote provider.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {base,browser,context,page,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(30000);
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#boot')?.dataset.startupFailed==='yes' ||
    window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db && window.WarmthFluid);
  assert.equal(await page.evaluate(()=>!!window.__yuwenLocal?.ok),true,'application startup failed');
  const counts=await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp,at=now().getTime()-90000;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    const id='reader_1',cid='revision_1';
    const add=n=>db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
      'note_'+n,cid,id,'記錄 '+n,at+n);
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
      id,'測試角色',JSON.stringify({proactiveOff:true}),at,at);
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
      cid,JSON.stringify([id]),at+1,at,at);
    add(1);
    const path='/api/conversations/'+cid+'/messages?limit=60';
    const before=WarmthFluid.snapshot();
    const calls=[fetch(path)];
    for(let j=2;j<=32;j++){
      add(j); // local insert between reading history and a refresh
      for(let index=0;index<4;index++)calls.push(fetch(path));
    }
    const after=WarmthFluid.snapshot();
    const results=await Promise.all(calls.map(async sent=>{
      const res=await sent;
      if(!res.ok)throw Error('failed to retrieve history');
      const r=await res.json();
      return r.at(-1)?.id;
    }));
    let stale=0;
    for(let j=2;j<=32;j++)for(let k=0;k<4;k++){
      const id=results[1+(j-2)*4+k];
      if(Number(id?.slice(5))<j || !id)stale++;
    }
    return {reads:after.reads-before.reads,merged:after.merged-before.merged,
      fresh:results.at(-1)==='note_32',stale,
      originalRows:db.get('SELECT COUNT(*) AS n FROM messages WHERE conversation_id=?',cid).n};
  });
  console.log('Refresh after writes',counts);
  assert.deepEqual(counts,{reads:125,merged:93,fresh:true,stale:0,originalRows:32});
  assert.deepEqual(errors,[]);
} finally {
  await context.close();
  await browser.close();
  srv.close();
}
