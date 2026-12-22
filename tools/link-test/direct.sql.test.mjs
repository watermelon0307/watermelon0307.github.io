// Disposable local identities and PostgreSQL only. No model calls.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID as uuid} from 'node:crypto';
import {withRoomDatabase} from './rooms-postgres.mjs';

const migration=readFileSync(new URL('../../supabase/migrations/20270223_warmth_link_direct.sql',import.meta.url),'utf8');
await withRoomDatabase(null,async({db:pg,connect,person,session})=>{
  const query=async(sql,args)=>(await pg.query(sql,args)).rows;
  async function login(name){
    const u=await person('旅人 '+name);
    return {...u,pid:u.id};
  }
  const host=await login('H'),other={...host,...await session(host)},a=await login('A'),b=await login('B'),outside=await login('C');
  for (const u of [a,b]) {
    await host.call('request',u.code);
    await u.call('respond',(await u.call('requests')).incoming[0].id,true);
  }
  const {room}=await host.call('group_create','同名試驗',[a.pid,b.pid]);
  const key='same-key';
  const invite=u=>u.call('guest_set',room,'小澄',null,key);
  await invite(a); await invite(b);
  const grant=async()=>{
    const {epoch}=await host.call('ai',room);
    for (const u of [host,a,b]) await u.call('ai',room,true,null,false,epoch);
    assert.equal((await host.call('ai',room)).enabled,true);
    return epoch;
  };
  const send=(to,body='借我這本書。',id=uuid(),sender=host,reply=null,e=epoch,k=key)=>
    sender.call('direct_guest',room,to.pid,k,e,body,id,reply);
  let epoch=(await host.call('ai',room)).epoch;
  await assert.rejects(send(a),/LINK_FORBIDDEN/);
  epoch=await grant();
  const old=await host.call('send',room,'text','原本的訊息',{to_guest:{owner:a.pid},answered:1},uuid());
  assert.deepEqual(old.meta,{});
  await pg.query(migration);
  await pg.query(migration);
  const sig='public.warmth_link_direct_guest(uuid,uuid,text,uuid,text,text,bigint)';
  for (const role of ['anon','authenticated','service_role']){
    const [rights]=await query("select has_function_privilege($1,$2,'execute') as can",[role,sig]);
    assert.equal(rights.can,role==='authenticated');
  }
  await assert.rejects(other.c.query("select warmth_link_private.addressed('{}',null)"),/permission denied/);
  const svc=await connect();
  await svc.query('set role service_role');
  const cloud=async(name,...args)=>(await svc.query('select public.warmth_link__away_'+name+'('+
    args.map((_,i)=>'$'+(i+1)).join(',')+') as r',args)).rows[0].r;
  const claim=(who,id,sender=host)=>cloud('claim',room,who.pid,id,sender.uid,true);
  const begin=(u,msg,trig=msg)=>u.call('begin_turn',room,key,epoch,msg.id,trig.id);
  const speak=(u,msg,info,cid=uuid())=>u.call('send_checked',room,key,'我帶了一張書籤。',epoch,
    msg.id,msg.id,info.lines.at(-1).id,cid,info.stamp);
  const read=u=>u.call('ai',room,null,null,true);
  const count=async()=>Number((await query('select count(*) n from public.warmth_link_messages where room_id=$1',[room]))[0].n);
  const before=await count();
  for (const attempt of [
    ()=>send(a,' ',uuid()),()=>send(a,'字'.repeat(2001)),()=>send(a,'未加入',uuid(),outside),
    ()=>send(outside),()=>send(b,'換了角色',uuid(),host,null,epoch,'changed'),
    ()=>send(b,'授權失效',uuid(),host,null,uuid()),()=>send(a,'沒有回執',''),
    ()=>send(a,'保留編號','away:1:2'),()=>send(a,'引用不存在',uuid(),host,999999),
    ()=>send(a,old.body,old.cid)
  ]) await assert.rejects(attempt(),/LINK_/);
  assert.equal(await count(),before);
  const cid=uuid(),text='小澄，另一個小澄也喜歡上面這本書嗎？';
  const [message,retry]=await Promise.all([host,other].map(u=>send(b,text,cid,u,old.id)));
  assert.deepEqual(message,retry);
  assert.equal(message.reply,old.id);
  assert.deepEqual(message.meta,{to_guest:{name:'小澄',owner:b.pid,key}});
  assert.equal(await count(),before+1);
  await assert.rejects(send(a,text,cid,host,old.id),/LINK_BAD/);
  await assert.rejects(send(b,text,cid),/LINK_BAD/);
  await assert.rejects(send(b,'改文',cid,host,old.id),/LINK_BAD/);
  const fromA=await read(a),fromB=await read(b);
  assert.equal(fromA.lines.at(-1).to_me,false);
  assert.equal(fromB.lines.at(-1).to_me,true);
  assert(!('to_me' in fromB.lines.at(-2)));
  for(const q of [fromA,fromB])assert(!JSON.stringify(q.lines).includes(key));
  assert.ok((await begin(a,message)).skip);
  assert.ok((await begin(a,old,message)).skip);
  assert.deepEqual(await speak(a,message,fromA),{stale:true});
  assert.equal(await a.call('send_turn',room,key,'不能回應。',epoch,message.id,message.id,message.id,uuid()),null);
  const turn=await begin(b,message);
  assert.equal(turn.claimed,true);
  const ticket=uuid(),answer=await speak(b,message,turn,ticket);
  assert.equal(answer.meta.answered,message.id);
  assert.equal(answer.meta.key,key);
  assert.equal(answer.sender,b.pid);
  assert.deepEqual(await speak(b,message,turn,ticket),answer);
  assert.ok((await begin(a,answer)).skip);
  assert.equal((await read(a)).lines.at(-1).to_me,false);
  assert.equal(await count(),before+2);
  console.log('✓ Twin invitations, explicit owner, reply, stale grants, races and lost receipts');
  for (const u of [a,b]) await u.call('guest_card',room,key,'手作社社員',true);
  assert.ok((await claim(a,answer.id,b)).skip,'do not start another AI turn');
  const prompt=await send(a,'有空看一下嗎？',uuid(),host,answer.id);
  assert.equal((await claim(b,prompt.id)).skip,'call','a quote cannot redirect away');
  assert.equal((await claim(a,prompt.id,b)).skip,'trigger');
  const generated=await claim(a,prompt.id);
  assert(generated.token);
  assert.equal(generated.lines.at(-1).to_me,true);
  assert.equal(generated.lines.at(-2).to_me,false);
  for (const u of [host,a,b]) assert(!JSON.stringify(generated.lines).includes(u.pid));
  assert.ok((await begin(a,prompt)).skip,'no foreground and cloud race');
  const post=(row,id)=>cloud('post',room,a.pid,row.token,'我會看看。',id,row.seen,epoch);
  const saved=await post(generated,prompt.id);
  assert.equal(saved.msg.meta.answered,prompt.id);
  assert.ok((await post(generated,prompt.id)).skip);
  assert.ok((await claim(a,prompt.id)).skip);
  assert.ok((await begin(b,saved.msg)).skip);
  const recalled=await send(a,'要收回的內容。');
  const pending=await claim(a,recalled.id);
  assert(pending.token);
  await host.call('recall',recalled.id);
  assert.ok((await post(pending,recalled.id)).skip);
  assert.ok((await begin(a,recalled)).skip);
  const erased=(await query('select meta,body from public.warmth_link_messages where id=$1',[recalled.id]))[0];
  assert.deepEqual(erased,{meta:{},body:''});
  const last=await send(b);
  const reservation=await begin(b,last);
  assert(reservation.claimed);
  await a.call('ai',room,false,null,false,epoch);
  await assert.rejects(speak(b,last,reservation),/LINK_FORBIDDEN/);
  const stale=epoch;
  await b.call('guest_remove',room);
  await invite(b);
  epoch=await grant();
  assert.notEqual(epoch,stale);
  await assert.rejects(send(b,'同名重新加入',uuid(),host,null,stale),/LINK_FORBIDDEN/);
  assert.ok((await begin(b,last)).skip);
  assert.equal((await read(b)).lines.length,0);
  const plain=await host.call('send',room,'text','小澄！',{},uuid());
  assert.equal((await begin(a,plain)).claimed,true);
  assert.equal((await begin(b,plain)).claimed,true);
  console.log('✓ Cloud claim, isolated prompt, no AI cascade, recall, identical re-invitation and ordinary calls');
});
