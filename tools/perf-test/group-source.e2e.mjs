// A loopback SQLite profile. No provider, external requests or real billing.
// Exercise the actual group reply pipeline with an instrumented offline transport.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async(page,baseline)=>{
  const report=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,f=promptTest,{id,at}=f;
    const result={};
    let seq=0;
    for(const kind of ['fresh','multi','edit','remove','react','newer','remote','old','oldChanged','oldPartial','oldMissing','oldHidden','oldInvalid','rollover','lineage']){
      const cid='thread'+(++seq);
      const room=(key,members)=>db.run(
        "INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'group','',?,?,?,?)",
        key,JSON.stringify(members),at,at,at);
      room(cid,[id]);
      room(cid+'else',[id]);
      const say=(content,meta={},where=cid)=>f.Et(e,{conversationId:where,sender:'user',content,meta});
      const mark='灰羽鸚鵡'+seq+'號';
      const ref=say(mark+'，只選擇這裡',kind==='oldHidden'?{hidden:true}:{});
      if(kind.startsWith('old')){
        for(let i=0;i<142;i++)say('紀錄'+i);
      }
      const quote={id:ref.id,text:mark,sender:'user',kind:'text',type:'full',at:ref.createdAt};
      if(kind==='oldPartial'||kind==='oldMissing'||kind==='oldInvalid'){
        quote.type='partial';
        quote.part=kind==='oldPartial'?'只選擇這裡':kind==='oldMissing'?'片段已失效':'';
      }
      const conflicting={...quote,id:'m_unknown',text:'不可採用的備註'};
      const body=kind==='multi'?{quote,quotes:[quote,conflicting]}:kind.startsWith('old')?{quote}:{};
      const latest=say('@曉嵐 一起整理吧',body);
      const roomNow=f.Xn(db,cid);
      let inputs=[],hooked=0;
      e.llm.get=()=>({name:'offline',model:'local',stream:async(req,write)=>{
        if(req.purpose!=='chat')return '';
        inputs.push(JSON.stringify([req.system,req.context,req.messages]));
        const text='【曉嵐】我們可以按日期排。\n';
        write(text);return text;
      }});
      const bus=e.bus.publish;
      const edit=()=>db.run('UPDATE messages SET content=? WHERE id=?','更正的內容',ref.id);
      if(kind==='oldChanged')e.bus.publish=function(ev){
        if(ev.type==='typing'&&ev.on&&ev.conversationId===cid&&!hooked){
          hooked++;
          edit();
        }
        return bus.call(this,ev);
      };
      try{
        const run=f.ywGroupTurn(e,roomNow,{sourceId:latest.id},new AbortController(),f.ywSessionOwner());
        if(kind==='edit')edit();
        if(kind==='remove')db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),ref.id);
        if(kind==='react')db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify({reactions:{user:'!'}}),ref.id);
        if(kind==='newer')say('新的對話內容');
        if(kind==='remote')say('不相關的對話',{},cid+'else');
        if(kind==='rollover')db.raw.exportSnapshot();
        if(kind==='lineage'){
          db.run("INSERT INTO turns(id,conversation_id,created_at,active_variant) VALUES(?,?,?,1)",'rev'+seq,cid,at);
          db.run("UPDATE messages SET turn_id=?, variant=0 WHERE id=?",'rev'+seq,ref.id);
        }
        const lines=await run,content=inputs.join('');
        result[kind]={calls:inputs.length,hit:content.includes(mark),stale:content.includes('不可採用的備註'),
          part:content.includes('只選擇這裡'),hooked,replies:lines.filter(m=>m.sender===id).length,
          explained:lines.some(m=>m.kind==='system'&&m.content.includes('變更'))};
      }finally{e.bus.publish=bus}
    }
    return result;
  });
  console.log('group references',JSON.stringify(report));
  for(const name of ['fresh','multi','react','newer','remote','old','rollover']){
    assert.equal(report[name].calls,1,name);
    assert.equal(report[name].hit,true,name);
    assert.equal(report[name].stale,false,name);
    assert.equal(report[name].replies,1,name);
  }
  assert.equal(report.oldChanged.hooked,1);
  if(!baseline)for(const name of ['oldPartial','oldMissing','oldHidden','oldInvalid']){
    assert.equal(report[name].calls,1,name);
    assert.equal(report[name].hit,false,name);
    assert.equal(report[name].part,name==='oldPartial',name);
  }
  if(!baseline)for(const name of ['edit','remove','lineage','oldChanged']){
    assert.equal(report[name].calls,0,name);
    assert.equal(report[name].replies,0,name);
    assert.equal(report[name].explained,true,name);
  }
});
