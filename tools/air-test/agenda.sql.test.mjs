import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {uuid} from './db.mjs';
import {exercise} from './crew-db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const shifts=sql('20270220_warmth_air_shifts'),agenda=sql('20270221_warmth_air_agenda');
const upcoming=(u,filter='all',after,who=u.pid)=>u.call('air_agenda',who,filter,after?.due??null,after?.number??null);
const time=new Date(Math.ceil(Date.now()/60000)*60000+7200000).toISOString();
const later=new Date(Date.parse(time)+45000).toISOString();
await exercise(async({pg,query,host,group:[a,b],create,control,agree,page,room,login})=>{
  await pg.query(shifts);
  await agree(a);await agree(b);await control('end');
  const first=await create(host,'潮汐表',uuid(),'radio',time);
  const old=await host.call('air_list',room);
  await pg.query(agenda);await pg.query(agenda);
  const updated=await host.call('air_list',room);
  assert.equal(updated.agenda,1);
  assert.deepEqual(updated.shows,old.shows);
  assert.deepEqual(updated.rooms,old.rooms);
  const [access]=await query(`select has_function_privilege('anon',$1,'execute') anon,
     has_function_privilege('service_role',$1,'execute') service,
     has_function_privilege('authenticated',$1,'execute') member`,
    ['public.warmth_link_air_agenda(uuid,text,timestamptz,bigint)']);
  assert.deepEqual(access,{anon:false,service:false,member:true});
  const read=u=>page(u,first.id);
  const change=async(viewer,op,peer)=>{
    const p=(await read(viewer)).shifts.pairs.find(v=>v.id===peer.pid);
    return viewer.call('air_shift',first.id,uuid(),viewer.pid,op,peer.pid,p.key,time);
  };
  await change(host,'ask',a);
  const extra=await login('noaccess');
  for(const p of [extra,b]){
    assert.deepEqual((await upcoming(p)).items,[]);
    await assert.rejects(upcoming(p,'all',null,a.pid),/LINK_AIR_ACCESS/);
  }
  const [visible]=(await upcoming(a)).items;
  assert.equal(visible.id,first.id);assert.equal(visible.role,'asked');
  assert.deepEqual(Object.keys(visible).sort(),['due','id','name','number','overlap','presenter','role','title']);
  assert.equal(visible.overlap,false);
  assert.equal((await upcoming(host)).items[0].role,'host');
  assert.deepEqual((await upcoming(a,'host')).items,[]);
  const own=(await a.call('group_create','另一個群',[host.pid])).room;
  const second=await a.call('air_create',own,uuid(),'下午茶','radio',later);
  assert.equal((await upcoming(a,'asked')).items[0].overlap,true);
  assert.equal((await upcoming(a,'host')).items[0].overlap,false);
  assert.equal((await upcoming(host)).items[0].overlap,false);
  await change(host,'ask',b);
  assert.equal((await upcoming(b)).items[0].overlap,false);
  await change(a,'yes',a);
  const both=await upcoming(a);
  assert.equal(both.me,a.pid);assert.equal(both.v,1);
  assert.deepEqual(both.items.map(i=>[i.role,i.id,i.overlap]),[['ready',first.id,true],['host',second.id,true]]);
  assert.deepEqual((await upcoming(a,'ready')).items,[both.items[0]]);
  assert.deepEqual((await upcoming(a,'asked')).items,[]);
  assert.equal((await upcoming(b)).items[0].overlap,false);
  assert.equal((await upcoming(host)).items.length,1);
  await change(b,'no',b);
  assert.deepEqual((await upcoming(b)).items,[]);
  await a.call('leave',room);
  assert.deepEqual((await upcoming(a)).items.map(i=>[i.role,i.overlap]),[['host',false]]);
  await host.call('air_action',first.id,uuid(),'open',{},(await read(host)).edition);
  assert.deepEqual((await upcoming(host)).items,[]);
  await a.call('air_action',second.id,uuid(),'cancel',{},(await page(a,second.id)).edition);
  assert.deepEqual((await upcoming(a)).items,[]);
  console.log('Private agenda, no mutation, role filters, cross-group timing, cancellation and membership changes');
});
await exercise(async({pg,host,group:[a],control,query})=>{
  await control('end');
  await pg.query(shifts);await pg.query(agenda);
  for(const filter of [null,'all-private','late'])await assert.rejects(upcoming(host,filter),/LINK_AIR_INPUT/);
  for(const cursor of [{number:2},{due:time},{number:0,due:time},{due:'infinity',number:1}]){
    await assert.rejects(upcoming(host,'all',cursor),/LINK_AIR_INPUT/);
  }
  // Dated fixtures span multiple groups and pages. Each actual audience
  // row still has to match the original membership timestamp.
  for(let n=0;n<7;n++){
    const {room}=await host.call('group_create','採集站 '+n,[a.pid]);
    await query(`with created as (
        insert into warmth_air_private.shows(room,owner,title,mode,due)
          select $1,$2,'放送 '||i,'radio',$3::timestamptz from generate_series(1,5) i returning id
      ) insert into warmth_air_private.audience(show_id,pid,joined)
        select c.id,m.user_id,m.joined_at from created c cross join public.warmth_link_members m where m.room_id=$1`,
      [room,host.pid,time]);
  }
  const first=await upcoming(host);
  assert(first.more);assert.equal(first.items.length,12);
  assert(first.items.every(i=>i.overlap));
  assert.equal((await host.call('air_list')).shows.length,30);
  const cursor=first.items.at(-1);
  await query('update warmth_air_private.shows set ended=now() where id=$1',[cursor.id]);
  const second=await upcoming(host,'all',cursor);
  const third=await upcoming(host,'all',second.items.at(-1));
  assert.equal(second.items.length,12);assert(second.more);
  assert.equal(third.items.length,11);assert(!third.more);
  const rows=[...first.items,...second.items,...third.items];
  assert.equal(new Set(rows.map(i=>i.id)).size,35);
  for(let n=1;n<rows.length;n++)assert(BigInt(rows[n].number)>BigInt(rows[n-1].number));
  assert.deepEqual((await upcoming(a)).items,[]);
  await query("update warmth_air_private.shows set due=now()-interval '25 hours' where ended is null");
  assert.deepEqual((await upcoming(host)).items,[]);
  console.log('Tied start times, 35 programmes across seven groups, expired items and cancelled cursor');
},1);
