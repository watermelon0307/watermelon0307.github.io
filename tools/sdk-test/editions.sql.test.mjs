// Real disposable PostgreSQL. No production data, messages or payments.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {useFestival,publish,catalog,approve} from '../festival-test/db.mjs';
import sdk from '../../yw-sdk.js';
import S from '../../yw-release.js';
const text=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const migration=text('../../supabase/migrations/20270130_warmth_sdk_editions.sql');
const original=sdk.parse(text('../warmth-sdk/ink.warmth-app.json'));
const paired=await S.newKey();
await useFestival(async({pg,host,viewer,editor,other,scalar})=>{
  const who=host.uid,reader=viewer.uid;
  await publish(viewer);
  const [play]=(await catalog(viewer,true)).items;
  await approve(scalar,play);
  const view=id=>scalar('public.warmth_admin_market_get($1)',id);
  const prior=await view(play.id);
  await pg.query(migration);
  await pg.query(migration);
  assert.deepEqual(await view(play.id),prior);
  const list=(u=who,mine=false,q='',before=null)=>scalar('public.warmth_sdk_catalog($1,$2,$3,$4)',u,mine,q,before);
  const desk=await list(),issuer=desk.issuer;
  assert.match(issuer,/^[a-f0-9]{64}$/);
  assert.deepEqual(desk.items,[]);
  const build=(v,keys=paired)=>S.sign({...original,sdk:{...original.sdk,version:v}},issuer,'original',keys);
  const signed=await build('1.0.0'),op=sdk.random();
  const submit=(r=signed,key=op,user=who,confirm=true,content=sdk.serialize(r.pkg))=>
    scalar('public.warmth_sdk_submit($1,$2,$3,$4,$5)',user,key,content,r.seal,confirm);
  const fetch=(id,pin=signed.seal.pin,user=reader)=>scalar('public.warmth_sdk_fetch($1,$2,$3)',user,id,pin);
  const withdraw=(id,pin=signed.seal.pin,user=who,confirmed=true)=>scalar('public.warmth_sdk_withdraw($1,$2,$3,$4)',user,id,pin,confirmed);
  for(const name of ['submit','catalog','fetch','withdraw']){
    const fn='public.warmth_sdk_'+name;
    const sig={submit:'uuid,text,text,jsonb,boolean',catalog:'uuid,boolean,text,bigint',fetch:'uuid,bigint,text',withdraw:'uuid,bigint,text,boolean'}[name];
    for(const role of ['anon','authenticated','service_role'])
      assert.equal(await scalar("has_function_privilege($1,$2,'EXECUTE')",role,fn+'('+sig+')'),role==='service_role');
  }
  for(const account of [host,editor,viewer,other]){
    await assert.rejects(account.c.query('select source from warmth_sdk_private.editions'),/permission denied/);
    await assert.rejects(account.c.query('select public.warmth_sdk_catalog($1,false,null,null)',[who]),/permission denied/);
  }
  await assert.rejects(list(null),/AUTH/);
  await assert.rejects(submit(signed,op,reader),/SEAL/);
  await assert.rejects(submit(signed,op,who,false),/FIELD/);
  await assert.rejects(submit(signed,op,who,true,sdk.serialize({...original,author:'別人'})),/SEAL/);
  const a=await submit(),again=await submit();
  assert.equal(a.duplicate,false);assert.equal(a.status,'pending');
  assert.deepEqual(again,{...a,duplicate:true});
  assert.equal((await submit(await build('1.0.0'),sdk.random())).id,a.id);
  const page=await list(who,true);
  assert.equal(page.items.length,1);assert.equal(page.items[0].status,'pending');
  assert.equal((await list(reader)).items.length,0);
  await assert.rejects(fetch(a.id),/GONE/);
  const full=await view(a.id);
  assert.deepEqual(full.content.pkg,signed.pkg);assert.deepEqual(full.content.seal,signed.seal);
  console.log('✓ old review queue preserved, private draft, identity, publication receipt, role ACL and full review');
  await approve(scalar,a);
  const publicShelf=await list(reader,false,'拾光');
  assert.equal(publicShelf.items[0].status,'approved');
  assert.equal(publicShelf.items[0].mine,false);
  assert.equal((await list(reader,false,'',a.id)).items.length,0);
  assert.equal((await list(reader,true)).items.length,0);
  assert.equal((await list(reader,false,'q_not_found')).items.length,0);
  assert.equal(await scalar('public.warmth_market_get($1,$2)',who,a.id),null);
  assert.deepEqual(await scalar("public.warmth_market_list($1,'','new','',false,0,30)",reader),[]);
  const receipt=await fetch(a.id);
  assert.deepEqual(await S.verify(receipt.pkg,receipt.seal,issuer),signed);
  assert(!JSON.stringify([publicShelf,receipt]).includes(who));
  assert(!JSON.stringify(publicShelf).includes(signed.pkg.html));
  await assert.rejects(fetch(a.id,'2'.repeat(64)),/GONE/);
  await assert.rejects(withdraw(a.id,signed.seal.pin,reader),/NONE/);
  await assert.rejects(withdraw(a.id,signed.seal.pin,who,false),/FIELD/);
  console.log('✓ separate SDK shelf, approval, private account ID, authenticated downloads and explicit withdrawal');
  const v=await build('1.0.1');
  await assert.rejects(submit(v),/DUP/);
  await assert.rejects(submit(await build('0.9.9'),sdk.random()),/VERSION/);
  await assert.rejects(submit(await build('1.0.2',await S.newKey()),sdk.random()),/SIGNER/);
  await assert.rejects(submit(v,sdk.random()),/RATE/);
  await pg.query("alter table public.warmth_market_items disable trigger warmth_market_items_guard");
  try{await pg.query("update public.warmth_market_items set created_at=now()-interval '2 minutes' where id=$1",[a.id]);}
  finally{await pg.query("alter table public.warmth_market_items enable trigger warmth_market_items_guard");}
  const b=await submit(v,sdk.random());
  assert.equal(String((await view(b.id)).previous_id),a.id);
  assert.deepEqual((await list(reader)).items.map(x=>x.id),[a.id]);
  await approve(scalar,b,'reject');
  await assert.rejects(fetch(b.id,v.seal.pin),/GONE/);
  assert.equal((await list(who,true)).items[0].status,'rejected');
  assert.deepEqual(await withdraw(a.id),await withdraw(a.id));
  await assert.rejects(approve(scalar,a),/MARKET_NONE/);
  await assert.rejects(fetch(a.id),/GONE/);
  await assert.rejects(submit(),/GONE/);
  assert.equal((await list(who,true)).items.find(x=>x.id===a.id).status,'withdrawn');
  assert.equal((await list(reader)).items.length,0);
  assert.equal(await scalar('(select count(*)::int from public.warmth_market_submissions where author_id=$1)',who),2);
  console.log('✓ stale revisions, signer changes, rate limits, prior version, rejected update and non-resurrection');
});
