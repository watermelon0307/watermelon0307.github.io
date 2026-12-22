// Use a socket-only local cluster. Only the columns used for measurement
// exist, so no report can accidentally start depending on job commands.
import { disposable } from './flow-db.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const query = await readFile(new URL('../../supabase/sql/flow-clock-health.sql', import.meta.url), 'utf8')
await disposable(async ({db}) => {
  await db.query(`begin;
    set local time zone 'Asia/Kathmandu';
    create table cron.job(jobid bigint primary key, jobname text);
    create table cron.job_run_details(jobid bigint, start_time timestamptz, end_time timestamptz, status text);
    insert into cron.job values(2,'another-job');`)
  const read = async () => {
    // This statement must also work on a read-only connection.
    return (await db.query('select to_jsonb(q) as result from (' + query.trim().replace(/;$/, '') + ') q')).rows.map(r=>r.result)
  }
  assert.deepEqual(await read(), [])
  await db.query("insert into cron.job values(1,'warmth-flow-v1')")
  const [empty] = await read()
  assert.equal(empty.minutes,720)
  assert.equal(empty.good_minutes,0)
  assert.equal(empty.unobserved_minutes,720)
  assert.equal(empty.longest_without_success,720)
  assert.equal(empty.p95_run_ms,null)
  const stop = Date.parse(empty.end_exclusive_utc.replace(' ','T')+':00Z')
  assert.equal(stop-Date.parse(empty.begin_utc.replace(' ','T')+':00Z'),43200000)
  assert.equal((await db.query("select date_trunc('minute',now()) - interval '2 minutes' as stop")).rows[0].stop.getTime(),stop)
  await db.query(`insert into cron.job_run_details
    select id,tick+interval '350ms',tick+interval '600.2ms','succeeded'
    from generate_series(date_trunc('minute',now())-interval '13 hours',date_trunc('minute',now()),interval '1 minute') t(tick)
    cross join generate_series(1,2) j(id)`)
  const [full] = await read()
  assert.deepEqual(full,{...empty,good_minutes:720,unobserved_minutes:0,longest_without_success:0,
    p95_start_offset_ms:350,p95_run_ms:251,max_run_ms:251})
  await db.query(`delete from cron.job_run_details where jobid=1 and
      start_time>=date_trunc('minute',now())-interval '8 minutes' and start_time<date_trunc('minute',now())-interval '6 minutes';
    update cron.job_run_details set status='failed' where jobid=1 and
      date_trunc('minute',start_time)=date_trunc('minute',now())-interval '6 minutes';
    update cron.job_run_details set end_time=null where jobid=1 and
      date_trunc('minute',start_time)=date_trunc('minute',now())-interval '3 minutes';
    insert into cron.job_run_details select 1,start_time,start_time+interval '6001ms','succeeded'
      from cron.job_run_details where jobid=1 and
      date_trunc('minute',start_time)=date_trunc('minute',now())-interval '4 minutes'`)
  const [mixed] = await read()
  assert.deepEqual(mixed,{...full,good_minutes:716,unobserved_minutes:2,unsuccessful_runs:2,
    repeated_minutes:1,longest_without_success:3,max_run_ms:6001})
  await db.query("insert into cron.job values(3,'warmth-flow-v1')")
  assert.deepEqual(await read(),[])
  await db.query('rollback')
  console.log('One scheduler, 720 minutes, UTC boundary, missing, duplicate, failed and unfinished ticks verified')
})
