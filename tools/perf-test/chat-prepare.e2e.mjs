import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';
await withPromptFixture(async page=>{
  const info=await page.evaluate(async opts=>{
    const e=YWVecMemApp,{db}=e,{id,at,Ul,Et,zA,Xn}=promptTest;
    const room='history_100k';
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
      room,JSON.stringify([id]),at,at,at);
    db.run(`WITH RECURSIVE batch(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM batch WHERE n<?)
      INSERT INTO messages(id,conversation_id,created_at,sender,content,kind,meta)
      SELECT 'prev_'||n,?,?+n,CASE WHEN n%2=0 THEN ? ELSE 'user' END,'第'||n||'段・我們準備出發嗎？','text','{}' FROM batch`,opts.history,room,at,id);
    // A synthetic transport observes the first call. Do not count generation,
    // network or post-processing time as local preparation.
    const rec=[];
    let sample,start;
    for(const method of ['get','all','run']){
      const dispatch=db[method];
      db[method]=function(query,...args){
        if(!sample)return dispatch.call(this,query,...args);
        const t=performance.now();
        try {return dispatch.call(this,query,...args)}
        finally{
          const cost=performance.now()-t;
          sample.calls++;sample.db+=cost;
        }
      };
    }
    e.llm.get=()=>({name:'offline',model:'local',stream:async(body,write)=>{
      if(body.purpose!=='chat')return '';
      const elapsed=performance.now()-start;
      rec.push({ready:Math.round(elapsed*10)/10,calls:sample.calls,
        db:Math.round(sample.db*10)/10,characters:JSON.stringify(body.messages).length});
      sample=null;
      const text='看看窗外的天氣。';
      write(text);return text;
    }});
    for(let n=0;n<opts.samples;n++){
      const tag='本機閱讀'+n;
      Et(e,{conversationId:room,sender:'user',kind:'text',content:tag});
      const conv=Xn(db,room,'route'),character=zA(db,id);
      sample={db:0,calls:0};
      start=performance.now();
      const out=await Ul(e,{conv,character,live:true,allowActions:false});
      if(sample||!out.length)throw Error('did not reach transport '+n);
    }
    // Compare the bounded count with the original exact policy at the
    // boundary, after removals and with a non-integer configured threshold.
    const {lfA,SMA,ywCplUserMsgs}=promptTest;
    const actor='threshold_reader',testRoom='threshold_room';
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
      testRoom,JSON.stringify([actor]),at,at,at);
    const tuning=e.data.tuning.relationship;
    tuning.infer.history=[{minUserMessages:1,points:14},{minUserMessages:6.5,points:27},{minUserMessages:10,points:39},{minUserMessages:17,points:46}];
    let comparisons=0;
    function compare(){
      const exact=db.get("SELECT COUNT(*) n FROM messages WHERE conversation_id=? AND sender='user' AND deleted_at IS NULL",testRoom).n;
      const infer=userMessages=>lfA({kind:'custom',userMessages},tuning);
      const bounded=SMA(e,actor);
      if(infer(bounded)!==infer(exact) || (ywCplUserMsgs(e,actor)>=10)!==(exact>=10))
        throw Error('threshold mismatch '+exact);
      comparisons++;
    }
    compare();
    for(let n=0;n<32;n++){
      db.run("INSERT INTO messages(id,conversation_id,created_at,sender,content,kind) VALUES(?,?,?,?,'測試','text')",
        'threshold_'+n,testRoom,at+n,n%3===1?actor:'user');
      compare();
    }
    db.run('UPDATE messages SET deleted_at=? WHERE conversation_id=? AND created_at>=?',at+200,testRoom,at+12);
    compare();
    return {rec,comparisons,samples:opts.samples};
  },{history:Number(process.env.HISTORY)||100000,samples:Number(process.env.SAMPLES)||8});
  assert.equal(info.rec.length,info.samples);
  assert.equal(info.comparisons,34);
  assert.ok(info.rec.every(r=>r.calls>0 && r.characters>0 && r.ready>=0));
  console.log('preparation',JSON.stringify(info));
});
