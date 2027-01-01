// Race local SQLite statistics with a preview, another reader and profile
// changes. Only the scheduler is controlled. Every call uses the real router.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const report=await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp, at=new Date(now());
    at.setHours(12,0,0,0);
    db.tx(()=>{
      for(const id of ['preview','exact','cancel','switch','move','edit','both','parallel','another']){
        db.run("INSERT INTO conversations(id,type,title,members,created_at,last_message_at,last_read_at) VALUES(?,'direct','',?,1,?,?)",
          id,JSON.stringify(['reader']),+at,+at);
        // Same timestamp, including a full first page of imported messages.
        db.run(`WITH RECURSIVE n(v) AS (VALUES(0) UNION ALL SELECT v+1 FROM n WHERE v<4096)
          INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at)
          SELECT ?||v,?,'user','text','test',CASE WHEN v<2048 THEN '{"imported":true}' ELSE '{}' END,? FROM n`,
          id+'_',id,+at);
      }
    });
    const results={},get=db.get;
    const oldScheduler=Object.getOwnPropertyDescriptor(window,'scheduler');
    const oldNow=Object.getOwnPropertyDescriptor(performance,'now');
    const time=performance.now.bind(performance);
    const session=localStorage.getItem('yowen_session');
    const stats=new Map();
    const reads=id=>stats.get(id)||0;
    let hold, delay=0;
    const restore=(obj,k,old)=>{ if(old)Object.defineProperty(obj,k,old);else delete obj[k]; };
    const read=async(id,preview=false,ctrl)=>{
      const response=await fetch('/api/conversations/'+id+'/days?view=affection&today=1'+(preview?'&preview=1':''),{signal:ctrl?.signal});
      const data=await response.json();
      return [response.status,data.today??null,data.characterId??null];
    };
    const pause=id=>{
      let begin,release;
      const started=new Promise(resolve=>begin=resolve);
      const pending=new Promise(resolve=>release=resolve);
      hold={id,begin,pending};
      return {started,release};
    };
    async function race(id,fn,preview=false,ctrl){
      const gate=pause(id);
      let timer;
      try{
        const first=read(id,preview,ctrl);
        try{
          await Promise.race([gate.started,new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(Error('Did not yield '+id)),4000);
          })]);
          await fn();
        }finally{gate.release()}
        return await first;
      }finally{clearTimeout(timer)}
    }
    try {
      // One deterministic scheduling boundary after the first index slice.
      Object.defineProperty(performance,'now',{configurable:true,value:()=>time()+delay});
      Object.defineProperty(window,'scheduler',{configurable:true,value:{
        yield(){
          if(!hold?.ready)return Promise.resolve();
          const target=hold;hold=null;
          target.begin();return target.pending;
        }
      }});
      db.get=function(sql,id){
        const result=get.apply(this,arguments);
        if(/FROM messages m/.test(sql)){
          stats.set(id,reads(id)+1);
          if(hold?.id===id && /count\(\*\) n/.test(sql)){
            hold.ready=true; delay+=12;
          }
        }
        return result;
      };
      const early=await race('parallel',async()=>{await read('another')});
      const recorded=reads('another');
      results.parallel={early,other:await read('another'),extra:reads('another')-recorded};
      let exact;
      const older=await race('preview',async()=>{exact=await read('preview')},true);
      const done=reads('preview');
      db.run('UPDATE messages SET content=? WHERE id=?','edited','another_2048');
      results.preview={older,exact,later:await read('preview'),extra:reads('preview')-done};
      // Converting a generated reply in another conversation to voice must
      // not evict a large count here. Invalidate the affected room itself.
      {
        const before=reads('preview');
        db.run("UPDATE messages SET kind = ?, meta = ? WHERE id = ?",'voice','{"recalled":true}','another_2048');
        const current=await read('preview');
        const extra=reads('preview')-before;
        const modified=await read('another');
        results.voice={current,extra,modified};
      }
      // A second full request should share work, even if the first observer
      // goes away. Cancelling every observer must still stop further slices.
      for(const id of ['exact','cancel','both']){
        const a=new AbortController(),b=new AbortController();
        let second,extra;
        const first=await race(id,async()=>{
          const start=reads(id);
          second=read(id,false,b);
          // Let the request enter the local route before releasing the first.
          await new Promise(resolve=>setTimeout(resolve,20));
          extra=reads(id)-start;
          if(id!=='exact')a.abort();
          if(id==='both')b.abort();
        },false,a);
        const pair=[first,await second];
        results[id]={pair,extra,count:reads(id)};
      }
      results.edit=await race('edit',()=>db.run('UPDATE messages SET meta=? WHERE id=?','{"recalled":true}','edit_2048'));
      results.move=await race('move',()=>db.run('UPDATE conversations SET members=? WHERE id=?','["someone_else"]','move'));
      results.switch=await race('switch',()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_different'})));
      return results;
    }finally{
      db.get=get;restore(window,'scheduler',oldScheduler);restore(performance,'now',oldNow);
      localStorage.setItem('yowen_session',session);
    }
  });
  console.log('Day query races',JSON.stringify(report));
  const ok=[200,2049,'reader'],stop=[499,null,null],changed=[409,null,null];
  assert.deepEqual(report.preview.exact,ok);
  assert.deepEqual(report.preview.later,ok);
  assert.equal(report.preview.extra,0,'a late preview cannot replace an exact count');
  assert.deepEqual(report.parallel,{early:ok,other:ok,extra:0});
  assert.deepEqual(report.voice,{current:ok,extra:0,modified:[200,2048,'reader']});
  assert.deepEqual(report.exact.pair,[ok,ok]);
  assert.deepEqual(report.cancel.pair,[stop,ok]);
  assert.deepEqual(report.both.pair,[stop,stop]);
  for(const r of [report.exact,report.cancel,report.both])assert.equal(r.extra,0);
  assert.equal(report.cancel.count,report.exact.count);
  assert.equal(report.both.count,2);
  assert.deepEqual(report.edit,[200,2048,'reader']);
  assert.deepEqual(report.move,changed);
  assert.deepEqual(report.switch,changed);
});
