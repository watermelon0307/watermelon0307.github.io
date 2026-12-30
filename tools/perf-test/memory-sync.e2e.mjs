// Real SQLite and IndexedDB of a disposable account. Distinguish the
// full reference pass from the final, mandatory check of winning records.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

const entries=Number(process.env.MEM_ROWS||4096);
assert.ok(Number.isInteger(entries)&&entries>=1&&entries<=50000);
await withAngel(async page=>{
  await page.evaluate(n=>{
    const app=YWVecMemApp, V=YWVecMem, db=app.db;
    V.setCfg({mode:'local'});
    angelAdd('owner',{persona:'讀書會'.repeat(5000)});
    angelAdd('other');
    const t=sim.now;
    db.run(`WITH RECURSIVE series(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM series WHERE i<?)
      INSERT INTO memories(id,character_id,kind,content,created_at)
      SELECT 'memo'||i,'owner','event','在車站收集第'||i||'張紀念郵票',?-i FROM series`,n,t);
    db.run(`INSERT INTO memories(id,character_id,kind,content,created_at)
      VALUES('anchor','owner','event','藍色小屋後面有楓樹',?),('other-note','other','event','藍色小屋後面有楓樹',?)`,t,t);
    const counts=window.memoCounts={catalog:0,selected:0,role:0};
    const base=db.all, one=db.get;
    db.all=function(sql,...rest){
      if(/SELECT id, kind, content, state, importance, pinned, created_at FROM memories/i.test(sql))counts.catalog++;
      else if(/FROM memories/i.test(sql)&&sql.includes('json_each'))counts.selected++;
      return base.call(this,sql,...rest);
    };
    db.get=function(sql,...rest){
      if(/^SELECT data FROM characters WHERE id = \?/i.test(sql)){
        counts.role++;
        if(window.refuseRole)throw Error('test permission read failure');
      }
      return one.call(this,sql,...rest);
    };
    window.memoSearch=async(cid='owner',text='藍色小屋後面有楓樹')=>
      (await V.search(cid,text,{types:['mem'],limit:3})).map(v=>v.id);
  },entries);
  const sample=await page.evaluate(async()=>{
    const V=YWVecMem;
    const ids=await memoSearch();
    const warm=await memoSearch();
    const before={...memoCounts};
    const ms=[], after=[];
    for(let i=0;i<12;i++){
      const start=performance.now();
      after.push(await memoSearch('owner',i%2?'藍色小屋後面有楓樹':'小屋後面有楓樹'));
      ms.push(Math.round((performance.now()-start)*10)/10);
    }
    return {ids,warm,after,ms,delta:Object.fromEntries(Object.keys(before).map(k=>[k,memoCounts[k]-before[k]]))};
  });
  console.log('memory recall',entries,JSON.stringify({reads:sample.delta,ms:sample.ms}));
  for(const ids of [sample.ids,sample.warm,...sample.after]){
    assert.equal(ids[0],'anchor');
    assert.ok(!ids.includes('other-note'));
  }
  assert.ok(sample.delta.selected>=sample.after.length);
  if(!process.env.MEM_BASELINE) {
    assert.equal(sample.delta.catalog,0);
    assert.equal(sample.delta.role,sample.after.length);
  }
  const source=await page.evaluate(async()=>{
    const app=YWVecMemApp, db=app.db, v=YWVecMem, t=sim.now+100;
    const text='藍色小屋後面有楓樹';
    const visible=async()=> (await memoSearch()).includes('anchor');
    const room='a-room';
    const send=(id,turnId,when,sender='user')=>db.run(
      'INSERT INTO messages(id, conversation_id, turn_id, variant, sender, kind, content, meta, created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      id,room,turnId,0,sender,'text',text,'{}',when);
    db.run("INSERT INTO conversations(id,type,members,created_at) VALUES(?,'direct',?,?)",room,'["owner"]',t);
    send('evidence','old-turn',t);
    db.run("UPDATE memories SET source_message_id='evidence' WHERE id='anchor'");
    const missing=await visible();
    const warm=await visible();
    db.run('INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)','old-turn',room,t);
    const newlyLinked=await visible();
    db.run('INSERT INTO memory_inputs(memory_id,message_id,conversation_id,sent_at,edited_at) VALUES(?,?,?,?,?)',
      'anchor','evidence',room,t,0);
    await visible();
    await visible();
    const before={...memoCounts}, notes=[], ms=[];
    let current,select;
    for (let i=1;i<=6;i++){
      const at=t+2*i;
      send('user'+i,null,at);
      db.run('UPDATE conversations SET last_message_at = ? WHERE id = ?',at,room);
      db.run('UPDATE conversations SET last_read_at = ? WHERE id = ?',at,room);
      db.run('INSERT INTO turns(id,conversation_id,user_message_id,created_at) VALUES(?,?,?,?)','reply'+i,room,'user'+i,at);
      // Actual writes performed by keyword selection and flashbacks. They
      // affect the next keyword ranking but cannot change a vector source.
      if(i%2)db.run('UPDATE memories SET hits = hits + 1, last_hit_at = ? WHERE id = ?',at,'anchor');
      else db.run('UPDATE memories SET hits = hits + 1, last_hit_at = ?, flash_at = ? WHERE id = ?',at,at,'anchor');
      const start=performance.now();
      const answer=await v.note(app,{id:'owner'},{id:room,type:'direct',settings:{}},
        [{id:'user'+i,kind:'text',sender:'user',content:'那間小屋後面有楓樹嗎',createdAt:at}],{onReady(check,choose){current=check;select=choose;}});
      ms.push(Math.round((performance.now()-start)*10)/10);
      notes.push(answer.includes(text));
      send('answer'+i,'reply'+i,at+1,'owner');
      db.run('UPDATE messages SET meta = ? WHERE id = ?','{}','answer'+i);
    }
    const delta=Object.fromEntries(Object.keys(before).map(k=>[k,memoCounts[k]-before[k]]));
    const stats=db.get("SELECT hits,last_hit_at,flash_at FROM memories WHERE id='anchor'");
    if(stats.hits!==6||stats.last_hit_at!==t+12||stats.flash_at!==t+12)throw Error('recall counters not persisted');
    // Invalidate on every permission that feeds the SQL source filter.
    const events=[];
    const change=async(sql,...args)=>{db.run(sql,...args);events.push(await visible());};
    const meta='UPDATE messages SET meta = ? WHERE id = ?';
    const preview=[current(),!!v.lastNote('owner'),select().text.includes(text)];
    await change(meta,'{"edited":1}','evidence');
    preview.push(current(),!!v.lastNote('owner'),!!select().text);
    await change(meta,'{}','evidence');
    await change("UPDATE conversations SET members=? WHERE id=?", '["other"]',room);
    await change("UPDATE conversations SET members=? WHERE id=?", '["owner"]',room);
    await change("UPDATE conversations SET settings=? WHERE id=?", JSON.stringify({sealAt:t}),room);
    await change("UPDATE conversations SET settings=? WHERE id=?", JSON.stringify({sealAt:t,sealMem:true}),room);
    await change("UPDATE turns SET active_variant=? WHERE id=?",1,'old-turn');
    await change("UPDATE turns SET active_variant=? WHERE id=?",0,'old-turn');
    await change("UPDATE messages SET deleted_at=? WHERE id=?",t+50,'evidence');
    await change("UPDATE messages SET deleted_at=? WHERE id=?",null,'evidence');
    let disabled;
    try {
      db.tx(()=>{
        db.run("UPDATE characters SET data=? WHERE id='owner'",JSON.stringify({memoryPrefs:{longTerm:false}}));
        disabled=visible();
        db.run(meta,'{"recalled":1}','evidence');
        throw Error('undo');
      });
    } catch (e) {if(e.message!=='undo')throw e;}
    events.push(await disabled,await visible());
    await change("DELETE FROM messages WHERE id=?",'evidence');
    await visible();
    send('evidence','old-turn',t);
    events.push(await visible());
    return {missing,warm,newlyLinked,notes,ms,delta,events,preview};
  });
  console.log('memory in chat',entries,JSON.stringify({reads:source.delta,ms:source.ms}));
  assert.deepEqual([source.missing,source.warm,source.newlyLinked],[false,false,true]);
  assert.deepEqual(source.notes,Array(6).fill(true));
  assert.ok(source.delta.selected>=6);
  if(!process.env.MEM_BASELINE){
    assert.equal(source.delta.catalog,0);
    assert.equal(source.delta.role,source.notes.length);
  }
  assert.deepEqual(source.preview,[true,true,true,false,false,false]);
  assert.deepEqual(source.events,Array.from({length:14},(_,i)=>!!(i%2)));
  const proof=await page.evaluate(async()=>{
    const db=YWVecMemApp.db, v=YWVecMem;
    const results=[];
    const first=async(...args)=>{results.push((await memoSearch(...args))[0]||null);};
    await first();
    window.refuseRole=true;
    try { await first(); } finally { window.refuseRole=false; }
    await first();
    await first('other');
    db.run("UPDATE memories SET scope='me' WHERE id='anchor'");
    await first();
    db.run("UPDATE memories SET scope=NULL,content='紅色書店前面有櫻花' WHERE id='anchor'");
    await first('owner','紅色書店前面有櫻花');
    await first('owner','紅色書店前面有櫻花');
    const data=db.get("SELECT data FROM characters WHERE id='owner'").data;
    for (const broken of ['{','null','[]','{"memoryPrefs":[]}','{"memoryPrefs":{"recallMax":{}}}','{"memoryPrefs":{"longTerm":"false"}}']) {
      db.run("UPDATE characters SET data=? WHERE id='owner'",broken);
      if((await memoSearch('owner','紅色書店前面有櫻花')).includes('anchor'))
        throw Error('unreadable policy still granted a vector match');
    }
    db.run("UPDATE characters SET data=? WHERE id='owner'",JSON.stringify({memoryPrefs:{longTerm:false}}));
    await first('owner','紅色書店前面有櫻花');
    db.run("UPDATE characters SET data=? WHERE id='owner'",data);
    await first('owner','紅色書店前面有櫻花');
    v.setEnabled('owner',false);
    await first('owner','紅色書店前面有櫻花');
    v.setEnabled('owner',true);
    await first('owner','紅色書店前面有櫻花');
    db.run("UPDATE memories SET retracted_at=? WHERE id='anchor'",sim.now);
    await first('owner','紅色書店前面有櫻花');
    return results;
  });
  assert.deepEqual(proof,['anchor',null,'anchor','other-note',null,'anchor','anchor',null,'anchor',null,'anchor',null]);
  console.log('PASS account index, same-size correction, private scope, role opt-out, toggle, sources, variants, seals, membership, rollback and retraction');
},{width:390,height:844});
