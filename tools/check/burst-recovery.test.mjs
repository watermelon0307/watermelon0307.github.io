// Simulate losing the JS heap between persisting an auto batch and its alarm.
// The second instance only has the on-disk SQLite rows; no models or network.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const first=src.indexOf('const ywBurstByDb =');
const last=src.indexOf('// ---------- 思路、選項卡',first);
assert.ok(first>0 && last>first);
const source=src.slice(first,last);
const room='same-room';
const key='chat:manual:'+room;
const sql=new DatabaseSync(':memory:');
sql.exec(`
  CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
  CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT,sender TEXT,kind TEXT,meta TEXT,created_at INTEGER,deleted_at INTEGER,turn_id TEXT);
  CREATE TABLE turns(id TEXT PRIMARY KEY,conversation_id TEXT,user_message_id TEXT,active_variant INTEGER DEFAULT 0,variant_count INTEGER DEFAULT 1);
  CREATE INDEX turn_messages ON messages(turn_id);
`);
const db={
  run:(q,...a)=>sql.prepare(q).run(...a),
  get:(q,...a)=>sql.prepare(q).get(...a),
  all:(q,...a)=>sql.prepare(q).all(...a),
  getSetting:(k,v)=>JSON.parse(db.get('SELECT value FROM settings WHERE key=?',k)?.value??JSON.stringify(v)),
  setSetting:(k,v)=>db.run('INSERT OR REPLACE INTO settings VALUES(?,?)',k,JSON.stringify(v))
};
const actor={id:'one',data:{}}, chat={id:room,type:'direct',settings:{burst:'auto'},members:['one']};
const msg=i=>'m_202612170000'+String(i).padStart(5,'0');
const add=(i,meta={},sender='user',where=room)=>db.run('INSERT INTO messages VALUES(?,?,?,?,?,?,NULL,NULL)',msg(i),where,sender,'text',JSON.stringify(meta),i);
const setup=()=>{
  sql.exec('DELETE FROM settings; DELETE FROM turns; DELETE FROM messages;');
  actor.data={};chat.settings={burst:'auto'};chat.members=['one'];
};
const load=()=>{
  const timers=new Set(),sent=[],events=[],subscribers=[],gate=Promise.withResolvers();
  const e={db,now:()=>new Date(2026,1,2),bus:{subscribe(f){subscribers.push(f);},publish(m){events.push(m);for(const fn of subscribers)fn(m);}}};
  const ctx={
    console,setTimeout:(f,ms)=>{assert.ok(ms>0);timers.add(f);return f;},clearTimeout:f=>timers.delete(f),
    Xn:(_,id)=>id===room?chat:null,zA:(_,id)=>id===actor.id?actor:null,ywRelOf:()=>({dm:!actor.data.restricted}),
    ywMinorNote:()=>'guard',Vi:{afterTurn(){}},
    ta:()=>db.all('SELECT * FROM messages WHERE deleted_at IS NULL AND conversation_id=? ORDER BY created_at',room)
      .map(m=>({...m,meta:JSON.parse(m.meta),createdAt:m.created_at})),
    Ul:async(_,args)=>{sent.push(args);await gate.promise;return [];}
  };
  vm.runInNewContext(source,ctx);
  return {ctx,e,timers,sent,events,gate,
    push(i){return ctx.ywBurstPush(e,chat,actor,{id:msg(i),t:'未送出的隱私，',k:'text',notes:['隱私筆記'],rem:['本機限定']},batch=>{sent.push(batch);return gate.promise;});},
    go(){return ctx.ywBurstNow(e,room);},
    pending(){return ctx.ywBurstWaiting(e,room);}
  };
};
setup();
const a=load();
add(1,{minor:true});add(2);
a.push(2);a.push(1); // asynchronous sender processing may finish out of order
assert.equal(a.timers.size,1);
assert.deepEqual(db.getSetting(key),{actor:'one',ids:[msg(2),msg(1)]});
const old=db.getSetting(key);
const b=load(),q=b.pending();
assert.deepEqual([q.mode,q.n,q.until],['manual',2,0]);
assert.equal(b.timers.size,0);
assert.equal(b.sent.length,0);
assert.deepEqual(await Promise.all([b.go(),b.go(),b.go()]),[true,false,false]);
assert.equal(b.sent.length,1);
assert.equal(b.sent[0].extraContext,'guard');
const turn=b.sent[0].burstTurn;
assert.equal(turn.source,msg(2));
const inflight={...old,retry:msg(2)};
assert.deepEqual(db.getSetting(key),inflight);
assert.ok(turn.id.length+2<40);
console.log('✓ auto burst reload has IDs only, no alarm and at most one dispatch');
db.run("INSERT INTO turns(id,conversation_id,user_message_id) VALUES(?,?,?)",turn.id,room,msg(2));
for (const withQueue of [true,false]) {
  if(withQueue)db.setSetting(key,old);
  else db.run('DELETE FROM settings');
  const c=load();
  assert.ok(await c.go());
  assert.equal(c.sent.length,1);
  assert.equal(c.sent[0].burstTurn.id,turn.id);
  assert.equal(c.sent[0].burstTurn.resume,true);
}
for(const kind of ['text','system','tool','thinking','removed','replaced','different','forged']) {
  db.run('DELETE FROM messages WHERE turn_id IS NOT NULL');
  db.run('UPDATE turns SET variant_count=?,conversation_id=?,user_message_id=?',kind==='replaced'?2:1,kind==='different'?'elsewhere':room,kind==='forged'?msg(1):msg(2));
  if(!['replaced','different','forged'].includes(kind))db.run("INSERT INTO messages VALUES('answer',?,?,?,?,?,?,?)",
    room,kind==='text'?'one':'system',kind,'{}',3,kind==='removed'?4:null,turn.id);
  db.setSetting(key,old);
  const after=load();
  assert.equal(after.pending(),undefined,kind);
  assert.equal(await after.go(),false,kind);
  assert.equal(db.getSetting(key,null),null,kind);
  assert.equal(await load().go(),false,kind);
  assert.equal(after.sent.length,0,kind);
}
console.log('✓ unfinished turns share an ID, delivered, hidden, deleted and mismatched turns cannot replay');
for(const kind of ['deleted','recalled','imported','flowCommand','manual','rejected','blocked','restricted','actor','seal','sender','room','broken-json','screen']) {
  setup();
  add(1);
  load().push(1);
  if(kind==='deleted')db.run('UPDATE messages SET deleted_at=10');
  else if(kind==='actor')chat.members=['other'];
  else if(kind==='blocked'||kind==='restricted')actor.data[kind]=true;
  else if(kind==='seal')chat.settings.sealAt=1;
  else if(kind==='room')db.run("UPDATE messages SET conversation_id='other'");
  else if(kind==='sender')db.run("UPDATE messages SET sender='one'");
  else db.run('UPDATE messages SET meta=?',kind==='broken-json'?'invalid':JSON.stringify({[kind]:true}));
  const x=load();
  assert.equal(await x.go(),false,kind);
  assert.equal(x.sent.length,0,kind);
  assert.equal(db.getSetting(key,null),null,kind);
}
console.log('✓ 14 invalid, expired or revoked inputs discarded without sending');
setup();
const live=load();
add(1);add(2);
live.push(1);live.push(2);
db.run('UPDATE messages SET deleted_at=10 WHERE id=?',msg(2));
live.e.bus.publish({type:'messages_removed',conversationId:room,ids:[msg(2)]});
assert.deepEqual(db.getSetting(key),{actor:'one',ids:[msg(1)]});
[...live.timers][0]();
assert.equal(live.sent.length,1);
assert.equal(live.sent[0].turn.source,msg(1));
assert.deepEqual(db.getSetting(key),{actor:'one',ids:[msg(1)],retry:msg(1)});
live.gate.resolve();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(db.getSetting(key,null),null);
for(const action of ['edited','removed','wrong','missing','completed','tied','event','newer','blocked','lostWriter']){
  setup();
  add(1);add(2);
  if(action==='tied')db.run('UPDATE messages SET created_at=2');
  if(action!=='missing')db.run("INSERT INTO turns(id,conversation_id,user_message_id) VALUES(?,?,?)",turn.id,room,msg(2));
  db.setSetting(key,action==='wrong'?{...inflight,retry:msg(1)}:inflight);
  if(action==='edited')db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({edited:true}),msg(1));
  if(action==='removed')db.run('UPDATE messages SET deleted_at=8 WHERE id=?',msg(1));
  if(action==='completed')db.run("INSERT INTO messages VALUES('reply',?,'one','text','{}',3,NULL,?)",room,turn.id);
  const x=load();
  if(['edited','removed','wrong','missing','completed'].includes(action)){
    assert.equal(x.pending(),undefined,action);
    assert.equal(await x.go(),false,action);
    assert.equal(x.sent.length,0);
    assert.equal(db.getSetting(key,null),null);
    continue;
  }
  assert.equal(x.pending().n,2);
  if(action==='event'){
    x.e.bus.publish({type:'message_update',message:{conversationId:room,id:msg(1),meta:{edited:true}}});
    assert.equal(await x.go(),false);
    assert.equal(db.getSetting(key,null),null);
    continue;
  }
  if(action==='blocked')actor.data.blocked=true;
  assert.equal(await x.go(),action!=='blocked');
  if(action==='blocked'){
    assert.equal(db.getSetting(key,null),null);
    continue;
  }
  assert.equal(x.sent[0].burstTurn.id,turn.id);
  assert.equal(x.sent[0].burstTurn.resume,true);
  if(action==='newer'){add(3);x.push(3);}
  if(action==='lostWriter')x.ctx.ywLock={writable:()=>false};
  x.gate.resolve();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(db.getSetting(key,null),action==='newer'?{actor:'one',ids:[msg(3)]}:action==='lostWriter'?inflight:null,action);
}
console.log('✓ interrupted turn guard, tied times, revocation and conditional cleanup of overlapping batches');
setup();
const swapped=load();
add(1);swapped.push(1);
swapped.ctx.YWIdn={isCurrent:()=>false};
assert.equal(await swapped.go(),false);
assert.equal(swapped.sent.length,0);
assert.equal(load().pending().n,1);
// Use a separate clock per VM. Time spent answering, reading a reply or
// switching rooms must not be mistaken for the pace of a multi-send.
setup();
{
  const test=load();
  const {ctx,e}=test;
  let now=50000;
  ctx.Date={now:()=>now};
  const push=(i,t,k='text')=>{
    add(i);
    ctx.ywBurstPush(e,chat,actor,{id:msg(i),t,k,notes:[]},b=>{test.sent.push(b);});
    return test.events.at(-1);
  };
  const first=push(1,'我剛到圖書館');
  assert.ok(first.batch>0);
  assert.equal(first.until-now,1100);
  const alarm=test.pending().timer;
  now=first.until;
  alarm();
  assert.equal(test.sent[0].waitMs,1100);
  await new Promise(resolve=>setImmediate(resolve));
  now+=6500;
  const second=push(2,'窗邊還有空位');
  assert.equal(second.until-now,1100);
  assert.notEqual(first.batch,second.batch);
  const current=test.pending().timer;
  assert.equal(await ctx.ywBurstNow(e,room,first.batch),false);
  ctx.ywBurstTyping(e,room,true,first.batch);
  assert.equal(test.pending().timer,current);
  assert.equal(test.sent.length,1);
  ctx.ywBurstTyping(e,room,true,second.batch);
  assert.equal(test.pending().until-now,4000);
  now+=950;
  const third=push(3,'我再找一本書');
  assert.equal(test.pending().n,2);
  assert.ok(third.until-now>1100 && third.until-now<=1800);
  assert.equal(await ctx.ywBurstNow(e,room,second.batch),false);
  assert.equal(test.sent.length,1);
  const tag=third.batch;
  e.bus.publish({type:'message_update',message:{conversationId:room,id:msg(3),meta:{edited:true}}});
  assert.equal(await ctx.ywBurstNow(e,room,tag),false);
  const liveTag=test.events.at(-1).batch;
  assert.notEqual(liveTag,tag);
  assert.equal(await ctx.ywBurstNow(e,room,liveTag),true);
  assert.equal(await ctx.ywBurstNow(e,room,liveTag),false);
  assert.equal(test.sent.length,2);
  assert.equal(test.sent.at(-1).n,2);
  assert.equal(test.timers.size,0);
  await new Promise(resolve=>setImmediate(resolve));
  const samples=[['你呢？','done',450],['看到了嗎？','end',700],['後來，','more',7000],
    ['','pic',3000,'image'],['','pic',3000,'video']];
  for(const [t,why,ms,k] of samples){
    const w=ctx.ywBurstWait(new Map(),'room',t,k,now);
    assert.equal(w.ms,ms); assert.equal(w.why,why);
  }
  const history=new Map();
  for(let i=0;i<300;i++)ctx.ywBurstWait(history,'chat'+i,'測試',null,now,now-800);
  assert.equal(history.size,128);
  assert.ok(!history.has('chat0'));
  console.log('✓ reply grouping uses only pending sends, respects typing and rejects stale taps');
}
setup();
sql.close();
console.log('✓ recall before alarm, automatic consumption, account loss and a clean reload');
