// No external accounts or model. Exercise the real grants, locks and
// consent cutoffs in a disposable PostgreSQL cluster.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withRoomDatabase} from './rooms-postgres.mjs';

await withRoomDatabase('20270309_warmth_link_reask.sql',async({db,person,one,session,load})=>{
  const host=await person('小文'), a=await person('小文'), b=await person('小文');
  const outside=await person('小文'), second=await session(b);
  const key='twins',name='阿澄';
  for(const user of [a,b]){
    await host.call('request',user.code);
    const {incoming}=await user.call('requests');
    await user.call('respond',incoming[0].id,true);
  }
  const {room}=await host.call('group_create','同名問答',[a.id,b.id]);
  for(const user of [a,b]) await user.call('guest_set',room,name,null,key);
  let {epoch}=await host.call('ai',room);
  const consent=async()=>{for(const u of [host,a,b])await u.call('ai',room,true,null,false,epoch);};
  await consent();
  const send=(u,body)=>u.call('send',room,'text',body,{},randomUUID());
  const direct=(to,body='你平常怎麼叫我？')=>host.call('direct_guest',room,to.id,key,epoch,body,randomUUID());
  const origin=await direct(a);
  const turn=await a.call('begin_turn',room,key,epoch,origin.id,origin.id);
  const reply=await a.call('send_checked',room,key,'文姐。',epoch,origin.id,origin.id,origin.id,randomUUID(),turn.stamp);
  assert.equal(reply.meta.answered,origin.id);
  const other=await direct(b);
  const plain=await send(host,'你平常怎麼叫我？');
  const count=()=>one(db,"select count(*)::int v from public.warmth_link_messages where room_id=$1 and kind='text'",room);
  const ask=(u,over={})=>{
    const p={room,owner:a.id,key,epoch,body:'那我呢？',cid:randomUUID(),id:origin.id,edited:null,via:null,...over};
    return u.call('reask',p.room,p.owner,p.key,p.epoch,p.body,p.cid,p.id,p.edited,p.via);
  };
  await load();await load();
  const proc='public.warmth_link_reask(uuid,uuid,text,uuid,text,text,bigint,timestamptz,bigint)';
  for(const role of ['anon','service_role','authenticated']){
    assert.equal(await one(db,"select has_function_privilege($1,$2,'execute') v",role,proc),role==='authenticated');
  }
  await assert.rejects(ask(outside),/LINK_/);
  const old=await count();
  for(const over of [{room:randomUUID()},{epoch:randomUUID()},{id:plain.id},{id:other.id},{id:reply.id},
    {id:null},{id:0},{via:origin.id},{via:plain.id},{via:other.id},{edited:'2026-10-01'},
    {owner:b.id},{owner:null},{key:''},{key:'old'},{body:''},{cid:'away:1'}]){
    await assert.rejects(ask(b,over),/LINK_/,JSON.stringify(over));
  }
  assert.equal(await count(),old);
  const cid=randomUUID(),args={cid,via:reply.id};
  const [oneTab,another]=await Promise.all([ask(b,args),ask(second,args)]);
  assert.deepEqual(oneTab,another);
  assert.equal(oneTab.reply,origin.id);
  assert.equal(oneTab.sender,b.id);
  assert.deepEqual(oneTab.meta.to_guest,{owner:a.id,key,name});
  assert.equal(await count(),old+1);
  for(const patch of [{body:'另問一題。'},{owner:b.id},{id:other.id}])
    await assert.rejects(ask(second,{...args,...patch}),/LINK_BAD/);
  const read=await a.call('ai',room,null,null,true);
  const line=read.lines.find(m=>m.id===oneTab.id);
  assert.equal(line.reply,origin.id);
  assert.equal(line.to_me,true);
  assert.equal(line.member,b.id);
  const twin=await b.call('ai',room,null,null,true);
  assert.equal(twin.lines.find(m=>m.id===oneTab.id).to_me,false);
  const edited=await host.call('manage',origin.id,'edit','你通常怎麼叫我？');
  assert(edited.edited);
  await assert.rejects(ask(b),/LINK_GONE/);
  await assert.rejects(ask(b,{edited:edited.edited,via:reply.id}),/LINK_GONE/,'reply predates an edit');
  const recent=await ask(b,{edited:edited.edited});
  assert.equal(recent.reply,origin.id);
  await host.call('recall',origin.id);
  await assert.rejects(ask(b,{edited:edited.edited}),/LINK_/);
  assert.deepEqual(await ask(second,args),oneTab,'lost response is not resent when the original disappears');
  const before=await direct(a);
  const oldEpoch=epoch;
  await host.call('ai',room,false,null,false,epoch);
  await assert.rejects(ask(b,{id:before.id}),/LINK_FORBIDDEN/);
  epoch=(await host.call('ai',room)).epoch;
  assert.notEqual(epoch,oldEpoch);
  await consent();
  await assert.rejects(ask(b,{id:before.id,epoch:oldEpoch}),/LINK_FORBIDDEN/);
  await assert.rejects(ask(b,{id:before.id}),/LINK_/,'cannot pull an earlier grant into the new one');
  const q=await direct(a);
  for(let i=0;i<18;i++)await send(i%2?host:b,'第 '+(i+1)+' 則訊息。');
  const boundary={id:q.id,cid:randomUUID()};
  const last=await ask(b,boundary);
  assert.equal(last.reply,q.id);
  assert.equal((await a.call('ai',room,null,null,true)).lines[0].id,q.id);
  const beforeExpired=await count();
  await assert.rejects(ask(b,{id:q.id}),/LINK_GONE/);
  assert.deepEqual(await ask(second,boundary),last);
  assert.equal(await count(),beforeExpired);
  console.log('✓ 同名角色、成員、原問題與回覆、編輯與撤回、重新授權、20 則邊界、雙分頁和遺失回執');
});
