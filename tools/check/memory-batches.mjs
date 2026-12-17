// Called after the real SQLite and memory editor fixtures in memory-correction.
// Test completion order explicitly. No real provider or wall-clock timers.
export async function checkMemoryBatches(page) {
  return page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,f=memProbe,checks={},at=e.now().getTime()-5000;
    const read=room=>f.ta(db,room,null,80);
    const payload=title=>JSON.stringify({thread:title,unresolved_add:[title],facts:[{slot:'location',value:title}]});
    const waits=owner=>db.all('SELECT content FROM unresolved WHERE character_id=? AND closed_at IS NULL',owner).map(x=>x.content);
    const location=owner=>db.get("SELECT value FROM character_fact_suggestions WHERE character_id=? AND slot='location'",owner)?.value;
    const provider=stream=>{e.llm.get=()=>({name:'offline',stream});};
    const source='改為週日 15 時讀書會';
    for(const [tag,invalid] of Object.entries({
      memories:{memories:{}},pending:{unresolved_add:'not an array'},closing:{unresolved_close:{}},
      milestone:{milestones:{}},field:{memories:[{content:'補充資料',state:{value:'stale'}}]},
      base:{thread:123}
    })){
      const owner='malformed_'+tag,room=owner+'_room';
      f.addRoom(owner,room);
      f.memory(owner,owner+'_mem',f.before);
      f.message(room,owner+'_msg',source);
      const data={corrections:[{ref:'c1',quote:source,content:f.after,why:'changed'}],
        unresolved_add:['只寫了一半'],thread:f.after,facts:[{slot:'location',value:'車站'}],...invalid};
      provider(async()=>JSON.stringify(data));
      let failed=false;
      try{await f.u$(e,room,owner,read(room));}catch{failed=true;}
      const rows=f.ywRecallRows(e,owner);
      checks['malformed-'+tag]=!failed&&rows.length===1&&rows[0].content===f.before&&
        waits(owner).length===0&&!f.ywMindThread(e,room)&&!location(owner);
    }
    for(const stage of ['correction','pending','thread','episode','suggestion','record']){
      const owner='atomic_'+stage,room=owner+'_room';
      f.addRoom(owner,room);
      f.memory(owner,owner+'_mem',f.before);
      f.message(room,owner+'_msg',source);
      const data={corrections:[{ref:'c1',quote:source,content:f.after,why:'changed'}],
        thread:f.after,unresolved_add:['要討論的書'],facts:[{slot:'location',value:'新館'}]};
      provider(async()=>JSON.stringify(data));
      const run=db.run;
      let caught=false,triggered=false;
      db.run=function(sql,...args){
        const stop=stage==='correction'&&/^INSERT INTO memories/.test(sql) ||
          stage==='pending'&&/^INSERT INTO unresolved/.test(sql) ||
          stage==='thread'&&/^INSERT INTO threads/.test(sql) ||
          stage==='episode'&&args[0]==='mind:ep:'+room ||
          stage==='suggestion'&&sql.includes('INSERT OR REPLACE INTO character_fact_suggestions') ||
          stage==='record'&&args[0]==='extract:'+room;
        if(!triggered && stop){
          triggered=true;
          throw Error('fixture interrupted write');
        }
        return run.call(this,sql,...args);
      };
      try{await f.u$(e,room,owner,read(room));}catch{caught=true;}finally{db.run=run;}
      const rows=f.ywRecallRows(e,owner);
      checks['rollback-'+stage]=triggered&&caught&&rows.length===1&&rows[0].content===f.before&&
        !f.ywMindThread(e,room)&&waits(owner).length===0&&!location(owner)&&
        !db.getSetting('mind:ep:'+room,null)&&!db.getSetting('extract:'+room,{})?.applied;
      await f.u$(e,room,owner,read(room));
      checks['retry-'+stage]=f.ywRecallRows(e,owner).some(m=>m.content===f.after)&&waits(owner).length===1&&
        f.ywMindThread(e,room)===f.after&&location(owner)==='新館'&&db.getSetting('mind:ep:'+room,[]).length===1;
    }
    {
      const owner='same_batch',room='repeat_room';
      f.addRoom(owner,room);
      f.message(room,'repeat_msg','我明天去新館');
      const gate=Promise.withResolvers();
      let calls=0;
      provider(async()=>{calls++;return gate.promise;});
      const first=f.u$(e,room,owner,read(room)),second=f.u$(e,room,owner,read(room));
      gate.resolve(payload('新館'));
      await Promise.all([first,second]);
      checks.sameRequest=calls===1&&waits(owner).length===1;
      await f.u$(e,room,owner,read(room));
      checks.replayed=calls===1&&waits(owner).length===1;
      db.run('UPDATE messages SET content=?,meta=? WHERE id=?','改去車站',JSON.stringify({edited:at+1000}),'repeat_msg');
      provider(async()=>{calls++;return payload('車站');});
      await f.u$(e,room,owner,read(room));
      checks.revision=calls===2&&f.ywMindThread(e,room)==='車站'&&location(owner)==='車站';
    }
    {
      const owner='order',room='order_room',gate=Promise.withResolvers();
      f.addRoom(owner,room);
      f.message(room,'old_batch','在舊館',{},'user',at);
      f.message(room,'new_batch','在新館',{},'user',at+1000);
      let calls=0;
      provider(async input=>{
        calls++;
        return JSON.stringify(input.messages).includes('在舊館')?gate.promise:payload('新館');
      });
      const older=read(room).filter(m=>m.id==='old_batch');
      const newer=read(room).filter(m=>m.id==='new_batch');
      const late=f.u$(e,room,owner,older);
      await f.u$(e,room,owner,newer);
      gate.resolve(payload('舊館'));
      await late;
      checks.late=f.ywMindThread(e,room)==='新館'&&location(owner)==='新館'&&waits(owner).join()==='新館';
      await f.u$(e,room,owner,older);
      checks.staleJob=calls===2&&f.ywMindThread(e,room)==='新館'&&location(owner)==='新館'&&waits(owner).length===1;
    }
    {
      const owner='clearing',room='clearing_room';
      f.addRoom(owner,room);
      f.message(room,'prior','這是要清空的上一段',{},'user',at);
      const entered=Promise.withResolvers(),release=Promise.withResolvers();
      provider(async()=>{entered.resolve();return release.promise;});
      const action=fetch('/api/conversations/'+room+'/clear',{method:'POST'});
      await entered.promise;
      f.message(room,'arrived','等待模型時剛收到的新訊息',{},owner,at+1000);
      release.resolve(payload('上一段'));
      const res=await action;
      const rows=read(room);
      checks.newArrival=res.ok&&rows.length===1&&rows[0].id==='arrived';
      checks.cursor=(db.getSetting('extract:'+room,{}).since??Infinity)<at+1000;
    }
    for(const scenario of ['edit','owner','sameTime']){
      const owner='clearing_'+scenario,room=owner+'_room';
      f.addRoom(owner,room);
      f.message(room,owner+'_prior','原訊息',{},'user',at);
      const entered=Promise.withResolvers(),release=Promise.withResolvers();
      provider(async()=>{entered.resolve();return release.promise;});
      const action=fetch('/api/conversations/'+room+'/clear',{method:'POST'});
      await entered.promise;
      if(scenario==='edit')db.run('UPDATE messages SET content=?,meta=? WHERE id=?',
        '剛更新的訊息',JSON.stringify({edited:at+300}),owner+'_prior');
      if(scenario==='owner')db.run('UPDATE conversations SET members=? WHERE id=?',JSON.stringify(['painter']),room);
      if(scenario==='sameTime')f.message(room,owner+'_new','同一毫秒的新訊息',{},'user',at);
      release.resolve(payload('原訊息的摘要'));
      await action;
      const rows=read(room);
      checks['clear-'+scenario]=rows.length===1&&rows[0].id===owner+(scenario==='sameTime'?'_new':'_prior')&&
        (db.getSetting('extract:'+room,{})?.since??0)<at;
    }
    return checks;
  });
}
