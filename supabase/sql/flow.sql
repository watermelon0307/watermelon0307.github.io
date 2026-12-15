-- Public Flow Studio worker. No client access to storage, worker tickets or RPCs.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create table if not exists public.warmth_flow_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  request_id uuid not null,
  payload jsonb not null check(octet_length(payload::text)<=98304),
  state text not null default 'queued' check(state in ('queued','running','paused','done','failed','cancelled')),
  created_at timestamptz not null default now(),
  due_at timestamptz not null,
  updated_at timestamptz not null default now(),
  period_days int not null default 0 check(period_days in (0,1,7)),
  remaining int not null default 1 check(remaining between 0 and 30),
  completed int not null default 0,
  attempts int not null default 0,
  ticket uuid unique,
  lease uuid,
  result jsonb check(octet_length(result::text)<=65536),
  unique(owner_id,request_id),
  check(owner_id is not null or payload->>'probe'='clock')
);
alter table public.warmth_flow_jobs enable row level security;
revoke all on public.warmth_flow_jobs from public,anon,authenticated;
create index if not exists warmth_flow_due on public.warmth_flow_jobs(state,due_at);
create index if not exists warmth_flow_created on public.warmth_flow_jobs(owner_id,created_at);
create or replace function public.warmth_flow_api(p_user uuid,p_action text,p_body jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog,public as $$
declare
 j public.warmth_flow_jobs;
 d timestamptz;
 every_days int;
 amount int;
begin
 if p_action='claim' and p_user is null then
   update public.warmth_flow_jobs set lease=gen_random_uuid(),ticket=null
    where ticket=(p_body->>'ticket')::uuid and state='running' and lease is null
     and updated_at>now()-interval '90 seconds' returning * into j;
   if not found then return null; end if;
   return jsonb_build_object('id',j.id,'lease',j.lease,'payload',j.payload,'probe',j.owner_id is null);
 elsif p_action='finish' and p_user is null then
   update public.warmth_flow_jobs set
     state=case when p_body->>'status'<>'done' then 'failed'
                when remaining>1 and period_days>0 then 'queued' else 'done' end,
     remaining=remaining-1,completed=completed+case when p_body->>'status'='done' then 1 else 0 end,
     due_at=case when period_days>0 and remaining>1 then
       due_at+interval '24 hours'*period_days*(1+floor(greatest(0,extract(epoch from now()-due_at))/(86400*period_days)))
       else due_at end,
     result=p_body->'result',lease=null,updated_at=now(),attempts=0
    where id=(p_body->>'id')::uuid and lease=(p_body->>'lease')::uuid and state='running'
      and p_body->>'status' in ('done','failed');
   return to_jsonb(found);
 end if;
 if p_user is null then raise exception 'auth'; end if;
 if p_action='list' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',payload#>>'{graph,name}',
    'version',payload->'version','state',state,'due',due_at,'updated',updated_at,'remaining',remaining,
    'completed',completed,'period',period_days,'hasResult',result is not null) order by created_at desc)
    from public.warmth_flow_jobs where owner_id=p_user and payload<>'{}'::jsonb),'[]'::jsonb);
 elsif p_action='result' then
   select * into j from public.warmth_flow_jobs where owner_id=p_user and id=(p_body->>'id')::uuid;
   return j.result;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,2381));
 if p_action='submit' then
   select * into j from public.warmth_flow_jobs where owner_id=p_user and request_id=(p_body->>'request')::uuid;
   if found then
     if j.payload<>p_body then return jsonb_build_object('error','conflict'); end if;
     return jsonb_build_object('id',j.id,'state',j.state);
   end if;
   if (select count(*) from public.warmth_flow_jobs where owner_id=p_user and state in ('queued','running','paused'))>=10
     or (select count(*) from public.warmth_flow_jobs where owner_id=p_user)>=60
     or (select count(*) from public.warmth_flow_jobs where owner_id=p_user and created_at>now()-interval '24 hours')>=20
    then return jsonb_build_object('error','limit'); end if;
   d=(p_body->>'due')::timestamptz;
   every_days=(p_body->>'period')::int;
   amount=(p_body->>'times')::int;
   if d<now()-interval '5 minutes' or d>now()+interval '90 days' or amount<1 or (every_days=0 and amount<>1)
    then return jsonb_build_object('error','schedule'); end if;
   insert into public.warmth_flow_jobs(owner_id,request_id,payload,due_at,period_days,remaining)
     values(p_user,(p_body->>'request')::uuid,p_body,d,every_days,amount) returning * into j;
   return jsonb_build_object('id',j.id,'state',j.state);
 elsif p_action='stop' then
   update public.warmth_flow_jobs set state='cancelled',updated_at=now(),lease=null,ticket=null
    where owner_id=p_user and state in ('queued','running','paused');
   return 'true'::jsonb;
 elsif p_action='erase' then
   -- Keep a small tombstone for the rate limit, without input/output or title.
   update public.warmth_flow_jobs set payload='{}',result=null,updated_at=now()
    where owner_id=p_user and id=(p_body->>'id')::uuid and state in ('done','failed','cancelled');
   return to_jsonb(found);
 elsif p_action in ('pause','resume','cancel') then
   update public.warmth_flow_jobs set
    state=case p_action when 'resume' then 'queued' when 'pause' then 'paused' else 'cancelled' end,
    ticket=null,lease=null,updated_at=now()
    where owner_id=p_user and id=(p_body->>'id')::uuid and
      ((state='paused' and p_action in ('resume','cancel')) or
       (state in ('queued','running') and p_action in ('pause','cancel')));
   return to_jsonb(found);
 end if;
 raise exception 'action';
end $$;
revoke all on function public.warmth_flow_api(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.warmth_flow_api(uuid,text,jsonb) to service_role;

-- One short-lived, one-use ticket per dispatch. No service key travels in pg_net.
create or replace function public.warmth_flow_tick() returns void
 language plpgsql security definer set search_path=pg_catalog,public as $$
declare j public.warmth_flow_jobs; t uuid;
begin
 if not pg_try_advisory_xact_lock(837542608301) then return; end if;
 delete from public.warmth_flow_jobs where
   (state in ('done','failed','cancelled') and updated_at<now()-interval '7 days')
   or (owner_id is null and created_at<now()-interval '1 hour')
   or (state='paused' and updated_at<now()-interval '30 days');
 update public.warmth_flow_jobs set state=case when attempts>=3 then 'failed' else 'queued' end,
    updated_at=now(),lease=null,ticket=null
    where state='running' and updated_at<now()-interval '2 minutes';
 for j in select * from public.warmth_flow_jobs where state='queued' and due_at<=now()
    order by due_at,id limit 24 for update skip locked loop
   t=gen_random_uuid();
   update public.warmth_flow_jobs set state='running',ticket=t,updated_at=now(),attempts=attempts+1 where id=j.id;
   perform net.http_post(url:='https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/flow',
     headers:='{"Content-Type":"application/json"}'::jsonb,
     body:=jsonb_build_object('action','dispatch','ticket',t),timeout_milliseconds:=30000);
 end loop;
end $$;
revoke all on function public.warmth_flow_tick() from public,anon,authenticated;
select cron.schedule('warmth-flow-v1','* * * * *','select public.warmth_flow_tick()');
notify pgrst,'reload schema';
commit;
