// Saturate all six stations in one 50-person test room. Measure on
// PostgreSQL, excluding the network. No absolute CI speed threshold.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {withRoomDatabase} from '../link-test/rooms-postgres.mjs';

const load=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
await withRoomDatabase(null,async({db,person})=>{
  const h=await person('夏天'),a=await person('春日'),b=await person('霜降');
  for(const u of [a,b]){
    await h.call('request',u.code);
    await u.call('respond',(await u.call('requests')).incoming[0].id,true);
  }
  const {room}=await h.call('group_create','月臺書友會',[a.id,b.id]);
  for(const name of ['20270202_warmth_coast','20270206_warmth_glass','20270209_warmth_harbor',
    '20270303_warmth_coast_meet','20270304_warmth_coast_garden'])await db.query(load(name));

  const ids=Array.from({length:47},()=>randomUUID());
  await db.query(`insert into auth.users(id,email) select u,u::text||'@example.invalid'
    from unnest($1::uuid[]) u`,[ids]);
  await db.query(`with users as (
    insert into public.warmth_link_profiles(user_id,code,nickname)
      select u,'GARDEN'||chr((65+(i-1)/7)::int)||chr((65+(i-1)%7)::int),'書友'
      from unnest($1::uuid[]) with ordinality f(u,i) returning id
    ) insert into public.warmth_link_members(room_id,user_id) select $2,id from users`,[ids,room]);
  const plants=await db.query(`insert into warmth_coast_private.plants(room,owner_id,station,species)
    select room_id,user_id,n,case user_id when $2 then 0 when $3 then 1 else 2 end
    from public.warmth_link_members cross join generate_series(0,5) n where room_id=$1`,[room,h.id,a.id]);
  const viewers=await db.query(`insert into warmth_coast_private.garden_readers(room,owner_id,station,viewer)
    select room,owner_id,station,m.user_id from warmth_coast_private.plants
    join public.warmth_link_members m on m.room_id=room where room=$1`,[room]);
  assert.equal(plants.rowCount,300);
  assert.equal(viewers.rowCount,15000);
  await db.query(`analyze warmth_coast_private.garden_readers;
    analyze warmth_coast_private.plants;
    create function pg_temp.sample(r uuid,u uuid) returns table (ms double precision, value jsonb)
    language plpgsql as $$
    declare start_at timestamptz;
    begin
      for i in 1..61 loop
        start_at:=clock_timestamp();
        value:=warmth_coast_private.garden_of(r,u);
        ms:=extract(epoch from clock_timestamp()-start_at)*1000;
        return next;
      end loop;
    end $$`);
  const samples=(await db.query('select * from pg_temp.sample($1,$2)',[room,h.id])).rows;
  const rows=(bell,star,iris,own)=>Array.from({length:6},(_,i)=>[i,bell,star,iris,own]);
  const full={version:1,beds:rows(1,1,48,0)};
  for(const sample of samples)assert.deepEqual(sample.value,full);
  const times=samples.slice(1).map(s=>s.ms).sort((x,y)=>x-y);
  console.log('50 members, 300 plants, 15,000 reader rows. 60 warm database calls, median / P95 (ms)',
    ((times[29]+times[30])/2).toFixed(3),times[56].toFixed(3));
  const beds=async id=>(await db.query('select warmth_coast_private.garden_of($1,$2) as v',[room,id])).rows[0].v.beds;
  await a.call('block',h.id);
  await h.call('block',b.id);
  assert.deepEqual(await beds(h.id),rows(1,0,47,0));
  assert.deepEqual(await beds(b.id),rows(0,1,48,2));
  assert.deepEqual(await beds(a.id),rows(0,1,48,1));
  // Verify the read-side check independently from cleanup. Even if a
  // reader row remains during a block it must not reveal another plant.
  await db.query('begin');
  try{
    await db.query(`insert into warmth_coast_private.garden_readers(room,owner_id,station,viewer)
      select room,owner_id,station,m.user_id from warmth_coast_private.plants
      join public.warmth_link_members m on m.room_id=room where room=$1 on conflict do nothing`,[room]);
    assert.deepEqual(await beds(h.id),rows(1,0,47,0));
    assert.deepEqual(await beds(b.id),rows(0,1,48,2));
    assert.deepEqual(await beds(a.id),rows(0,1,48,1));
  }finally{await db.query('rollback');}
  await a.call('unblock',h.id);
  await h.call('unblock',b.id);
  assert.deepEqual(await beds(h.id),rows(1,0,47,0));
  assert.deepEqual(await beds(randomUUID()),[]);
  console.log('Six stations stay filtered in both directions, including after unblocking');
});
