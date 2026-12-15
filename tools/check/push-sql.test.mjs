// PostgreSQL integration check. Stand in for hosted Auth, Vault, pg_cron and pg_net only.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const sql = (await readFile(new URL('../../supabase/sql/push.sql', import.meta.url), 'utf8'))
  .replace(/^create extension if not exists pg_(?:net|cron);$/gm, '');
const deploy = await readFile(new URL('../../.github/scripts/push-notifications.py', import.meta.url), 'utf8');
const check = async name => (await db.query(deploy.split(name + ' = """')[1].split('"""')[0])).rows[0];
const all = obj => assert.ok(Object.values(obj).every(v => v === true), JSON.stringify(obj));

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create schema vault;
    create table vault.secrets(name text unique, decrypted_secret text);
    create view vault.decrypted_secrets as select * from vault.secrets;
    create function vault.create_secret(text,text,text) returns void language sql as $$
      insert into vault.secrets values ($2,$1)
    $$;
    create schema cron;
    create table cron.job(jobid serial, jobname text unique, schedule text, command text, active boolean default true);
    create function cron.unschedule(int) returns void language sql as $$delete from cron.job where jobid=$1$$;
    create function cron.schedule(text,text,text) returns void language sql as $$
      insert into cron.job(jobname,schedule,command) values ($1,$2,$3)
    $$;
    create schema net;
    create table net._http_response(id bigserial, created timestamptz default now(), status_code int, content text);
    set check_function_bodies = off;
    create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer)
      returns bigint language sql as $$
      insert into net._http_response(status_code, content)
      values(case when url like '%/functions/v1/push/tick' and public.warmth_cron_ok(headers->>'x-warmth-cron')
        then 200 else 401 end, '{"ok":true}') returning id
    $$;
  `);
  assert.equal((await check('SCHEMA')).private_tables, false);
  await db.exec(sql);
  await db.exec(`
    insert into auth.users values(gen_random_uuid());
    insert into public.warmth_kv(k,v) values ('vapid','{"privateKey":"fixture"}');
    insert into public.warmth_push_subs(user_id,device_id,endpoint,p256dh,auth)
      select id,'device','https://example.invalid/fixture','test','test' from auth.users;
    insert into net._http_response(status_code,content) values (200,'unrelated');
    select cron.schedule('other','0 0 * * *','select 1');
  `);
  await db.exec(sql);
  all(await check('SCHEMA'));
  all(await check('JOBS'));
  const data = (await db.query(`select
    (select count(*)=1 from public.warmth_push_subs) as subscriptions,
    (select v->>'privateKey'='fixture' from public.warmth_kv where k='vapid') as preserved,
    (select count(*)=3 from cron.job) as jobs,
    (select count(*)=1 from vault.secrets) as secrets`)).rows[0];
  all(data);
  assert.equal((await check('TICK')).delivered, false);
  const tick = (await db.query("select command from cron.job where jobname='warmth-push-tick'")).rows[0].command;
  await db.exec(tick);
  all(await check('TICK'));
  await db.exec("update net._http_response set content='{\"ok\":false}' where id=2");
  assert.equal((await check('TICK')).delivered, false);
  await db.exec(tick);
  all(await check('TICK'));
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select * from public.warmth_kv'), /permission denied/);
  await assert.rejects(db.query('select * from public.warmth_push_subs'), /permission denied/);
  console.log('Push SQL passed: repeat install, isolation, scheduler callback, unrelated jobs and failed responses.');
} finally {
  await db.close();
}
