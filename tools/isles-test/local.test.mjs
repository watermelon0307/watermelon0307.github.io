import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID as uuid} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {personal,serialize,deserialize,defaults,landing,target,positions,tile,lamp,count,fault} from '../../os/isles/atlas.mjs';
import {IslesSession,takeGroup} from '../../os/isles/session.mjs';

function local(){
  const db=new DatabaseSync(':memory:');
  db.exec('create table settings(k text primary key,v text)');
  const ctx={owner:'alpha',current(){return ctx.owner==='alpha';},hash:s=>createHash('sha256').update(s).digest('hex'),
    db:{
      getSetting(k,fallback){const row=db.prepare('select v from settings where k=?').get(k);return row?JSON.parse(row.v):fallback;},
      setSetting(k,s){db.prepare('insert into settings values (?,?) on conflict(k) do update set v=excluded.v').run(k,JSON.stringify(s));},
      tx(op){db.exec('begin immediate');try{const s=op();db.exec('commit');return s;}catch(e){db.exec('rollback');throw e;}}
    }
  };
  const apply=c=>personal(ctx,c);
  const write=(op,data)=>apply({id:uuid(),base:apply().rev,op,data});
  return {ctx,apply,write,db};
}
test('single-player map uses SQLite transactions, stable receipts and profile checks',()=>{
  const {ctx,apply,write,db}=local();
  assert.equal(apply().rev,0);
  assert.equal(db.prepare('select * from settings').get(),undefined);
  const cv={id:uuid(),base:0,op:'avatar',data:{avatar:23}};
  const one=apply(cv);
  assert.equal(one.rev,1);
  assert.deepEqual(apply(cv),one);
  assert.throws(()=>apply({...cv,base:1}),{code:'isles_conflict'});
  assert.throws(()=>apply({...cv,id:uuid()}),{code:'isles_conflict'});
  assert.throws(()=>write('avatar',{avatar:'7'}),{code:'invalid_isles'});
  assert.throws(()=>write('light',{code:0}),{code:'LINK_ISLES_DISTANCE'});
  assert.throws(()=>write('move',{x:21,z:19}),{code:'invalid_isles'});
  for(let code=0;code<5;code++){
    const s=write('move',landing(code));
    assert.equal(lamp(s.x,s.z),code);
    assert.equal(count(write('light',{code}).lit),code+1);
  }
  const layout=defaults();
  layout.sky=3;layout.props.fill(0);
  const s=write('design',{layout});
  assert.equal(s.lit,31);
  assert.equal(s.avatar,23);
  const put=ctx.db.setSetting;
  ctx.db.setSetting=(...args)=>{put(...args);ctx.owner='bravo';};
  assert.throws(()=>write('avatar',{avatar:1}),{code:'profile_changed'});
  assert.throws(()=>apply(),{code:'profile_changed'});
  ctx.owner='alpha';
  assert.deepEqual(apply(),s);
  put('world.isles.v1',{...s,v:2});
  assert.throws(()=>apply(cv),{code:'newer_isles'});
  assert.equal(ctx.db.getSetting('world.isles.v1').v,2);
  db.close();
});
test('exports include only known materials, malformed imports and extra metadata fail closed',()=>{
  const layout=defaults();
  assert.deepEqual(deserialize(serialize(layout)),layout);
  for(const change of [{token:uuid()},{v:2},{props:Array(29).fill(4)},{sky:3.4},{props:Array(30).fill('0')},{style:true},{props:Array(30).fill(9)}]){
    assert.throws(()=>serialize({...layout,...change}),{code:'invalid_isles'});
    assert.throws(()=>deserialize(JSON.stringify({format:'warmth.isles/1',layout:{...layout,...change}})),{code:'invalid_isles'});
  }
  for(const text of ['{}','true','{',serialize(layout)+' '.repeat(1100),serialize(layout).replace('/1','/2'),
    JSON.stringify({format:'warmth.isles/1',layout,me:'no'})])assert.throws(()=>deserialize(text),{code:'invalid_isles'});
  for(const {x,z,slot} of positions){
    assert.equal(tile(x,z),-1);
    assert.deepEqual(target(x,z,layout,true),{slot});
    assert.equal(target(x,z,layout),null);
  }
  assert.deepEqual(target(0,0,layout),landing(0));
  assert.equal(target(20,20,layout),null);
});

function fixtures(t){
  const room=uuid(),id=uuid(),me=uuid(),user=uuid();
  const calls=[],notes=[],replies=[],live={user};
  const L={session:()=>({id:live.user}),ready:async()=>({state:'ok',me:{id:me}}),
    rpc(name,args){calls.push([name,args]);if(name==='isles_leave')return Promise.resolve({left:true});
      const p=replies.shift();if(!p)throw Error('unplanned '+name);
      return typeof p==='function'?p():Promise.resolve(p);},
    listen(cb){live.push=cb;return ()=>{live.push=null;};}
  };
  const s=new IslesSession(L,()=>true,(a,b)=>notes.push(a));
  t.after(()=>s.stop());
  const list={rooms:[{id:room,name:'my group',host:true,space:{id,generation:1,sky:1,style:1,lit:0,inside:false,
    until:new Date(Date.now()+86000).toISOString()}}]};
  const state=(seq=0)=>({id,room,me,generation:2,lit:0,layout:defaults(),owner:me,seq,
    people:[{id:me,name:'pilot',avatar:2,x:0,z:4}],cursor:'c'+seq,
    now:new Date().toISOString(),lease:new Date(Date.now()+40000).toISOString()});
  const login=async()=>{replies.push(list);await s.start();};
  const enter=async()=>{await login();replies.push(state());await s.request('enter',s.rooms[0],{avatar:2});};
  return {s,live,login,enter,replies,room,id,user,me,list,state,calls,notes};
}
const later=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {resolve,promise};};
const drop=()=>{throw fault('NET');};
test('entry retry uses the same seat and generation, lost movement refreshes once without replay',async t=>{
  const {s,login,replies,calls,state}=fixtures(t);
  await login();
  replies.push(drop,state(),drop,state(1));
  await assert.rejects(s.request('enter',s.rooms[0],{avatar:2}),{code:'NET'});
  assert.ok(s.pending);
  assert.equal(s.world,null);
  await s.retry();
  assert.deepEqual(calls[1],calls[2]);
  assert.equal(s.seat.generation,2);
  await assert.rejects(s.act('move',{x:0,z:3}),{code:'NET'});
  assert.equal(s.world,null);
  assert.equal(s.pending,null);
  await s.refresh();
  assert.equal(s.seat.seq,1);
  assert.equal(calls.filter(c=>c[0]==='isles_act').length,1);
  assert.equal(calls.at(-1)[1].p_known,null);
});
test('closing while entering releases the exact late seat and ignores its roster',async t=>{
  const {s,login,replies,calls,state,notes}=fixtures(t);
  await login();
  const {promise,resolve}=later();
  replies.push(()=>promise);
  const request=s.request('enter',s.rooms[0],{avatar:2});
  s.stop();
  resolve(state());
  await assert.rejects(request,{code:'RETIRED'});
  assert.equal(calls.at(-1)[0],'isles_leave');
  assert.equal(calls[1][1].p_sid,calls.at(-1)[1].p_sid);
  assert.equal(s.enabled,false);assert.equal(s.world,null);
  assert.equal(notes.includes('map'),false);
});
test('leaving in flight and switching accounts never revive a prior map',async t=>{
  const {s,live,replies,state,enter,notes}=fixtures(t);
  await enter();
  const {promise,resolve}=later();
  replies.push(()=>promise);
  const p=s.act('wave',{code:2});
  await assert.rejects(s.act('wave',{code:2}),{code:'BUSY'});
  live.user=uuid();
  resolve(state(1));
  await assert.rejects(p,{code:'RETIRED'});
  assert.equal(s.world,null);
  assert.equal(notes.at(-1),'stop');
  assert.equal(live.push,null);
});
test('a delayed projection cannot replace newer movement or return after disconnect',async t=>{
  const {s,enter,replies,state}=fixtures(t);
  await enter();
  const a=later(),b=later();
  replies.push(()=>a.promise,state(1),()=>b.promise);
  const prev=s.refresh();
  await s.act('move',{x:2,z:2});
  a.resolve(state(0));await prev;
  assert.equal(s.seat.seq,1);
  const p=s.act('move',{x:3,z:4});
  s.disconnect();
  b.resolve(state(2));
  await assert.rejects(p,{code:'RETIRED'});
  assert.equal(s.world,null);assert.equal(s.busy,false);
});
test('rate limiting keeps the seat, access loss clears it and drops names',async t=>{
  const {s,replies,enter}=fixtures(t);
  await enter();
  replies.push(()=>{throw fault('LINK_ISLES_SOON');},()=>{throw fault('LINK_ISLES_ACCESS');});
  await assert.rejects(s.act('wave',{code:1}),{code:'LINK_ISLES_SOON'});
  assert.ok(s.world);
  await assert.rejects(s.refresh(),{code:'LINK_ISLES_ACCESS'});
  assert.equal(s.world,null);
  assert.equal(s.seat,null);
  assert.equal(s.rooms.length,0);
});
test('group hints are single-use, account-bound and short-lived',()=>{
  const room=uuid(),user=uuid(),now=Date.now();
  for(const [who,at,expected] of [[user,now,room],[uuid(),now,undefined],[user,now-92000,undefined],[user,now+10000,undefined]]){
    let msg=JSON.stringify({room,at,user});
    const storage={getItem(){return msg;},removeItem(){msg=null;}};
    assert.equal(takeGroup(who,storage),expected);
    assert.equal(takeGroup(who,storage),undefined);
  }
});
