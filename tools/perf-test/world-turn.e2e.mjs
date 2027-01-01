// A loopback SQLite profile. No provider, external requests or real billing.
// Time is reported for comparison only and never used as a pass threshold.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async(page,baseline)=>{
  const report=await page.evaluate(async baseline=>{
    const e=YWVecMemApp,{db}=e,f=promptTest,{id,at}=f;
    const cid='room_1';
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
      cid,JSON.stringify([id]),at+150,at+150,at);
    const entry=(id,content,extra={})=>({id,title:id,enabled:true,constant:true,order:1,content,...extra});
    const title='月台已經改到北岸',privateNote='其他世界的資料';
    const denied=Array.from({length:1800},(_,i)=>entry('other-'+i,privateNote+'標記'.repeat(140),{
      regex:true,constant:false,keys:'北岸',character:'reader_2'}));
    const scope=[...denied,
      entry('closed',privateNote,{chapter:2}),entry('elsewhere',privateNote,{line:'elsewhere'}),
      entry('dream',privateNote,{dream:'another'}),entry('deleted',privateNote,{deleted:true})];
    const world=(revision,regex=false)=>({revision,budget:900,books:[
      {id:'mine',enabled:true,character:id,chapter:1,entries:[
        entry('local',title,regex?{regex:true,keys:'北岸',constant:false,note:privateNote}:{}),...scope]},
      {id:'foreign',enabled:true,conversation:'room_2',entries:[entry('secret',privateNote)]},
      {id:'public',enabled:true,conversation:'group',entries:[entry('shared',title),...denied]}
    ]});
    const NativeWorker=window.Worker, seen=[],calls=[];
    let pendingEdit;
    window.Worker=class extends NativeWorker{
      constructor(url,opts){
        super(url,opts);
        if(!String(url).includes('/world-engine.js'))return;
        const post=this.postMessage.bind(this);
        this.postMessage=(payload,...other)=>{
          const raw=JSON.stringify(payload);
          seen.push({chars:raw.length,private:raw.includes(privateNote)});
          if (pendingEdit) {const task=pendingEdit;pendingEdit=null;task();}
          return post(payload,...other);
        };
      }
    };
    const input=()=>f.Et(e,{conversationId:cid,sender:'user',content:'北岸今天開放嗎？'});
    const turnKey='world.turn:'+JSON.stringify([cid,id]);
    const run=async(mode,revision)=>{
      db.setSetting('world.studio',world(revision,mode!=='plain'));
      db.setSetting('world.hits.v1',[]);
      db.setSetting(turnKey,{});
      const last=input();
      const actor=f.zA(db,id),conv=f.Xn(db,cid);
      actor.data.alive={...actor.data.alive,recall:0};
      let sent=null;
      const pos=seen.length;
      const edit=()=>db.setSetting('world.studio',{revision:revision+1,budget:0,books:[]});
      const remove=()=>db.run("UPDATE messages SET deleted_at=? WHERE id=?",Date.now(),last.id);
      if(mode==='remove')pendingEdit=remove;
      if(mode==='recall')pendingEdit=()=>db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify({recalled:true}),last.id);
      if(mode==='rewrite')pendingEdit=()=>db.run("UPDATE messages SET content=? WHERE id=?",'南邊呢？',last.id);
      if(mode==='pre')pendingEdit=edit;
      if(mode==='raw')pendingEdit=()=>db.raw.db.run(
        "UPDATE settings SET value=? WHERE key='world.studio'",[JSON.stringify({revision,books:[]})]);
      if(mode==='seal')pendingEdit=()=>db.run(
        "UPDATE conversations SET settings=? WHERE id=?",JSON.stringify({sealAt:Date.now()}),cid);
      if(mode==='peer')pendingEdit=()=>db.run(
        "UPDATE conversations SET members=? WHERE id=?",JSON.stringify(['reader_2']),cid);
      if(mode==='benign')pendingEdit=()=>{
        db.setSetting('other.setting','unrelated');
        db.raw.exportSnapshot();
      };
      e.llm.get=()=>({name:'offline',model:'local',stream:async(body,write)=>{
        if(body.purpose!=='chat')return '';
        const data=JSON.stringify(body.messages);
        sent={hit:data.includes(title),private:data.includes(privateNote)};
        if(mode==='during')edit();
        if(mode==='afterRemove')remove();
        const text='我們可以先確認地圖。';
        write(text);return text;
      }});
      const start=performance.now();
      const lines=await f.Ul(e,{live:true,conv,character:actor,allowActions:false});
      calls.push({mode,ms:Math.round(performance.now()-start),sent,workers:seen.slice(pos),
        hits:db.getSetting('world.hits.v1',[]).map(r=>r.id),
        saved:db.getSetting(turnKey,{})?.revision??null,
        explained:!!lines?.some(m=>m.kind==='system'&&m.content.includes('世界書'))});
      if(mode==='seal'||mode==='peer')
        db.run("UPDATE conversations SET settings='{}',members=? WHERE id=?",JSON.stringify([id]),cid);
    };
    try{
      for(const [i,k] of ['plain','regex','pre','during'].entries())await run(k,i*2+1);
      if(!baseline){
        for(const [i,k] of ['raw','seal','peer','benign','remove','recall','rewrite','afterRemove'].entries())await run(k,20+i);
      }
      const group={id:'group',settings:{}},data=world(10);
      db.setSetting('world.studio',data);
      const pos=seen.length, start=performance.now();
      const pending=f.ywGroupBooks(e,group,[{kind:'text',sender:'user',content:'搭車'}],'turn',false);
      // Saving in the middle of an asynchronous lookup resets SQLite's
      // change counter. Check again before applying the rule, then avoid
      // re-reading a large book as additional speakers take their turns.
      if(!baseline)db.raw.exportSnapshot();
      const task=await pending;
      const elapsed=Math.round(performance.now()-start);
      const list=[{role:'user',content:'搭車'}];
      task.apply(list);
      const sample=JSON.stringify(list);
      const mark=performance.now();
      let checked=0,readbacks=0;
      const get=db.get;
      db.get=function(sql,k,...args){
        if(k==='world.studio')readbacks++;
        return get.call(this,sql,k,...args);
      };
      try{
        for(let i=0;i<32;i++){
          if(i%8===0)db.setSetting('other.setting',i);
          if(task.current())checked++;
        }
      }finally{db.get=get}
      const checkMs=Math.round(performance.now()-mark);
      db.setSetting('world.studio',{revision:11,books:[]});
      task.save();
      const after=task.current();
      db.setSetting('world.studio',data);
      const restored=task.current();
      if(!baseline){
        const target=[{role:'user',content:'不應加入已撤回的資料'}];
        if(task.apply(target)!==false||JSON.stringify(target).includes(title))
          throw Error('a revoked rule reached the group prompt');
      }
      let trigger,rollback;
      if(!baseline){
        const open=()=>f.ywGroupBooks(e,group,[],'turn',false);
        const old=await open();
        db.raw.db.run(`CREATE TEMP TRIGGER world_test AFTER UPDATE ON settings
          WHEN NEW.key='other.setting'
          BEGIN UPDATE settings SET value='{"books":[],"revision":10}' WHERE key='world.studio'; END`);
        try{
          db.setSetting('other.setting','changed');
          trigger=old.current();
        }finally{db.raw.db.run('DROP TRIGGER IF EXISTS world_test')}
        db.setSetting('world.studio',data);
        const ok=await open();
        try{
          db.tx(()=>{
            db.setSetting('world.studio',{books:[]});
            throw Error('test rollback');
          });
        }catch(err){if(err.message!=='test rollback')throw err}
        rollback=ok.current();
      }
      let prior,revoked;
      if(!baseline){
        const gid='room_news';
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'group','',?,?,?,?)",
          gid,JSON.stringify([id]),at+150,at+150,at);
        const source=f.Et(e,{conversationId:gid,sender:'user',kind:'voice',content:'原始錄音',meta:{transcript:'搭車'}});
        const data={revision:31,books:[{enabled:true,conversation:gid,
          entries:[entry('shared',title,{constant:false,keys:'搭車'})]}]};
        db.setSetting('world.studio',data);
        const room=await f.ywGroupBooks(e,{id:gid,settings:{}},[source],'news',false);
        const prompt=[];
        room.apply(prompt);
        prior=room.current()&&JSON.stringify(prompt).includes(title);
        db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify({transcript:'看書'}),source.id);
        revoked=!room.current();
      }
      return {calls,group:{workers:seen.slice(pos),hit:sample.includes(title),private:sample.includes(privateNote),
        checked,readbacks,after,restored,trigger,rollback,prior,revoked,saved:!!db.getSetting('world.turn:'+JSON.stringify(['group','group']),null),elapsed,checkMs}};
    }finally{window.Worker=NativeWorker}
  },baseline);
  console.log('world scope',JSON.stringify(report));
  const [plain,regex,pre,during,raw,seal,peer,benign,remove,recall,rewrite,afterRemove]=report.calls;
  for(const row of [plain,regex]){
    assert.deepEqual(row.sent,{hit:true,private:false});
    assert.deepEqual(row.hits,['local']);
  }
  if(!baseline){
    assert.equal(plain.workers.length,0,'hidden patterns must not start a worker');
    assert.equal(regex.workers.length,1,'eligible regex stays isolated');
    assert.equal(regex.workers[0].private,false);
    assert.ok(regex.workers[0].chars<3000);
    assert.equal(pre.sent,null,'editor revoked the rule while the worker was running');
    assert.ok(pre.explained);
    assert.deepEqual(during.sent,{hit:true,private:false});
    for(const row of [raw,seal,peer,remove,recall,rewrite]){
      assert.equal(row.sent,null,row.mode);
      assert.ok(row.explained,row.mode);
    }
    assert.deepEqual(benign.sent,{hit:true,private:false});
    assert.deepEqual(benign.hits,['local']);
    assert.equal(report.group.readbacks,0);
    assert.equal(report.group.restored,false);
    assert.equal(report.group.trigger,false);
    assert.equal(report.group.rollback,true);
    assert.deepEqual(afterRemove.sent,{hit:true,private:false});
    assert.equal(report.group.prior,true);
    assert.equal(report.group.revoked,true);
    for(const row of [pre,during,raw,seal,peer,remove,recall,rewrite,afterRemove]){
      assert.deepEqual(row.hits,[]);
      assert.equal(row.saved,null);
    }
    assert.deepEqual(report.group.workers,[]);
  }
  assert.equal(report.group.checked,32);
  assert.equal(report.group.after,false);
  assert.equal(report.group.saved,false);
  assert.equal(report.group.hit,true);
  assert.equal(report.group.private,false);
});
