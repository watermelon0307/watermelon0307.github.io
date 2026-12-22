-- A host can put ONE reviewed part of a private radio programme on air.
-- No file, file name, source ID, private draft or other parts enter the RPC.
-- The original note + cue operations keep their permission, history,
-- moderation, rate, duration and queue semantics and commit together.
create or replace function public.warmth_link_air_script(
  p_show uuid,p_nonce uuid,p_me uuid,p_scope text,p_edition bigint,
  p_index int,p_text text,p_track text)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  s warmth_air_private.shows;
  sig bytea; prior jsonb;
begin
  if p_me is distinct from who then raise exception 'LINK_AIR_ACCESS: 請確認主持身分'; end if;
  if p_show is null or p_edition is null or p_index is null or p_index not between -1 and 239
     or p_scope is null or char_length(p_scope)>64 or p_text is null or p_track is null
     or char_length(p_text)>320 or char_length(p_track)>16 or (p_track='' and p_text='')
     or p_text<>warmth_air_private.clean(p_text,320,false) then
    raise exception 'LINK_AIR_INPUT: 請確認這一段的字幕與選曲'; end if;

  sig:=sha256(convert_to(jsonb_build_array('air_script',p_show,p_me,p_scope,p_edition,p_index,p_text,p_track)::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  if prior is not null then return prior; end if;
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not found or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 已離開這一場'; end if;
  if s.owner<>who then raise exception 'LINK_AIR_HOST: 只有主持人能操作'; end if;
  if warmth_air_private.phase(s)<>'live' then raise exception 'LINK_AIR_PHASE: 目前沒有播出'; end if;
  if s.edition<>p_edition or
     public.warmth_link_air_state(s.id,null,1)->>'scope' is distinct from p_scope then
    raise exception 'LINK_AIR_STALE: 主持台或收聽成員已變更，請重新核對'; end if;

  -- A rejected or stale cue rolls back the note, including its receipt.
  -- Each child receipt uses a fresh server nonce. The caller only needs its own
  -- parent nonce for retries after an uncertain response.
  if p_text<>'' then
    perform public.warmth_link_air_action(s.id,gen_random_uuid(),'note',
      jsonb_build_object('text',p_text),p_edition);
  end if;
  if p_track<>'' then
    perform public.warmth_link_air_mix(s.id,gen_random_uuid(),who,'play',
      p_edition+case when p_text<>'' then 1 else 0 end,p_index,jsonb_build_object('track',p_track));
  end if;
  select * into s from warmth_air_private.shows where id=p_show;
  -- The regular actions already notified this show's visible members.
  insert into warmth_air_private.actions(actor,nonce,show_id,act,seq,digest)
    values(who,p_nonce,s.id,'script',s.rev,sig);
  return jsonb_build_object('id',s.id,'rev',s.rev,'duplicate',false);
end $$;
revoke all on function public.warmth_link_air_script(uuid,uuid,uuid,text,bigint,int,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_script(uuid,uuid,uuid,text,bigint,int,text,text)
  to authenticated;

-- Advertise the capability only with the upgraded live mixer. Older
-- clients continue rendering the same queue, notes and play events.
create or replace function warmth_air_private.mix_view(s warmth_air_private.shows)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('v',1,'script',1,
    'queue',coalesce((select d.tracks from warmth_air_private.decks d where d.show_id=s.id),'{}'::text[]),
    'run',(select jsonb_build_object('seq',e.seq,'cue',e.cue,'tracks',coalesce(r.tracks,array[e.track]))
             from warmth_air_private.entries e left join warmth_air_private.runs r using(show_id,seq)
            where e.show_id=s.id and e.seq=s.music and e.kind='play' and not e.hidden
              and e.cue+interval '48 seconds'*coalesce(cardinality(r.tracks),1)>statement_timestamp()))
$$;
revoke all on function warmth_air_private.mix_view(warmth_air_private.shows)
  from public,anon,authenticated,service_role;
