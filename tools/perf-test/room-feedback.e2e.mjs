// A large archive must not be walked to load five character corrections.
// Never substitute wall-clock results for query-plan and permission checks.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async(page,baseline)=>{
  const count=Number(process.env.FEEDBACK_HISTORY)||100000;
  const data=await page.evaluate(({count,baseline})=>{
    const {db}=YWVecMemApp,e=YWVecMemApp,{id,at,yS}=promptTest;
    const cid='feedback_room',room={id:cid,type:'direct',members:[id],settings:{}};
    const read=()=>yS(e,id,room);
    let sql,args;
    const all=db.all;
    db.all=function(query,...bind){
      sql=query;args=bind;
      return all.call(this,query,...bind);
    };
    try{read()}finally{db.all=all}
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
      cid,JSON.stringify([id]),at,at,at);
    db.run(`WITH RECURSIVE batch(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM batch WHERE n<?)
      INSERT INTO messages(id,conversation_id,created_at,sender,content,kind,meta)
      SELECT 'bulk_'||n,?,?+n,'user','第'||n||'段','text','{}' FROM batch`,count,cid,at);
    const sample=()=>Array.from({length:7},()=>{
      const start=performance.now();read();
      return Math.round(100*(performance.now()-start))/100;
    });
    const plan=db.all("EXPLAIN QUERY PLAN "+sql,...args).map(row=>row.detail);
    const empty=sample();
    const base=at+count;
    for(let n=1;n<=10;n++){
      const mid='entry_'+n,turn='turn_'+n;
      // A correction about a replacement still belongs to that room.
      db.run('INSERT INTO turns(id,conversation_id,created_at,active_variant) VALUES(?,?,?,1)',turn,cid,base+n);
      db.run(`INSERT INTO messages(id,conversation_id,turn_id,created_at,sender,content,kind,variant)
        VALUES(?,?,?,?,?,'舊回答','text',0)`,mid,cid,turn,base+n,id);
      db.run(`INSERT INTO rules(id,character_id,content,source,created_at,ooc_room,ooc_message,ooc_tip)
        VALUES(?,?,?,'ooc',?,?,?,?)`,'key_'+n,id,'提示'+n,base+n,cid,mid,'習慣'+n);
    }
    const recent=read(),withRules=sample();
    db.run("UPDATE messages SET meta=? WHERE id='entry_10'",JSON.stringify({edited:true}));
    db.run("UPDATE messages SET meta=? WHERE id='entry_9'",JSON.stringify({recalled:true}));
    db.run("UPDATE messages SET deleted_at=? WHERE id='entry_8'",Date.now());
    db.run("UPDATE messages SET meta=? WHERE id='entry_7'",JSON.stringify({visit:{}}));
    room.settings.sealAt=base+4;
    const limited=read();
    let damaged;
    if(!baseline){
      db.run("UPDATE messages SET meta='{' WHERE id IN ('bulk_1','entry_6')");
      damaged=read();
    }
    return {plan,count,empty,withRules,recent,limited,damaged};
  },{count,baseline});
  console.log('feedback',JSON.stringify(data));
  const text=n=>'提示'+n+'；習慣'+n;
  assert.deepEqual(data.recent,[6,7,8,9,10].map(text));
  assert.deepEqual(data.limited,[5,6].map(text));
  if(!baseline){
    assert.match(data.plan[0],/SEARCH r USING INDEX idx_rules_ooc_room/);
    assert.ok(data.plan.some(row=>/SEARCH m USING INDEX .+\(id=\?\)/.test(row)));
    assert.deepEqual(data.damaged,[text(5)]);
  }
});
