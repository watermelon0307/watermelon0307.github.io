// Run only with disposable PostgreSQL and isolated Studio test identities.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {desk,offer,act,state,uuid,lookup,history,list,note} from './db.mjs';
import {normalize,create,frame,layerFormat} from '../../os/quill/reel-model.mjs';

const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const migration=sql('20270210_warmth_studio_live');
const before=['20270129_warmth_stage_cues','20270201_warmth_studio_takes','20270207_warmth_studio_cut','20270208_warmth_studio_layers'].map(sql).join('\n');
const sound={kind:'audio',hash:'d'.repeat(64),ticks:120,bytes:5812};
const base=normalize({...create('鐘聲'),clips:[frame(null,'書店'),frame(null,'早晨'),frame(sound,'春雨')]});
const band=start=>({track:0,start,media:sound,from:5,to:15,volume:80,fadeIn:2,fadeOut:1});
const mix=normalize({...base,format:layerFormat,layers:[band(0),band(15)],music:{media:sound,offset:2,start:0,volume:88}});
const hide=v=>assert.doesNotMatch(JSON.stringify(v),/鐘聲|書店|早晨|春雨|dddddddddd|回程|霧燈|"(live|work|plan|proposal|stamps)"/);
const params=({media,...rest},change)=>({...rest,...change});
const stamp=(d,slot)=>d.live.stamps[slot]??d.live.start;
const section=(d,slot,value)=>({slot,value,stamp:stamp(d,slot)});

async function setup({a,b,pg},plan){
  await pg.query(before);
  const {id}=await offer(a,b,note());
  await act(b,id,1,'join');
  const read=async(z,known=null,n=null)=>z.call('studio_cut_view',id,z.pid,n??(await state(z,id)).tick,known);
  const send=(z,op,d,body={},opts={})=>z.call('studio_cut',id,opts.actor??z.pid,opts.nonce??uuid(),opts.tick??d.tick,
    op,opts.yes??true,opts.token??(op==='patch'?d.live?.id||null:d.token),body);
  const change=async(z,op,body={})=>{
    const d=await read(z),r=await send(z,op,d,body);
    assert.equal(r.tick,d.tick+1);
    assert(!r.duplicate);hide(r);
    return read(z);
  };
  await change(a,'grant');await change(b,'grant');
  if(plan.layers){await change(a,'tracks');await change(b,'tracks');}
  await change(a,'submit',plan);await change(b,'approve');
  const original=await read(b);
  assert.equal(original.coediting,undefined);
  await pg.query(migration);await pg.query(migration);
  const current=await read(b);
  assert.equal(current.coediting,true);assert.equal(current.live,null);
  for(const k of ['token','until','tick','plan','version','mine_tracks','peer_tracks'])assert.deepEqual(current[k],original[k]);
  return {read,send,change,id};
}

await desk(async db=>{
  const {a,b,c,pg,query}=db,{id,read,send,change}=await setup(db,base);
  const offer0=await change(a,'pair');
  assert.deepEqual(offer0.live,{mine:true,by_me:null});
  assert.equal((await read(b)).live.mine,false);
  await assert.rejects(send(a,'pair',offer0),/OPTIN/);
  await assert.rejects(send(a,'submit',offer0,mix),/REVIEW/);
  await assert.rejects(send(b,'finish',offer0),/REVIEW/);
  await assert.rejects(send(b,'patch',offer0,{}),/CHANGED/);
  await assert.rejects(send(b,'pair',offer0,{},{yes:false}),/CONFIRM/);
  await assert.rejects(send(c,'pair',offer0),/ACCESS/);
  await assert.rejects(send(a,'pair',offer0,{},{actor:b.pid}),/CONFIRM/);
  const x=await change(b,'pair');
  assert.equal(x.live.mine,false);assert.equal(x.live.start,x.tick);
  assert.deepEqual(x.live.work,base);assert.deepEqual(x.live.stamps,{});
  assert.equal((await read(a,x.token)).live,undefined);
  await assert.rejects(send(a,'finish',x),/REVIEW/);
  await assert.rejects(send(a,'tracks',x),/REVIEW/);
  await assert.rejects(send(a,'pair',x),/OPTIN/);
  console.log('PASS two-sided opt-in, original accepted cut and permissions preserved on repeated upgrade');

  const first=section(x,'clip/0',params(base.clips[0],{caption:'回程'}));
  const second=section(x,'clip/1',params(base.clips[1],{caption:'霧燈'}));
  const nonce=uuid();
  const both=await Promise.all([send(a,'patch',x,first,{nonce}),send(b,'patch',x,second)]);
  assert.deepEqual(both.map(d=>d.tick).sort((p,q)=>p-q),[x.tick+1,x.tick+2]);
  assert((await send(a,'patch',x,first,{nonce})).duplicate);
  await assert.rejects(send(a,'patch',x,second,{nonce}),/REQUEST/);
  hide(await lookup(a,nonce));hide(both);
  const together=await read(a);
  assert.deepEqual(together.plan,base);
  assert.deepEqual(together.live.work.clips.map(o=>o.caption),['回程','霧燈','春雨']);
  assert.equal(stamp(together,'clip/0'),both[0].tick);
  assert.equal(stamp(together,'clip/1'),both[1].tick);
  hide(await state(a,id));hide(await list(b));hide(await history(a,id));
  await assert.rejects(send(a,'finish',x),/CHANGED/);
  const update=section(together,'clip/2',params(base.clips[2],{volume:42}));
  const other={...update,value:{...update.value,volume:63}};
  const race=await Promise.allSettled([send(a,'patch',together,update),send(b,'patch',together,other)]);
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  assert.match(race.find(x=>x.status==='rejected').reason.message,/CONFLICT/);
  let now=await read(a);
  assert.equal(now.tick,x.tick+3);
  await send(a,'patch',now,section(now,'clip/0',params(base.clips[0])));
  await assert.rejects(send(b,'patch',x,first),/CONFLICT/);
  now=await read(a);
  await pg.query(migration);
  assert.deepEqual((await read(a)).live,now.live);
  const result=await change(b,'finish');
  assert.equal(result.live,null);assert.deepEqual(result.proposal,now.live.work);
  assert.equal(result.mine,true);assert.deepEqual(result.plan,base);
  await assert.rejects(send(b,'approve',result),/REVIEW/);
  await assert.rejects(send(a,'patch',now,first),/CHANGED/);
  await assert.rejects(send(a,'pair',result),/REVIEW/);
  const final=await change(a,'approve');
  assert.equal(final.version,2);assert.deepEqual(final.plan,result.proposal);assert.equal(final.live,null);
  assert.equal((await query('select count(*) n from warmth_studio_private.cuts where live is not null'))[0].n, '0');
  console.log('PASS concurrent different blocks, same-block conflict, ABA, exact receipts, no draft in project history, separate approval');
});

await desk(async db=>{
  const {a,b,c,pg,query}=db,{id,read,send,change}=await setup(db,mix);
  for(const role of ['authenticated','anon','service_role']){
    const [row]=await query(`select
      has_function_privilege('${role}','warmth_studio_private.live_edit(jsonb,uuid,int,int,jsonb,boolean)','execute') f,
      has_table_privilege('${role}','warmth_studio_private.cuts','select,insert,update,delete') priv`);
    assert(!row.f&&!row.priv);
  }
  await change(a,'pair');await change(b,'dissolve');
  assert.equal((await read(a)).live,null);
  await change(b,'pair');
  const x=await change(a,'pair');
  const data=section(x,'layer/0',params(mix.layers[0],{volume:75}));
  const v=data.value;
  const changes=[
    null,{...data,bad:false},{...data,slot:0},{...data,slot:'layer/01'},
    {...data,slot:'layer/2'},{...data,slot:'clip/3'},{...data,slot:'layers'},{...data,slot:'music/start'},
    {...data,slot:'settings',value:{title:'海報',palette:'sea',canvas:'tall',music:null}},
    {...data,value:{}},{...data,value:null},{...data,value:{...v,media:sound}},
    {...data,value:{...v,start:9}},{...data,value:{...v,track:4}},
    {...data,value:{...v,fadeIn:10}},{...data,value:{...v,volume:99.8}},
    section(x,'clip/2',params(mix.clips[2],{to:121})),
    section(x,'clip/2',params(mix.clips[2],{caption:'一'.repeat(81)})),
    section(x,'clip/0',params(mix.clips[0],{caption:'1234567'})),
    section(x,'music',params(mix.music,{start:3001})),
    section(x,'music',{...mix.music,volume:1})
  ];
  for(const bad of changes)await assert.rejects(send(a,'patch',x,bad),/LINK_(STUDIO_INPUT|STUDIO_CUT|SAFETY|FESTIVAL_SCRIPT)/);
  await assert.rejects(send(a,'patch',x,data,{token:x.token}),/CHANGED/);
  await assert.rejects(send(a,'patch',x,data,{tick:x.tick-1}),/CONFLICT/);
  await assert.rejects(send(b,'patch',x,data,{tick:x.tick+1}),/CHANGED/);
  await assert.rejects(send(b,'patch',x,data,{yes:false}),/CONFIRM/);
  await assert.rejects(send(c,'patch',x,data),/ACCESS/);
  await assert.rejects(send(a,'patch',x,data,{actor:b.pid}),/CONFIRM/);
  assert.deepEqual((await read(b)).live.work,mix);
  await send(a,'patch',x,data);
  await send(b,'patch',x,section(x,'settings',{title:'小雨',palette:'sea',canvas:'wide'}));
  await send(a,'patch',x,section(x,'music',params(mix.music,{offset:6})));
  await send(b,'patch',x,section(x,'layer/1',params(mix.layers[1],{start:11})));
  const updated=await read(b);
  const doc=updated.live.work;
  assert.equal(doc.title,'小雨');assert.equal(doc.palette,'sea');
  assert.equal(doc.music.offset,6);assert.equal(doc.layers[0].volume,75);
  assert.equal(doc.layers[1].start,11);
  assert.deepEqual(normalize(doc),doc);
  assert.deepEqual(updated.plan,mix);
  // Each layout fits the baseline, but together they overlap.
  await assert.rejects(send(a,'patch',updated,section(updated,'layer/0',params(doc.layers[0],{start:3}))),/CUT/);
  const inactive=await change(a,'dissolve');
  assert.equal(inactive.live,null);assert.deepEqual(inactive.plan,mix);
  await change(a,'pair');const again=await change(b,'pair');
  assert.notEqual(again.live.id,x.live.id);
  await assert.rejects(send(a,'patch',updated,data),/CHANGED/);
  await assert.rejects(send(b,'finish',updated),/CHANGED/);
  await send(a,'patch',again,section(again,'clip/0',params(mix.clips[0],{caption:'旅人'})));
  const recent=await read(b);
  await change(b,'revoke');
  assert.equal((await read(a)).token,null);
  await assert.rejects(send(b,'patch',recent,data),/OPTIN/);
  assert.equal((await query('select count(*) n from warmth_studio_private.cuts'))[0].n,'0');
  console.log('PASS',changes.length,'invalid patches, role access, whole mix validation, both directions of consent, close and revoke');
});

await desk(async db=>{
  const {a,b,pg,query}=db,{read,send,change}=await setup(db,base);
  await change(a,'pair');const d=await change(b,'pair');
  await pg.query("update warmth_studio_private.cuts set until_at=now()-interval '1 second'");
  const expired=await read(b);
  assert.equal(expired.token,null);assert(!expired.live);
  await assert.rejects(send(a,'patch',d,section(d,'clip/0',params(base.clips[0],{caption:'海岸'}))),/OPTIN/);
  await change(b,'grant');await change(a,'grant');await change(a,'submit',base);await change(b,'approve');
  await change(b,'pair');const fresh=await change(a,'pair');
  for(let n=0;n<40;n++){
    await change(a,'patch',section(await read(a),'clip/0',params(base.clips[0],{caption:n%2?'雲':'雨'})));
  }
  await assert.rejects(change(a,'patch',section(await read(a),'clip/0',params(base.clips[0],{caption:'晴'}))),/LINK_RATE/);
  const last=await read(b);
  assert.equal(last.live.work.clips[0].caption,'雲');
  assert.equal(last.live.id,fresh.live.id);
  await pg.query('update public.warmth_link_friends set invites_on=false where user_id=$1',[b.pid]);
  await assert.rejects(read(a),/ACCESS/);
  await assert.rejects(send(b,'finish',last),/ACCESS/);
  assert.equal((await query('select count(*) n from warmth_studio_private.cuts'))[0].n,'0');
  console.log('PASS expiry, 40 edits per minute for this actor and permission withdrawal');
});
