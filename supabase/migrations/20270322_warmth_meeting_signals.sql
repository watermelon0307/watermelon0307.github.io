-- An accepted correspondence has no exact presence or last-seen data. A
-- participant may explicitly wait *in that meeting* for at most 90s. Reveal
-- only this transient state to the other eligible participant. Recheck the
-- complete invitation every time. No new RPC, account mapping or durable log.
begin;
set local lock_timeout='3s';

create or replace function warmth_stars.meeting_list(x uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id',m.id,'incoming',x=m.recipient,'label',m.label,'accepted',m.accepted,
      'created',m.created,'expires',m.expires,'waiting',m.waiting)
    order by m.waiting desc,m.created desc),'[]'::jsonb)
  from (
    select k.*,k.accepted and exists (
      select 1 from warmth_echo.seats s
       where s.meeting=k.id and s.subject='meet' and s.room is null
         and s.person=case when x=k.recipient then k.sender else k.recipient end
         and s.proof=case when x=k.recipient then k.from_proof else k.to_proof end
         and s.seen>statement_timestamp()-interval '20 seconds'
         and s.started>statement_timestamp()-interval '90 seconds'
    ) as waiting
    from warmth_stars.meetings k
    where x in (k.sender,k.recipient) and k.expires>statement_timestamp()
      and (warmth_stars.invitation(x,k.id)).id is not null
    order by waiting desc,k.created desc limit 64
  ) m
$$;

-- The existing private pulse wakes the inbox. It never carries the text,
-- contact ID, sender, seat, ticket, decision or the waiting flag. Clients
-- must refresh using the ordinary authenticated planet endpoint.
create or replace function warmth_stars.signal_meeting()
returns trigger language plpgsql set search_path='' as $$
declare partner uuid; item warmth_stars.meetings;
begin
  if tg_table_name='seats' then
    item:=warmth_stars.invitation(new.person,new.meeting);
    if item.accepted then
      partner:=case when new.person=item.sender then item.recipient else item.sender end;
    end if;
  elsif tg_op='INSERT' then
    partner:=new.recipient;
  elsif new.accepted and not old.accepted then
    partner:=new.sender;
  end if;
  if partner is not null then
    perform public.warmth_link__wake(array[partner],'star-meet');
  end if;
  return new;
end $$;
revoke all on function warmth_stars.meeting_list(uuid),warmth_stars.signal_meeting()
  from public,anon,authenticated,service_role;
create or replace trigger stars_invite_signal
  after insert or update of accepted on warmth_stars.meetings
  for each row execute function warmth_stars.signal_meeting();
create or replace trigger stars_wait_signal
  after insert on warmth_echo.seats for each row
  when (new.subject='meet') execute function warmth_stars.signal_meeting();
commit;
