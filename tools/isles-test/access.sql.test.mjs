import assert from 'node:assert/strict';
import {test} from 'node:test';
import {uuid,island,layout} from './db.mjs';

test('private schema, current owner and stable audience. Leaving, blocking and rejoining do not disclose a position',()=>island(async t=>{
  const {group:[a,b,c],host,login,friend,id,room,query,enter,state,lobby,act,leave,close}=t;
  const outside=await login('outside');
  const [rights]=await query(`select count(*)::int n,
    bool_and(has_function_privilege('authenticated',p.oid,'execute')) auth,
    bool_or(has_function_privilege('service_role',p.oid,'execute')) admin,
    bool_or(has_function_privilege('anon',p.oid,'execute')) anon,
    bool_and(p.prosecdef) definer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'warmth_link_isles_%'`);
  assert.deepEqual(rights,{n:8,auth:true,anon:false,admin:false,definer:true});
  assert.deepEqual(await query(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='warmth_isles_private' and c.relkind='r' and not c.relrowsecurity`),[]);
  await assert.rejects(host.c.query('select * from warmth_isles_private.seats'),/permission denied/);
  await assert.rejects(outside.c.query('select * from warmth_isles_private.maps'),/permission denied/);
  await host.call('send',room,'text','ISLAND_CHAT_MUST_NOT_TRAVEL',{});
  const u=uuid(),v=uuid(),w=uuid();
  const safe=data=>assert.doesNotMatch(JSON.stringify(data),/CHAT_MUST|access_token|auth_key|user_id|@example|friend_code|latitude|longitude|device_id/);
  safe(await enter(a,u)); safe(await enter(b,v));safe(await enter(c,w));
  const first=await state(a,u);
  assert(first.people.some(r=>r.id===b.pid));
  assert.equal((await state(a,u,first.cursor)).same,true);
  await assert.rejects(state(a,v),/LINK_ISLES_GONE/);
  await assert.rejects(state(outside,u),/LINK_ISLES_ACCESS/);
  await assert.rejects(enter(outside,uuid()),/LINK_ISLES_ACCESS/);
  await assert.rejects(close(c),/LINK_ISLES_ACCESS/);
  await leave(c,u);
  assert.equal((await state(a,u)).me,a.pid);
  await b.call('block',a.pid);
  const newer=await state(a,u,first.cursor);
  assert.notEqual(newer.cursor,first.cursor);
  assert(!newer.people.some(r=>r.id===b.pid));
  assert(!(await state(b,v)).people.some(r=>r.id===a.pid));
  assert(!JSON.stringify(newer).includes(b.me.nickname));
  safe(newer);
  await friend(host,outside);
  await host.call('invite',room,[outside.pid]);
  assert.equal((await lobby(outside)).rooms[0].space,undefined);
  await assert.rejects(enter(outside),/LINK_ISLES_ACCESS/);
  await host.call('remove',room,c.pid);
  await assert.rejects(state(c,w),/LINK_ISLES_ACCESS/);
  await host.call('invite',room,[c.pid]);
  assert.equal((await lobby(c)).rooms[0].space,undefined);
  await assert.rejects(enter(c,w,1),/LINK_ISLES_ACCESS/);
  assert(!(await state(a,u)).people.some(r=>r.id===c.pid));
  await a.call('block',host.pid);
  await assert.rejects(state(a,u),/LINK_ISLES_ACCESS/);
  await assert.rejects(act(a,u,1,'keep'),/LINK_ISLES_ACCESS/);
  assert.equal((await lobby(a)).rooms[0].space,undefined);
  assert.deepEqual(await leave(a,u),{left:true});
  const [empty]=await query('select x,z,sid,wave,avatar,lease from warmth_isles_private.seats where map=$1 and pid=$2',[id,a.pid]);
  assert(Object.values(empty).every(x=>x===null));
  // Owner transfer invalidates the whole audience snapshot.
  await query('update public.warmth_link_rooms set owner_id=$1 where id=$2',[b.pid,room]);
  await assert.rejects(state(b,v),/LINK_ISLES_ACCESS/);
  await assert.rejects(close(host),/LINK_ISLES_ACCESS/);
  const next=await t.create(b);
  assert.notEqual(next.id,id);
  assert.deepEqual(await query('select 1 from warmth_isles_private.seats where map=$1',[id]),[]);
}));

test('strict decoration recipe, coordinates, avatar and gestures',()=>island(async t=>{
  const {create,enter,move,wave,act,host}=t;
  const good=layout(),bad=[
    null,[],1,'<svg>',{}, {...good,v:2}, {...good,style:32},{...good,sky:null},
    {...good,props:[]},{...good,props:'x'.repeat(700)},
    {...good,url:'https://example.invalid/'},{...good,props:good.props.slice(1)},
    {...good,sky:'1'},{...good,style:false}
  ];
  for(const x of [null,{},1.1,'tree',true,10,-1])bad.push({...good,props:[...good.props.slice(0,-1),x]});
  for(const invalid of bad)await assert.rejects(create(host,uuid(),invalid),/LINK_ISLES_INPUT/);
  for(const badAvatar of [null,-3,24,128])await assert.rejects(enter(host,uuid(),0,badAvatar),/LINK_ISLES_INPUT/);
  const sid=uuid();
  await enter(host,sid);
  for(const [x,z] of [[null,4],[-2147483648,0],[0,0],[10,5],[31,31],[5,4],[3,-6],[0,22],[6,-30]])
    await assert.rejects(move(host,sid,1,x,z),/LINK_ISLES_INPUT/);
  await assert.rejects(wave(host,sid,1,8),/LINK_ISLES_INPUT/);
  await assert.rejects(act(host,sid,1,'motion'),/LINK_ISLES_INPUT/);
  await assert.rejects(act(host,sid,1,'keep',1,1),/LINK_ISLES_INPUT/);
  const w=await wave(host,sid,1,3);
  assert.equal(w.people[0].wave,3);
  await assert.rejects(wave(host,sid,2,2),/LINK_ISLES_SOON/);
  await t.rewind(host,9);
  assert.notEqual((await t.state(host,sid,w.cursor)).cursor,w.cursor);
}));
