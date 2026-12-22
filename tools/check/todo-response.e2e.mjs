// Exercise the actual local routes, assistant contact gate, SQLite messages
// and agenda. The provider is a deliberately slow, offline test double.
import {withAngel} from './angel-fixture.mjs';
import {withInference} from '../knowledge-test/inference.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const start='e.scheduler.start(5e3)';
assert.equal(src.split(start).length,2);
const body=src.replace(start,'(window.probe={ywContacting,PiA,zA,Rt,sc,Dc,ywSoulPermission,ywTodoStore,UhA})');
const run=local=>withAngel(async page=>{
  const before=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,p=probe;
    e.rand=()=>.95;
    e.data.tuning.chat.voiceMessageChance=0;
    db.setSetting('user',{...db.getSetting('user',{}),autoRhythm:false,sleepStart:'23:00',sleepEnd:'08:00'});
    const {character,conversationId:conv}=await api('characters',{name:'林杉',data:{persona:'喜歡畫畫。PRIVATE_BIO',relation:'同學',speech:{length:'short'},proactiveDailyCap:4,activeness:75,proactiveCallOff:true,opening:''}});
    const {id}=character;
    const prefs=patch=>api('proactive',patch,'PUT');
    const share=patch=>api('life/share',patch,'PUT');
    const allow=async on=>share({todoReplies:on,replyRev:(await api('life/share')).replyRev});
    const role=data=>p.sc(e,id,{data});
    await prefs({mode:'all',quiet:{enabled:false,start:'23:00',end:'08:00'}});
    db.setSetting('pstate:'+id,{unanswered:0});
    db.setSetting('yw:spaceUntil',null);
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    const messages=()=>db.all('SELECT sender,kind,content FROM messages WHERE conversation_id=? AND deleted_at IS NULL ORDER BY rowid',conv);
    const log=()=>db.get("SELECT COUNT(*) n FROM jobs WHERE type='proactive_log' AND character_id=?",id).n;
    const active=()=>!!p.ywContacting.get(db)?.has(id);
    const request=async(path,item,method='PUT')=>{
      const r=await fetch('/api/'+path,{method,body:JSON.stringify(item),headers:{'content-type':'application/json'}});
      return r.status;
    };
    const add=()=>p.PiA(e,{title:'PRIVATE_TASK',note:'PRIVATE_NOTE',createdBy:id,dueAt:sim.now+36e5});
    const change=(t,data)=>api('todos/'+t.id,{revision:t.revision,...data},'PUT');
    const finish=t=>change(t,{done:true});
    const snapshot=()=>[messages().length,log(),active(),sim.calls];
    const guard=()=>[p.ywSoulPermission(e,p.zA(db,id)),p.Dc(e,id,'todo','完成待辦').reason||'ok'];
    async function wait(test){
      const end=performance.now()+8500;
      while(!test()){
        if(performance.now()>end)throw Error('Contact timeout '+JSON.stringify([guard(),snapshot()]));
        await new Promise(r=>setTimeout(r,10));
      }
    }
    const slow=()=>{
      let release;
      const gate=new Promise(r=>{release=r;});
      const info={calls:0,release};
      e.llm.get=()=>({name:'offline',model:'local',tools:true,stream:async(input,write,hooks)=>{
        if(input.purpose!=='chat'){sim.calls++;return '';}
        info.calls++;
        info.signal=input.signal;
        if(input.tag!=='todo-complete' || input.messages.length!==1 || input.context || input.maxTokens>160)throw Error('Unexpected input');
        info.private=/PRIVATE_(TASK|NOTE)/.test(JSON.stringify(input));
        info.tools=input.tools?.length||0;
        info.directed=JSON.stringify(input).includes('沒有提供任務細節');
        const line='我也剛放下畫筆。';
        write?.(line);
        await gate; // Intentionally ignore abort.
        if(info.fail)throw Error('provider interrupted');
        if(info.drop)hooks.onFinish({truncated:true,reason:'dropped'});
        if(info.tool)return '[[remind at=2027-07-21 06:00 kind=message]]';
        if(info.empty)return '';
        if(info.pressure)return '現在就發我看！';
        if(info.multiline)return '一句。\n第二句。';
        if(info.foreign)return 'You made it!'+(info.foreign==='sub'?' [[zh 做到了！]]':'');
        return line;
      }});
      return info;
    };
    const get=()=>api('life/share');
    window.lab={db,e,id,guard,share,allow,role,prefs,log,active,messages,add,change,finish,slow,snapshot,wait,get};
    const initial=await get();
    const mock=slow();
    const a=await finish(add());
    await share({todos:false});
    const off=await finish(add());
    await finish(off);
    const blocked=await request('life/share',{todoReplies:true,replyRev:(await get()).replyRev});
    const fresh=await share({todos:true});
    const stale=await request('life/share',{todoReplies:true,replyRev:initial.replyRev});
    const noRev=await request('life/share',{todoReplies:true});
    const both=await request('life/share',{todoReplies:true,todos:true,replyRev:fresh.replyRev});
    const on=await allow(true);
    // Neither a failed device write nor a later retry may start a new
    // generation. Crossing a profile epoch while saving invalidates the
    // receipt and must not grant a pending background reply to the new user.
    const pending=add(),raw=db.raw,normal=raw.writeSnapshot;
    try{
      raw.writeSnapshot=async()=>{throw new DOMException('full device','QuotaExceededError');};
      const failed=await request('todos/'+pending.id,{done:true,revision:pending.revision});
      if(failed!==507||mock.calls||active())throw Error('unconfirmed completion triggered a reply');
      raw.writeSnapshot=normal;
      const repeated=await finish(pending);
      if(!repeated.duplicate||raw.saveFailed||mock.calls||active())throw Error('retried completion started another reply');
      for(const open of [false,true]){
        await allow(open);
        const changed=add();
        raw.writeSnapshot=async function(){
          const result=await normal.apply(this,arguments);
          raw.writeSnapshot=normal;
          if(open)await allow(false);
          await allow(true);
          return result;
        };
        const saved=await finish(changed);
        if(!saved.doneAt||mock.calls||active())throw Error('a new opt-in cannot cover a previous completion');
      }
      const changed=add();
      raw.writeSnapshot=async function(){
        const result=await normal.apply(this,arguments);
        p.UhA(e);
        return result;
      };
      const stale=await request('todos/'+changed.id,{done:true,revision:changed.revision});
      if(stale!==409||mock.calls||active())throw Error('profile epoch changed during completion');
    }finally{raw.writeSnapshot=normal;}
    await finish(await change(a,{done:false}));
    await finish(await api('todos',{title:'自己的事'}));
    await api('todos/'+add().id,{done:true},'PUT');
    const saved=await share({journal:false});
    await prefs({mode:'all',quiet:{enabled:true,start:'13:30',end:'15:00'}});
    await finish(add());
    await prefs({mode:'all',quiet:{enabled:false,start:'23:00',end:'08:00'}});
    role({proactiveOff:true});
    await finish(add());
    role({proactiveOff:false,activeness:0});
    await finish(add());
    role({activeness:75,proactiveDailyCap:0});
    if(guard()[1]!=='dailyCap')throw Error('Missing cap fixture '+JSON.stringify(guard()));
    await finish(add());
    role({proactiveDailyCap:4,blocked:{at:sim.now}});
    if(!p.zA(db,id).data.blocked)throw Error('Missing block fixture');
    await finish(add());
    role({blocked:null});
    e.llm.get=()=>sim.model;
    await finish(add());
    return {base:snapshot(),guard:guard(),calls:mock.calls,defaults:[initial.todoReplies,fresh.todoReplies,on.todoReplies,saved.todoReplies],reject:[blocked,stale,noRev,both]};
  });
  assert.deepEqual(before.defaults,[false,false,true,true]);
  assert.deepEqual(before.reject,[409,409,409,400]);
  assert.equal(before.calls,0);
  assert.deepEqual(before.guard,['running','ok']);
  assert.deepEqual(before.base.slice(1),[0,false,0]);
  console.log('✓ Separate opt-in, stale settings, undo, quiet, role pause, legacy clients, mock and owner tasks');
  if(local){
    await local.intercept(page);
    await local.connect(page);
    await page.evaluate(async()=>{
      const task=lab.add();
      const rows=await Promise.all([lab.finish(task),lab.finish(task)]);
      if(rows[0].revision!==rows[1].revision)throw Error('different completed states');
    });
    await page.waitForFunction(()=>!lab.active(),null,{timeout:140000});
    const result=await page.evaluate(()=>[lab.snapshot(),lab.messages().at(-1)?.content]);
    assert.equal(local.requests.length,1);
    assert.equal(local.answers.length,1);
    const input=JSON.stringify(local.requests[0]);
    assert.match(input,/沒有提供任務細節/);
    assert.match(input,/惜字如金/);
    assert.match(input,/同學/);
    assert.doesNotMatch(input,/本場所有角色/);
    assert.doesNotMatch(input,/PRIVATE_|"tools":/);
    assert.deepEqual(result[0],[before.base[0]+1,1,false,0]);
    assert(result[1] && local.answers[0].includes(result[1]));
    assert.doesNotMatch(result[1],/發我看|[?？]|畫|绘|彩筆/);
    console.log('✓ Local model, fictional context, one text bubble after two concurrent requests',result[1]);
    return;
  }
  const language=await page.evaluate(async()=>{
    const {role,slow,wait,active,finish,add,snapshot,db,id}=lab;
    const responses=[];
    for(const choice of ['missing','changed','sub']){
      role({nativeLang:{code:'en',subs:true}});
      const p=slow();
      p.foreign=choice;
      await finish(add());
      await wait(()=>p.calls||!active());
      if(choice==='changed')role({nativeLang:{code:'ja',subs:true}});
      p.release();
      await wait(()=>!active());
      responses.push([p.calls,snapshot()]);
    }
    const row=db.get('SELECT content,meta FROM messages WHERE sender=? ORDER BY rowid DESC LIMIT 1',id);
    const sub=JSON.parse(row?.meta||'{}').sub;
    role({nativeLang:null});
    return {responses,sub,text:row?.content};
  });
  assert.deepEqual(language.responses,[[1,before.base],[1,before.base],[1,[before.base[0]+1,1,false,0]]]);
  assert.deepEqual([language.text,language.sub],['You made it!','做到了！']);
  console.log('✓ Native-language replies need subtitles in the same generation and unchanged speech settings');
  await page.evaluate(()=>{
    const {db,id}=lab;
    db.run("DELETE FROM jobs WHERE type='proactive_log' AND character_id=?",id);
    db.setSetting('pstate:'+id,{unanswered:0});
  });
  before.base[0]++;
  for(const action of ['sharing','permission','cap','role','quiet','edit','undo','delete','failed','dropped','tool','empty','pressure','multiline','complete']){
    const result=await page.evaluate(async action=>{
      const {share,allow,role,active,add,finish,change,slow,snapshot,wait,get,messages}=lab;
      const mock=slow();
      const t=add(),first=await finish(t);
      await wait(()=>mock.calls || !active());
      if(!mock.calls)throw Error('Missing request for '+action+' '+JSON.stringify([lab.guard(),snapshot()]));
      const repeated=await finish(t);
      if(repeated.doneAt!==first.doneAt||repeated.revision!==first.revision||mock.signal.aborted)throw Error('retry affected original');
      if(action==='sharing'){
        await share({todos:false});
        if((await share({todos:true})).todoReplies)throw Error('sharing revived permission');
        await allow(true);
      }
      if(action==='permission'){await allow(false);await allow(true);}
      if(action==='cap'){await lab.prefs({chars:[{id:lab.id,cap:0}]});await lab.prefs({chars:[{id:lab.id,cap:4}]});}
      if(action==='role'){await lab.prefs({chars:[{id:lab.id,allow:false}]});await lab.prefs({chars:[{id:lab.id,allow:true}]});}
      if(action==='quiet'){
        await lab.prefs({quiet:{enabled:true,start:'13:30',end:'17:00'}});
        await lab.prefs({quiet:{enabled:false,start:'23:00',end:'08:00'}});
      }
      if(action==='edit')await change(first,{note:'已修訂'});
      if(action==='undo')await change(first,{done:false});
      if(action==='delete')await api('todos/'+t.id,{revision:first.revision},'DELETE');
      if(action==='failed')mock.fail=true;
      if(action==='dropped')mock.drop=true;
      if(action==='tool')mock.tool=true;
      if(action==='empty')mock.empty=true;
      if(action==='pressure')mock.pressure=true;
      if(action==='multiline')mock.multiline=true;
      const aborted=mock.signal.aborted;
      mock.release();
      await wait(()=>!active());
      if(action==='complete'||action==='failed')await finish(await change(first,{done:false}));
      return {aborted,now:snapshot(),calls:mock.calls,private:mock.private,tools:mock.tools,directed:mock.directed,
        answer:messages().at(-1)?.content,on:(await get()).todoReplies};
    },action);
    assert.equal(result.calls,1,action);
    assert.equal(result.aborted,['sharing','permission','cap','role','quiet','edit','undo','delete'].includes(action),action);
    assert.deepEqual([result.private,result.tools,result.directed,result.on],[false,0,true,true],action);
    if(action==='complete'){
      assert.deepEqual(result.now,[before.base[0]+1,1,false,0]);
      assert.match(result.answer,/放下畫筆/);
    }else assert.deepEqual(result.now,before.base,action);
    console.log('✓ Completion contact – '+action);
  }
},undefined,page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})));
if(process.env.KNOWLEDGE_MODEL_FILE)await withInference(run,{maxTokens:180});
else await run();
