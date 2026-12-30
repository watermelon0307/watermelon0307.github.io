// Compare the local API with both independent sources of truth. The
// owner can still see the full archive. Profile summaries and resident
// memories must match the current chat reader, including edits to input.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  const rows=Number(process.env.HALL_N||768);
  assert.ok(Number.isSafeInteger(rows) && rows>=128 && rows<=16384);
  const report=await page.evaluate(async n=>{
    const e=YWVecMemApp, db=e.db, who='hall_t',other='other_t', now=1768000000000;
    const role=(id,portrait)=>db.run("INSERT INTO characters(id,kind,name,data,avatar,created_at,updated_at) VALUES(?,'custom',?,?,?,?,?)",id,id,JSON.stringify({persona:'安靜，喜歡看書',proactiveOff:true}),portrait,now-40,now-40);
    db.tx(()=>{
      role(who,'data:image/png;base64,'+'a'.repeat(100000));
      role(other,'other-visible-only-to-owner');
      db.run("INSERT INTO conversations(id,type,members,created_at) VALUES('mem_main','direct',?,?)",JSON.stringify([who]),now);
      db.run("INSERT INTO conversations(id,type,members,created_at) VALUES('mem_peer','direct',?,?)",JSON.stringify([other]),now);
      db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at) VALUES('now','mem_main','user','一起整理',?)",now);
      db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at,meta) VALUES('hidden','mem_main','user','未同意',?,'{\"noMem\":true}')",now);
      db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at) VALUES('peer','mem_peer','user','其他角色的訊息',?)",now);
      db.run("INSERT INTO memories(id,character_id,content,created_at) VALUES('not_here',?,'other-role-secret',?)",other,now);
      db.setSetting('firstmeet:'+who,true);
      db.run(`WITH RECURSIVE series(i) AS (VALUES(0) UNION ALL SELECT i+1 FROM series WHERE i+1<?)
        INSERT INTO memories(id, character_id,kind, content, state, importance, hits, pinned, source,source_message_id,retracted_at,superseded_by,created_at,title,brief,scope,scope_to,reviewed_at,image,image_name,card,valence,arousal,why,resolved_at,flash_at,source_quote,fix_kind,fix_quote,fixed_at,kwords)
        SELECT 'm'||i, ?, CASE i%23 WHEN 2 THEN 'dream' WHEN 3 THEN 'preference' WHEN 4 THEN 'fact' WHEN 5 THEN 'promise' WHEN 19 THEN 'milestone' ELSE 'event' END, '喜歡閱讀科學繪本，在圖書館寫讀書筆記。'||i, CASE WHEN i%29=6 THEN '待你同意' ELSE '' END,
          i%5+1,i%21,i%17=0 OR i<16,CASE WHEN i%31=7 THEN 'keep' ELSE 'user' END,
          CASE i%13 WHEN 1 THEN 'hidden' WHEN 4 THEN 'peer' WHEN 5 THEN 'now' END,
          CASE WHEN i%37=8 THEN ? END,CASE WHEN i%41=9 THEN 'm0' END,?+(i/3),
          '閱讀 '||i,'讀書筆記',CASE i%19 WHEN 10 THEN 'me' WHEN 11 THEN 'some' WHEN 12 THEN 'all' END,CASE WHEN i%19=11 THEN '["other_t"]' END,
          CASE WHEN i%7=0 THEN 0 END, CASE WHEN i%43=13 THEN 'disk:cover-'||i END, '封面',
          CASE WHEN i%23=19 THEN '{"title":"初次閱讀"}' END,0.7,0.1,'午休',
          CASE WHEN i%47=14 THEN 1 END, CASE WHEN i%7=0 THEN 2 END, '來源','edit','補充',3,
          CASE WHEN i%7=1 THEN 'malformed' ELSE '["閱讀","圖書館"]' END
        FROM series`,n,who,now+5,now);
      db.run("INSERT INTO memory_inputs(memory_id,message_id,conversation_id,sent_at,edited_at) VALUES('m15','gone','mem_main',?,?)",now,now);
    });
    const {ec,Kl,ywRecallRows,ywResident,ywPMProfile}=window.hallReaders;
    const cases=[];
    function equal(a,b,msg){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(msg);}
    const expected=all=>db.all("SELECT * FROM memories WHERE character_id=? "+
      (all?"":"AND retracted_at IS NULL ")+"ORDER BY pinned DESC, created_at DESC",who).map(ec);
    const step=async(label,all=true,hall=true)=>{
      const golden=expected(all), authorized=ywRecallRows(e,who);
      const eligible=[], list=Kl(e,who,all,eligible);
      equal(list,golden,label+' owner fields');
      equal(eligible,authorized.map(({flashAt,...m})=>m),label+' reader fields');
      const resident=[...ywResident(authorized).ids];
      const profile=ywPMProfile(e,who,{all:true,rows:authorized})||[];
      const count={reads:0,records:0,avatars:0};
      const op=['all','get','project'], keep=op.map(k=>db[k]);
      for(const [i,k] of op.entries())db[k]=function(sql,...args){
        const out=keep[i].call(this,sql,...args);
        if(/\bfrom\s+memories\s+where\s+character_id\s*=/i.test(sql) && Array.isArray(out)){
          count.reads++;count.records+=out.length;
        }
        if(hall && /select\s+(?:\*|[^;]*\bavatar\b)\s+from\s+characters/i.test(sql) &&
          [out].flat().some(x=>x?.avatar))count.avatars++;
        return out;
      };
      let response;
      try {
        response=await api('characters/'+who+'/memories?all='+(all?1:0)+(hall?'&view=hall':''));
      } finally {op.forEach((k,i)=>db[k]=keep[i]);}
      equal(response.memories,golden,label+' API fields');
      equal(response.resident,resident,label+' pinned');
      equal(response.profile,profile,label+' profile');
      if(JSON.stringify(response).includes('other-role-secret') || !!response.hall!==hall)throw Error('wrong owner or view');
      equal(count,{reads:1,records:list.length,avatars:0},label+' query budget '+JSON.stringify(count));
      cases.push([label,list.length,eligible.length,resident.length,profile.length]);
      return eligible.map(m=>m.id);
    };
    const before=await step('all');
    await step('active',false);
    await step('legacy',true,false);
    // None of these entries may affect profile summaries. One belongs
    // to an inactive input. Others are dreams, private, pending or retired.
    const hidden=['m1','m2','m4','m6','m8','m9','m10','m15'];
    if(hidden.some(id=>before.includes(id)) || !before.includes('m5'))throw Error('source boundary');
    db.run("UPDATE messages SET meta=? WHERE id='now'",JSON.stringify({noMem:true}));
    const after=await step('revoked');
    if(after.includes('m5'))throw Error('kept revoked input');
    db.run("UPDATE messages SET meta='{}' WHERE id='now'");
    db.run("UPDATE memories SET scope='me',content='僅限本人' WHERE id='m5'");
    if((await step('private')).includes('m5'))throw Error('scope');
    db.run("UPDATE memories SET scope='',content='喜歡畫畫' WHERE id='m5'");
    db.run("UPDATE characters SET data=? WHERE id=?",JSON.stringify({memoryPrefs:{longTerm:false}}),who);
    equal(await step('disabled'),[],'disabled');
    db.run("UPDATE characters SET data=? WHERE id=?",JSON.stringify({memoryPrefs:{longTerm:true}}),who);
    const on=await step('enabled');
    if(!on.includes('m5'))throw Error('re-enabled');
    const project=db.project;
    try {
      db.project=null;
      const visible=[];
      equal(Kl(e,who,true,visible),expected(true),'fallback owner');
      equal(visible.map(x=>x.id),on,'fallback reader');
    } finally {db.project=project;}
    return {cases,calls:window.sim.calls};
  },rows);
  assert.equal(report.calls,0);
  assert.equal(report.cases[0][1],rows);
  assert.ok(report.cases[1][1]<rows);
  assert.ok(report.cases[0][2]>0 && report.cases[0][3]>0 && report.cases[0][4]>0);
  console.log('Memory viewer • archive, chat permissions, profile, live edits and query counts',JSON.stringify(report));
},undefined,async page=>{
  await page.route('**/index.app.js*',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:await response.text()+'\nwindow.hallReaders={ec,Kl,ywRecallRows,ywResident,ywPMProfile};'});
  });
});
