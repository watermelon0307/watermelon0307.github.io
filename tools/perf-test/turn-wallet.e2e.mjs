// Use the real browser database, current account gate and prompt pipeline.
// Only this test's synthetic profile exists. No payment route is invoked.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';
await withPromptFixture(async(page,baseline)=>{
  const report=await page.evaluate(async()=>{
    const f=promptTest,e=YWVecMemApp,{db}=e,{id,at}=f;
    const t=at-61*864e5;
    db.run(`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<50000)
      INSERT INTO pay_drafts(id,at,amount,cat,title,char_id,status,kind,expires_at,done_at)
      SELECT 'archive_'||i,?-i,3,'文具','舊鉛筆',?,CASE WHEN i%2=0 THEN 'paid' ELSE 'no' END,'request',?-i,?-i FROM n`,t,id,t,t);
    const rooms={first:{},second:{branchOf:'first'},isolated:{noRecall:true},
      sealed:{sealAt:at+5},deleted:{},quiet:{quiet:true},alternate:{},frozen:{}};
    for(const [room,opts]of Object.entries(rooms)){
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at,settings) VALUES(?,'direct','',?,?,?,?,?)",
        room,JSON.stringify([id]),at,at,at,JSON.stringify(opts));
      const key='qa_'+room,mid='msg_'+room,hidden=room==='alternate';
      const meta={action:{type:'payreq',askId:key},noMem:room==='quiet'?at:0};
      if(hidden)db.run("INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES('fork',?,1,?)",room,at);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at,turn_id) VALUES(?,?,?,'action','測試單',?,?,?,?)",
        mid,room,id,JSON.stringify(meta),at,room==='deleted'?at+1:null,hidden?'fork':null);
      const active=room==='first';
      db.run("INSERT INTO pay_drafts(id,at,amount,cat,title,char_id,msg_id,status,kind,expires_at,done_at) VALUES(?,?,1,'文具',?,?,?,?,'request',?,?)",
        key,at-864e5,'WALLET_'+room,id,mid,active?'ask':'paid',at+864e5,active?null:at);
    }
    const sample={},args={};
    const note=YWPayAsk.note;
    let current;
    YWPayAsk.note=function(...params){
      const text=note.apply(this,params);
      args[current]=params;
      sample[current]={titles:text.match(/WALLET_\w+/g)||[],len:text.length};
      return text;
    };
    for(const room of Object.keys(rooms)){
      current=room;
      if(room==='frozen')db.setSetting('pay:forTa:'+id,{frozen:true});
      const sender=f.zA(db,id),conv=f.Xn(db,room);
      f.Et(e,{conversationId:room,sender:'user',kind:'text',content:'有什麼新鮮事？'});
      let calls=0;
      e.llm.get=()=>({name:'offline',model:'local',stream:async(req,write)=>{
        if(req.purpose!=='chat')return '';
        ++calls;
        sample[room].context=String(req.context||'').match(/WALLET_\w+/g)||[];
        write('剛在整理書架。');return '剛在整理書架。';
      }});
      await f.Ul(e,{conv,character:sender,live:true,allowActions:true});
      sample[room].calls=calls;
    }
    db.setSetting('pay:forTa:'+id,{frozen:false});
    const times=[];
    for(let r=0;r<11;r++){
      const start=performance.now();
      note(...args.first);
      times.push(performance.now()-start);
    }
    return {median:+times.sort((a,b)=>a-b)[5].toFixed(2),sample,raw:db.get('SELECT count(*) n FROM pay_drafts').n};
  });
  console.log('wallet + 50000',report.median,report.raw,'visible',Object.entries(report.sample).map(([k,v])=>k+'='+v.titles.join('/')).join(' '));
  if(baseline)return;
  assert.equal(report.raw,50008);
  for(const [room,r]of Object.entries(report.sample)){
    const expected=['first','second'].includes(room)?['WALLET_'+room]:[];
    assert.equal(r.calls,1,room);
    assert.deepEqual(r.titles,expected,room);
    assert.deepEqual(r.context,expected,room);
  }
});
