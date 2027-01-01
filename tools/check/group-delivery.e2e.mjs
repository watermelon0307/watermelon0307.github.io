// Real group composer, SQLite, draft store, receipts and local event bus.
// Deliberately withhold API acknowledgements without making any model calls.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const ids=await page.evaluate(async()=>{
    angelAdd('pine',{age:27,proactiveOff:true});
    angelAdd('sky',{age:26,proactiveOff:true});
    const ids=[];
    for(const title of ['月光','讀書']){
      const room=await api('conversations',{title,members:['pine','sky']});
      await api('conversations/'+room.id,{settings:{speakMode:'mention',dnd:true}},'PUT');
      ids.push(room.id);
    }
    return ids;
  });
  await page.evaluate(()=>WarmthOS.nav('Group.html'));
  const host=page.locator('.wos-win.top.ready[data-page="Group"] iframe');
  const f=await (await host.elementHandle({timeout:30000})).contentFrame();
  await f.waitForFunction(id=>window.GR?.S?.groups?.some(g=>g.id===id),ids[1]);
  const result=await f.evaluate(async([id,other])=>{
    const open=async key=>{ if(!await GR.openGroup(key,'find'))throw Error('group not available'); };
    await open(id);
    const api=WOS.api, path='/api/conversations/'+id+'/messages', S=GR.S, result={};
    const input=()=>document.getElementById('gdraft');
    const draft=()=>input().value;
    const tick=()=>new Promise(r=>setTimeout(r,0));
    const edit=text=>{
      input().value=text;
      input().dispatchEvent(new Event('input',{bubbles:true}));
    };
    const state=()=>[draft(),S.draft,
      S.msgs.filter(m=>m.localNotice).length,S.msgs.filter(m=>m.local).length,
      WOS.draftRecovery().items.filter(m=>m.kind==='outgoing').length];
    const persisted=op=>S.msgs.filter(m=>m.sender==='user' && m.meta?.operationId===op && !m.local).length;
    let mode, request;
    WOS.api=async(url,opts)=>{
      if(url!==path || !opts?.body?.operationId) return api(url,opts);
      const body=opts.body;
      if (mode==='missing') { request.resolve(body); return null; }
      if (mode==='drop') { request.resolve(body); throw Error('斷線'); }
      const m=await api(url,opts);
      request.resolve(body);
      if (mode==='lost') throw Error('回執遺失');
      return m;
    };
    async function send(text,how='drop'){
      if (text!==null) edit(text);
      request=Promise.withResolvers();
      mode=how;
      input().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      let timer;
      try {
        const body=await Promise.race([request.promise,new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('no group send')),10000);
        })]);
        await tick();
        return body;
      }finally{clearTimeout(timer);}
    }
    async function late(body) {
      const message=await api(path,{body});
      await tick();
      return message;
    }
    try {
      const a=await send('已寫入','lost');
      result.lost=[...state(),persisted(a.operationId)];
      const b=await send('等我');
      result.before=state();
      await late(b);
      result.late=[...state(),persisted(b.operationId)];
      const c=await send('同一句');
      edit('我改過'); edit('同一句');
      await late(c);
      result.retyped=state();
      const second=await send(null,'ok');
      result.distinct=[second.operationId!==c.operationId,persisted(c.operationId),persisted(second.operationId),...state()];
      const d=await send('重送兩次');
      const retry=await send(null);
      result.again=[retry.operationId===d.operationId,...state()];
      const final=await send(null,'ok');
      result.resent=[final.operationId===d.operationId,persisted(d.operationId),...state()];
      const e=await send('原群組');
      await open(other);
      edit('第二組草稿');
      await late(e);
      result.other=state();
      await open(id);
      result.returned=[...state(),persisted(e.operationId)];
      const h=await send('離線接回');
      const db=top.YWVecMemApp.db;
      db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)',
        'm_restored_group',id,'user','text',h.text,JSON.stringify({operationId:h.operationId}),Date.now());
      await GR.loadMsgs('reconcile');
      result.recovered=[...state(),persisted(h.operationId)];
      const source=S.msgs.find(m=>m.meta?.operationId===b.operationId);
      S.reply={id:source.id,who:'我',text:source.content};
      const q=await send('我會帶筆記');
      result.quote=[q.quoteId===source.id,S.reply?.id===source.id,...state()];
      await open(other);
      await open(id);
      result.quoteResume=S.reply?.id===source.id;
      const qr=await send(null,'ok');
      result.quoteRetry=[q.operationId===qr.operationId,qr.quoteId===source.id,persisted(q.operationId),!!S.reply,...state()];
      const empty=await send('空回應','missing');
      result.empty=state();
      if (!draft())edit('空回應');
      const again=await send(null,'ok');
      result.emptyRetry=[empty.operationId===again.operationId,persisted(empty.operationId),...state()];
      const newer=await send('暫存這句');
      edit('繼續打字');
      await late(newer);
      result.keep=state();
      await open(other);
      result.untouched=state();
      return result;
    } finally {WOS.api=api;}
  },ids);
  console.log('Group delivery',JSON.stringify(result));
  const fine=['','',0,0,0];
  assert.deepEqual(result,{
    lost:[...fine,1],before:['等我','等我',1,0,1],late:[...fine,1],
    retyped:['同一句','同一句',0,0,0],distinct:[true,1,1,...fine],
    again:[true,'重送兩次','重送兩次',1,0,1],resent:[true,1,...fine],
    other:['第二組草稿','第二組草稿',0,0,0],returned:[...fine,1],
    recovered:[...fine,1],quote:[true,true,'我會帶筆記','我會帶筆記',1,0,1],
    quoteResume:true,quoteRetry:[true,true,1,false,...fine],
    empty:['空回應','空回應',1,0,1],emptyRetry:[true,1,...fine],keep:['繼續打字','繼續打字',0,0,0],
    untouched:['第二組草稿','第二組草稿',0,0,0]
  });
  assert.equal(await page.evaluate(()=>sim.calls),0);
});
