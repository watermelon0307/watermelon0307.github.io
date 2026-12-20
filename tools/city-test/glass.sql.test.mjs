import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {outing,uuid} from './db.mjs';
import {clues,reason,pixels,empty} from '../../os/city/glass-grid.mjs';

const sql=readFileSync(new URL('../../supabase/migrations/20270206_warmth_glass.sql',import.meta.url),'utf8');
const old=readFileSync(new URL('../../supabase/migrations/20270202_warmth_coast.sql',import.meta.url),'utf8');
const missing=[-1,-1,-1,-1,-1];
const submit=(panel,rows,day=0)=>({panel,rows,day});
const workshop=fn=>outing(async t=>{
  const {pg,room,host,query}=t;
  const update=()=>pg.query(sql);
  await update();await update();
  const read=(u=host,known=null,nonce=null,rid=room)=>u.call('coast_glass',u.pid,rid,known,nonce);
  const write=(u,view,operation,data={},nonce=uuid(),confirmed=true)=>
    u.call('coast_fit',u.pid,view.room,view.permit,nonce,operation,JSON.stringify(data),confirmed);
  const start=async()=>write(host,await read(),'start');
  const solution=async(panel,cycle=0)=>(await query('select warmth_coast_private.glass_design($1,$2) as v',[panel,cycle]))[0].v;
  await fn({...t,read,write,start,update,solution});
});

test('schema, legacy outing, server puzzles and UTC+8 rollover',()=>workshop(async t=>{
  const {host,read,start,write,guest,query}=t;
  const body=x=>x.match(/create or replace function warmth_coast_private\.view_of\([\s\S]*?end \$\$;/)[0];
  assert.equal(body(sql).replace(",'gallery',warmth_coast_private.gallery(o.room,ts)",''),body(old));
  const [rights]=await query(`select count(*)::int n,
    bool_and(has_function_privilege('authenticated',p.oid,'execute')) auth,
    bool_or(has_function_privilege('service_role',p.oid,'execute')) admin,
    bool_or(has_function_privilege('anon',p.oid,'execute')) anon,
    bool_and(p.prosecdef) definer from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('warmth_link_coast_glass','warmth_link_coast_fit')`);
  assert.deepEqual(rights,{n:2,auth:true,anon:false,admin:false,definer:true});
  assert.deepEqual(await query(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='warmth_coast_private' and c.relkind='r' and not c.relrowsecurity`),[]);
  for(const tab of ['walls','panels','fittings'])await assert.rejects(host.c.query('select * from warmth_coast_private.'+tab),/permission denied/);
  const frames=await query(`select shape,warmth_coast_private.glass_hints(shape) as h from
    (select warmth_coast_private.glass_design(least(6,i),greatest(0,i-5)) as shape from generate_series(0,109) i) s`);
  for(const {shape,h} of frames){
    assert.deepEqual(clues(shape),h);
    assert.deepEqual(reason(h,empty()).values,pixels(shape));
  }
  assert.deepEqual(await query(`select warmth_coast_private.pulse_day('2026-12-31 15:59:59.999Z')+1 =
    warmth_coast_private.pulse_day('2026-12-31 16:00Z') r`),[{r:true}]);
  const u=guest(host),pos=await u.enter();
  assert.equal(pos.gallery,null);
  const before=await read();
  assert.equal(before.created,false);assert.equal(before.panels,undefined);
  const view=await start();assert(view.active);
  assert.equal(view.panels.length,7);
  assert.deepEqual(view.panels[0].clues,clues([14,31,21,31,10]));
  assert.deepEqual(view.panels[0].rows,missing);
  const newRows=[14,-1,-1,-1,10];
  const v=await write(host,view,'fit',submit(0,newRows));
  assert.equal(v.revision,2);assert(v.changed);
  const out=await u.state(pos.cursor);
  assert.deepEqual(out.gallery,{day:view.day,0:newRows});
  assert(!JSON.stringify(out).includes('permit'));
  assert.deepEqual(out.players,pos.players);
  assert((await u.state(out.cursor)).same);
  await write(host,v,'pause');
  assert.equal((await u.state(out.cursor)).gallery,null);
}));

test('guest, group owner, block, renewed membership, pause and transfer',()=>workshop(async t=>{
  const {host,group:[g,h],login,room,read,write,query,start}=t;
  const guest=await read(g);
  await assert.rejects(read(await login('elsewhere')),/GLASS_ACCESS/);
  await assert.rejects(write(g,guest,'start'),/GLASS_HOST/);
  await assert.rejects(write(host,await read(),'start',{},uuid(),false),/GLASS_INPUT/);
  const initial=await start(),opened=await read(g);
  await assert.rejects(write(g,guest,'fit',submit(0,[14,31,-1,-1,-1])),/GLASS_STALE/);
  await assert.rejects(write(g,initial,'pause'),/GLASS_STALE/);
  await assert.rejects(write(g,opened,'pause'),/GLASS_HOST/);
  await assert.rejects(g.call('coast_glass',host.pid,room),/GLASS_ACCESS/);
  const piece=submit(0,[14,31,-1,-1,-1]),nonce=uuid();
  await write(g,opened,'fit',piece,nonce);
  const readBack=await read(g,null,nonce);
  assert.equal(readBack.ack,nonce);
  assert.equal((await read(h,null,nonce)).ack,null);
  assert(!(JSON.stringify(await read(h)).includes(g.pid)));
  await g.call('block',host.pid);
  await assert.rejects(read(g,null,nonce),/GLASS_ACCESS/);
  await assert.rejects(write(g,opened,'fit',piece,nonce),/GLASS_ACCESS/);
  await g.call('unblock',host.pid);
  await assert.rejects(write(g,opened,'fit',piece),/GLASS_STALE/);
  const after=await read(g);
  assert.notEqual(after.permit,opened.permit);
  assert.equal((await read()).permit,initial.permit);
  await host.call('remove',room,h.pid);
  await assert.rejects(read(h),/GLASS_ACCESS/);
  const first=await read(g);
  await host.call('remove',room,g.pid);
  // Unblocking does not restore a friendship. Re-establish it before inviting.
  await assert.rejects(host.call('invite',room,[g.pid]),/NOT_FRIEND/);
  await t.friend(host,g);
  await host.call('invite',room,[g.pid,h.pid]);
  const rejoin=await read(g,null,nonce);
  assert.equal(rejoin.ack,null);assert.notEqual(first.permit,rejoin.permit);
  await assert.rejects(write(g,first,'fit',piece),/GLASS_STALE/);
  const paused=await write(host,initial,'pause');
  const off=await read(g);
  assert.equal(off.active,false);assert(!off.panels&&!off.archive);
  await assert.rejects(write(g,rejoin,'fit',piece),/GLASS_STALE/);
  await assert.rejects(write(g,off,'fit',piece),/GLASS_STALE/);
  const resumed=await write(host,paused,'start');
  await assert.rejects(write(g,rejoin,'fit',piece),/GLASS_STALE/);
  assert.deepEqual(resumed.panels[0].rows,piece.rows);
  await query('update public.warmth_link_rooms set owner_id=$1 where id=$2',[h.pid,room]);
  assert.equal((await read()).active,false);
  await assert.rejects(write(host,resumed,'pause'),/GLASS_STALE/);
  const handed=await read(h);assert(handed.host&&!handed.active);
  assert.deepEqual((await write(h,handed,'start')).panels[0].rows,piece.rows);
  await query('delete from public.warmth_link_rooms where id=$1',[room]);
  for(const table of ['walls','panels','fittings','seals']){
    assert.deepEqual(await query('select 1 from warmth_coast_private.'+table),[]);
  }
}));

test('concurrent strips, idempotent receipts, unknown responses and no overwrite',()=>workshop(async t=>{
  const {host,group:[a,b,c],read,write,start,query,update,room}=t;
  const v=await start(),x=await read(a),y=await read(b),z=await read(c);
  const one=submit(0,[14,-1,-1,-1,-1]),two=submit(0,[-1,31,-1,-1,-1]);
  const n=uuid(),m=uuid(),k=uuid();
  const committed=await Promise.all([write(a,x,'fit',one,n),write(b,y,'fit',two,m),write(c,z,'fit',one,k)]);
  assert.equal(committed.filter(r=>r.changed).length,2);
  const now=await read();
  assert.equal(now.revision,v.revision+2);
  assert.deepEqual(now.panels[0].rows,[14,31,-1,-1,-1]);
  assert(!JSON.stringify(now).includes(n));
  assert(!JSON.stringify(now).includes(a.pid));
  assert.equal((await read(a,null,n)).ack,n);
  assert.equal((await read(host,null,n)).ack,null);
  const repeat=await write(a,x,'fit',one,n);
  assert(repeat.duplicate);assert.equal(repeat.revision,now.revision);
  await assert.rejects(write(a,x,'fit',two,n),/GLASS_STALE/);
  const same=await read(host,now.cursor);
  assert(same.same&&!same.panels&&!same.archive);
  await update();
  assert.equal((await read()).revision,now.revision);
  assert.equal((await write(host,v,'fit',submit(0,[14,31,21,31,10]))).revision,now.revision+1);
  assert.equal((await write(b,y,'fit',two)).changed,false);
  const invalid=[
    {},{...one,text:'must never persist'},submit('1',one.rows),submit(8,one.rows),
    submit(6,one.rows,now.day-1),submit(0,one.rows,now.day),submit(0,null),submit(0,missing),
    submit(0,[14,31]),submit(0,[14,31,-1,-1,10,10]),submit(0,['14',-1,-1,-1,-1]),
    ...[0,1,32,-3,null,[1],false,'',{}].map(s=>submit(0,[s,-1,-1,-1,-1]))
  ];
  for(const p of invalid)await assert.rejects(write(host,v,'fit',p),/GLASS_(INPUT|DAY|PATTERN)/);
  assert.deepEqual((await read()).panels[0].rows,[14,31,21,31,10]);
  await query("update warmth_coast_private.fittings set at_time=clock_timestamp()-interval '25 hours' where nonce=$1",[n]);
  assert.equal((await read(a,null,n)).ack,null);
  await write(host,v,'fit',submit(1,[4,14,-1,-1,-1]));
  assert.deepEqual(await query('select * from warmth_coast_private.fittings where nonce=$1 and room=$2',[n,room]),[]);
  assert.equal((await read()).revision,now.revision+2);
}));

test('a new day keeps permanent panels, older work goes to the weekly shelf only',()=>workshop(async t=>{
  const {host,read,start,write,room,query,solution,guest,close,create}=t;
  const v=await start(),d=v.day,rows=await solution(6,d);
  const load=guest(host);await load.enter();
  for(let i=1;i<=9;i++)await query(`insert into warmth_coast_private.panels(room,panel,cycle,strips)
    values($1,6,$2,warmth_coast_private.glass_design(6,$2))`,[room,d-i]);
  const history=await read();
  assert.equal(history.archive.length,7);
  assert.equal(history.archive[0].day,d-1);assert.equal(history.archive[6].day,d-7);
  assert.deepEqual(history.panels[6].rows,missing);
  assert(!(await load.state()).gallery);
  await assert.rejects(write(host,v,'fit',submit(6,rows,d-1)),/GLASS_DAY/);
  const today=await write(host,v,'fit',submit(6,rows,d));
  assert.deepEqual(today.panels[6].rows,rows);
  assert.deepEqual((await load.state()).gallery,{day:d,6:rows});
  assert.equal((await query('select count(*)::int n from warmth_coast_private.panels where room=$1',[room]))[0].n,8);
  const window=await solution(5);
  await write(host,today,'fit',submit(5,window));
  await load.leave();await close();
  assert.deepEqual((await read()).panels[5].rows,window);
  await create();assert.deepEqual((await read()).panels[6].rows,rows);
}));
