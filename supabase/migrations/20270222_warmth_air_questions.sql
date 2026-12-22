-- Existing questions and host notes remain independent, reportable entries.
-- Never copy the listener's words, name or ID into a new public message.
create table if not exists warmth_air_private.answers (
  show_id uuid not null,
  question bigint not null,
  reply bigint not null check (reply>question),
  primary key(show_id,question),
  unique(show_id,reply),
  foreign key(show_id,question) references warmth_air_private.entries(show_id,seq) on delete cascade,
  foreign key(show_id,reply) references warmth_air_private.entries(show_id,seq) on delete cascade
);
alter table warmth_air_private.answers enable row level security;
revoke all on warmth_air_private.answers from public,anon,authenticated,service_role;
create index if not exists air_questions_in_order on warmth_air_private.entries(show_id,seq)
  where kind='question' and not hidden;

-- Erasing either entry removes the association in that transaction.
-- A withdrawn response returns the remaining question to the open list.
create or replace function warmth_air_private.unlink_answer()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from warmth_air_private.answers where show_id=new.show_id
    and (question=new.seq or reply=new.seq);
  return new;
end $$;
revoke all on function warmth_air_private.unlink_answer() from public,anon,authenticated,service_role;
drop trigger if exists air_unlink_answer on warmth_air_private.entries;
create trigger air_unlink_answer after update of hidden on warmth_air_private.entries
  for each row when (new.hidden and not old.hidden) execute function warmth_air_private.unlink_answer();

-- Retain all previous capability flags and consent checks.
create or replace function warmth_air_private.cover(s warmth_air_private.shows,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',s.id,'number',s.number,'title',s.title,'mode',s.mode,
    'room',s.room,'name',r.name,'owner',s.owner,'host',s.owner=who,
    'presenter',public.warmth_link__name(s.owner),'phase',warmth_air_private.phase(s),'due',s.due,
    'started',s.started,'ended',case when s.ended is not null then s.ended
      when warmth_air_private.phase(s)='ended' then s.started+interval '3 hours' end,
    'duet',warmth_air_private.duet_view(s,who),
    'mix',case when warmth_air_private.phase(s)='live' and warmth_air_private.allowed(s,who)
      then warmth_air_private.mix_view(s) end,
    'poll',warmth_air_private.poll_view(s,who))
    || warmth_air_private.crew_view(s,who)
    || warmth_air_private.shift_view(s,who)
    || case when warmth_air_private.phase(s) in ('live','ended') then '{"inbox":1}'::jsonb else '{}'::jsonb end
    || case when warmth_air_private.phase(s)='ended' then '{"bookmarks":1}'::jsonb else '{}'::jsonb end
    from public.warmth_link_rooms r where r.id=s.room
$$;
revoke all on function warmth_air_private.cover(warmth_air_private.shows,uuid) from public,anon,authenticated,service_role;

-- Project only pairs visible to the current listener. The show cursor
-- includes original room membership and block changes, not just its rev.
create or replace function public.warmth_link_air_questions(
  p_show uuid, p_me uuid, p_cursor text, p_filter text default 'all',
  p_before bigint default null, p_focus bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  s warmth_air_private.shows;
  ids uuid[];
  items jsonb;
begin
  if who is null or p_me is distinct from who then raise exception 'LINK_AIR_ACCESS: 請核對帳號'; end if;
  if p_filter is null or p_filter not in ('all','open','answered','mine') or
    (p_before is not null and p_before not between 1 and 10000) or
    (p_focus is not null and (p_focus not between 1 and 10000 or p_filter<>'all' or p_before is not null)) or
    p_cursor is null or length(p_cursor)<>32 then raise exception 'LINK_AIR_INPUT: 請核對提問清單'; end if;
  select * into s from warmth_air_private.shows where id=p_show;
  if not found or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 找不到節目或沒有收聽權限'; end if;
  if warmth_air_private.phase(s) not in ('live','ended') then
    raise exception 'LINK_AIR_PHASE: 節目尚未開始'; end if;
  if (public.warmth_link_air_state(s.id,p_cursor)->'same') is distinct from 'true'::jsonb then
    raise exception 'LINK_AIR_STALE: 節目已更新'; end if;
  ids:=warmth_air_private.visible(s,who);
  select coalesce(jsonb_agg(jsonb_build_object(
      'question',warmth_air_private.entry(item.q,who),
      'answer',case when (item.r).seq is not null then warmth_air_private.entry(item.r,who) end)
      order by (item.q).seq desc),'[]'::jsonb)
    into items from (
      select q,r from warmth_air_private.entries q
        left join warmth_air_private.answers a on a.show_id=q.show_id and a.question=q.seq
        left join warmth_air_private.entries r on r.show_id=a.show_id and r.seq=a.reply
          and not r.hidden and r.kind='note' and r.actor=s.owner and r.actor=any(ids)
      where q.show_id=s.id and q.kind='question' and not q.hidden and q.actor=any(ids)
        and (p_focus is null or q.seq=p_focus) and (p_before is null or q.seq<p_before)
        and (p_filter='all' or p_filter='mine' and q.actor=who or
          p_filter='open' and r.seq is null or p_filter='answered' and r.seq is not null)
      order by q.seq desc limit 13
    ) as item;
  return jsonb_build_object('v',1,'id',s.id,'me',who,'cursor',p_cursor,'filter',p_filter,'focus',p_focus,
    'items',items-12,'more',jsonb_array_length(items)>12);
end $$;
revoke all on function public.warmth_link_air_questions(uuid,uuid,text,text,bigint,bigint)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_questions(uuid,uuid,text,text,bigint,bigint) to authenticated;

-- Same host, rate, length, edition and time limits as a regular note. Bind
-- the question in the nonce digest, so a retry cannot attach to another one.
create or replace function public.warmth_link_air_answer(
  p_show uuid,p_nonce uuid,p_me uuid,p_edition bigint,p_question bigint,p_text text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  s warmth_air_private.shows;
  msg text;
  sig bytea;
  prior jsonb;
begin
  if who is null or p_me is distinct from who then raise exception 'LINK_AIR_ACCESS: 請核對帳號'; end if;
  if p_question is null or p_question not between 1 and 10000 or p_nonce is null or
    p_text is null or octet_length(p_text)>3200 then raise exception 'LINK_AIR_INPUT: 請核對答覆'; end if;
  msg:=warmth_air_private.clean(p_text,640);
  sig:=sha256(convert_to(jsonb_build_array('air_answer',p_show,p_me,p_edition,p_question,p_text)::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not found or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 無法操作這個節目'; end if;
  if s.owner<>who then raise exception 'LINK_AIR_HOST: 只有原主持人能回答'; end if;
  if prior is not null then return prior; end if;
  if warmth_air_private.phase(s)<>'live' or s.started+interval '3 hours'<=clock_timestamp() then
    raise exception 'LINK_AIR_PHASE: 目前沒有播出'; end if;
  if exists(select from warmth_air_private.audience where show_id=s.id and pid=who and muted) then
    raise exception 'LINK_AIR_MUTED: 暫時無法發言'; end if;
  if p_edition is distinct from s.edition then raise exception 'LINK_AIR_STALE: 主持台有更新'; end if;
  if s.rev>=2400 then raise exception 'LINK_AIR_LIMIT: 本次節目已達上限'; end if;
  if not exists(select from warmth_air_private.entries e
      where e.show_id=s.id and e.seq=p_question and e.kind='question' and not e.hidden
        and e.actor=any(warmth_air_private.visible(s,who))) or
    exists(select from warmth_air_private.answers where show_id=s.id and question=p_question) then
    raise exception 'LINK_AIR_ENTRY: 這則提問已無法回答'; end if;
  perform public.warmth_link__hit(who,'air_action',36,interval '1 minute','請稍後再試');
  update warmth_air_private.shows set rev=s.rev+1,edition=s.edition+1 where id=s.id returning * into s;
  insert into warmth_air_private.entries(show_id,seq,kind,actor,words) values(s.id,s.rev,'note',who,msg);
  insert into warmth_air_private.answers(show_id,question,reply) values(s.id,p_question,s.rev);
  return warmth_air_private.recorded(s,who,p_nonce,sig,'answer');
end $$;
revoke all on function public.warmth_link_air_answer(uuid,uuid,uuid,bigint,bigint,text)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_answer(uuid,uuid,uuid,bigint,bigint,text) to authenticated;
