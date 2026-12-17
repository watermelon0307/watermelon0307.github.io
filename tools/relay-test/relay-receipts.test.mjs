// 真實 PostgreSQL、小型隔離叢集。以攔截式 fetch 執行 relay，沒有任何對外連線。
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withPostgres} from './postgres-fixture.mjs';
import {makeHandler} from '../../supabase/functions/relay/index.ts';
const migration='20270111_warmth_relay_receipts';
await withPostgres(['20261237_warmth_fn_quota',migration,migration],async(admin,connect)=>{
  const ids=Array.from({length:6},()=>randomUUID());
  await admin.query('insert into auth.users(id) select unnest($1::uuid[])',[ids]);
  const {rows:[acl]}=await admin.query(`select
    has_function_privilege('authenticated','public.warmth_relay_claim(uuid,uuid,integer)','execute') as app,
    has_function_privilege('anon','public.warmth_relay_claim(uuid,uuid,integer)','execute') as guest,
    has_function_privilege('service_role','public.warmth_relay_claim(uuid,uuid,integer)','execute') as svc,
    has_table_privilege('authenticated','public.warmth_relay_receipts','select') as read,
    has_table_privilege('anon','public.warmth_relay_receipts','insert') as write,
    (select relrowsecurity from pg_class where oid='public.warmth_relay_receipts'::regclass) as rls`);
  assert.deepEqual(acl,{app:false,guest:false,svc:true,read:false,write:false,rls:true});
  const cols=await admin.query(`select column_name from information_schema.columns
    where table_schema='public' and table_name='warmth_relay_receipts' order by ordinal_position`);
  assert.deepEqual(cols.rows.map(x=>x.column_name),['user_id','dispatch_id','created_at']);
  const workers=await Promise.all(Array.from({length:16},async()=>{
    const c=await connect();
    await c.query('set role service_role');
    return c;
  }));
  const claim=async(c,user,id,max)=>(await c.query('select public.warmth_relay_claim($1,$2,$3) as data',[user,id,max])).rows[0].data.state;
  const count=async uid=>(await admin.query(`select
    (select count(*)::int from public.warmth_relay_receipts where user_id=$1) as receipts,
    (select coalesce(sum(n),0)::int from public.warmth_fn_hits where user_id=$1 and fn='relay') as usage`,[uid])).rows[0];
  const common=randomUUID();
  const a=await Promise.all(workers.map(c=>claim(c,ids[0],common,4)));
  assert.equal(a.filter(v=>v==='accepted').length,1);
  assert.equal(a.filter(v=>v==='duplicate').length,15);
  assert.deepEqual(await count(ids[0]),{receipts:1,usage:1});
  assert.equal(await claim(workers[0],ids[1],common,0),'accepted');
  assert.equal(await claim(workers[1],ids[1],common,0),'duplicate');
  assert.deepEqual(await count(ids[1]),{receipts:1,usage:0});
  const b=await Promise.all(workers.map(c=>claim(c,ids[0],randomUUID(),4)));
  assert.equal(b.filter(v=>v==='accepted').length,3);
  assert.equal(b.filter(v=>v==='daily').length,13);
  assert.deepEqual(await count(ids[0]),{receipts:4,usage:4});
  assert.equal(await claim(workers[0],ids[0],common,4),'duplicate');
  console.log('✓ 16 位並行寫入者競爭相同收據與最後 3 個名額，跨帳號隔離，不限量也去重');
  const rollback=randomUUID();
  await workers[0].query('begin');
  assert.equal(await claim(workers[0],ids[2],rollback,1),'accepted');
  const queued=claim(workers[1],ids[2],rollback,1);
  await workers[0].query('rollback');
  assert.equal(await queued,'accepted');
  assert.deepEqual(await count(ids[2]),{receipts:1,usage:1});
  await admin.query(`update public.warmth_relay_receipts set created_at=now()-interval '23 hours' where user_id=$1`,[ids[2]]);
  assert.equal(await claim(workers[2],ids[2],rollback,1),'duplicate');
  await admin.query(`insert into public.warmth_relay_receipts(user_id,dispatch_id,created_at)
    select $1,gen_random_uuid(),now()-interval '26 hours' from generate_series(1,39)`,[ids[2]]);
  assert.equal(await claim(workers[2],ids[2],rollback,1),'duplicate');
  assert.deepEqual(await count(ids[2]),{receipts:8,usage:1});
  assert.equal(await claim(workers[2],ids[2],rollback,1),'duplicate');
  assert.deepEqual(await count(ids[2]),{receipts:1,usage:1});
  await admin.query('delete from auth.users where id=$1',[ids[2]]);
  assert.deepEqual(await count(ids[2]),{receipts:0,usage:0});
  console.log('✓ 交易回滾、保留最近一天、分批清理、刪除帳號連帶清除、匿名與使用者權限');

  const endpoint='https://provider.invalid/v1/chat/completions', calls=[];
  const req=(id,signal)=>new Request('https://account.invalid/functions/v1/relay',{
    method:'POST',signal,body:'{"model":"fixture"}',
    headers:{'authorization':'Bearer test.local.login','x-relay-to':endpoint,'x-relay-key':'Bearer provider-fixture',
      'x-relay-h':JSON.stringify({'x-warmth-dispatch':id}),'content-type':'application/json'}
  });
  function handler(c,mode='',uid=ids[3]){
    const env={SUPABASE_URL:'https://account.invalid',SUPABASE_SERVICE_ROLE_KEY:'local-service',
      SUPABASE_ANON_KEY:'local-public',RELAY_PER_DAY:'3'};
    if(mode==='no-key')delete env.SUPABASE_SERVICE_ROLE_KEY;
    return makeHandler({get:k=>env[k]},async(url,init)=>{
      if(url===env.SUPABASE_URL+'/auth/v1/user')return Response.json({id:uid});
      if(url===env.SUPABASE_URL+'/rest/v1/rpc/warmth_relay_claim'){
        assert.equal(init.headers.Authorization,'Bearer local-service');
        assert.equal(init.redirect,'error');
        const data=JSON.parse(init.body);
        assert.deepEqual(data,{p_user:uid,p_dispatch:data.p_dispatch,p_max:3});
        if(mode==='missing')return new Response('',{status:404});
        if(mode==='malformed')return Response.json({ok:true});
        const state=await claim(c,data.p_user,data.p_dispatch,data.p_max);
        if(mode==='lost')throw new TypeError('committed but no response');
        return Response.json({state});
      }
      assert.equal(url,endpoint);
      calls.push(init.headers.get('idempotency-key'));
      assert.equal(init.headers.get('authorization'),'Bearer provider-fixture');
      assert.ok(!init.headers.has('x-warmth-dispatch'));
      assert.equal(init.redirect,'error');
      if(mode==='broken')throw new TypeError('network');
      return Response.json({ok:true});
    });
  }
  const one=randomUUID();
  const out=await Promise.all(workers.map(c=>handler(c)(req(one))));
  assert.deepEqual(calls,[one]);
  assert.equal(out.filter(x=>x.status===200).length,1);
  assert.equal(out.filter(x=>x.status===409 && x.headers.get('x-should-retry')==='false').length,15);
  assert.deepEqual(await count(ids[3]),{receipts:1,usage:1});
  for(const mode of ['missing','malformed','no-key']){
    const res=await handler(workers[0],mode)(req(randomUUID()));
    assert.equal(res.status,503);
    assert.equal(res.headers.get('x-warmth-relay-error'),'dispatch_unknown');
  }
  assert.equal((await handler(workers[0])(req('bad-id'))).status,400);
  const ctl=new AbortController();
  ctl.abort();
  assert.equal((await handler(workers[0])(req(randomUUID(),ctl.signal))).status,499);
  assert.deepEqual(await count(ids[3]),{receipts:1,usage:1});
  const lost=randomUUID();
  assert.equal((await handler(workers[0],'lost')(req(lost))).status,503);
  assert.equal((await handler(workers[1])(req(lost))).status,409);
  assert.deepEqual(calls,[one]);
  const interrupted=randomUUID();
  assert.equal((await handler(workers[0],'broken')(req(interrupted))).status,502);
  assert.equal((await handler(workers[1])(req(interrupted))).status,409);
  assert.equal((await handler(workers[2])(req(randomUUID()))).status,429);
  assert.deepEqual(calls,[one,interrupted]);
  assert.deepEqual(await count(ids[3]),{receipts:3,usage:3});
  console.log('✓ 16 個獨立 relay 共用資料庫只轉送一次。RPC 結果不明、上游斷線、已取消或額度用完時不重送');
});
