// PG_BIN and PG_MODULE select the private PostgreSQL fixture. Runs the
// complete save and history migrations on a new, socket-only cluster.
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {withPostgres} from '../relay-test/postgres-fixture.mjs';

const owner='10000000-0000-4000-8000-000000000001';
const other='10000000-0000-4000-8000-000000000002';
const manifest=ch=>JSON.stringify({v:1,sig:ch.repeat(64),
  files:[{p:'sqlite:main',h:ch.repeat(64),n:1,z:0}]});
const rpc=async(c,sql,args=[])=>(await c.query('select public.warmth_save_'+sql+' as result',args)).rows[0].result;
const initial=(c,key)=>rpc(c,"commit('origin',0,$1,'{\"chars\":1}'::jsonb)",[manifest(key)]);
const save=(c,meta,key)=>rpc(c,"commit_version('origin',$1,$2,$3,'{\"chars\":1}'::jsonb)",[meta.rev,meta.updated_at,manifest(key)]);
const del=(c,meta)=>rpc(c,"delete_version('origin',$1,$2)",[meta.rev,meta.updated_at]);
const get=c=>rpc(c,"get('origin')");
const failed=pr=>assert.rejects(pr,/SAVE_CONFLICT/);

await withPostgres([],async(admin,connect)=>{
  // Only Supabase's external auth and storage contracts are supplied here.
  await admin.query(`create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
    create table storage.objects(bucket_id text,name text);
    create function storage.foldername(text) returns text[] language sql stable as $$select string_to_array($1,'/')$$;
    create or replace function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('warmth_test.owner',true),'')::uuid$$;`);
  await admin.query('insert into auth.users(id) values ($1),($2)',[owner,other]);
  const migration=async name=>admin.query(await readFile(
    new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
  await migration('20261206_warmth_cloud_save');
  await migration('20261231_warmth_save_history');
  const login=async uid=>{
    const c=await connect();
    await c.query("select set_config('warmth_test.owner',$1,false)",[uid]);
    await c.query("set role authenticated");
    return c;
  };
  const a=await login(owner),b=await login(owner),isolated=await login(other);
  const original=await initial(a,'a');
  assert.equal(original.rev,1);
  await migration('20270108_warmth_save_versions');
  await migration('20270108_warmth_save_versions');
  const first=await get(a);
  const {revision_guard,manifest:initialData,...unchanged}=first;
  assert.equal(revision_guard,1);
  assert.deepEqual(unchanged,original);
  assert.equal(initialData.sig,'a'.repeat(64));
  assert.equal((await rpc(b,'list()'))[0].revision_guard,1);
  await assert.rejects(rpc(a,"_lock_version('origin',1,now())"),/permission denied/);
  const anon=await connect();
  await anon.query('set role anon');
  await assert.rejects(del(anon,first),/permission denied/);
  await assert.rejects(save(anon,first,'b'),/permission denied/);
  await failed(del(isolated,first));
  await failed(save(isolated,first,'b'));
  assert.equal(await get(isolated),null);
  console.log('Saved data preserved across two migrations. Public, private helper and wrong-owner checks passed.');

  // The deletion starts while a second transaction holds the row lock.
  await a.query('begin');
  const next=await save(a,first,'b');
  const pending=failed(del(b,first));
  try{
    const until=Date.now()+4000;
    let blocked=false;
    while(Date.now()<until){
      const {rows:[r]}=await admin.query('select $1::int=any(pg_blocking_pids($2::int)) as waiting',[a.processID,b.processID]);
      if(r.waiting){blocked=true;break;}
    }
    assert.ok(blocked,'second connection was waiting on the first writer');
  } finally { await a.query('commit'); }
  await pending;
  assert.equal((await get(b)).rev,2);
  assert.equal((await get(b)).manifest.sig,'b'.repeat(64));
  console.log('Delayed deletion waited for the writer and refused the stale revision.');

  const writers=await Promise.all(Array.from({length:12},()=>login(owner)));
  const outcomes=await Promise.allSettled(writers.map(c=>save(c,next,'c')));
  const losers=outcomes.filter(r=>r.status==='rejected');
  assert.equal(losers.length,11);
  for(const row of losers)assert.match(row.reason.message,/SAVE_CONFLICT/);
  const current=await get(a);
  assert.equal(current.rev,3);
  assert.equal(current.manifest.sig,'c'.repeat(64));
  await failed(del(a,{...current,updated_at:null}));
  await failed(del(a,{...current,updated_at:first.updated_at}));
  assert.equal((await del(a,current)).deleted,1);
  assert.equal(await get(b),null);
  const history=await rpc(b,"history_list('origin')");
  assert.ok(history.some(row=>row.rev===3));
  const old=await rpc(b,'history_get($1)',[history.find(row=>row.rev===3).id]);
  assert.equal(old.manifest.sig,'c'.repeat(64));
  assert.equal((await rpc(isolated,"history_list('origin')")).length,0);
  console.log('Twelve simultaneous updates: one accepted, eleven conflicts. A checked deletion left recoverable history.');

  const reset=await initial(b,'d');
  assert.equal(reset.rev,first.rev);
  assert.notEqual(reset.updated_at,first.updated_at);
  await failed(del(a,first));
  await failed(save(a,first,'e'));
  assert.equal((await get(a)).manifest.sig,'d'.repeat(64));
  assert.equal((await save(a,reset,'f')).rev,2);
  console.log('Delete and recreate preserved the new slot even with a reused revision number.');
});
