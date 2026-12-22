// Local SQL.js + event bus. Two requests can arrive before either view has
// heard the first refresh. Only the successful edit may post an event.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  const outcome=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app;
    await api('core/permissions',{source:'agenda',on:true,revision:(await api('core/events')).policy.revision},'PUT');
    const counts={todos:0,'life:calendar':0};
    const publish=app.bus.publish.bind(app.bus);
    app.bus.publish=m=>{
      if(m?.type==='refresh' && Object.hasOwn(counts,m.scope))counts[m.scope]++;
      return publish(m);
    };
    const send=async(path,body,method='PUT')=>{
      const r=await fetch('/api/todos'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      return {status:r.status,data:await r.json()};
    };
    const draft={title:'PRIVATE_TASK',note:'PRIVATE_NOTE',due:sim.now+18e5,operationId:'b'.repeat(32)};
    const bad=[];
    for(const body of [[],false,null,{},'text',{...draft,createdBy:'other'},{...draft,done:true},{...draft,due:'2000-02-31'},
         {...draft,eventKey:'a'.repeat(32)},{...draft,operationId:'bad'},{...draft,note:'x'.repeat(14000)}])
      bad.push(await send('',body,'POST'));
    const [a,b]=await Promise.all([api('todos',draft),api('todos',draft)]);
    const link='/'+a.id;
    sim.now+=1000;
    const settled=await Promise.all(['甲','乙'].map(x=>send(link,{title:draft.title+x,revision:a.revision})));
    const edited=settled.find(r=>r.status===200).data;
    const list=await fetch('/api/todos');
    const shown=(await list.json()).todos.find(x=>x.id===a.id);
    const staleDelete=await send(link,{revision:a.revision},'DELETE');
    sim.now+=1000;
    const t=await api('todos'+link,{done:true,revision:edited.revision},'PUT');
    sim.now+=1000;
    const retry=await api('todos'+link,{done:true,revision:edited.revision},'PUT');
    const gone=await send(link,{revision:t.revision},'DELETE');
    const retried=await send(link,{revision:t.revision},'DELETE');
    const recreate=await send('',draft,'POST');
    const read=await api('core/events?source=agenda');
    const removed=db.get("SELECT count(*) AS n FROM todos WHERE id=?",a.id).n===0;
    app.bus.publish=publish;
    return {bad,cache:list.headers.get('cache-control'),once:a.id===b.id&&a.revision===b.revision,
      matched:shown.revision===edited.revision&&shown.title===edited.title,settled:settled.map(r=>r.status).sort(),
      staleDelete,gone,retried,recreate,removed,same:t.doneAt===retry.doneAt&&t.revision===retry.revision,counts,
      agenda:read.items.filter(row=>row.topic==='agenda.change'),calls:sim.calls};
  });
  for(const r of outcome.bad)assert.equal(r.status,400);
  assert.equal(outcome.cache,'no-store');
  assert(outcome.once&&outcome.matched&&outcome.removed&&outcome.same);
  assert.deepEqual(outcome.settled,[200,409]);
  assert.deepEqual([outcome.staleDelete.status,outcome.gone.status,outcome.retried.data.duplicate,outcome.recreate.status],[409,200,true,409]);
  assert.equal(outcome.calls,0);
  assert.deepEqual(outcome.counts,{todos:4,'life:calendar':4});
  assert.equal(outcome.agenda.length,4);
  assert.doesNotMatch(JSON.stringify(outcome),/PRIVATE_|td_add_|bbbbbbbb/);
  console.log('✓ Concurrent retries, compare-and-save, private agenda updates, no deleted task resurrection');
  const costs=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    const before=(await api('todos')).todos.length;
    db.run("WITH RECURSIVE t(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM t WHERE i<5000) INSERT INTO todos(id,title,note,created_by,created_at,done_at) SELECT 'td_bulk_'||i,'第'||i||'件','測試備註','user',?+i,CASE WHEN i>12 THEN ?+i ELSE NULL END FROM t",sim.now,sim.now);
    const times=[],checks=[];
    for(let i=0;i<4;i++){
      const start=performance.now();
      const {todos}=await api('todos');
      times.push(Math.round(performance.now()-start));
      checks.push(todos.length===before+5000&&todos.every(row=>/^[a-f0-9]{64}$/.test(row.revision)));
    }
    const compact=[];
    for(const view of ['workspace','settings','notify']){
      const batch=[];
      for(let i=0;i<4;i++){
        const start=performance.now();
        const response=await api('todos/query',{view,...(view==='notify'?{since:0}:view==='settings'?{expand:true}:{})});
        batch.push(Math.round(performance.now()-start));
        checks.push(response.todos.length===(view==='workspace'?8:view==='settings'?32:0));
      }
      compact.push([view,batch]);
    }
    return {times,checks,compact};
  });
  assert(costs.checks.every(Boolean));
  console.log('Full 5000-row legacy API, including decoding, ms',costs.times,'filtered',JSON.stringify(costs.compact));
});
