// Isolated PostgreSQL only. Use real SDK 1 signatures and app approvals.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {useFestival,approve} from '../festival-test/db.mjs';
import K from '../../yw-sdk.js';
import S from '../../yw-release.js';
const text=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const before=text('../../supabase/migrations/20270130_warmth_sdk_editions.sql');
const change=text('../../supabase/migrations/20270204_warmth_sdk_handoff.sql');
const demo=K.parse(text('../warmth-sdk/ink.warmth-app.json'));
const app=demo.sdk.id,H=S.handoff;
const a=await S.newKey(),b=await S.newKey(),c=await S.newKey();
await useFestival(async({host,viewer,connect,pg,scalar})=>{
  const other=await connect(),who=host.uid,reader=viewer.uid;
  await other.query('set role service_role');
  await pg.query(before);
  const call=async(conn,name,...args)=>(await conn.query('select public.warmth_sdk_'+name+'('+args.map((x,i)=>'$'+(i+1)).join(',')+') as x',args)).rows[0].x;
  const db=(...args)=>call(other,...args);
  const vm=(name,...args)=>call(pg,name,...args);
  const issuer=await S.issuer(who);
  const sign=(pair=a,v='1.0.0',id=app)=>S.sign({...demo,sdk:{...demo.sdk,id,version:v}},issuer,'original',pair);
  const submit=(s,operation=K.random())=>db('submit',who,operation,K.serialize(s.pkg),s.seal,true);
  const state=(u=who,id=app)=>db('station',u,id);
  const read=(row,u=reader)=>db('fetch',u,row.id,row.pin);
  const step=(stage,body,ok=true,u=who,id=app)=>db('handoff',u,id,stage,body,ok);
  const more=(stage,body)=>vm('handoff',who,app,stage,body,true);
  const request=r=>step('request',r);
  const cancel=r=>step('cancel',{nonce:r.nonce});
  const advance=async(row)=>{
    await pg.query('alter table public.warmth_market_items disable trigger warmth_market_items_guard');
    try{await pg.query("update public.warmth_market_items set created_at=now()-interval '2 minutes' where id=$1",[row.id]);}
    finally{await pg.query('alter table public.warmth_market_items enable trigger warmth_market_items_guard');}
  };
  async function candidate(pair=b,patch={}){
    const info=await state();
    const payload={format:H.protocol,issuer,app,previous:info.key,replacement:await S.publicKey(pair),
      seq:info.history.length+1,version:info.version,nonce:K.random(),expires:info.server+720,...patch};
    return H.endorse(payload,'request',pair);
  }
  const initial=await sign(),op=K.random();
  const first=await submit(initial,op);
  await approve(scalar,first);
  const previous=await read(first);
  await pg.query(change);await pg.query(change);
  assert.deepEqual(await read(first),previous);
  for(const sig of ['station(uuid,text)','handoff(uuid,text,text,jsonb,boolean)','fetch(uuid,bigint,text)']){
    for(const role of ['anon','authenticated','service_role'])
      assert.equal(await scalar("has_function_privilege($1,$2,'EXECUTE')",role,'public.warmth_sdk_'+sig),role==='service_role');
  }
  for(const conn of [host.c,viewer.c,other])await assert.rejects(conn.query('select * from warmth_sdk_private.handoffs'),/permission denied/);
  await assert.rejects(call(host.c,'station',who,app),/permission denied/);
  await assert.rejects(state(null),/MARKET_AUTH/);
  await assert.rejects(state(who,'../bad'),/MARKET_FIELD/);
  const blank=await state(reader),old=await state();
  assert.equal(blank.key,null);assert.equal(blank.version,null);
  assert.equal(blank.pending,null);assert.deepEqual(blank.history,[]);
  assert.equal(old.issuer,issuer);assert.equal(old.key,initial.seal.key);assert.equal(old.version,'1.0.0');
  const r=await candidate();
  for(const value of [null,{},[],{...r,extra:1},{...r,approval:'0'.repeat(128)},{...r,seq:'1'},
          {...r,issuer:blank.issuer},{...r,replacement:old.key},{...r,request:null}]){
    await assert.rejects(request(value),/MARKET_FIELD|MARKET_SEAL/);
  }
  await assert.rejects(step('request',r,false),/MARKET_FIELD/);
  await assert.rejects(step('request',r,true,reader),/MARKET_NONE/);
  for(const patch of [{expires:old.server-1},{expires:old.server+1000},{seq:2},{version:'0.0.1'}])
    await assert.rejects(request(await candidate(b,patch)),/MARKET_STALE/);
  const approvals=await H.endorse(r,'approval',a);
  await assert.rejects(step('approval',approvals),/MARKET_STALE/);
  const duplicates=await Promise.all([request(r),more('request',r)]);
  assert.notEqual(duplicates[0].duplicate,duplicates[1].duplicate);
  assert.deepEqual((await state()).pending,{record:r,state:'request'});
  assert.equal((await state(reader)).pending,null);
  assert.deepEqual(await read(first),previous);
  await assert.rejects(request(await candidate(c)),/MARKET_STALE/);
  await assert.rejects(request(await candidate(c,{nonce:r.nonce})),/MARKET_DUP/);
  assert.equal((await cancel(r)).duplicate,false);
  assert.equal((await cancel(r)).duplicate,true);
  await assert.rejects(request(r),/MARKET_STALE/);
  await assert.rejects(step('approval',approvals),/MARKET_STALE/);
  assert.equal((await state()).pending,null);
  console.log('✓ Upgraded v1 releases still identical, private proposals, owner binding, freshness and cancellation');

  const race=await Promise.allSettled([request(await candidate(b)),more('request',await candidate(c))]);
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  assert.match(race.find(x=>x.status==='rejected').reason.message,/STALE/);
  const stale=(await state()).pending.record;
  const priorApproval=await H.endorse(stale,'approval',a);
  await step('approval',priorApproval);
  await advance(first);
  const second=await submit(await sign(a,'1.1.0'));
  await approve(scalar,second);
  assert.equal((await state()).pending,null);
  assert.equal((await step('approval',priorApproval)).duplicate,true);
  const partner=stale.replacement===await S.publicKey(b)?b:c;
  await assert.rejects(step('activation',await H.endorse(priorApproval,'activation',partner)),/MARKET_STALE/);
  assert.equal((await state()).key,initial.seal.key);
  const record=await candidate();
  await request(record);
  const approved=await H.endorse(record,'approval',a),complete=await H.endorse(approved,'activation',b);
  await assert.rejects(step('activation',complete),/MARKET_STALE|MARKET_DUP/);
  const pair=await Promise.all([step('approval',approved),more('approval',approved)]);
  assert.notEqual(pair[0].duplicate,pair[1].duplicate);
  assert.equal((await state()).key,initial.seal.key);
  await assert.rejects(submit(await sign(b,'1.1.1')),/MARKET_SIGNER/);
  assert.deepEqual((await state()).pending,{state:'approval',record:approved});
  const results=await Promise.all([step('activation',complete),more('activation',complete)]);
  assert.notEqual(results[0].duplicate,results[1].duplicate);
  const now=await state();
  assert.equal(now.pending,null);assert.equal(now.key,record.replacement);
  assert.deepEqual(now.history,[complete]);assert.equal(now.version,'1.1.0');
  await assert.rejects(cancel(record),/MARKET_STALE/);
  await assert.rejects(request(await candidate(a)),/MARKET_STALE/);
  await assert.rejects(submit(await sign(a,'1.1.1')),/MARKET_SIGNER/);
  await assert.rejects(submit(await sign(b,'1.0.9')),/MARKET_VERSION/);
  assert.deepEqual(await submit(initial,op),{...first,status:'approved',duplicate:true});
  assert.deepEqual(await read(first),previous);
  assert(!Object.hasOwn(await read(second),'history'));
  console.log('✓ Competing requests, unmodified receipts and signer until activation, no key cycles or downgrade');

  await advance(second);
  const third=await submit(await sign(b,'1.1.1'));
  await assert.rejects(read(third),/MARKET_GONE/);
  await approve(scalar,third);
  const current=await read(third);
  assert.deepEqual(current.history,[complete]);
  assert(!JSON.stringify(current).includes(who));
  await H.authorize(current.pkg,current.seal,current.history,initial);
  await advance(third);
  const independent=await submit(await sign(a,'1.0.0','test.publisher.second'));
  assert.equal((await state(who,'test.publisher.second')).key,initial.seal.key);

  const another=await candidate(c);
  await request(another);
  const agreed=await H.endorse(another,'approval',b);
  await step('approval',agreed);
  const ending=await H.endorse(agreed,'activation',c);
  const closing=await Promise.allSettled([cancel(another),more('activation',ending)]);
  assert.equal(closing.filter(x=>x.status==='fulfilled').length,1);
  assert.match(closing.find(x=>x.status==='rejected').reason.message,/STALE/);
  let final=ending;
  if(closing[0].status==='fulfilled'){
    const fresh=await candidate(c);
    const agreement=await H.endorse(fresh,'approval',b);
    final=await H.endorse(agreement,'activation',c);
    await request(fresh);await step('approval',agreement);await step('activation',final);
  }
  await advance(independent);
  const fourth=await submit(await sign(c,'2.0.0'));
  await approve(scalar,fourth);
  await pg.query(change);
  assert.deepEqual(await read(third),current);
  const item=await read(fourth);
  assert.deepEqual(item.history,[complete,final]);
  await H.authorize(item.pkg,item.seal,item.history,initial);
  await H.authorize(item.pkg,item.seal,item.history,current);
  assert.deepEqual((await state()).history,item.history);
  await db('withdraw',who,fourth.id,fourth.pin,true);
  await assert.rejects(read(fourth),/MARKET_GONE/);
  assert.deepEqual(await read(third),current);
  console.log('✓ Single winner on cancellation race, historical projections, unrelated app, full lineage and withdrawal');
});
