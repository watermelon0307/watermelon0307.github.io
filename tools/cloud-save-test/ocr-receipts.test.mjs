// Run the real Edge Function against disposable PostgreSQL over a Unix socket.
// No browser profile, external service, pre-existing database or API credential.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withPostgres} from '../relay-test/postgres-fixture.mjs';
import {makeHandler} from '../../supabase/functions/ocr/index.ts';

const migration='20270112_warmth_ocr_receipts';
await withPostgres(['20261237_warmth_fn_quota',migration,migration],async(admin,connect)=>{
  const ids=Array.from({length:10},()=>randomUUID());
  await admin.query('insert into auth.users(id) select unnest($1::uuid[])',[ids]);
  const acl=(await admin.query(`select
    has_function_privilege('authenticated','public.warmth_ocr_claim(uuid,uuid,integer,integer)','execute') as app,
    has_function_privilege('anon','public.warmth_ocr_claim(uuid,uuid,integer,integer)','execute') as guest,
    has_function_privilege('service_role','public.warmth_ocr_claim(uuid,uuid,integer,integer)','execute') as svc,
    has_table_privilege('authenticated','public.warmth_ocr_receipts','select') as read,
    has_table_privilege('anon','public.warmth_ocr_receipts','insert') as write,
    (select relrowsecurity from pg_class where oid='public.warmth_ocr_receipts'::regclass) as rls`)).rows[0];
  assert.deepEqual(acl,{app:false,guest:false,svc:true,read:false,write:false,rls:true});
  const cols=await admin.query(`select column_name from information_schema.columns
    where table_schema='public' and table_name='warmth_ocr_receipts' order by ordinal_position`);
  assert.deepEqual(cols.rows.map(x=>x.column_name),['user_id','dispatch_id','created_at']);
  const workers=await Promise.all(Array.from({length:16},async()=>{
    const c=await connect();
    await c.query('set role service_role');
    return c;
  }));
  const claim=async(c,user,id,minute=30,day=800)=>(await c.query(
    'select public.warmth_ocr_claim($1,$2,$3,$4) as data',[user,id,minute,day])).rows[0].data;
  const count=async uid=>(await admin.query(`select
    (select count(*)::int from public.warmth_ocr_receipts where user_id=$1) as receipts,
    (select coalesce(sum(n),0)::int from public.warmth_fn_hits where user_id=$1 and fn='ocr') as usage`,[uid])).rows[0];
  const uniform=async(uid,n)=>assert.deepEqual(await count(uid),{receipts:n,usage:n});
  const race=(uid,id,minute,day)=>Promise.all(workers.map(c=>claim(c,uid,id||randomUUID(),minute,day)));
  const exactly=(arr,state,n)=>assert.equal(arr.filter(v=>v.state===state).length,n,state);
  const common=randomUUID(),same=await race(ids[0],common,1,1);
  exactly(same,'accepted',1);exactly(same,'duplicate',15);
  await uniform(ids[0],1);
  assert.equal((await claim(workers[0],ids[1],common)).state,'accepted');
  const different=await race(ids[1],null,4,100);
  exactly(different,'accepted',3);exactly(different,'minute',13);
  await uniform(ids[1],4);
  await admin.query("update public.warmth_ocr_receipts set created_at=now()-interval '61 seconds' where user_id=$1",[ids[1]]);
  const endOfDay=await race(ids[1],null,4,6);
  exactly(endOfDay,'accepted',2);exactly(endOfDay,'daily',14);
  await uniform(ids[1],6);
  assert.equal((await claim(workers[0],ids[1],common)).state,'duplicate');
  console.log('✓ 16 個連線，同一編號只占一次，分帳號隔離，60 秒用完再驗每日上限');
  const rollback=randomUUID();
  await workers[0].query('begin');
  assert.equal((await claim(workers[0],ids[2],rollback)).state,'accepted');
  const follower=claim(workers[1],ids[2],rollback);
  await workers[0].query('rollback');
  assert.equal((await follower).state,'accepted');
  await uniform(ids[2],1);
  await workers[0].query('begin isolation level repeatable read');
  await assert.rejects(claim(workers[0],ids[2],randomUUID()),/read committed/);
  await workers[0].query('rollback');
  for(const bad of [0,-1,null])await assert.rejects(claim(workers[0],ids[2],randomUUID(),bad),/bad ocr/);
  await admin.query("update public.warmth_ocr_receipts set created_at=now()-interval '23 hours' where user_id=$1",[ids[2]]);
  await admin.query(`insert into public.warmth_ocr_receipts(user_id,dispatch_id,created_at)
    select $1,gen_random_uuid(),now()-interval '26 hours' from generate_series(1,39)`,[ids[2]]);
  assert.equal((await claim(workers[0],ids[2],rollback)).state,'duplicate');
  assert.equal((await count(ids[2])).receipts,8);
  assert.equal((await claim(workers[0],ids[2],rollback)).state,'duplicate');
  await uniform(ids[2],1);
  await admin.query('delete from auth.users where id=$1',[ids[2]]);
  await uniform(ids[2],0);
  console.log('✓ 交易回滾、過期分批清理、帳號刪除、RLS 與服務專用權限');
  const origin='https://account.invalid',provider='https://vision.googleapis.com/v1/images:annotate';
  const env={SUPABASE_URL:origin,SUPABASE_SERVICE_ROLE_KEY:'fixture-service',SUPABASE_ANON_KEY:'fixture-public',
    GOOGLE_API_KEY:'fixture-google',OCR_PER_MIN:'4',OCR_PER_DAY:'5'};
  const image='Rml4dHVyZUltYWdl',privateText='fixture-hidden-text';
  const post=(dispatch,signal)=>new Request(origin+'/functions/v1/ocr',{method:'POST',signal,
    headers:{authorization:'Bearer fixture.user.jwt',origin:'https://watermelon0307.github.io','content-type':'application/json'},
    body:JSON.stringify({dispatch,image,mime:'image/png',kind:'doc'})});
  const calls=[],claims=[],users=[],warnings=[],unexpected=[];
  const google=()=>Response.json({responses:[{fullTextAnnotation:{text:'讀字測試'}}]});
  const disabled=()=>Response.json({error:{message:'API is disabled'}},{status:403});
  function handler(c,uid,mode='',cancel){
    const cfg={...env};
    if(mode==='no-key')delete cfg.SUPABASE_SERVICE_ROLE_KEY;
    if(mode==='unconfigured')delete cfg.GOOGLE_API_KEY;
    const mock=async(url,init)=>{
      assert.equal(init.redirect,'error');
      assert.ok(init.signal instanceof AbortSignal);
      if(url===origin+'/auth/v1/user'){
        users.push(uid);
        assert.equal(init.headers.Authorization,'Bearer fixture.user.jwt');
        assert.equal(init.headers.apikey,'fixture-public');
        if(mode==='auth-down')return new Response('',{status:503});
        return Response.json({id:uid,is_anonymous:mode==='guest'});
      }
      if(url===origin+'/rest/v1/rpc/warmth_ocr_claim'){
        assert.equal(init.headers.Authorization,'Bearer fixture-service');
        assert.equal(init.headers.apikey,'fixture-service');
        const row=JSON.parse(init.body);
        assert.deepEqual(row,{p_user:uid,p_dispatch:row.p_dispatch,p_per_min:4,p_per_day:5});
        claims.push(uid);
        if(mode==='unknown')return Response.json({state:'missing'});
        if(mode==='bad-rpc')return new Response('unavailable',{status:503});
        const result=await claim(c,row.p_user,row.p_dispatch,row.p_per_min,row.p_per_day);
        if(mode==='lost')throw Error(privateText);
        if(mode==='cancel')cancel.abort();
        return Response.json(result);
      }
      const isVision=url===provider;
      assert.ok(isVision || /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/[\w.-]+:generateContent$/.test(url));
      assert.deepEqual(init.headers,{'X-Goog-Api-Key':'fixture-google','Content-Type':'application/json'});
      assert.ok(init.body.includes(image));
      calls.push(isVision?'vision':'gemini');
      if(mode==='malformed')return Response.json({});
      if(mode==='disconnect')throw new TypeError(privateText);
      if(mode==='down')return Response.json({error:{message:'billing '+privateText}}, {status:503});
      if(mode==='stop')return Response.json({error:{message:'API is disabled'}},{status:403,headers:{'x-should-retry':'false'}});
      if(mode==='fallback'||mode==='gemini-stop'){
        if(isVision)return disabled();
        if(mode==='gemini-stop')return Response.json({error:{message:'thinking not supported'}},{status:400,headers:{'x-should-retry':'false'}});
        return Response.json({candidates:[{content:{parts:[{text:'完成'}]}}]});
      }
      return google();
    };
    return makeHandler({get:k=>cfg[k]},async(...args)=>{
      try{return await mock(...args);}catch(e){if(e instanceof assert.AssertionError)unexpected.push(e);throw e;}
    });
  }
  const previous=console.error;
  console.error=(...args)=>warnings.push(args.map(String));
  try{
    const invoke=async(c,uid,id,mode='',signal)=>{
      const h=handler(c,uid,mode,signal);
      const r=await h(post(id,signal?.signal));
      const body=await r.json();
      assert.equal(r.headers.get('cache-control'),'no-store');
      assert.equal(r.headers.get('access-control-allow-origin'),'https://watermelon0307.github.io');
      if(r.status!==200 && body.code!=='no_key')assert.equal(r.headers.get('x-should-retry'),'false');
      for(const s of [privateText,env.GOOGLE_API_KEY,image,env.SUPABASE_SERVICE_ROLE_KEY])assert.ok(!JSON.stringify(body).includes(s));
      return [r.status,body.code||body.engine];
    };
    const burst=await Promise.all(workers.map(c=>invoke(c,ids[3],common)));
    assert.equal(burst.filter(([status])=>status===200).length,1);
    assert.equal(burst.filter(([status])=>status===409).length,15);
    assert.equal(users.length,16);
    assert.deepEqual(calls,['vision']);
    await uniform(ids[3],1);
    const many=await Promise.all(workers.map(c=>invoke(c,ids[3],randomUUID())));
    assert.equal(many.filter(([s])=>s===200).length,3);
    assert.equal(many.filter(([s])=>s===429).length,13);
    await uniform(ids[3],4);
    assert.equal(calls.length,4);
    console.log('✓ 16 個獨立 OCR 函式實例只送一張圖，競爭最後三個額度沒有超用');
    const c=workers[0],lost=randomUUID(),cancelled=randomUUID();
    // The second UUID group can also start with 4. Change only the
    // version digit so this rejection test cannot generate a valid receipt.
    const wrongVersion=common.slice(0,14)+'1'+common.slice(15);
    for(const id of [null,'',true,'not-a-receipt',wrongVersion]){
      assert.deepEqual(await invoke(c,ids[4],id),[400,'bad_dispatch']);
    }
    const prior=claims.length;
    for(const [mode,status,code] of [['no-key',503,'unconfirmed'],['unconfigured',503,'no_key'],['auth-down',503,'auth_unavailable'],['guest',401,'auth']]){
      assert.deepEqual(await invoke(c,ids[4],randomUUID(),mode),[status,code]);
    }
    assert.equal(claims.length,prior);
    for(const mode of ['unknown','bad-rpc'])assert.deepEqual(await invoke(c,ids[4],randomUUID(),mode),[503,'unconfirmed']);
    await uniform(ids[4],0);
    assert.deepEqual(await invoke(c,ids[4],lost,'lost'),[503,'unconfirmed']);
    assert.deepEqual(await invoke(c,ids[4],lost),[409,'duplicate']);
    assert.deepEqual(await invoke(c,ids[4],cancelled,'cancel',new AbortController()),[503,'unconfirmed']);
    assert.deepEqual(await invoke(c,ids[4],cancelled),[409,'duplicate']);
    await uniform(ids[4],2);
    assert.equal(calls.length,4);
    assert.deepEqual(await invoke(c,ids[4],undefined),[200,'vision']);
    await uniform(ids[4],3);
    console.log('✓ 收據遺失、取消、權限或資料庫不可用皆不轉送，舊版請求仍計入限制');
    for(const mode of ['malformed','stop','disconnect','down']){
      calls.length=0;
      assert.deepEqual(await invoke(c,ids[5],randomUUID(),mode),[502,'upstream']);
      assert.deepEqual(calls,['vision']);
    }
    calls.length=0;
    assert.deepEqual(await invoke(c,ids[6],randomUUID(),'fallback'),[200,'gemini']);
    assert.deepEqual(calls,['vision','gemini']);
    calls.length=0;
    assert.deepEqual(await invoke(c,ids[6],randomUUID(),'gemini-stop'),[502,'upstream']);
    assert.deepEqual(calls,['vision','gemini']);
    await uniform(ids[6],2);
    assert.ok(!JSON.stringify(warnings).includes(privateText));
    assert.deepEqual(unexpected,[]);
    console.log('✓ 憑證與圖檔不進收據或日誌，明確停用 Vision 可備援，拒絕重試與不明結果停止');
  }finally{console.error=previous;}
});
