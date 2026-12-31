// A loopback SQLite profile. No provider, external requests or real billing.
// Exercise the actual direct reply pipeline with an instrumented offline transport.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async(page,baseline)=>{
  const report=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,f=promptTest,{id,at}=f;
    const result={},original=window.YWVecMem;
    let pending=null,reads=0,currentCalls=[],hooked=false,sequence=0;
    window.YWVecMem={...original,note:async()=>{
      const work=pending;
      if(work){pending=null;hooked=true;work()}
      return '';
    }};
    e.llm.get=()=>({name:'offline',model:'local',stream:async(body,write)=>{
      if(body.purpose!=='chat')return '';
      currentCalls.push(JSON.stringify([body.system,body.context,body.messages]));
      const text='先看一下行程。';
      write(text);return text;
    }});
    const create=cid=>{
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
        cid,JSON.stringify([id]),at,at,at);
      return cid;
    };
    const other=create('other_recipient');
    const run=async kind=>{
      const cid=create('room_'+(++sequence)),key='岸邊紫杉'+sequence+'號',now='新版山林'+sequence+'號';
      const insert=(conversationId,content,meta={},extra={})=>f.Et(e,{conversationId,sender:'user',content,meta,...extra});
      const room=kind==='foreign'?other:cid;
      const ref=insert(room,key,{},kind==='hidden'?{kind:'thinking',sender:id}:{});
      const quote={id:ref.id,sender:'user',kind:'text',at:ref.createdAt,type:'full',text:key};
      const recall=()=>db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify({recalled:true}),ref.id);
      const remove=()=>db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),ref.id);
      const edit=()=>db.run("UPDATE messages SET content=? WHERE id=?",now,ref.id);
      const seal=()=>db.run("UPDATE conversations SET settings=? WHERE id=?",JSON.stringify({sealAt:ref.createdAt}),cid);
      const branch=()=>{
        db.run('INSERT INTO turns(id,conversation_id,created_at,active_variant) VALUES(?,?,?,1)','alt_'+sequence,cid,at);
        db.run('UPDATE messages SET turn_id=?,variant=0 WHERE id=?','alt_'+sequence,ref.id);
      };
      const caption=()=>db.run("UPDATE messages SET kind='image',meta=? WHERE id=?",JSON.stringify({caption:now}),ref.id);
      const addReaction=()=>db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({reactions:{[id]:'好'}}),ref.id);
      const quoteOps={seal,branch,edit,remove,recall};
      if(Object.hasOwn(quoteOps,kind))quoteOps[kind]();
      if(kind.startsWith('album')||['old','partial','many','past','lateOld','tampered'].includes(kind)){
        for(let i=0;i<140;i++)insert(cid,'第'+i+'站');
      }
      if(kind==='partial'||kind==='tampered'){
        quote.type='partial';
        quote.part=kind==='partial'?'紫杉':'不是原文的選段';
      }
      const hidePhoto=()=>db.run('UPDATE messages SET meta=? WHERE id=?',
        JSON.stringify({noMem:Date.now()}),ref.id);
      if(kind==='albumHidden')hidePhoto();
      if(kind==='albumVisit')db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({visit:{}}),ref.id);
      if(kind==='albumMalformed')db.run("UPDATE messages SET meta='{' WHERE id=?",ref.id);
      if(kind==='albumOld')db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify({hidden:true}),ref.id);
      const delayed={albumLate:hidePhoto,albumRemoved:remove,lateRecall:recall,lateDelete:remove,lateEdit:edit,lateSeal:seal,lateVariant:branch,
        latePhoto:caption,lateOld:edit,lateReaction:addReaction,
        unrelated:()=>insert(other,'無關的新內容'),append:()=>insert(cid,'補充資料')};
      const noQuote=kind.startsWith('album')||Object.hasOwn(delayed,kind)&&kind!=='lateOld';
      if(kind.startsWith('album')){
        const album={name:'海邊的白沙',ctx:kind==='albumEmpty'?[]:[ref.id],lines:[{me:false,t:'過期的引用'}]};
        for(let i=0;i<(kind==='albumMany'?10:1);i++)insert(cid,'/uploads/small.webp',{album},{kind:'image'});
      }
      if(kind==='many'){
        // The same five references are used in each message. The snapshot
        // should need one batched read, including on past conversations.
        const refs=[quote,...Array.from({length:4},(_,n)=>({...quote,id:'m_missing_'+n,text:'過期的引用'}))];
        for(let i=0;i<12;i++)insert(cid,'繼續'+i,{quote,quotes:refs});
      }
      const last=insert(cid,'還記得這個嗎？',noQuote?{}:{quote});
      if(kind==='past')db.run("UPDATE messages SET created_at=? WHERE id=?",last.createdAt+5,ref.id);
      pending=delayed[kind];hooked=false;currentCalls=[];reads=0;
      const get=db.get,all=db.all;
      db.get=function(sql,...params){
        if(params[0]===ref.id&&sql.includes('FROM messages'))reads++;
        return get.call(this,sql,...params);
      };
      db.all=function(sql,...params){
        if(params.some(p=>typeof p==='string'&&p.includes(ref.id))&&sql.includes('FROM messages'))reads++;
        return all.call(this,sql,...params);
      };
      let lines;
      try{
        const conv=f.Xn(db,cid),actor=f.zA(db,id);
        actor.data.alive={...actor.data.alive,recall:0};
        lines=await f.Ul(e,{live:true,conv,character:actor,allowActions:false,
          historyBefore:kind==='past'?last.createdAt+1:undefined});
      }finally{db.get=get;db.all=all}
      const data=currentCalls.join(' ');
      const found=kind==='seal'?!!f.ywQuoteFind(e,cid,key,null):undefined;
      const saved=db.get('SELECT meta FROM messages WHERE id=?',last.id)?.meta;
      result[kind]={calls:currentCalls.length,hit:data.includes(key),fresh:data.includes(now),
        gone:data.includes('過期的引用'),invalid:data.includes('不是原文的選段'),
        quoted:data.includes('引用的原文'),partial:data.includes('特別選了其中這一段'),
        preserved:noQuote||JSON.parse(saved).quote.text===key,
        changed:!!lines?.some(m=>m.kind==='system'&&m.content.includes('變更')),hooked,reads,found};
    };
    try{
      for(const kind of ['old','partial','tampered','many','seal','foreign','hidden','branch','recall','remove','edit','past',
        'lateRecall','lateDelete','lateEdit','lateSeal','lateVariant','latePhoto','lateOld','lateReaction','unrelated','append','albumMany','albumEmpty','albumVisit','albumHidden','albumMalformed',
        'albumLate','albumRemoved','albumOld'])await run(kind);
    }finally{window.YWVecMem=original}
    return result;
  });
  console.log('chat references',JSON.stringify(report));
  for(const [name,r] of Object.entries(report)){
    assert.equal(r.preserved,true,name);
    if(name.startsWith('late'))assert.equal(r.hooked,true,name);
  }
  assert.ok(report.old.hit&&report.old.quoted);
  assert.ok(report.partial.partial);
  if(!baseline){
    for(const name of ['seal','foreign','hidden','branch','recall','remove','edit','past']){
      assert.equal(report[name].calls,1,name);
      assert.equal(report[name].hit,false,name);
    }
    assert.equal(report.seal.found,false);
    assert.ok(report.albumMany.hit&&report.albumMany.reads<=2);
    for(const name of ['albumEmpty','albumVisit','albumHidden','albumMalformed','albumOld']){
      assert.equal(report[name].calls,1,name);
      assert.equal(report[name].hit,false,name);
      assert.equal(report[name].gone,false,name);
    }
    assert.ok(report.edit.fresh);
    assert.equal(report.tampered.invalid,false);
    assert.equal(report.many.gone,false);
    assert.ok(report.many.hit&&report.many.reads<=2);
    for(const name of ['lateRecall','lateDelete','lateEdit','lateSeal','lateVariant','latePhoto','lateOld','albumLate','albumRemoved']){
      assert.equal(report[name].calls,0,name);
      assert.ok(report[name].changed,name);
    }
    for(const name of ['lateReaction','append','unrelated']){
      assert.equal(report[name].calls,1,name);
      assert.ok(report[name].hit,name);
    }
  }
});
