-- A reviewed host-only batch appends *score IDs*, never the source document,
-- captions, episode title, paths, selection indexes, or any other metadata.
-- Each member of the batch uses the existing authenticated mixer transaction.
-- A full queue, track change or rate limit at any step rolls back the whole
-- request, including receipts and notifications. Never start or skip a track.
create or replace function public.warmth_link_air_playlist(
  p_show uuid,p_nonce uuid,p_me uuid,p_scope text,p_edition bigint,
  p_index int,p_body jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me();
  s warmth_air_private.shows;
  sig bytea; prior jsonb; track text; ed bigint;
begin
  if p_me is distinct from who then raise exception 'LINK_AIR_ACCESS: 請確認主持身分'; end if;
  if p_show is null or p_scope is null or char_length(p_scope)>64 or p_edition is null
     or p_index is null or p_index not between -1 and 239
     or jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>512 then
    raise exception 'LINK_AIR_INPUT: 請核對曲單'; end if;
  if p_body-'tracks'<>'{}'::jsonb or jsonb_typeof(p_body->'tracks') is distinct from 'array' then
    raise exception 'LINK_AIR_INPUT: 請核對曲單'; end if;
  if jsonb_array_length(p_body->'tracks') not between 1 and 8 or exists(
    select 1 from jsonb_array_elements(p_body->'tracks') as t(value)
    where jsonb_typeof(value)<>'string' or length(value#>>'{}')>16
  ) then raise exception 'LINK_AIR_INPUT: 請選一至八首配樂'; end if;

  sig:=sha256(convert_to(jsonb_build_array('air_playlist',p_show,p_me,p_scope,p_edition,p_index,p_body)::text,'UTF8'));
  prior:=warmth_air_private.previous(who,p_nonce,sig);
  select * into s from warmth_air_private.shows where id=p_show for update;
  if not found or not warmth_air_private.allowed(s,who) then
    raise exception 'LINK_AIR_ACCESS: 已離開這一場'; end if;
  if s.owner<>who then raise exception 'LINK_AIR_HOST: 只有主持人能操作'; end if;
  if prior is not null then return prior; end if;
  if warmth_air_private.phase(s)<>'live' then raise exception 'LINK_AIR_PHASE: 目前沒有播出'; end if;
  if s.edition<>p_edition or
     public.warmth_link_air_state(s.id,null,1)->>'scope' is distinct from p_scope then
    raise exception 'LINK_AIR_STALE: 主持台或收聽成員已變更，請重新核對'; end if;

  ed:=p_edition;
  for track in select value from jsonb_array_elements_text(p_body->'tracks') with ordinality order by ordinality loop
    perform public.warmth_link_air_mix(s.id,gen_random_uuid(),who,'append',
      ed,p_index,jsonb_build_object('track',track));
    ed:=ed+1;
  end loop;
  select * into s from warmth_air_private.shows where id=p_show;
  insert into warmth_air_private.actions(actor,nonce,show_id,act,seq,digest)
    values(who,p_nonce,s.id,'playlist',s.rev,sig);
  return jsonb_build_object('id',s.id,'rev',s.rev,'duplicate',false);
end $$;
revoke all on function public.warmth_link_air_playlist(uuid,uuid,uuid,text,bigint,int,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.warmth_link_air_playlist(uuid,uuid,uuid,text,bigint,int,jsonb)
  to authenticated;
create or replace function warmth_air_private.mix_view(s warmth_air_private.shows)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('v',1,'script',1,'playlist',1,
    'queue',coalesce((select d.tracks from warmth_air_private.decks d where d.show_id=s.id),'{}'::text[]),
    'run',(select jsonb_build_object('seq',e.seq,'cue',e.cue,'tracks',coalesce(r.tracks,array[e.track]))
             from warmth_air_private.entries e left join warmth_air_private.runs r using(show_id,seq)
            where e.show_id=s.id and e.seq=s.music and e.kind='play' and not e.hidden
              and e.cue+interval '48 seconds'*coalesce(cardinality(r.tracks),1)>statement_timestamp()))
$$;
revoke all on function warmth_air_private.mix_view(warmth_air_private.shows)
  from public,anon,authenticated,service_role;
