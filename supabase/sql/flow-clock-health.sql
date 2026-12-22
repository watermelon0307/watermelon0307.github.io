-- Read only the dedicated minute job and its scheduler timestamps.
-- Ignore the current minute and the last two complete minutes so that
-- recently started invocations have time to finish. No application rows,
-- commands, URLs or server error text belong in the output.
with boundary as (
  select date_trunc('minute',current_timestamp) - interval '2 minutes' as stop_at
), span as (
  select stop_at - interval '12 hours' as start_at, stop_at from boundary
), selected as (
  select min(jobid) as jobid from cron.job where jobname='warmth-flow-v1' having count(*)=1
), runs as (
  select date_trunc('minute',r.start_time) as minute_at,
         coalesce(r.status='succeeded' and r.end_time>=r.start_time,false) as ok,
         ceil(extract(epoch from r.end_time-r.start_time)*1000)::bigint as elapsed_ms,
         floor(extract(second from r.start_time)*1000)::integer as start_offset_ms
    from cron.job_run_details r join selected j using(jobid) cross join span s
   where r.start_time>=s.start_at and r.start_time<s.stop_at
), buckets as (
  select tick,
         count(r.minute_at) as recorded,
         count(*) filter(where r.ok) as succeeded
    from span s cross join lateral generate_series(s.start_at,s.stop_at-interval '1 minute',interval '1 minute') as t(tick)
    left join runs r on r.minute_at=t.tick
   group by tick
), numbered as (
  select *,count(*) filter(where succeeded>0) over(order by tick) as series from buckets
), gaps as (
  select count(*) as missing from numbered where succeeded=0 group by series
), stats as (
  select count(*) as minutes, count(*) filter(where succeeded>0) as good_minutes,
         count(*) filter(where recorded=0) as unobserved_minutes,
         count(*) filter(where recorded>1) as repeated_minutes,
         sum(recorded-succeeded)::bigint as unsuccessful_runs,
         coalesce((select max(missing) from gaps),0) as longest_without_success
    from buckets
), latency as (
  select percentile_disc(.95) within group(order by elapsed_ms) as p95_run_ms,
         max(elapsed_ms) as max_run_ms,
         percentile_disc(.95) within group(order by start_offset_ms) as p95_start_offset_ms
    from runs where ok
)
select to_char(start_at at time zone 'UTC','YYYY-MM-DD HH24:MI') as begin_utc,
       to_char(stop_at at time zone 'UTC','YYYY-MM-DD HH24:MI') as end_exclusive_utc,
       stats.*,latency.*
  from span cross join stats cross join latency cross join selected;
