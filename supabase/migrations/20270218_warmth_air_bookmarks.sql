-- Private bookmarks into a reviewed group broadcast. These are pointers,
-- never copies of posts, names, search terms, audio or membership lists.
-- No rows are created by a read. Nothing enters a show's public revision,
-- event log, presence, invitation, replay, scoring or notification streams.
create table if not exists warmth_air_private.bookmark_heads (
  show_id uuid not null,
  pid uuid not null,
  room uuid not null,
  version bigint not null default 0 check (version>=0),
  nonce uuid,
  digest bytea,
  primary key(show_id,pid),
  foreign key(show_id,pid) references warmth_air_private.audience(show_id,pid) on delete cascade,
  foreign key(room,pid) references public.warmth_link_members(room_id,user_id) on delete cascade
);
create index if not exists air_bookmark_member on warmth_air_private.bookmark_heads(room,pid);
create table if not exists warmth_air_private.bookmarks (
  show_id uuid not null,
  pid uuid not null,
  seq bigint not null,
  slot smallint not null check (slot between 0 and 8),
  ms int not null check (ms between 0 and 47999),
  saved bigint not null check (saved>0),
  primary key(show_id,pid,seq,slot),
  foreign key(show_id,pid) references warmth_air_private.bookmark_heads on delete cascade,
  foreign key(show_id,seq) references warmth_air_private.entries on delete cascade
);
create index if not exists air_bookmark_entry on warmth_air_private.bookmarks(show_id,seq);
alter table warmth_air_private.bookmark_heads enable row level security;
alter table warmth_air_private.bookmarks enable row level security;
revoke all on warmth_air_private.bookmark_heads,warmth_air_private.bookmarks
  from public,anon,authenticated,service_role;

-- Erasure is permanent. Blocking instead hides pointers without modifying a
-- listener's choices. A listener can clear the entire set including hidden ones.
create or replace function warmth_air_private.forget_erased()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from warmth_air_private.bookmarks where show_id=new.show_id and seq=new.seq;
  return new;
end $$;
revoke all on function warmth_air_private.forget_erased() from public,anon,authenticated,service_role;
drop trigger if exists air_forget_erased on warmth_air_private.entries;
create trigger air_forget_erased after update of hidden on warmth_air_private.entries
  for each row when (new.hidden and not old.hidden) execute function warmth_air_private.forget_erased();

-- Advertise support only on ended shows. Do not advertise whether _anyone_
-- has bookmarked a post, even to the presenter. Keep all old capability keys.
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
    || case when warmth_air_private.phase(s)='ended' then '{"bookmarks":1}'::jsonb else '{}'::jsonb end
    from public.warmth_link_rooms r where r.id=s.room
$$;
revoke all on function warmth_air_private.cover(warmth_air_private.shows,uuid) from public,anon,authenticated,service_role;

create or replace function public.warmth_link_air_bookmarks(
  p_show uuid,p_me uuid,p_cursor text,p_op text,p_version bigint,p_nonce uuid,p_target jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); s warmth_air_private.shows; e warmth_air_private.entries;
  head warmth_air_private.bookmark_heads; ids uuid[]; items jsonb; music jsonb; sig bytea;
  num int; part int; pos int; n int; repeat_op boolean:=false;
begin
  if who is distinct from p_me or who is null then raise exception 'LINK_AIR_ACCESS: 請確認目前身分'; end if;
  if p_show is null or p_cursor is null or octet_length(p_cursor)>96 or
     p_op is null or p_op not in ('read','put','remove','clear') or
     (p_op='read' and (p_nonce is not null or p_version is not null)) or
     (p_op<>'read' and (p_nonce is null or p_version is null or p_version<0)) or
     jsonb_typeof(p_target) is distinct from 'object' or octet_length(p_target::text)>180 or
     (p_op in ('read','clear') and p_target<>'{}'::jsonb) then
    raise exception 'LINK_AIR_INPUT: 請核對回看書籤'; end if;
  if p_op in ('put','remove') then
    num:=public.warmth_link__int(p_target,'seq',1,10000);
    part:=public.warmth_link__int(p_target,'slot',0,8);
    pos:=public.warmth_link__int(p_target,'ms',0,47999);
    if num is null or part is null or pos is null or p_target-array['seq','slot','ms']<>'{}'::jsonb then
      raise exception 'LINK_AIR_INPUT: 請核對段落和秒數'; end if;
  end if;

  select * into s from warmth_air_private.shows where id=p_show for share;
  if not found or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 這場節目已無法回看'; end if;
  if warmth_air_private.phase(s)<>'ended' then raise exception 'LINK_AIR_PHASE: 請在節目結束後重試'; end if;
  if (public.warmth_link_air_state(s.id,p_cursor)->'same') is distinct from 'true'::jsonb then
    raise exception 'LINK_AIR_STALE: 這場節目的內容已經改變'; end if;
  ids:=warmth_air_private.visible(s,who);

  if p_op='read' then
    -- Head and list are returned by one snapshot below.
    null;
  else
    sig:=sha256(convert_to(jsonb_build_array(p_show,p_me,p_cursor,p_op,p_version,p_target)::text,'UTF8'));
    insert into warmth_air_private.bookmark_heads(show_id,pid,room) values(s.id,who,s.room)
      on conflict (show_id,pid) do nothing;
    select * into strict head from warmth_air_private.bookmark_heads b where b.show_id=s.id and b.pid=who for update;
    if head.nonce=p_nonce then
      if head.digest is distinct from sig then raise exception 'LINK_AIR_REUSE: 請重新核對操作'; end if;
      repeat_op:=true;
    elsif head.version<>p_version then
      raise exception 'LINK_AIR_BOOKMARK_REV: 書籤已有更新';
    else
      perform public.warmth_link__hit(who,'air_bookmark',48,interval '1 minute','書籤操作過於頻繁');
      if p_op='clear' then
        delete from warmth_air_private.bookmarks b where b.show_id=s.id and b.pid=who;
      else
        select * into e from warmth_air_private.entries x where x.show_id=s.id and x.seq=num
          and x.kind in ('note','cast','chat','question','song','play') and x.actor=any(ids) and not x.hidden;
        if not found then raise exception 'LINK_AIR_ENTRY: 找不到這個段落'; end if;
        if e.kind='play' then
          music:=warmth_air_private.played(e);
          if music is null or part>=jsonb_array_length(music->'tracks') or
             48000*part+pos>=(music->>'ms')::bigint then
            raise exception 'LINK_AIR_ENTRY: 這段曲目沒有播出'; end if;
        elsif part<>0 or pos<>0 then
          raise exception 'LINK_AIR_INPUT: 文字請從段落起點保存'; end if;

        if p_op='remove' then
          delete from warmth_air_private.bookmarks b where b.show_id=s.id and b.pid=who
            and b.seq=num and b.slot=part and b.ms=pos;
          if not found then raise exception 'LINK_AIR_BOOKMARK_REV: 書籤已有更新'; end if;
        else
          select count(*) into n from warmth_air_private.bookmarks b
            where b.show_id=s.id and b.pid=who and (b.seq,b.slot)<>(num,part);
          if n>=12 then raise exception 'LINK_AIR_BOOKMARK_FULL: 每場最多十二個書籤'; end if;
          insert into warmth_air_private.bookmarks(show_id,pid,seq,slot,ms,saved)
            values(s.id,who,num,part,pos,head.version+1)
            on conflict (show_id,pid,seq,slot) do update set ms=excluded.ms,saved=excluded.saved;
        end if;
      end if;
      update warmth_air_private.bookmark_heads b set version=b.version+1,nonce=p_nonce,digest=sig
        where b.show_id=s.id and b.pid=who;
    end if;
  end if;
  -- Resolve visibility again at readout, including the user's own original
  -- membership. The caller already has the corresponding filtered timeline.
  if not warmth_air_private.allowed(s,who) then raise exception 'LINK_AIR_ACCESS: 已離開節目'; end if;
  ids:=warmth_air_private.visible(s,who);
  select jsonb_build_object('v',1,'id',s.id,'me',who,'cursor',p_cursor,
    'version',coalesce(max(h.version),0),'duplicate',repeat_op,'used',count(b.seq),
    'items',coalesce(jsonb_agg(jsonb_build_object('seq',b.seq,'slot',b.slot,'ms',b.ms)
      order by b.saved desc) filter(where not z.hidden and z.actor=any(ids)),'[]'::jsonb))
    into items from warmth_air_private.bookmark_heads h
    left join warmth_air_private.bookmarks b on (b.show_id,b.pid)=(h.show_id,h.pid)
    left join warmth_air_private.entries z on (z.show_id,z.seq)=(b.show_id,b.seq)
    where h.show_id=s.id and h.pid=who;
  return items;
end $$;
revoke all on function public.warmth_link_air_bookmarks(uuid,uuid,text,text,bigint,uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_bookmarks(uuid,uuid,text,text,bigint,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
