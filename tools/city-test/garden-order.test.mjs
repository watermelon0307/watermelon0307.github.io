// Exercise both commit orders of planting and blocking in separate
// PostgreSQL sessions. A revocation must survive an immediate unblock.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID as uuid} from 'node:crypto';
import {withRoomDatabase} from '../link-test/rooms-postgres.mjs';
import {cityPlan} from '../../os/city/plan.mjs';
import {initial} from '../../os/city/engine.mjs';

const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
await withRoomDatabase(null,async({db,person,session})=>{
  const h=await person('風'),a=await person('花'),b=await person('雪');
  for(const m of [a,b]){
    await h.call('request',m.code);
    await m.call('respond',(await m.call('requests')).incoming[0].id,true);
  }
  const {room}=await h.call('group_create','月臺讀書會',[a.id,b.id]);
  for(const name of ['20270202_warmth_coast','20270206_warmth_glass','20270209_warmth_harbor',
    '20270303_warmth_coast_meet','20270304_warmth_coast_garden'])await db.query(sql(name));
  const planters=await session(a),viewers=await session(b);
  const id=(await h.call('coast_create',h.id,room,uuid(),cityPlan,true)).id;
  const sid=uuid();
  const entry=async(u,key)=>u.call('coast_enter',u.id,id,key,0,JSON.stringify(initial().face),
    cityPlan,true,(await lobby(u)).outing.badge);
  const lobby=async u=>(await u.call('coast_list')).rooms.find(r=>r.room===room);
  await entry(a,sid);
  const plant=async seq=>planters.call('coast_plant',a.id,id,sid,1,seq,uuid(),'plant',
    JSON.stringify({area:0,species:2,confirm:true}));
  const block=()=>viewers.call('block',a.id);
  const finish=async(first,second,start)=>{
    // Wait for a known lock dependency or full completion, never a timing guess.
    let done=false;
    const next=start().then(value=>({value}),error=>({error})).finally(()=>{done=true;});
    try{
      for(let i=0;i<128&&!done;i++){
        const row=await db.query('select $1::int=any(pg_blocking_pids($2)) as queued',
          [first.c.processID,second.c.processID]);
        if(row.rows[0].queued)break;
        if(i===127&&!done)assert.fail('no ordering boundary');
      }
    }finally{await first.c.query('commit');}
    const result=await next;
    if(result.error)throw result.error;
  };
  for(const n of [1,2]){
    await db.query(`update warmth_coast_private.passes set moved=moved-interval '1 second'
      where outing=$1 and pid=$2`,[id,a.id]);
    if(n===1){
      await planters.c.query('begin');await plant(n);
      await finish(planters,viewers,block);
    }else{
      await viewers.c.query('begin');await block();
      await finish(viewers,planters,()=>plant(n));
    }
    await b.call('unblock',a.id);
    const read=async u=>(await db.query('select warmth_coast_private.garden_of($1,$2) as g',[room,u.id])).rows[0].g.beds;
    assert.deepEqual(await read(h),[[0,0,0,1,-1]]);
    assert.deepEqual(await read(a),[[0,0,0,1,2]]);
    assert.deepEqual(await read(b),[],n===1?'plant then block':'block then plant');
    const [[,,mark]]=(await lobby(a)).myPlants;
    await a.call('coast_uproot',a.id,room,0,mark,true);
  }
  assert.deepEqual((await entry(b,uuid())).garden.beds,[]);
  console.log('Both commit orders keep retired plant visibility closed after unblocking');
});
