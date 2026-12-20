import {setup,read,offer,act,history,peers,list,context,lookup,uuid} from './db.mjs';
import assert from 'node:assert/strict';
await setup(async({a,b,a2,b2,c,pg,query,scalar,friend})=>{
  await assert.rejects(offer(a,c),/TARGET|FRIEND/);
  await assert.rejects(offer(a,b,0,uuid(),false),/INPUT/);
  await assert.rejects(offer(a,b,0,uuid(),true,b.pid),/INPUT/);
  await assert.rejects(offer(a,b,3),/INPUT/);
  assert.equal(await scalar('(select count(*)::int from public.warmth_link_messages)'),0);
  const ticket=uuid();
  const [left,right]=await Promise.all([offer(a,b,0,ticket),offer(a2,b,0,ticket)]);
  assert.deepEqual(left,right);
  const {id}=left;
  assert.equal((await lookup(b,ticket)).done,false);
  assert.deepEqual(await lookup(a,ticket),left);
  await assert.rejects(offer(a,b,2,ticket),/REUSE/);
  await assert.rejects(offer(b,a,1),/OPEN/);
  assert.equal(await scalar('(select count(*)::int from public.warmth_link_messages)'),1);
  const [msg]=await query('select * from public.warmth_link_messages');
  assert.deepEqual(msg.meta,{type:'casebook',story:0,activity:id});
  assert.ok((await peers(a)).people.find(row=>row.id===b.pid));
  assert.deepEqual((await list(c)).items,[]);
  assert.equal((await read(b,id)).view,undefined);
  await assert.rejects(read(c,id),/CASE_ACCESS/);
  await assert.rejects(read(a,uuid()),/CASE_ACCESS/);
  await assert.rejects(act(a,id,1,'start'),/SEAT/);
  await assert.rejects(act(c,id,1,'join'),/ACCESS/);
  await assert.rejects(act(b,id,1,'inspect',0),/SEAT/);
  await assert.rejects(act(b,id,1,'join',null,uuid(),false),/INPUT/);
  const nonce=uuid();
  const [one,two]=await Promise.all([act(b,id,1,'join',null,nonce),act(b2,id,1,'join',null,nonce)]);
  assert.deepEqual(one,two);
  assert.equal(one.rev,2);
  await assert.rejects(act(b,id,1,'leave',null,nonce),/REUSE/);
  await assert.rejects(act(b,id,2,'start'),/HOST/);
  await assert.rejects(act(b,id,2,'close'),/HOST/);
  await act(a,id,2,'start');
  const before=await read(a,id);
  assert.equal((await read(a,id,before.cursor)).same,true);
  assert.equal((await read(b,id,before.cursor)).same,undefined);
  await assert.rejects(history(a,id),/CASE_ACCESS/);
  await assert.rejects(context(b,id,3),/CONSENT/);
  await assert.rejects(act(b,id,3,'inspect',0),/SEAT/);
  await assert.rejects(act(a,id,3,'inspect',1),/SEAT/);
  await assert.rejects(act(a,id,3,'publish',0),/CHANGED/);
  for(const [cmd,value] of [['inspect',6],['inspect','-1'],['publish','01'],['code','12345'],['ask',12],['vote',24],['join',1],['x',null]]){
    await assert.rejects(act(b,id,3,cmd,value),/INPUT/);
  }
  const dup=await Promise.allSettled([act(a,id,3,'inspect',0),act(b,id,3,'inspect',1)]);
  assert.equal(dup.filter(r=>r.status==='fulfilled').length,1);
  assert.match(dup.find(r=>r.status==='rejected').reason.message,/CHANGED/);
  assert.equal((await read(a,id)).game.rev,4);
  for(const table of ['sessions','actions','seats']){
    await assert.rejects(a.c.query('select * from warmth_cases_private.'+table),/permission denied/);
    await assert.rejects(a.c.query('delete from warmth_cases_private.'+table),/permission denied/);
  }
  await assert.rejects(a.c.query('select warmth_cases_private.pin(null)'),/permission denied/);
  const rows=await query("select p.oid,pg_get_function_identity_arguments(p.oid) args from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname like 'warmth_link_casebook_%'");
  assert.equal(rows.length,8);
  for(const {oid} of rows)for(const role of ['anon','authenticated','service_role'])
    assert.equal(await scalar("has_function_privilege($1,$2::oid,'execute')",role,oid),role==='authenticated');

  // Both parties lose visibility on recall, clearance, invitation revocation,
  // block and friendship replacement, even if the same room and IDs survive.
  const unavailable=async()=>{
    for(const u of [a,b]){
      assert.equal((await list(u)).items.length,0);
      await assert.rejects(read(u,id),/ACCESS/);
    }
    assert.deepEqual(await lookup(a,ticket),{done:true,retired:true});
  };
  await pg.query('update public.warmth_link_messages set recalled_at=now() where id=$1',[msg.id]);
  await unavailable();
  await pg.query('update public.warmth_link_messages set recalled_at=null where id=$1',[msg.id]);
  await pg.query('update public.warmth_link_members set cleared_before_id=$1 where user_id=$2',[msg.id,b.pid]);
  await unavailable();
  await pg.query('update public.warmth_link_members set cleared_before_id=0');
  await pg.query('update public.warmth_link_friends set invites_on=false where user_id=$1',[b.pid]);
  await unavailable();
  await pg.query('update public.warmth_link_friends set invites_on=true');
  assert.equal((await read(a,id)).game.players,2);
  await pg.query('delete from public.warmth_link_friends where friend_id=$1',[b.pid]);
  await friend(a,b);
  await unavailable();
  assert.notEqual((await offer(a,b)).id,id);
  console.log('Casebook direct consent, identity, row access, RPC grants, own receipt, lost reply, concurrent CAS and visibility passed.');
});
