// Real browser IndexedDB transactions and the actual local HTTP handlers.
// The SQLite triggers and storage faults are scoped to this disposable origin.
import assert from 'node:assert/strict';
import {memoFixture} from './memo-fixture.mjs';

const data=await memoFixture(async()=>{
  const h=window.memo,{db,app}=h,{raw}=db;
  const schema=!!db.get("SELECT 1 FROM sqlite_master WHERE type='table' AND name='memory_inputs'");
  const refs=s=>schema?db.all('SELECT message_id FROM memory_inputs WHERE conversation_id=? ORDER BY message_id',s.room).map(r=>r.message_id):[];
  const count=s=>[s.count(),refs(s).length];
  const store=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('yuwen-html');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  const committed=async s=>{
    const image=await new Promise((resolve,reject)=>{
      const tx=store.transaction('files'),req=tx.objectStore('files').get(raw.key);
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
    const copy=new raw.db.constructor(image);
    try{
      if(copy.exec("PRAGMA quick_check")[0].values[0][0]!=='ok')throw Error('corrupt image');
      return [copy.exec("SELECT count(*) FROM memories WHERE character_id=?", [s.role])[0].values[0][0],
        schema?copy.exec("SELECT count(*) FROM memory_inputs WHERE conversation_id=?",[s.room])[0].values[0][0]:0];
    } finally {copy.close();}
  };
  const savedIds=r=>(r.saved||[]).map(x=>x.id).sort();
  const hard=(s,id)=>fetch('/api/memories/'+encodeURIComponent(id)+'?hard=1&characterId='+s.role,{method:'DELETE'}).then(r=>r.status);
  const success=h.seed('successful'),draft=await success.draft(),body=success.body(draft);
  body.items[0].content='我和讀者借到一本地圖。';
  await raw.flush();
  const many=await Promise.all(Array.from({length:8},()=>success.put(body)));
  const first=many[0];
  const committedAtReply=await committed(success);
  const after=await success.put(body);
  const changed=await success.put({...body,items:[{content:'改過的另一版',kind:'event'}]});
  const perfect={statuses:many.map(x=>x.status),stable:many.every(r=>JSON.stringify(savedIds(r))===JSON.stringify(savedIds(first))),
    size:savedIds(first).length,committedAtReply,reuse:after.status===200&&JSON.stringify(savedIds(after))===JSON.stringify(savedIds(first)),
    conflict:changed.status,count:count(success),first:first.saved?.[0]?.sourceMessageId===success.ids[0],edit:first.saved?.[0]?.content===body.items[0].content};
  const cases={};
  for(const what of ['exclude','recalled','deleted','detached','variant','edited','broken','wrongRoom','missing']){
    const s=h.seed('line_'+what),id=s.ids[1];
    if(what==='variant'){
      db.run('INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES(?,?,0,2,?)','turn_'+s.role,s.room,h.at);
      db.run('UPDATE messages SET turn_id=?,variant=0 WHERE id=?','turn_'+s.role,id);
    }
    const d=await s.draft();
    const good=await s.put(s.body(d));
    const before=[s.visible().length,s.selected().length];
    if(what==='exclude')await s.flag(true);
    if(what==='recalled')await h.send('messages/'+id+'/recall');
    if(what==='deleted')db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),id);
    if(what==='detached')db.run("UPDATE conversations SET members='[\"stranger\"]' WHERE id=?",s.room);
    if(what==='variant')await h.send('turns/turn_'+s.role+'/variant',{variant:1});
    if(what==='edited')await h.send('messages/'+id,{text:'讀書會已取消'},'PUT');
    if(what==='broken')db.run("UPDATE messages SET meta='{' WHERE id=?",id);
    if(what==='wrongRoom')db.run("UPDATE messages SET conversation_id=? WHERE id=?",success.room,id);
    if(what==='missing')db.run("DELETE FROM messages WHERE id=?",id);
    const hidden=[s.visible().length,s.selected().length];
    const duplicate=await s.put(s.body(d));
    if(what==='exclude')await s.flag(false);
    cases[what]={status:good.status,before,hidden,retry:duplicate.status,n:s.count(),again:s.visible().length};
  }
  const corrected=h.seed('corrected');
  const original=await corrected.put(corrected.body(await corrected.draft(),[{kind:'fact',content:'原始紀錄'}]));
  const id=original.saved[0].id;
  const amend=await h.send('memories/'+id,{characterId:corrected.role,content:'補充新的紀錄'},'PUT');
  const current=db.get('SELECT superseded_by id FROM memories WHERE id=?',id).id;
  const blocked=corrected.ids.map(key=>db.inactiveSourceFor(corrected.role,key));
  const extraction=db.extractSources(corrected.room,corrected.role,0,corrected.ids).length;
  db.run('INSERT INTO unresolved(id,character_id,content,created_at,source_message_id) VALUES(?,?,?,?,?)',
    'task',corrected.role,'明天還書',h.at,corrected.ids[1]);
  const reminders=testMemo.pc(app,corrected.role).length;
  await corrected.flag(true);
  const stale=corrected.visible().length;
  await corrected.flag(false);
  const restored=corrected.visible().length;
  const removed=await hard(corrected,current);
  const messages=corrected.ids.map(key=>db.get('SELECT content,meta FROM messages WHERE id=?',key));
  const trail={amend:amend.status,blocked,extraction,reminders,stale,restored,removed,count:count(corrected),
    sources:messages.map(r=>!!JSON.parse(r.meta).noMem),intact:messages.every((r,i)=>r.content===corrected.labels[i])};
  const coexist=h.seed('coexist'),d=await coexist.draft(),saved=await coexist.put(coexist.body(d));
  const purged=await hard(coexist,saved.saved[0].id);
  const peer={purged,count:count(coexist),active:coexist.visible().length};
  const wipe=await h.send('characters/'+coexist.role+'/memories/wipe',{name:'讀者'});
  peer.wipe=wipe.status;
  peer.cleared=count(coexist);
  const pref=h.seed('preferences');
  pref.rolePrefs({prefs:false});
  const edits=[{kind:'preference',content:'喜歡故事'},{kind:'event',content:'預約週六的讀書會'},{kind:'event',content:'密碼：EXAMPLE54321'}];
  const consent=await pref.put(pref.body(await pref.draft(),edits));
  const preferences={count:count(pref),kept:consent.saved?.map(x=>x.kind),refused:consent.refused?.length};
  const tx=[];
  if(schema)for(const fault of ['ignore','abort','commit']){
    const s=h.seed('sql_'+fault),payload=s.body(await s.draft());
    const exec=raw.exec;
    let once=false;
    if(fault==='commit')raw.exec=function(query,...args){
      if(query==='COMMIT'&&!once&&s.count()>0){once=true;throw Error('fixture');}
      return exec.call(this,query,...args);
    };
    else raw.exec(`CREATE TRIGGER failInput BEFORE INSERT ON memory_inputs WHEN NEW.message_id='${s.ids[1]}'
      BEGIN SELECT RAISE(${fault==='ignore'?'IGNORE':"ABORT,'fixture'"}); END;`);
    let res;
    try{res=await s.put(payload);}finally{raw.exec=exec;if(fault!=='commit')raw.exec('DROP TRIGGER failInput');}
    const rolled=count(s),again=await s.put(payload);
    tx.push({fault,status:res.status,rolled,retry:again.status,count:count(s)});
  }
  const storage=[],write=IDBObjectStore.prototype.put;
  let mode='';
  const events=[];
  IDBObjectStore.prototype.put=function(value,key){
    const f=this.name==='files'&&key===raw.key?mode:'';
    if(f==='throw')throw new DOMException('fixture','DataCloneError');
    const r=write.apply(this,arguments);
    if(!f)return r;
    events.push(f);
    if(f==='abort')this.transaction.abort();
    // 寫入成功之後、提交之前才失敗（例如空間不夠）。存檔會主動 commit()，交易就不能再 abort()，
    // 所以先讓這一筆的 commit() 不作用，再在寫入成功時中止。
    if(f==='late'){const t=this.transaction;t.commit=()=>{};r.addEventListener('success',()=>t.abort());}
    if(f==='session')localStorage.setItem('yowen_session',JSON.stringify({id:'other'}));
    return r;
  };
  try {
    for(const fault of ['abort','late','throw','session']){
      const s=h.seed('durable_'+fault),payload=s.body(await s.draft());
      await raw.flush();
      const start=await committed(s);
      let r,onDisk,dirty;
      mode=fault;
      try {
        r=await s.put(payload);
        dirty=!!(raw.changed&&raw.saveFailed);
        onDisk=await committed(s);
      }finally{mode='';localStorage.setItem('yowen_session',h.session);}
      if(raw.pendingSave)await raw.pendingSave.catch(()=>{});
      if(fault==='session'){storage.push({fault,status:r.status,code:r.code,start});continue;}
      const retry=await s.put(payload);
      storage.push({fault,start,status:r.status,code:r.code,dirty,onDisk,retry:retry.status,final:await committed(s),count:count(s)});
    }
  }finally{IDBObjectStore.prototype.put=write;store.close();}
  await raw.flush();
  return {schema,perfect,cases,trail,peer,preferences,tx,storage,events};
},async()=>{
  const {db}=YWVecMemApp;
  const roles=['successful','durable_abort','durable_late','durable_throw','corrected','coexist'];
  return roles.map(role=>[role,db.get('SELECT count(*) n FROM memories WHERE character_id=?',role).n,
    db.get("SELECT 1 FROM sqlite_master WHERE name='memory_inputs'")?db.get('SELECT count(*) n FROM memory_inputs WHERE conversation_id=?','room_'+role).n:0]);
});
assert.equal(data.schema,true);
assert.deepEqual(data.perfect,{statuses:Array(8).fill(200),stable:true,size:2,committedAtReply:[2,4],reuse:true,conflict:409,count:[2,4],first:true,edit:true});
assert.equal(Object.keys(data.cases).length,9);
for(const [key,row] of Object.entries(data.cases)){
  assert.deepEqual(row,{status:200,before:[2,2],hidden:[0,0],retry:409,n:2,again:key==='exclude'?2:0},key);
}
assert.deepEqual(data.trail,{amend:200,blocked:[true,true],extraction:0,reminders:0,stale:0,restored:1,removed:200,count:[0,0],sources:[true,true],intact:true});
assert.deepEqual(data.peer,{purged:200,count:[1,2],active:0,wipe:200,cleared:[0,0]});
assert.deepEqual(data.preferences,{count:[1,2],kept:['event'],refused:2});
assert.equal(data.tx.length,3);
for(const row of data.tx)assert.deepEqual(row,{fault:row.fault,status:500,rolled:[0,0],retry:200,count:[2,4]});
assert.equal(data.storage.length,4);
for(const row of data.storage.slice(0,3))assert.deepEqual(row,{fault:row.fault,start:[0,0],status:507,code:'MEMORY_SAVE',dirty:true,onDisk:[0,0],retry:200,final:[2,4],count:[2,4]});
assert.deepEqual(data.storage[3],{fault:'session',status:409,code:'MEMORY_STALE',start:[0,0]});
assert.ok(data.events.includes('late')&&data.events.includes('abort')&&data.events.includes('session'));
for(const [role,n,refs] of data.reload)assert.deepEqual([n,refs],['coexist','corrected'].includes(role)?[0,0]:[2,4],role);
console.log('✓ 同草稿平行儲存、重送、九種出處失效、更正、逐筆永久刪除、清空及偏好設定');
console.log('✓ 三種 SQL 故障回滾，三種 IndexedDB 故障重試後重新開啟確認，晚到的跨帳號結果作廢');
