import assert from 'node:assert/strict';
import {stack,uuid,offer,move,read,list,history} from './db.mjs';

await stack(async({pg,a,b,c,other,login,friend,query,connect,migrate})=>{
  const raw=await connect();
  for(const role of ['anon','authenticated','service_role']){
    await raw.query('reset role');await raw.query('set role '+role);
    await assert.rejects(raw.query("select * from warmth_play_private.games"),/permission denied/);
    await assert.rejects(raw.query("select * from warmth_play_private.actions"),/permission denied/);
    await assert.rejects(raw.query("select warmth_play_private.clock_ms()"),/permission denied/);
    await assert.rejects(raw.query("select public.warmth_link_play_list()"),role==='authenticated'?/LINK_AUTH/:/permission denied/);
  }
  const tables=await query("select tablename,rowsecurity from pg_tables where schemaname='warmth_play_private'");
  assert.equal(tables.length,2);assert(tables.every(t=>t.rowsecurity));
  const grants=await query("select p.proname,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') member from pg_proc p join pg_namespace n on p.pronamespace=n.oid where n.nspname='public' and p.proname like 'warmth_link_play_%'");
  assert.equal(grants.length,7);assert(grants.every(p=>!p.anon&&p.member));
  console.log('Only authenticated play RPCs, no table, receipt or private helper access.');
  const key=uuid(),invited=await offer(a,b,'farm',1,key);
  const id=invited.game;
  assert.deepEqual((await a.call('play_peers')).people,[{id:b.pid,name:b.me.nickname,remark:''}]);
  assert.deepEqual((await c.call('play_peers')).people,[]);
  const lookup=(u,nonce=key)=>u.call('play_lookup',nonce);
  assert.deepEqual(await lookup(other),{received:true,game:id,rev:1});
  for(const u of [b,c])assert.deepEqual(await lookup(u),{received:false});
  assert.deepEqual(await lookup(a,uuid()),{received:false});
  const [doc]=await query("select invite,room from warmth_play_private.games where id=$1",[id]);
  const message=(await query('select kind,body,meta from public.warmth_link_messages where id=$1',[doc.invite]))[0];
  assert.equal(message.kind,'activity');
  assert.deepEqual(message.meta,{type:'play',mode:'farm',layout:1,activity:id});
  const legacy=await a.call('create_activity',doc.room,'grid',uuid(),null);
  assert.equal(legacy.meta.type,'grid');
  const legacyId=legacy.meta.activity;
  assert.notEqual(legacyId,id);
  await assert.rejects(read(a,legacyId),/LINK_PLAY_ACCESS/);
  await assert.rejects(a.call('activity',id),/LINK_/);
  const prior=await a.call('activity',legacyId);
  await migrate();
  const after=await a.call('activity',legacyId);
  assert.equal(prior.rev,after.rev);assert.equal(prior.kind,after.kind);
  const moveId=uuid();
  await move(b,id,1,'accept',null,null,moveId);
  const state=await read(b,id);
  const col=JSON.stringify([state,(await list(a)).games]);
  for(const k of [a.uid,b.uid,a.pid,b.pid,moveId,key,doc.room])assert(!col.includes(k));
  assert.equal(state.peer,a.me.nickname);assert.equal(state.me,2);
  for(const op of ['close','pause','sow'])await assert.rejects(move(c,id,2,op),/LINK_PLAY_ACCESS/);
  await assert.rejects(history(c,id),/LINK_PLAY_ACCESS/);
  assert.deepEqual((await list(c)).games,[]);
  const deny=async()=>{
    for(const u of [a,b,other]){
      await assert.rejects(read(u,id),/LINK_PLAY_ACCESS/);
      await assert.rejects(move(u,id,2,'close'),/LINK_PLAY_ACCESS/);
      assert.equal((await list(u)).games.length,0);
    }
    assert.deepEqual(await lookup(a),{received:false});
    await assert.rejects(offer(a,b,'farm',1,key),/LINK_PLAY_ACCESS/);
    await assert.rejects(move(b,id,1,'accept',null,null,moveId),/LINK_PLAY_ACCESS/);
  };
  await pg.query('insert into public.warmth_link_blocks(user_id,blocked_id) values($1,$2)',[b.pid,a.pid]);
  await deny();
  await assert.rejects(offer(a,b,'canal'),/LINK_PLAY_ACCESS/);
  await pg.query('delete from public.warmth_link_blocks where user_id=$1',[b.pid]);
  for(const flag of ['invites_on','messages_on'])for(const user of [a,b]){
    await pg.query('update public.warmth_link_friends set '+flag+'=false where user_id=$1',[user.pid]);
    await deny();
    await assert.rejects(offer(b,a,'bake'),/LINK_FORBIDDEN/);
    await pg.query('update public.warmth_link_friends set '+flag+'=true where user_id=$1',[user.pid]);
  }
  assert.equal((await read(b,id)).rev,2);
  await pg.query('update public.warmth_link_messages set recalled_at=now() where id=$1',[doc.invite]);
  await deny();
  await pg.query('update public.warmth_link_messages set recalled_at=null where id=$1',[doc.invite]);
  await pg.query('update public.warmth_link_members set cleared_before_id=$1 where room_id=$2 and user_id=$3',[doc.invite,doc.room,b.pid]);
  await deny();
  await pg.query('update public.warmth_link_members set cleared_before_id=0 where room_id=$1 and user_id=$2',[doc.room,b.pid]);
  assert.equal((await read(b,id)).rev,2);
  await pg.query('delete from public.warmth_link_friends where user_id in ($1,$2)',[a.pid,b.pid]);
  await deny();
  await friend(a,b);
  await deny();
  console.log('Concealed identities and nonces, blocked and revoked relationships, recalls, cleared history, no access after refriending. Existing activities unchanged.');
  const otherOffer=await offer(a,b);
  await pg.query("update warmth_play_private.games set created_at=now()-interval '25 hours' where id=$1",[otherOffer.game]);
  assert.equal((await read(a,otherOffer.game)).phase,'expired');
  await assert.rejects(move(b,otherOffer.game,1,'accept'),/LINK_PLAY_DONE/);
  const race=await Promise.allSettled([offer(a,b),offer(b,a)]);
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  assert.match(race.find(x=>x.status==='rejected').reason.message,/LINK_PLAY_OPEN/);
  const match=race.find(x=>x.status==='fulfilled').value.game;
  const host=(await read(a,match)).me===1?a:b;
  const player=host===a?b:a;
  await move(player,match,1,'accept');
  await pg.query("update warmth_play_private.games set updated_at=now()-interval '31 days' where id=$1",[match]);
  assert.equal((await read(a,match,2)).phase,'expired');
  await assert.rejects(move(host,match,2,'pick',2),/LINK_PLAY_DONE/);
  assert.equal((await list(a,'closed')).games.length,2);
  const ids=[];
  for(let i=0;i<22;i++){
    const x=await login('pair'+i);
    await friend(x,c);
    ids.unshift((await offer(x,c,'bake')).game);
  }
  const page=await list(c),tail=await list(c,'open',page.before);
  assert.equal(page.games.length,20);assert.equal(tail.before,null);
  assert.deepEqual([...page.games,...tail.games].map(g=>g.game),ids);
  await assert.rejects(list(c,'any'),/LINK_PLAY_INPUT/);
  console.log('Expiration, mutual invitation race and cursor pagination verified.');
});
