// Local-only Supabase contracts. Each invocation owns a fresh PostgreSQL
// cluster on a private Unix-domain socket. No project credentials are read.
import {readFile} from 'node:fs/promises';
import {withPostgres} from '../relay-test/postgres-fixture.mjs';

export const owner='10000000-0000-4000-8000-000000000001';
export const other='10000000-0000-4000-8000-000000000002';

export function withSaveDatabase(test){
  return withPostgres([],async(admin,connect)=>{
    // Only Supabase's external auth and storage contracts are supplied here.
    await admin.query(`create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
      create table storage.objects(bucket_id text,name text,metadata jsonb,primary key(bucket_id,name));
      create function storage.foldername(text) returns text[] language sql stable as $$select string_to_array($1,'/')$$;
      create or replace function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('warmth_test.owner',true),'')::uuid$$;`);
    await admin.query('insert into auth.users(id) values ($1),($2)',[owner,other]);
    const migration=async name=>admin.query(await readFile(
      new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
    await migration('20261206_warmth_cloud_save');
    await migration('20261209_warmth_save_quota');
    await migration('20261231_warmth_save_history');
    const login=async uid=>{
      const c=await connect();
      await c.query("select set_config('warmth_test.owner',$1,false)",[uid]);
      await c.query("set role authenticated");
      return c;
    };
    await test({admin,login,migration,connect});
  });
}
