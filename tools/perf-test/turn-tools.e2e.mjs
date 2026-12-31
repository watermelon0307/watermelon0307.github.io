// Use real local tools in a disposable SQLite profile with a controlled
// provider. Sources may change, but a second user message never becomes
// the source or portrait of the previous request.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';
await withPromptFixture(async(page,baseline)=>{
  const report=await page.evaluate(async()=>{
    const f=promptTest,e=YWVecMemApp,{db}=e,{id,at}=f;
    const rows={};
    for(const task of ['pending','recalled','edit','erase','silence','portrait','sealed','toolAfter','hang']){
      const cid='waiting_'+task;
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
        cid,JSON.stringify([id]),at,at,at);
      const post=(content,kind='text',meta={})=>f.Et(e,{conversationId:cid,sender:'user',kind,content,meta});
      const name='模型飛機展覽_'+task;
      if(task==='portrait')post('/uploads/already-shared.png','image');
      if(task==='sealed'){
        const before=post('/uploads/before-seal.png','image');
        db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify({sealAt:before.createdAt}),cid);
      }
      const source=post(task==='portrait'||task==='sealed'?'那張圖呢？':name,'text',task==='silence'?{noMem:true}:{});
      const conv=f.Xn(db,cid,'route'),character=f.zA(db,id);
      let selected,aborted=false,reason='',callback,response,invoked=0,done=false;
      const attempt=async tool=>{
        try{response=await tool.run({content:name});}catch(error){reason=error.ywCode||error.name}
      };
      e.llm.get=()=>({name:'offline',model:'local',tools:true,stream:async(req,write,hooks)=>{
        if(req.purpose!=='chat')return '';
        invoked++;
        if(task==='hang'){
          req.signal?.addEventListener('abort',()=>{aborted=true},{once:true});
          document.dispatchEvent(new Event('yw:writer-paused'));
          // Ignore the signal on purpose. The client must still release the turn.
          return new Promise(resolve=>{callback=()=>{write('過期回覆');resolve('過期回覆')}});
        }
        selected=req.tools.find(t=>t.name===(['portrait','sealed'].includes(task)?'set_my_avatar':'remember'));
        if(!selected)throw Error('test setup: tool unavailable');
        if(task==='pending')post('我剛送了下一則');
        if(task==='portrait')post('/uploads/not-part-of-this-turn.png','image');
        if(task==='recalled')db.run('UPDATE messages SET meta=? WHERE id=?','{"recalled":true}',source.id);
        if(task==='edit')db.run("UPDATE messages SET content='更新後' WHERE id=?",source.id);
        if(task==='erase')db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),source.id);
        if(task==='toolAfter')callback=()=>attempt(selected);
        else await attempt(selected);
        write('看看天氣。');return '看看天氣。';
      }});
      const run=f.Ul(e,{conv,character,live:true,allowActions:false}).then(()=>{done=true});
      if(task==='hang'){
        let timer;
        await Promise.race([run,new Promise(resolve=>{timer=setTimeout(resolve,1500)})]);
        clearTimeout(timer);
      }else await run;
      const released=done;
      if(callback)await callback();
      await run;
      const saved=db.get("SELECT source_message_id AS mid FROM memories WHERE content=? AND character_id=?",name,id);
      const avatar=db.get("SELECT avatar FROM characters WHERE id=?",id)?.avatar;
      rows[task]={used:!!selected,reason,saved:!!saved,original:saved?.mid===source.id,
        own:avatar==='/uploads/already-shared.png',failed:response?.isError===true,
        invoked,released,aborted,late:!!db.get("SELECT 1 FROM messages WHERE conversation_id=? AND content='過期回覆'",cid)};
    }
    return rows;
  });
  console.log('turn tools',JSON.stringify(report));
  if(baseline)return;
  for(const [task,r]of Object.entries(report)){
    assert.equal(r.invoked,1,task);
    assert.equal(r.released,true,task);
    assert.equal(r.late,false,task);
    if(task!=='hang')assert.equal(r.used,true,task);
    assert.equal(r.saved,task==='pending',task);
  }
  assert.equal(report.pending.original,true);
  for(const task of ['recalled','edit','erase'])assert.equal(report[task].reason,'source_changed',task);
  assert.equal(report.portrait.own,true);
  assert.equal(report.sealed.failed,true);
  assert.equal(report.sealed.own,true);
  assert.equal(report.silence.failed,true);
  assert.equal(report.toolAfter.reason,'AbortError');
  assert.equal(report.hang.aborted,true);
});
