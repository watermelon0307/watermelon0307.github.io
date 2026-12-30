// Check real WASM SQLite, not a query count estimate. No requests to remote services.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  const start='e.scheduler.start(5e3)';
  assert.equal(source.split(start).length,2);
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source.replace(start,'(window.rhythmLab=e)')+
      '\nwindow.rhythmProbe={Tx,ywCatchups,zA};'}));
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'rhythm_fixture',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.rhythmProbe&&window.rhythmLab&&window.WarmthOS?.homeReady&&window.WarmthTasks?.run,null,{timeout:45000});
  const result=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,p=rhythmProbe,at=new Date(2026,10,18,13,45).getTime(),day=86400000;
    // Wait for the original empty profile to finish booting.
    await p.ywCatchups.get(db)?.result;
    e.now=()=>new Date(at); e.rand=()=>.3;
    db.setSetting('angel:sim',false);
    db.setSetting('user',{...db.getSetting('user',{}),autoRhythm:true});
    db.setSetting('yw:initQuiet',{enabled:true,start:'22:00',end:'07:15'});
    db.setSetting('yw:initMode','chatted');
    const n=48;
    const portrait='data:image/webp;base64,'+'X'.repeat(76*1024);
    db.tx(()=>{
      for(let k=0;k<n;k++){
        const id='sample'+k,c='direct'+k;
        const data={activeness:60,proactiveOff:k%8===1,sandbox:k%8===2,blocked:k%8===3?{at:at-day}:undefined,
          emotion:{off:k%8===4},rel:k%8===5?{pause:{at:at-day,autoResume:false}}:undefined,
          personality:{clingy:.2},persona:'喜歡記錄自然觀察，常常探訪各地的森林與動植物。',likes:['樹']};
        db.run("INSERT INTO characters(id,name,kind,data,avatar,created_at,updated_at) VALUES(?,?,'custom',?,?,?,?)",id,'角色'+k,JSON.stringify(data),portrait,at+k,at);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",c,JSON.stringify([id]),at-1,at-1,at-day);
        if(k%8===0)continue;
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'user','text','測試','{}',?)",'msg'+k,c,at-1);
      }
    });
    await __yuwenLocal.flush();
    async function measure(boot){
      const metrics={boot,portraits:0};
      const unhook=[];
      for(const key of ['get','all']){
        const native=db[key];
        db[key]=function(sql,...args){
          const rows=native.call(this,sql,...args);
          if(sql.includes('characters'))for(const row of key==='all'?rows:[rows]){
            if(row?.avatar===portrait)metrics.portraits++;
          }
          return rows;
        };
        unhook.push(()=>db[key]=native);
      }
      try { await p.Tx(e,boot); } finally { for(const undo of unhook)undo(); }
      const state=db.all("SELECT character_id FROM inner_state WHERE character_id LIKE 'sample%' ORDER BY character_id");
      metrics.roles=state.map(row=>row.character_id);
      if(p.zA(db,'sample7')?.avatar!==portrait)throw Error('visible portrait missing');
      db.raw.forgetCharacters();
      return metrics;
    }
    return [await measure(false),await measure(true),await measure(false)];
  });
  const expected=Array.from({length:48},(_,i)=>i).filter(i=>i%8>=6).map(i=>'sample'+i).sort();
  for(const m of result){
    assert.deepEqual(m.roles,expected);
    assert.equal(m.portraits,0,'unrendered portraits crossed the SQLite boundary');
  }
  assert.deepEqual(errors,[]);
  console.log('✓ life recovery, contact recovery and reopen kept the same 12 permitted roles and fetched zero portraits');
}finally{await browser.close();srv.close();}
