// A provider that deliberately ignores cancellation. All writes land only
// in a disposable SQLite profile. No user accounts or paid calls.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async(page,baseline)=>{
  const result=await page.evaluate(async()=>{
    const f=promptTest,{Et,Ul,id,at,Xn,zA,UhA}=f,e=YWVecMemApp,{db}=e;
    const rows={},owner=localStorage.getItem('yowen_session');
    const wait=ms=>new Promise(done=>setTimeout(done,ms));
    const first='先把今天的記錄整理好。',late='過期的回覆不可出現。';
    const actor=db.get('SELECT data,name FROM characters WHERE id=?',id);
    const change=(patch)=>db.run('UPDATE characters SET data=? WHERE id=?',
      JSON.stringify({...JSON.parse(actor.data),...patch}),id);
    const cases=['plain','partial','failed','before','reset','during','after','switch','pause',
      'roleRename','roleBlocked','roleVoice','rolePrefs','roleLate','roleRaw','roleUnrelated','late','lateFailure','extra','chapter','checkpoint','idle'];
    for(const test of cases){
      const cid='livecheck_'+test;
      const mode=['chapter','checkpoint'].includes(test)?'novel':'chat';
      const settings={mode};
      db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?,?)",
        cid,JSON.stringify([id]),JSON.stringify(settings),at,at,at);
      Et(e,{conversationId:cid,sender:'user',kind:'text',content:'我們該從哪裡開始？'});
      const conv=Xn(db,cid,'route'),character=zA(db,id);
      const messages=()=>db.all("SELECT kind,content FROM messages WHERE conversation_id=? AND sender<>'user' ORDER BY created_at,rowid",cid);
      let calls=0,hit=0,signal,flushed=-1,reads=0,lateCallback;
      const before=e.bus.publish;
      const revoke=()=>{
        hit++;
        if(test==='switch')localStorage.setItem('yowen_session',JSON.stringify({id:'u_other'}));
        else if(test==='pause')document.dispatchEvent(new Event('yw:writer-paused'));
        else if(test==='roleRename')db.run("UPDATE characters SET name='已改名' WHERE id=?",id);
        else if(test==='roleBlocked')change({blocked:{at:Date.now()}});
        else if(test==='roleVoice'||test==='roleLate')change({persona:'人物資料已變更'});
        else if(test==='rolePrefs')change({memoryPrefs:{longTerm:false}});
        else if(test==='roleRaw')db.raw.db.run("UPDATE characters SET name='重匯的新角色' WHERE id=?",[id]);
        else if(test==='roleUnrelated')change({banner:'改了背景'});
        else UhA(e);
      };
      e.bus.publish=function(ev){
        if(ev.type==='typing'&&ev.on&&ev.conversationId===cid&&!hit&&
            ['before','roleRename','roleUnrelated','roleBlocked','roleVoice','rolePrefs','roleRaw'].includes(test))revoke();
        return before.call(this,ev);
      };
      e.llm.get=()=>({name:'offline',model:'local',stream:async(req,write,hooks)=>{
        if(req.purpose!=='chat')return '';
        calls++;
        signal=req.signal;
        lateCallback=()=>{write('\n'+late+'\n');hooks?.onTool?.('lookup',{},{chip:'過期工具'});};
        if(test==='failed')throw Error('network');
        if(test==='idle'){
          // Wait just long enough for the abort listener. Do not require
          // the client to wait for an uncooperative provider to finish.
          revoke();
          await wait(20);
          write(late);return late;
        }
        if(['reset','switch','pause','chapter','roleLate'].includes(test)){
          revoke();
          write(late+'\n');return late;
        }
        if(['during','checkpoint','after','lateFailure'].includes(test)){
          write(first+'\n');
          if(test==='after'){
            for(let i=0;i<200&&!messages().length;i++)await wait(10);
          }
          flushed=messages().length;
          revoke();
          write(late+'\n');
          if(test==='lateFailure')throw Error('network');
          return first+'\n'+late;
        }
        if(test==='extra'){
          const get=db.get,all=db.all;
          db.get=function(...args){reads++;return get.apply(this,args)};
          db.all=function(...args){reads++;return all.apply(this,args)};
          try{for(let n=0;n<128;n++)write('好');}finally{db.get=get;db.all=all;}
          return '好'.repeat(128);
        }
        write(first);
        if(test==='partial')throw Error('network');
        return first;
      }});
      try{
        await Ul(e,{conv,character,live:true,allowActions:false});
        if(test==='late'){
          lateCallback();
          await wait(100);
        }
        const view=messages();
        if(f.replyCount())throw Error('reply reader leaked '+test);
        rows[test]={calls,hit,flushed,reads,aborted:!!signal?.aborted,count:view.length,
          kept:view.some(x=>x.content.includes(first)),stale:view.some(x=>x.content.includes(late)||x.content.includes('過期工具')),
          notices:view.filter(x=>x.kind==='system').length,answers:view.filter(x=>x.kind==='text').length};
      }finally{
        e.bus.publish=before;
        localStorage.setItem('yowen_session',owner);
        db.run('UPDATE characters SET data=?,name=? WHERE id=?',actor.data,actor.name,id);
      }
    }
    return rows;
  });
  console.log('reply ownership',JSON.stringify(result));
  if(baseline)return;
  for(const key of ['plain','roleUnrelated','late']){
    assert.equal(result[key].kept,true,key);
    assert.equal(result[key].count,1,key);
    assert.equal(result[key].stale,false,key);
  }
  assert.equal(result.failed.notices,1);
  assert.equal(result.partial.kept,true);
  assert.equal(result.partial.notices,1);
  assert.equal(result.extra.reads,0);
  for(const key of ['before','roleRename','roleBlocked','roleRaw','roleVoice','rolePrefs']){
    assert.equal(result[key].hit,1,key);
    assert.equal(result[key].calls,0,key);
    assert.equal(result[key].answers,0,key);
  }
  for(const key of ['reset','during','after','checkpoint','chapter','switch','pause','lateFailure','idle','roleLate']){
    assert.equal(result[key].calls,1,key);
    assert.equal(result[key].hit,1,key);
    assert.equal(result[key].stale,false,key);
    assert.equal(result[key].count,Math.max(0,result[key].flushed),key);
  }
  assert.equal(result.after.kept,true);
  assert.equal(result.checkpoint.kept,true);
  assert.equal(result.pause.aborted,true);
});
