// Disposable local profile, real request parsing, SQLite and IndexedDB.
// Keep account changes and cancellation independent of download timing.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

async function setup(page) {
  return page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const now=Date.now()-20000;
    db.tx(()=>{
      // An archived group with no available actors must never start inference.
      db.run("INSERT INTO conversations(id,type,title,members,created_at,last_message_at,last_read_at) VALUES('story','group','讀書會',?,1,?,?)",
        JSON.stringify(['archived']),now,now);
    });
    window.requestAction=async(method,path,payload,signal)=>{
      try{
        const r=await fetch('/api/'+path,{method,signal,...payload!==undefined&&{
          headers:{'content-type':'application/json'},body:typeof payload==='string'?payload:JSON.stringify(payload)
        }});
        return [r.status,await r.json()];
      }catch(error){return [error.name]}
    };
    window.sendAction=(path,body,signal)=>requestAction('POST','conversations/story/'+path,body,signal);
    window.reply={type:'sticker',sticker:'測試貼圖'};
    window.note={note:'討論第一章',system:'讀書會開始',operationId:'book_event_0101'};
    window.saved=()=>db.all("SELECT sender,kind,content FROM messages WHERE conversation_id='story' ORDER BY created_at,rowid");
    window.leave=why=>{
      if(why==='switch') localStorage.setItem('yowen_session',JSON.stringify({id:'u_retired'}));
      if(why==='pause') document.dispatchEvent(new Event('yw:writer-paused'));
      if(why==='move') db.run("UPDATE conversations SET members=? WHERE id='story'",JSON.stringify(['other']));
    };
    window.interrupt=async(why,path,body)=>{
      const prior=localStorage.getItem('yowen_session'),original=Request.prototype.text;
      const ctrl=new AbortController();
      let seen=0;
      Request.prototype.text=async function(){
        const text=await original.call(this);
        if(new URL(this.url).pathname==='/api/conversations/story/'+path){
          seen++;
          if(why==='abort') ctrl.abort();
          else leave(why);
        }
        return text;
      };
      try{return [(await sendAction(path,body,ctrl.signal))[0],seen]}
      finally{
        Request.prototype.text=original;
        localStorage.setItem('yowen_session',prior);
        db.run("UPDATE conversations SET members=? WHERE id='story'",JSON.stringify(['archived']));
      }
    };
    return (await requestAction('GET','conversations/story/messages'))[0];
  });
}

async function bodies(page,rows){
  const data=await page.evaluate(async()=>{
    const codes=[];
    for(const reason of ['abort','switch','pause','move']) {
      codes.push(await interrupt(reason,'action',reply));
      codes.push(await interrupt(reason,'event',{...note,operationId:'interrupted_event_'+reason}));
    }
    return {codes,rows:saved().length};
  });
  assert.deepEqual(data,{codes:Array.from({length:8},(_,i)=>[i<2?499:409,1]),rows});
}

async function check(leave) {
  let begin,release,timer,requests=0;
  const started=new Promise(done=>begin=done);
  const hold=new Promise(done=>release=done);
  try{
    await withAngel(async page=>{
      assert.equal(await setup(page),200);
      assert.equal(requests,0,'Normal message pages must not start the group tools');
      if(!leave) {
        const failure=await page.evaluate(()=>sendAction('action',reply));
        assert.equal(failure[0],503);
        assert.match(failure[1].error,/再試/);
        assert.deepEqual(await page.evaluate(()=>saved()),[]);
      }
      await page.evaluate(()=>{
        window.ctrl=new AbortController();
        window.one=sendAction('action',reply);
        window.two=sendAction('event',note);
        window.cancelled=sendAction('action',reply,ctrl.signal);
      });
      await Promise.race([started,new Promise((_,bad)=>{timer=setTimeout(()=>bad(Error('missing module')),15000)})]);
      clearTimeout(timer);
      const stopped=await page.evaluate(async()=>{
        ctrl.abort();
        let id;
        try{return await Promise.race([cancelled,new Promise(done=>{id=setTimeout(()=>done(['pending']),2800)})])}
        finally{clearTimeout(id)}
      });
      assert.ok([499,'AbortError'].includes(stopped[0]),JSON.stringify(stopped));
      assert.deepEqual(await page.evaluate(()=>saved()),[]);
      if(leave)await page.evaluate(why=>window.leave(why),leave);
      else await page.evaluate(()=>YWVecMemApp.db.run("UPDATE conversations SET title='共讀小組' WHERE id='story'"));
      release();
      const response=await page.evaluate(()=>Promise.all([one,two]));
      assert.deepEqual(response.map(x=>x[0]),leave?[409,409]:[200,200]);
      if(leave) {
        assert.ok(response.every(x=>Object.keys(x[1]).every(k=>k==='code'||k==='error')));
        assert.deepEqual(await page.evaluate(()=>saved()),[]);
      } else {
        assert.deepEqual(await page.evaluate(async()=>await sendAction('event',note)),[200,{ok:true,duplicate:true}]);
        const rows=await page.evaluate(()=>saved());
        assert.deepEqual(rows.map(m=>m.kind).sort(),['sticker','system']);
        const bad=await page.evaluate(async()=>{
          const result=[];
          for(const body of ['{','null','[]','123'])
            for(const path of ['action','event'])result.push((await sendAction(path,body))[0]);
          return result;
        });
        assert.deepEqual(bad,Array(8).fill(400));
        await bodies(page,rows.length);
        await page.evaluate(()=>__yuwenLocal.flush());
        assert.deepEqual(await page.evaluate(()=>saved()),rows);
      }
      assert.equal(await page.evaluate(()=>sim.calls),0);
      assert.equal(requests,leave?1:2);
    },undefined,async page=>{
      await page.route('**/yw-action-routes.mjs*',async route=>{
        requests++;
        if(!leave && requests===1)return route.fulfill({status:503,body:'unavailable'});
        begin();
        await hold;
        return route.continue();
      });
    });
  }finally{clearTimeout(timer);release()}
}
await check(false);
await check('switch');
await check('pause');
await check('move');
console.log('✓ Chat actions and group events share one lazy module. Cancelled, paused or retargeted sends make no writes or model calls.');
