// Two tabs per writer, real row locks, isolated migration fixture only.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {desk,offer,act,state,uuid} from './db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
await desk(async({pg,a,a2,b,b2})=>{
  await pg.query(sql('20270129_warmth_stage_cues'));
  await pg.query(sql('20270201_warmth_studio_takes'));
  const {id}=await offer(a,b);
  await act(b,id,1,'join');
  const msg={path:'line.0.0',frames:4,shape:'audio',sound:true,rights:true};
  const bytes=Buffer.alloc(16000,7).toString('base64');
  const call=(author,d,operation,args={},media='')=>author.call('studio_sample',id,author.pid,uuid(),d.tick,
    operation,true,d.samples.until,args,media);
  const start=async()=>{
    for(const u of [a,b])await call(u,await state(u,id),'grant',{mode:'audio'});
    return state(a,id);
  };
  const post=async()=>call(a,await state(a,id),'post',msg,bytes);
  const hear=(u,d)=>u.call('studio_listen',id,u.pid,d.tick,d.samples.items[0].id);
  await start();
  await post();
  const active=await state(a,id);
  await b.c.query('begin');
  try{
    await call(b,active,'revoke');
    const reading=assert.rejects(hear(a2,active),/CHANGED|OPTIN/);
    const posting=assert.rejects(call(b2,active,'post',msg,bytes),/CHANGED|OPTIN/);
    // Confirm the two operations have reached the locks before releasing.
    let waiting=0;
    for(let i=0;i<120&&waiting!==2;i++){
      const r=await pg.query("select count(*)::int as n from pg_stat_activity where pid=any($1::int[]) and wait_event_type='Lock'",[[a2.c.processID,b2.c.processID]]);
      waiting=r.rows[0].n;
      if(waiting<2)await pg.query('select pg_sleep(0.01)');
    }
    await b.c.query('commit');
    await Promise.all([reading,posting]);
    assert.equal(waiting,2);
  }finally{await b.c.query('rollback');}
  assert.deepEqual((await state(b,id)).samples.items,[]);
  console.log('PASS a pending revocation takes precedence over both a stale media read and a second upload');
  await start();
  for(let i=2;i<=8;i++){
    await post();
    if(i<8){
      const d=await state(a,id);
      await call(a,d,'remove',{id:d.samples.items[0].id});
    }
  }
  const active2=await state(b,id);
  for(let i=0;i<19;i++)await hear(b,active2);
  const last=await Promise.allSettled([b,b2].map(u=>hear(u,active2)));
  assert.equal(last.filter(r=>r.status==='fulfilled').length,1);
  assert.match(String(last.find(r=>r.status==='rejected').reason),/LINK_RATE/);
  const remove=await state(a,id);
  await call(a,remove,'remove',{id:remove.samples.items[0].id});
  await assert.rejects(post(),/LINK_RATE/);
  assert.deepEqual((await state(a,id)).samples.items,[]);
  console.log('PASS eight posts per account, no double consumption at the read limit, removal still available');
});
