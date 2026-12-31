// Exercise an empty IndexedDB preview with the same SQLite, profile and
// abort signal as the chat adapter. No remote embedding provider.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async(page,baseline)=>{
  const summary=await page.evaluate(async()=>{
    const V=YWVecMem,app=YWVecMemApp,{db}=app,{at}=promptTest;
    WarmthFluid.save({mode:'fast',preload:true,lowMemory:false,saveData:false});
    V.setCfg({mode:'local'});
    const read=IDBObjectStore.prototype.getAll;
    let reads=0,block;
    IDBObjectStore.prototype.getAll=function(...args){
      if(this.name==='v' && this.transaction.db.name.includes('warmth-vecmem')){
        reads++;
        if(block){block=false;throw Error('index unavailable')}
      }
      return read.apply(this,args);
    };
    const result={};
    try{
      for(const test of ['claim','stop','switch','deny','damaged','restricted','multiple','error','eco','newMemory','expire']){
        const cid='preview_'+test,room='room_'+test;
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          cid,'讀者',JSON.stringify({proactiveOff:true}),at,at);
        db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?,?)",
          room,JSON.stringify(test==='multiple'?[cid,'other']:[cid]),
          test==='damaged'?'{':JSON.stringify({noRecall:test==='restricted'}),at,at,at);
        db.run("WITH RECURSIVE n(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM n WHERE v<2050) "+
          "INSERT INTO messages(id,conversation_id,created_at,sender,content,kind,meta) "+
          "SELECT ?||'_'||v,?,?+v,'user','散步','text','{}' FROM n",room,room,at);
        const ctl=new AbortController();
        const begin=reads;
        block=test==='error';
        const found=await V.prepare(room,ctl.signal);
        const first=reads-begin;
        if(test==='stop')ctl.abort();
        if(test==='switch')db.run('UPDATE conversations SET members=? WHERE id=?','["other"]',room);
        if(test==='deny'){V.setEnabled(cid,false);V.setEnabled(cid,true);}
        if(test==='eco')WarmthFluid.save({mode:'eco'});
        if(test==='newMemory')
          db.run("INSERT INTO memories(id,character_id,kind,content,importance,created_at) VALUES(?,?,'fact',?,4,?)",
            'pref_'+cid,cid,'植物園的黃花風鈴木已經開花',at);
        let got=0;
        const clock=Date.now;
        if(test==='expire')Date.now=()=>clock()+60000;
        try{
          if(!['restricted','multiple','damaged'].includes(test)){
            const hits=await V.search(cid,'植物園的黃花風鈴木已經開花',{conversation:room});
            got=hits.length;
          }
        }finally{Date.now=clock}
        result[test]={first,next:reads-begin-first,found,got};
        ctl.abort();
        // Deliberately trim other demand maps between independent profiles.
        WarmthFluid.save({mode:'eco',lowMemory:true,preload:false});
        WarmthFluid.save({mode:'fast',preload:true,lowMemory:false,saveData:false});
      }
    }finally{
      IDBObjectStore.prototype.getAll=read;
    }
    return result;
  });
  console.log('empty preview',JSON.stringify(summary));
  if(baseline)return;
  for(const k of ['claim','stop','switch','deny','error','eco','newMemory','expire']){
    assert.equal(summary[k].first,1,k);
    assert.equal(summary[k].found,false,k);
    assert.equal(summary[k].next,['claim','newMemory'].includes(k)?0:1,k);
  }
  for(const k of ['damaged','restricted','multiple'])assert.equal(summary[k].first,0,k);
  assert.equal(summary.newMemory.got,1);
});
