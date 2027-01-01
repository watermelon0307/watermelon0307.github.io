// Local SQLite, a private IndexedDB and the actual message route. No model requests.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async (page,base)=>{
  const data=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,text='試著畫一棵樹',at=sim.now-100000;
    for (const id of ['spruce','oak']) angelAdd(id,{proactiveOff:true});
    const room=(id,type,users)=>{
      db.run('INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES(?,?,?,?,?,?)',
        id,type,'樹木',JSON.stringify(users),'{}',at);
    };
    const seed=(id,room,idOfMemory)=>{
      const meta={mems:[text],memIds:{[text]:idOfMemory},note:'保留這份註記'};
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'spruce','thinking','想起來了',?,?)",
        id,room,JSON.stringify(meta),at+10);
    };
    db.tx(()=>{
      room('quiet','direct',['spruce']);
      db.run("UPDATE conversations SET settings=? WHERE id='quiet'",JSON.stringify({noRecall:true,quiet:true,branchOf:'forest'}));
      seed('m_quiet','quiet','leaf');
      room('forest','direct',['spruce']);
      room('other','direct',['oak']);
      room('class','group',['spruce','oak']);
      for (const id of ['leaf','trunk','twig','pine','root','foreign']) {
        db.run("INSERT INTO memories(id,character_id,content,source,hits,created_at) VALUES(?,?,?,'user',3,?)",
          id,id==='foreign'?'oak':'spruce',text,at);
      }
      for (const id of ['m_first','m_second','m_hidden']) seed(id,'forest','leaf');
      seed('m_wrong','forest','leaf');
      db.run("UPDATE messages SET sender='oak' WHERE id='m_wrong'");
      seed('m_outside','forest','foreign');
      seed('m_group','class','leaf');
      seed('m_swapped','other','leaf');
      seed('m_retract','forest','trunk');
      seed('m_late','forest','twig');
      seed('m_failed','forest','pine');
      seed('m_io','forest','root');
      db.run("INSERT INTO turns(id,conversation_id,created_at,active_variant,variant_count) VALUES('old','forest',?,1,2)",at);
      db.run("UPDATE messages SET turn_id='old',variant=0 WHERE id='m_hidden'");
    });
    await __yuwenLocal.flush();
    const post=async(id,verdict,params={})=>{
      const r=await fetch('/api/messages/'+id+'/mem-mark',{method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({text,verdict,...params})});
      const body=await r.json();
      return [r.status,body.mark??null,body.coolUntil??0];
    };
    const meta=id=>JSON.parse(db.get('SELECT meta FROM messages WHERE id=?',id).meta);
    const mark=id=>meta(id).memMark?.[text]||'';
    const state=id=>{
      const m=db.get('SELECT hits,retracted_at FROM memories WHERE id=?',id);
      return [m.hits,m.retracted_at!=null,db.getSetting('mem:cool:spruce',{})[id]||0];
    };
    // A link kept before the visibility change grants no editing access.
    const restricted=[];
    for(const flag of ['hidden','visit','noMem','rejected','error','forgot','recalled']){
      const id='closed_'+flag;
      seed(id,'forest','leaf');
      const payload={...meta(id),[flag]:true};
      db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify(payload),id);
      restricted.push((await post(id,'miss'))[0]);
      if(mark(id))throw Error('Private evidence was changed');
    }
    const denied=[];
    for(const id of ['m_group','m_swapped','m_outside','m_hidden','m_quiet','m_wrong'])denied.push((await post(id,'stale'))[0]);
    for(const params of [{text:'unlisted'},{memoryId:'pine'},{characterId:'oak'},{previous:'stale'}])
      denied.push((await post('m_first','miss',params))[0]);
    const untouched=[state('leaf'),state('foreign'),mark('m_first')];
    const first=await Promise.all([post('m_first','miss',{previous:''}),post('m_first','miss',{previous:''})]);
    const due=sim.now+7*864e5;
    sim.now+=5000;
    const repeated=await post('m_first','miss',{previous:''});
    const applied=state('leaf');
    const second=await post('m_second','miss',{previous:''});
    const olderUndo=await post('m_first','undo',{previous:'miss'});
    const still=state('leaf');
    const newerUndo=await post('m_second','undo',{previous:'miss'});
    const prior=state('leaf');
    await post('m_first','undo',{previous:'miss'});
    const again=await post('m_first','undo',{previous:'miss'});
    const restored=[state('leaf'),mark('m_first'),mark('m_second'),again[0],meta('m_first').note];
    const stale=await post('m_retract','stale');
    const retired=state('trunk');
    sim.now+=100;
    const oldTime=db.get("SELECT retracted_at t FROM memories WHERE id='trunk'").t;
    await post('m_retract','stale');
    const sameTime=oldTime===db.get("SELECT retracted_at t FROM memories WHERE id='trunk'").t;
    await post('m_retract','undo',{previous:'stale'});
    const recovered=state('trunk');
    await post('m_late','stale');
    db.run("UPDATE memories SET retracted_at=? WHERE id='twig'",sim.now+30);
    const late=[(await post('m_late','undo'))[0],state('twig'),mark('m_late')];

    // Fail the second table write. The stored decision, hits, expiry
    // and index retirement must correspond to a committed transaction.
    const run=db.run;
    db.run=function(sql,...args){
      if(/^UPDATE messages SET meta/i.test(sql))throw Error('local write failed');
      return run.call(this,sql,...args);
    };
    let failure;
    try {failure=await post('m_failed','miss');} finally {db.run=run;}
    const rollback=[failure[0],state('pine'),mark('m_failed')];

    await __yuwenLocal.flush();
    const raw=db.raw, flush=raw.flush;
    raw.flush=async()=>{throw Error('local storage full');};
    let failedSave;
    try {failedSave=await post('m_io','miss');} finally {raw.flush=flush;}
    const retry=await post('m_io','miss',{previous:''});
    const io=[failedSave[0],retry[0],state('root')[0],mark('m_io')];
    await __yuwenLocal.flush();
    return {calls:sim.calls,restricted,denied,untouched,first,due,repeated,applied,second,olderUndo,still,newerUndo,prior,
      restored,stale,retired,sameTime,recovered,late,rollback,io};
  });
  const original=[3,false,0],{due}=data;
  assert.equal(data.calls,0);
  assert.deepEqual(data.restricted,Array(7).fill(404));
  assert.deepEqual(data.denied,[404,404,404,404,404,404,400,409,409,409]);
  assert.deepEqual(data.untouched,[original,original,'']);
  assert.deepEqual(data.first,[[200,'miss',due],[200,'miss',due]]);
  assert.deepEqual(data.repeated,[200,'miss',due]);
  assert.deepEqual(data.applied,[2,false,due]);
  assert.deepEqual(data.second,[200,'miss',due+5000]);
  assert.equal(data.olderUndo[0],409);
  assert.deepEqual(data.still,[1,false,due+5000]);
  assert.deepEqual(data.newerUndo,[200,'',due]);
  assert.deepEqual(data.prior,data.applied);
  assert.deepEqual(data.restored,[original,'','',200,'保留這份註記']);
  assert.deepEqual(data.stale,[200,'stale',0]);
  assert.deepEqual(data.retired,[3,true,0]);
  assert.equal(data.sameTime,true);
  assert.deepEqual(data.recovered,original);
  assert.deepEqual(data.late,[409,[3,true,0],'stale']);
  assert.deepEqual(data.rollback,[500,original,'']);
  assert.deepEqual(data.io,[507,200,2,'miss']);
  console.log('✓ Direct role, variant, duplicate receipts, newer marks, expiry, retraction, rollback and storage retry');
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:45000});
  assert.deepEqual(await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    const row=db.get("SELECT meta FROM messages WHERE id='m_io'");
    return [JSON.parse(row.meta).memMark['試著畫一棵樹'],db.get("SELECT hits FROM memories WHERE id='root'").hits,
      !!db.getSetting('mem:cool:spruce',{}).root];
  }),['miss',2,true]);
  console.log('✓ Reload reads the confirmed decision and the same hit count');
});
