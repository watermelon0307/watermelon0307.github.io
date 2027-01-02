// A sticky world-book hit may outlive the current scan window. Its source
// must still be available to the same room, including on a later dispatch.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async page=>{
  const report=await page.evaluate(async()=>{
    const e=YWVecMemApp, {db}=e, f=promptTest,{id,at}=f;
    const actor=f.zA(db,id), a='透明之湖', b='銀河列車', facts=['木屋在東岸','港口見面','綠色車票'];
    const entry=(id,keys,content,extra={})=>({id,keys,content,enabled:true,title:id,
      source:'使用者',order:1,sticky:5,scan:4,...extra});
    function open(cid,group=false,regex=false){
      db.run(`INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at)
        VALUES(?,?,'書',?,?,?,?)`,cid,group?'group':'direct',JSON.stringify([id]),at,at,at);
      db.setSetting('world.studio',{revision:1,budget:900,books:[{id:'mine',enabled:true,
        conversation:cid,entries:[
          entry('lake',a,facts[0],{regex,recursive:true}),
          entry('pier','東岸',facts[1]),
          entry('train',b,facts[2])
        ]}]});
      return f.Xn(db,cid);
    }
    const say=(conv,content)=>f.Et(e,{conversationId:conv.id,sender:'user',content});
    const cut=(m,change)=>db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify(change),m.id);
    const used=m=>facts.map(text=>JSON.stringify(m).includes(text));
    let leaks=false;
    function state(conv){
      const key='world.turn:'+JSON.stringify([conv.id,conv.type==='group'?'group':id]);
      const saved=db.getSetting(key,null);
      if([a,b,...facts].some(text=>JSON.stringify(saved).includes(text)))leaks=true;
      return saved;
    }
    async function turn(conv,first,empty=false) {
      const trace=[];
      e.llm.get=()=>({name:'offline',model:'fixture',stream:async(body,write,hooks)=>{
        if(body.purpose!=='chat')return '';
        trace.push(used(body.messages));
        if(empty)return '';
        const t='沿著小路散步。';
        write(t+'\n');
        if(first&&trace.length===1){first();hooks.onFinish({truncated:true,reason:'length'});}
        return t;
      }});
      say(conv,'往前走。');
      await f.Ul(e,{conv,character:actor,live:true,allowActions:false});
      state(conv);
      return trace;
    }
    const conv=open('independent',false,true);
    const lake=say(conv,a),train=say(conv,b);
    const initial=await turn(conv);
    for(let i=0;i<7;i++)say(conv,'途中'+i);
    const active=await turn(conv);
    cut(lake,{recalled:true});
    const withdrawn=await turn(conv);
    db.run("UPDATE messages SET content='更正後' WHERE id=?",train.id);
    const edited=await turn(conv);
    const room=open('ongoing'),src=say(room,a);
    await turn(room);
    for(let i=0;i<48;i++)say(room,'途中'+i);
    const during=await turn(room,()=>cut(src,{hidden:true}));
    const group=open('shared',true),gSrc=say(group,a),other=say(group,b);
    const apply=async (name,history)=>{
      const plan=await f.ywGroupBooks(e,group,history,name,false),msgs=[];
      const live=plan.apply(msgs);plan.save();state(group);
      return {live,used:used(msgs)};
    };
    const joined=await apply('group-1',[gSrc,other]);
    cut(gSrc,{hidden:true});
    const late=await apply('group-2',[]);
    const pending=await f.ywGroupBooks(e,group,[],'group-3',false);
    cut(other,{recalled:true});
    const canApply=pending.apply([]);
    pending.save();
    const last=state(group)?.turn;
    const prose=open('prose');
    db.run("UPDATE conversations SET settings=? WHERE id=?",JSON.stringify({mode:'novel'}),prose.id);
    prose.settings.mode='novel';
    say(prose,b);
    await turn(prose);
    const novel=!!state(prose)?.next?.train?.left;
    const silence=open('empty');
    say(silence,a);
    await turn(silence,undefined,true);
    const consumed=!!state(silence);
    const old=open('upgrade');
    db.setSetting('world.turn:'+JSON.stringify([old.id,id]),{revision:1,seal:0,next:{lake:{left:2},pier:{left:2}}});
    const legacy=await turn(old);
    const mark=open('forgotten'),forgot=say(mark,a);
    cut(forgot,{forgot:true});
    const hidden=await turn(mark);
    return {initial,active,novel,consumed,withdrawn,edited,during,joined,late,canApply,last,legacy,hidden,leaks};
  });
  const all=[true,true,true],nothing=[false,false,false],tickets=[false,false,true];
  console.log('World sources',JSON.stringify(report));
  assert.deepEqual(report.initial,[all]);
  assert.deepEqual(report.active,[all]);
  assert.deepEqual(report.withdrawn,[tickets]);
  assert.deepEqual(report.edited,[nothing]);
  assert.deepEqual(report.during,[[true,true,false]]);
  assert.deepEqual(report.joined,{live:true,used:all});
  assert.deepEqual(report.late,{live:true,used:tickets});
  assert.equal(report.canApply,false);
  assert.equal(report.last,'group-2');
  assert.deepEqual(report.legacy,[nothing]);
  assert.deepEqual(report.hidden,[nothing]);
  assert.equal(report.leaks,false);
  assert.equal(report.novel,true);
  assert.equal(report.consumed,false);
});
