-- WARMTH STUDIO and ANGEL Festival share the stage projection. This
-- optional extension carries only built-in scene/role selections.
-- Existing invitations, approval seals, counters, grants and files stay put.
do $$
begin
  if to_regprocedure('warmth_air_private.validate_plain_script(jsonb)') is null then
    alter function warmth_air_private.validate_script(jsonb) rename to validate_plain_script;
  end if;
end $$;
revoke all on function warmth_air_private.validate_plain_script(jsonb) from public,anon,authenticated,service_role;

create or replace function warmth_air_private.validate_script(doc jsonb)
returns void language plpgsql immutable set search_path='' as $$
declare
  all_cues jsonb;
  cue jsonb;
  figures jsonb;
  sc jsonb;
  actor jsonb;
  ids text[];
begin
  if jsonb_typeof(doc) is distinct from 'object' or octet_length(doc::text)>196608 then
    raise exception 'LINK_FESTIVAL_SCRIPT: 請選擇完整劇本';
  end if;
  perform warmth_air_private.validate_plain_script(doc-'cues');
  if not (doc?'cues') then return; end if;
  all_cues:=doc->'cues';
  if jsonb_typeof(all_cues) is distinct from 'object' then
    raise exception 'LINK_FESTIVAL_SCRIPT: 分鏡格式有誤';
  end if;
  select coalesce(array_agg(x->>'id'),'{}'::text[]) into ids from jsonb_array_elements(doc->'roles') x;
  for sc in select value from jsonb_array_elements(doc->'scenes') loop
    cue:=all_cues->(sc->>'id');
    if jsonb_typeof(cue) is distinct from 'object' then
      raise exception 'LINK_FESTIVAL_SCRIPT: 分鏡缺少場景';
    end if;
    if cue-array['frame','light','air','tone','sound','figures']<>'{}'::jsonb
      or coalesce(cue->>'frame','') not in ('center','left','right','close','wide')
      or coalesce(cue->>'light','') not in ('natural','warm','cyan','dusk','mono')
      or coalesce(cue->>'air','') not in ('clear','rain','snow','leaves','glow')
      or coalesce(cue->>'tone','') not in ('glass','paper','ink')
      or coalesce(cue->>'sound','') not in ('mute','surf','shower','chimes','breeze')
      or jsonb_typeof(cue->'figures') is distinct from 'object' then
      raise exception 'LINK_FESTIVAL_SCRIPT: 分鏡只能使用內建效果';
    end if;
    figures:=cue->'figures';
    if figures-ids<>'{}'::jsonb then
      raise exception 'LINK_FESTIVAL_SCRIPT: 分鏡人物有誤';
    end if;
    for actor in select value from jsonb_array_elements(doc->'roles') loop
      if coalesce(figures->>(actor->>'id'),'') not in ('none','station','bell','cat','post') then
        raise exception 'LINK_FESTIVAL_SCRIPT: 分鏡人物有誤';
      end if;
    end loop;
    all_cues:=all_cues-(sc->>'id');
  end loop;
  if all_cues<>'{}'::jsonb then raise exception 'LINK_FESTIVAL_SCRIPT: 分鏡含有未知場景'; end if;
end $$;
revoke all on function warmth_air_private.validate_script(jsonb) from public,anon,authenticated,service_role;

-- Only closed-vocabulary fields in the optional cue object can be edited.
-- The normal approve/reject, conflict and content checks remain authoritative.
create or replace function warmth_studio_private.path(kind0 text,code text)
returns text[] language plpgsql immutable set search_path='' as $$
declare k text[];
begin
  if code is null or char_length(code)>24 then raise exception 'LINK_STUDIO_FIELD: 欄位不存在';end if;
  k:=string_to_array(code,'.');
  if kind0='text' and code~'^text\.(0|[1-9][0-9]{0,2})$' then
    return array['lines',k[2]];
  elsif kind0='stage' then
    if code~'^cue\.(0|[1-9][0-9]?)\.(frame|light|air|tone|sound)$' then
      return array['cues','s'||(k[2]::int+1),k[3]];
    elsif code~'^figure\.(0|[1-9][0-9]?)\.[0-7]$' then
      return array['cues','s'||(k[2]::int+1),'figures','r'||(k[3]::int+1)];
    end if;
    if code~'^(name|scene|set)\.(0|[1-9][0-9]?)$' then
      if k[1]='name' then return array['roles',k[2],'name']; end if;
      return array['scenes',k[2],case when k[1]='scene' then 'title' else 'set' end];
    elsif code~'^(line|role|feeling|caption|to)\.(0|[1-9][0-9]?)\.(0|[1-9][0-9]?)$' then
      return array['scenes',k[2],case when k[1] in ('caption','to') then 'choices' else 'lines' end,
        k[3],case when k[1]='line' then 'text' else k[1] end];
    end if;
  end if;
  raise exception 'LINK_STUDIO_FIELD: 欄位不存在';
end $$;
revoke all on function warmth_studio_private.path(text,text) from public,anon,authenticated,service_role;

-- The audience sees only the current speaker, never inactive cast art or future scenes.
create or replace function warmth_air_private.festival_frame(f warmth_air_private.frames,doc jsonb)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('pos',f.pos,'title',scene->>'title','set',scene->>'set','scene',f.scene,
     'cue',f.cue,'at',f.at,'text',ln->>'text','feeling',ln->>'feeling','track',f.track,
     'speaker',coalesce((select r->>'name' from jsonb_array_elements(doc->'roles') r where r->>'id'=ln->>'role'),''),
     'slot',case when ln->>'role'='' then 0 else substring(ln->>'role',2)::int end,
     'chosen',f.chosen,'counts',f.counts,
     'exit',case when f.cue+1<jsonb_array_length(scene->'lines') then 'line'
       when scene->>'exit'='next' and f.scene+1=jsonb_array_length(doc->'scenes') then 'end' else scene->>'exit' end,
     'choices',case when f.cue+1=jsonb_array_length(scene->'lines') and scene->>'exit'='choose'
       then (select jsonb_agg(o->>'caption' order by k) from jsonb_array_elements(scene->'choices') with ordinality z(o,k))
       else '[]'::jsonb end)
    || case when doc?'cues' then jsonb_build_object('direction',
       ((doc->'cues'->(scene->>'id'))-'figures') || jsonb_build_object(
       'figure',coalesce(doc->'cues'->(scene->>'id')->'figures'->>(ln->>'role'),'none')))
       else '{}'::jsonb end
  from (select doc->'scenes'->f.scene scene) a, lateral (select scene->'lines'->f.cue ln) b
$$;
revoke all on function warmth_air_private.festival_frame(warmth_air_private.frames,jsonb)
  from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
