// Cross-device acceptance test for the study group in ROADMAP.md. Unlike
// session.e2e, both profiles run the app's real SQLite file service, restore,
// IndexedDB, memory editor and prompt builder. The cloud only lives in RAM.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {localBrowser} from '../check/browser-fixture.mjs';
import {cloud} from './local-cloud.mjs';
import {button,chooseCloud,device,sync} from './local-app.mjs';

const dates={sat:'週六 15 時讀書會',sun:'週日 15 時讀書會',mon:'週一 15 時讀書會'};
const {browser,base,srv}=await localBrowser();
const report={browser:browser.version(),scenarios:[],errors:[]};
const probe='\nwindow.study={Ul,Xn,zA,ywRecallRows,ywMindThread,ywPMEpisodes,KF,mdA,ywCplTick};';
const open=(server,name)=>device({browser,base},report.errors,server,name,probe);

async function seed(p){
  await p.evaluate(async dates=>{
    const a=YWVecMemApp,{db}=a, now=a.now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      for(const [id,room] of [['reader','books'],['painter','art']]){
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          id,'測試 '+id,JSON.stringify({proactiveOff:true}),now,now);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          room,JSON.stringify([id]),now,now,now-4*864e5);
      }
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('source','books','user','text',?,?)",
        dates.sat,now-3*864e5);
      for(let i=0;i<100;i++) db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,'books',?,'text',?,?)",
        'page_'+i,i%2?'reader':'user','查閱書目 '+i,now-500+i);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('question','books','user','text','讀書會幾點？',?)",now-10);
      db.run("INSERT INTO memories(id,character_id,kind,content,source_message_id,created_at) VALUES('meeting','reader','promise',?,'source',?)",
        dates.sat,now-3*864e5);
      study.KF(a,'books',dates.sat);
      db.setSetting('mind:ep:books',ywMind.pm.epAdd([],dates.sat,now-864e5));
    });
    localStorage.setItem('warmth.ocr',JSON.stringify({key:'device-A-only',lang:'zh'}));
    localStorage.setItem('warmth.connect.perms',JSON.stringify({tool:'must-stay-local'}));
    localStorage.setItem('yw.localDraft.books','unsubmitted-note');
    await __yuwenLocal.flush();
  },dates);
}
const edit=(p,content)=>p.evaluate(async content=>{
  const response=await fetch('/api/memories/meeting',{method:'PUT',headers:{'content-type':'application/json'},
    body:JSON.stringify({characterId:'reader',content})});
  await __yuwenLocal.flush();
  return response.status;
},content);
const state=p=>p.evaluate(()=>{
  const a=YWVecMemApp, {db}=a;
  return {
    active:study.ywRecallRows(a,'reader').map(m=>m.content),
    peer:study.ywRecallRows(a,'painter').length,
    source:db.get("SELECT content FROM messages WHERE id='source'")?.content,
    versions:db.get("SELECT count(*) n FROM memories WHERE character_id='reader' AND kind='promise'").n,
    summary:study.ywMindThread(a,'books'),daily:study.ywPMEpisodes(a,'books'),
    rev:JSON.parse(localStorage.getItem('warmth.cloud.sync')||'{}').rev,
    shared:localStorage.getItem('warmth.connect.perms')||localStorage.getItem('yw.localDraft.books')||
      JSON.parse(localStorage.getItem('warmth.ocr')||'{}').key||null
  };
});
async function reconnect(d){
  const p=d.page;
  const id=await p.evaluate(()=>{
    window.result='';
    YWCloud.syncNow().then(()=>{window.result=YWCloud.status().state;});
    return performance.timeOrigin;
  });
  await p.waitForFunction(id=>performance.timeOrigin!==id||!!window.result,id);
  if(await p.evaluate(id=>performance.timeOrigin===id,id))return p.evaluate(()=>window.result);
  await d.attach();
  return 'restored';
}
// A scheduled eligibility check used to write to SQLite during the cloud
// confirmation, invalidating the user's choice. Exercise it deterministically.
async function guardedSnapshot(p){
  const result=await p.evaluate(async()=>{
    const a=YWVecMemApp;
    async function state(){
      await __yuwenLocal.flush();
      const rows=a.db.get("SELECT count(*) n FROM relationship WHERE character_id IN ('reader','painter')").n;
      const bytes=__yuwenLocal.files.get('sqlite:/data/yuwen.db');
      const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
      return {rows,fingerprint};
    }
    const before=await state();
    const result=await study.ywCplTick(a);
    const after=await state();
    return {result,rows:after.rows,unchanged:JSON.stringify(before)===JSON.stringify(after)};
  });
  assert.deepEqual(result,{result:0,rows:0,unchanged:true});
  console.log('✓ 兩個角色禁止主動聯絡，背景檢查未建立關係列或改變待確認的本機存檔');
}
async function prompt(p){
  return p.evaluate(async dates=>{
    const a=YWVecMemApp,{db}=a, f=study, checks=[];
    a.data.tuning.chat.voiceMessageChance=0;
    await YWVecMem.rebuild('reader');
    a.llm.get=()=>({name:'offline',model:'local',stream:async(input,write)=>{
      if(input.purpose!=='chat')return '';
      const text=JSON.stringify([input.context,input.system,input.messages]);
      checks.push(!/device-A-only|must-stay-local|unsubmitted-note/.test(text) &&
        text.includes(dates.sun) && !text.includes(dates.mon) &&
        !text.replace('原本記成「'+dates.sat+'」是錯的','').includes(dates.sat));
      write('知道了。');return '知道了。';
    }});
    await f.Ul(a,{live:true,conv:f.Xn(db,'books'),character:f.zA(db,'reader'),allowActions:false});
    return checks.length>0 && checks.every(Boolean);
  },dates);
}
async function scenario(divergent){
  const server=cloud(),started=Date.now();
  const a=await open(server,'A'),b=await open(server,'B');
  try {
    await seed(a.page);
    assert.equal(await sync(a.page),'idle');
    assert.equal(server.meta.rev,1);
    const earlier=structuredClone(server.meta);
    const ls=server.meta.manifest.ls;
    const blob=server.blobs.get(ls.h+(ls.z?'.gz':''));
    const settings=(ls.z?gunzipSync(blob):blob).toString();
    assert.doesNotMatch(settings,/device-A-only|must-stay-local|unsubmitted-note/);
    assert.equal(await sync(b.page),'wait');
    await chooseCloud(b);
    const initial=await state(b.page);
    assert.deepEqual(initial.active,[dates.sat]);
    assert.equal(initial.rev,1);
    assert.equal(initial.shared,null);
    b.link.offline=true;
    if(divergent)assert.equal(await edit(b.page,dates.mon),200);
    assert.equal(await sync(b.page),'error');
    assert.equal((await state(b.page)).rev,1);
    assert.equal(await edit(a.page,dates.sun),200);
    assert.equal(await edit(a.page,dates.sun),409);
    server.loseReceipt=true;
    assert.equal(await sync(a.page),'error');
    assert.equal(server.meta.rev,2);
    assert.equal((await state(a.page)).rev,1);
    assert.equal(await sync(a.page),'idle');
    assert.equal(server.commits,2);
    assert.equal((await state(a.page)).rev,2);
    assert.deepEqual((await state(b.page)).active,[divergent?dates.mon:dates.sat]);
    b.link.offline=false;
    const action=await reconnect(b);
    console.log('Reconnect',{divergent,action});
    if(divergent){
      assert.equal(action,'wait');
      assert.deepEqual((await state(b.page)).active,[dates.mon]);
      await button(b.page,'use-cloud').waitFor();
      await guardedSnapshot(b.page);
      if(process.env.STUDY_SHOT)await b.page.screenshot({path:process.env.STUDY_SHOT,animations:'disabled'});
      await chooseCloud(b);
    } else assert.equal(action,'restored');
    // A delayed read from a replica must never roll back a correction.
    const current=server.meta;
    server.meta=earlier;
    const stale=await reconnect(b);
    server.meta=current;
    assert.equal(stale,'error');
    assert.equal((await state(b.page)).rev,2);
    assert.equal(await sync(b.page),'idle');
    for(const d of [a,b]){
      const s=await state(d.page);
      assert.deepEqual(s.active,[dates.sun]);
      assert.equal(s.peer,0);
      assert.equal(s.source,dates.sat);
      assert.equal(s.versions,2);
      assert.equal(s.summary,null);
      assert.equal(s.daily,'');
      assert.equal(s.rev,2);
      assert.ok(await prompt(d.page));
    }
    assert.equal(server.commits,2);
    assert.equal(server.checked,1);
    report.scenarios.push({divergent,action,stale,commits:server.commits,retries:1,rev:server.meta.rev,elapsedMs:Date.now()-started});
    if(divergent&&process.env.STUDY_LEDGER==='1'){
      const {verifyStudyLedger}=await import('./study-ledger.mjs');
      report.gateway=await verifyStudyLedger(b,base,dates);
    }
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
}
try {
  await scenario(false);
  await scenario(true);
  assert.deepEqual(report.errors,[]);
  if(process.env.STUDY_OUT)await writeFile(process.env.STUDY_OUT,JSON.stringify(report,null,2)+'\n');
  console.log('Two-device memory sync',report);
} finally {
  await browser.close();
  srv.close();
}
