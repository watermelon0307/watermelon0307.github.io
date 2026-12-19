import assert from 'node:assert/strict';
import {desk,script,note,uuid,offer,state,list,history,act,propose,lookup} from './db.mjs';

await desk(async({a,b,a2,c,pg,query,friend,scalar})=>{
  await assert.rejects(offer(a,c),/LINK_STUDIO_ACCESS/);
  await assert.rejects(offer(a,a),/LINK_STUDIO_CONFIRM/);
  await assert.rejects(offer(a,b,note(),uuid(),false),/LINK_STUDIO_CONFIRM/);
  await assert.rejects(offer(a,b,note(),uuid(),true,b.pid),/LINK_STUDIO_CONFIRM/);
  assert.equal((await query('select * from public.warmth_link_messages')).length,0);
  const key=uuid();
  const [one,two]=await Promise.all([offer(a,b,script(),key),offer(a2,b,script(),key)]);
  assert.equal(one.id,two.id);assert.notEqual(one.duplicate,two.duplicate);
  await assert.rejects(offer(a,b,note(),key),/LINK_STUDIO_REQUEST/);
  await assert.rejects(offer(a,b),/LINK_STUDIO_EXISTS/);
  const {id}=one;
  assert.equal((await lookup(a,key)).received,true);
  assert.equal((await lookup(b,key)).received,false);
  assert.equal((await list(c)).items.length,0);
  assert.equal((await list(b,'inbox')).items[0].title,'');
  const [project]=await query('select room,invite from warmth_studio_private.projects where id=$1',[id]);
  const [message]=await query('select meta,body from public.warmth_link_messages where id=$1',[project.invite]);
  assert.deepEqual(message.meta,{type:'studio',activity:id,kind:'stage'});
  const secret=/燈塔亮了|海岸原稿|來自北島的人|站前的貓/;
  assert.doesNotMatch(JSON.stringify([message,await state(b,id),await list(b)]),secret);
  assert.equal((await state(a,id)).title,'海岸原稿');
  for(const u of [a,b,c]){
    await assert.rejects(history(u,id),/ACCESS/);
    await assert.rejects(propose(u,id,1,'name.0','來自北島的人','小犬'),/ACCESS/);
  }
  await assert.rejects(state(c,id),/ACCESS/);
  await assert.rejects(act(a,id,1,'join'),/ACCESS/);
  await assert.rejects(act(b,id,1,'close'),/ACCESS/);
  await assert.rejects(act(b,id,1,'join',null,uuid(),false),/CONFIRM/);
  await assert.rejects(act(b,id,1,'join',null,uuid(),true,a.pid),/CONFIRM/);
  await act(b,id,1,'join');
  assert.deepEqual((await state(b,id)).body,script());
  assert.deepEqual((await state(a,id)).body,script());
  assert.equal((await list(b,'inbox')).items.length,0);
  assert.equal((await state(a,id,2)).same,true);
  assert.equal((await state(a,id,2)).body,undefined);
  assert.equal((await state(a,id,2)).revision,1);
  const locked=async()=>{
    for(const u of [a,b]){
      await assert.rejects(state(u,id,2),/ACCESS/);
      await assert.rejects(history(u,id),/ACCESS/);
      assert.equal((await list(u)).items.length,0);
      await assert.rejects(propose(u,id,1,'title','海岸原稿','新標題'),/ACCESS/);
    }
    assert.equal((await lookup(a,key)).received,false);
    await assert.rejects(offer(a,b,script(),key),/ACCESS/);
  };
  for(const [x,y] of [[a,b],[b,a]]){
    await pg.query('insert into public.warmth_link_blocks(user_id,blocked_id) values($1,$2)',[x.pid,y.pid]);
    await locked();
    await pg.query('delete from public.warmth_link_blocks where user_id=$1 and blocked_id=$2',[x.pid,y.pid]);
    for(const flag of ['invites_on','messages_on']){
      const change=value=>pg.query('update public.warmth_link_friends set '+flag+'=$3 where user_id=$1 and friend_id=$2',[x.pid,y.pid,value]);
      await change(false);await locked();await change(true);
    }
  }
  await pg.query('update public.warmth_link_messages set recalled_at=now() where id=$1',[project.invite]);
  await locked();
  await pg.query('update public.warmth_link_messages set recalled_at=null where id=$1',[project.invite]);
  for(const u of [a,b]){
    const clear=n=>pg.query('update public.warmth_link_members set cleared_before_id=$1 where room_id=$2 and user_id=$3',[n,project.room,u.pid]);
    await clear(project.invite);await locked();await clear(0);
  }
  assert((await state(a,id)).body);
  await pg.query('delete from public.warmth_link_friends where user_id=$1 and friend_id=$2',[a.pid,b.pid]);
  await friend(a,b);
  await locked();
  for(const table of ['projects','edits','receipts'])
    await assert.rejects(a.c.query('select * from warmth_studio_private.'+table),/permission denied/);
  const methods=await query("select proname,has_function_privilege('anon',oid,'execute') anon,has_function_privilege('authenticated',oid,'execute') auth from pg_proc where proname like 'warmth_link_studio_%'");
  assert.equal(methods.length,8);assert(methods.every(x=>!x.anon&&x.auth));
  assert.equal(await scalar("(select count(*)::int from public.warmth_link_messages where meta->>'type'='studio')"),1);
  console.log('Two-device invite, real card privacy, membership generations, six consent changes, clears, recall, 8 RPC grants verified.');
});
