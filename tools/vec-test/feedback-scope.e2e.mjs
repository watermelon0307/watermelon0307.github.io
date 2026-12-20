// Disposable IndexedDB + real conversation, rule and variant routes. Capture
// the exact provider inputs. No account, report or model traffic leaves the test.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const rpc=(path,body,method)=>page.evaluate(args=>api(...args),[path,body,method]);
  const actor='river';
  await page.evaluate(()=>{
    const db=YWVecMemApp.db;
    for(const [id,name] of [['river','栩'],['hill','南'],['rain','晴']]){
      angelAdd(id,{age:24,proactiveOff:true,persona:name+'負責觀測星空。'});
      db.run('UPDATE characters SET name=? WHERE id=?',name,id);
    }
    const at=sim.now-100000;
    const seed=(id,type,members=['river'],settings={})=>{
      db.run('INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES(?,?,?,?,?,?)',
        id,type,'觀星社',JSON.stringify(members),JSON.stringify(settings),at);
      db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at) VALUES(?,?,'user','星星在哪裡？',?)",
        'ask_'+id,id,at+1);
      db.run('INSERT INTO turns(id,conversation_id,created_at,user_message_id) VALUES(?,?,?,?)',
        'turn_'+id,id,at+2,'ask_'+id);
      db.run("INSERT INTO messages(id,conversation_id,sender,turn_id,content,created_at) VALUES(?,?,'river',?,?,?)",
        'reply_'+id,id,'turn_'+id,'OLD_QUOTE_'+id,at+3);
    };
    seed('one','direct');
    seed('fork','direct',['river'],{branchOf:'one'});
    seed('tale','story');
    seed('west','group',['hill','river'],{speakMode:'turns',sharedMemory:false});
    seed('east','group',['hill','river'],{speakMode:'mention',sharedMemory:true});
    db.run("INSERT INTO rules(id,character_id,content,created_at,source) VALUES('old','river',?,?,'ooc')",
      '說「LEGACY_PRIVATE」時不像本人；［檢舉］PRIVATE_REPORT',at);
    sim.prompts=[];
    sim.model={name:'fixture',model:'test',async stream(q,write){
      const {system,context,messages}=q;
      sim.prompts.push(JSON.stringify({system,context,messages}));
      const text=(q.mock?.kind==='group'?'【栩】':'')+'往北看，剛好有星星。';
      write(text);
      return text;
    }};
  });
  const notebook=async()=> (await rpc('characters/'+actor+'/memories')).rules;
  const archived=(await notebook()).find(r=>r.id==='old');
  assert.equal(archived.scope,'archive');
  assert.match(archived.content,/LEGACY_PRIVATE/);
  const fix=(room,note)=>rpc('messages/reply_'+room+'/ooc',{reason:'wrong_voice',note});
  const idle=async room=>{
    const end=Date.now()+20000;
    while((await rpc('generation?conversationId='+room)).active){
      assert(Date.now()<end,'feedback generation busy');
      await page.waitForTimeout(40);
    }
  };
  const prompts=()=>page.evaluate(()=>sim.prompts.splice(0));
  await assert.rejects(fix('one','［檢舉］OLDER_CLIENT'),/400/);
  assert.deepEqual(await prompts(),[]);
  for(const id of ['one','fork','west','east','tale']){
    const note='FEEDBACK_'+id;
    const saved=await fix(id,note);
    await page.waitForFunction(room=>!!YWVecMemApp.db.get(
      "SELECT 1 FROM messages WHERE conversation_id=? AND variant=1 AND sender='river' AND deleted_at IS NULL",room),id,{timeout:15000});
    await idle(id);
    const requests=await prompts();
    assert.equal(saved.ok,true);
    assert(saved.note.includes(note));
    assert(!saved.note.includes('OLD_QUOTE'));
    assert(requests.some(s=>s.includes(note)),'correction used in '+id+' ('+requests.length+' requests)');
    for(const input of requests){
      assert.doesNotMatch(input,/LEGACY_PRIVATE|PRIVATE_REPORT|OLDER_CLIENT|OLD_QUOTE_/);
      assert((input.match(/FEEDBACK_\w+/g)||[]).every(s=>s===note),'cross-room input to '+id);
    }
    const rows=await rpc('conversations/'+id+'/messages');
    assert(rows.some(m=>m.sender===actor&&m.variant===1&&m.content.includes('往北看')),id+' must keep its corrected speaker');
    await assert.rejects(fix(id,'STALE_'+id),/400/);
    assert.deepEqual(await prompts(),[]);
    const row=(await notebook()).find(r=>r.content.includes(note));
    assert.equal(row.scope,'conversation');
    assert(!row.content.includes('OLD_QUOTE'));
  }
  const savedRows=await page.evaluate(()=>YWVecMemApp.db.all("SELECT * FROM rules WHERE source='ooc' AND id<>'old'"));
  assert.equal(savedRows.length,5);
  for(const r of savedRows) {
    assert(!/FEEDBACK|OLD_QUOTE/.test(r.content)); // old clients can only read the generic reason
    assert(!JSON.stringify(r).includes('OLD_QUOTE'));
    assert.equal(r.ooc_message,'reply_'+r.ooc_room);
  }
  console.log('Private, fork, story and two group turns each kept only their own note. No quotes, reports or stale variants.');
  const ask=async(room,mention='栩')=>{
    await page.evaluate(()=>{sim.now+=1000;});
    await rpc('conversations/'+room+'/messages',{text:'@'+mention+' 下一次輪到誰？',operationId:'f_'+crypto.randomUUID()});
    await idle(room);
    const calls=await prompts();
    assert(calls.length>0,'missing request '+room);
    return calls.join('\n');
  };
  const again=await ask('east');
  assert.match(again,/FEEDBACK_east/);
  assert.doesNotMatch(again,/FEEDBACK_(?:west|fork|one|tale)|LEGACY_PRIVATE|PRIVATE_REPORT/);
  // A later participant must not receive the earlier feedback via the shared
  // prompt. A new post after the join keeps the test independent of old history.
  await page.evaluate(()=>{
    YWVecMemApp.db.run(`UPDATE conversations SET settings=json_set(settings,
      '$.speakMode','natural','$.joinedAt.hill',json(?)) WHERE id='east'`,
      JSON.stringify({after:sim.now,clock:Date.now()}));
  });
  const joined=await ask('east','栩 @南');
  assert.doesNotMatch(joined,/FEEDBACK_east/);
  await page.evaluate(()=>YWVecMemApp.db.run(`UPDATE conversations SET settings=json_remove(settings,'$.joinedAt') WHERE id='east'`));
  assert.match(await ask('east'),/FEEDBACK_east/);
  const row=(await notebook()).find(r=>r.content.includes('FEEDBACK_east'));
  await rpc('rules/'+row.id,{},'DELETE');
  assert.doesNotMatch(await ask('east'),/FEEDBACK_east/);
  await rpc('messages/reply_west',{},'DELETE');
  await page.evaluate(()=>YWVecMemApp.db.run(`UPDATE conversations SET settings=json_set(settings,'$.speakMode','mention') WHERE id='west'`));
  assert.doesNotMatch(await ask('west'),/FEEDBACK_west/);
  await rpc('rules/old',{},'DELETE');
  assert(!(await notebook()).some(r=>r.id==='old'));
  console.log('New member boundary, feedback removal, source deletion and local archive deletion passed.');
},{width:390,height:844});
