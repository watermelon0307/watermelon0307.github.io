// Disposable local profile, real request parsing, SQLite and IndexedDB.
// Keep account changes and cancellation independent of download timing.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

async function setup(page) {
  return page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const now=Date.now()-20000;
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('edit_role','編輯測試','custom',?,1,1)",JSON.stringify({proactiveOff:true}));
      db.run("INSERT INTO conversations(id,type,title,members,created_at,last_message_at,last_read_at) VALUES('edit_room','direct','編輯測試',?,1,?,?)",
        JSON.stringify(['edit_role']),now,now);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('edit_msg','edit_room','user','text','原文','{}',?)",now);
    });
    window.requestAction=async(method,path,payload,signal)=>{
      try{
        const r=await fetch('/api/'+path,{method,signal,...payload!==undefined&&{
          headers:{'content-type':'application/json'},body:typeof payload==='string'?payload:JSON.stringify(payload)
        }});
        return [r.status,await r.json()];
      }catch(error){return [error.name]}
    };
    window.edit=(text,signal)=>requestAction('PUT','messages/edit_msg',{text},signal);
    window.saved=()=>db.get("SELECT content,meta FROM messages WHERE id='edit_msg'");
    window.interrupt=async(why,path='messages/edit_msg',method='PUT',body={text:'過期修改'})=>{
      const prior=localStorage.getItem('yowen_session'),original=Request.prototype.text;
      const ctrl=new AbortController();
      let seen=0;
      Request.prototype.text=async function(){
        const text=await original.call(this);
        if(new URL(this.url).pathname==='/api/'+path){
          seen++;
          if(why==='switch') localStorage.setItem('yowen_session',JSON.stringify({id:'u_retired'}));
          else if(why==='pause') document.dispatchEvent(new Event('yw:writer-paused'));
          else ctrl.abort();
        }
        return text;
      };
      try{return [(await requestAction(method,path,body,ctrl.signal))[0],seen]}
      finally{
        Request.prototype.text=original;
        localStorage.setItem('yowen_session',prior);
      }
    };
    return (await requestAction('GET','conversations/edit_room/messages'))[0];
  });
}

async function check(leave) {
  let begin,release,timer,requests=0;
  const started=new Promise(done=>begin=done);
  const hold=new Promise(done=>release=done);
  try{
    await withAngel(async page=>{
      assert.equal(await setup(page),200);
      assert.equal(requests,0,'Normal message pages must not start the history tools');
      if(!leave) {
        const failure=await page.evaluate(()=>edit('失敗的編輯'));
        assert.equal(failure[0],503);
        assert.match(failure[1].error,/再試/);
        assert.equal(await page.evaluate(()=>saved().content),'原文');
      }
      await page.evaluate(()=>{
        window.stopEdit=new AbortController();
        window.readOne=requestAction('GET','messages/edit_msg');
        window.changing=edit('修改後');
        window.cancelledEdit=edit('取消的編輯',stopEdit.signal);
      });
      await Promise.race([started,new Promise((_,bad)=>{timer=setTimeout(()=>bad(Error('missing module')),15000)})]);
      clearTimeout(timer);
      const stopped=await page.evaluate(async()=>{
        stopEdit.abort();
        let id;
        try{return await Promise.race([cancelledEdit,new Promise(done=>{id=setTimeout(()=>done(['pending']),2800)})])}
        finally{clearTimeout(id)}
      });
      assert.ok([499,'AbortError'].includes(stopped[0]),JSON.stringify(stopped));
      assert.equal(await page.evaluate(()=>saved().content),'原文');
      if(leave==='switch')await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_new'})));
      if(leave==='pause')await page.evaluate(()=>document.dispatchEvent(new Event('yw:writer-paused')));
      release();
      const response=await page.evaluate(()=>Promise.all([readOne,changing]));
      assert.deepEqual(response.map(x=>x[0]),leave?[409,409]:[200,200]);
      if(leave) {
        assert.ok(response.every(x=>Object.keys(x[1]).every(k=>k==='code'||k==='error')));
        assert.equal(await page.evaluate(()=>saved().content),'原文');
      } else {
        const prior=await page.evaluate(()=>saved());
        assert.equal(prior.content,'修改後');
        assert.equal(JSON.parse(prior.meta).original,'原文');
        const bad=await page.evaluate(async()=>{
          const result=[];
          for(const body of ['{','null','[]','123'])result.push((await requestAction('PUT','messages/edit_msg',body))[0]);
          return result;
        });
        assert.deepEqual(bad,[400,400,400,400]);
        const result=await page.evaluate(async()=>{
          const out=[];
          for(const [suffix,method] of [
            ['conversations/edit_room/channels'],['conversations/edit_room/move'],
            ['conversations/edit_room/history'],['conversations/edit_room/insert'],
            ['conversations/edit_room/memorize'],['conversations/edit_room/unseal'],
            ['messages/edit_msg/choice'],['messages/edit_msg/ooc'],['messages/edit_msg/react'],
            ['messages/edit_msg/remember'],['messages/edit_msg/seal'],
            ['messages/edit_msg/files','PUT'],['messages/edit_msg/transcript','PUT'],
            ['messages/edit_msg/flag'],['messages/edit_msg','PUT']
          ])out.push([suffix,...await interrupt('abort',suffix,method||'POST',{text:'過期修改',noMem:true})]);
          return out;
        });
        for(const [route,status,reads] of result){
          assert.equal(reads,1,route);
          assert.ok([499,'AbortError'].includes(status),route+' '+status);
        }
        for(const reason of ['switch','pause']) {
          const late=await page.evaluate(why=>interrupt(why),reason);
          assert.deepEqual(late,[409,1],reason);
        }
        assert.deepEqual(await page.evaluate(()=>saved()),prior);
        assert.equal((await page.evaluate(()=>edit('第二次修改')))[0],200);
        await page.evaluate(()=>__yuwenLocal.flush());
        const after=await page.evaluate(()=>saved());
        assert.equal(after.content,'第二次修改');
        assert.equal(JSON.parse(after.meta).original,'原文');
      }
      assert.equal(await page.evaluate(()=>sim.calls),0);
      assert.equal(requests,leave?1:2);
    },undefined,async page=>{
      await page.route('**/yw-history-routes.mjs*',async route=>{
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
console.log('✓ Shared history tools load on demand. Late edits, cancelled bodies and interrupted imports leave the message unchanged.');
