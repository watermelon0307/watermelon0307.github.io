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
  await page.evaluate(()=>{
    const {db,now}=YWVecMemApp,at=now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      for(let i=0;i<500;i++){
        const pause=i<3?{at:at-7200000,autoResume:i!==1,until:i===2?at+3600000:at-5000}:undefined;
        db.run("INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)",
          'rel'+i,'讀書會成員'+i,JSON.stringify({persona:'字'.repeat(640),proactiveOff:true,rel:{pause}}),at,at);
      }
    });
    const original=db.all;
    window.calls=[];
    db.all=function(sql,...args){
      const rows=original.call(this,sql,...args);
      if(/^SELECT id, data FROM characters/.test(sql) && new Error().stack.includes('ywRelSweep')) {
        const query=original.call(this,'EXPLAIN QUERY PLAN '+sql,...args).map(x=>x.detail);
        calls.push({rows:rows.length,query});
      }
      return rows;
    };
  });
  await page.waitForFunction(()=>window.calls.length>=2,null,{timeout:25000});
  const result=await page.evaluate(()=>{
    const db=YWVecMemApp.db;
    const read=id=>JSON.parse(db.get("SELECT data FROM characters WHERE id=?",id).data)?.rel?.pause;
    const notes=id=>db.get("SELECT COUNT(*) n FROM messages m JOIN conversations c ON m.conversation_id=c.id WHERE m.sender='system' AND c.type='direct' AND c.members=?",JSON.stringify([id])).n;
    return {calls,autoResumed:!read('rel0'),manualDue:read('rel1')?.due===true,
      future:read('rel2')?.until>YWVecMemApp.now().getTime(),notices:['rel0','rel1','rel2'].map(notes)};
  });
  result.errors=errors;
  console.log(JSON.stringify(result));
  if(process.env.PAUSE_OUT)writeFileSync(process.env.PAUSE_OUT,JSON.stringify(result,null,2)+'\n');
  assert.deepEqual(errors,[]);
  assert.equal(result.autoResumed,true);
  assert.equal(result.manualDue,true);
  assert.equal(result.future,true);
  assert.deepEqual(result.notices,[1,1,0]);
  if(process.env.PAUSE_BASELINE!=='1'){
    assert.equal(result.calls[0].rows,2);
    assert.equal(result.calls[1].rows,0);
    assert.ok(result.calls.every(c=>c.rows<=2 && c.query.some(q=>q.includes('idx_role_pause_due'))));
  }
} finally {await context.close();await browser.close();srv.close();}
