-- ANGEL Festival. A public performance is deliberately separate from group
-- radio, private chat and Stage's local working copy. Only a reviewed immutable
-- text edition can go on stage. No microphone, real names or contact list.
begin;
set local lock_timeout = '6s';

create table if not exists warmth_air_private.productions (
  item_id bigint primary key references public.warmth_market_items on delete cascade,
  director uuid not null references public.warmth_link_profiles on delete cascade,
  script jsonb not null check(jsonb_typeof(script)='object' and octet_length(script::text)<=196608),
  checksum text not null check(checksum ~ '^[0-9a-f]{64}$'),
  request_hash bytea not null,
  withdrawn timestamptz
);
create index if not exists festival_director on warmth_air_private.productions(director,item_id desc);
create table if not exists warmth_air_private.premieres (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  item_id bigint not null references warmth_air_private.productions on delete cascade,
  due timestamptz not null, started timestamptz, ended timestamptz,
  rev bigint not null default 1,
  pos int not null default 0 check(pos between 0 and 240),
  scene int not null default 0 check(scene between 0 and 39),
  cue int not null default 0 check(cue between 0 and 47),
  track text not null default '' check(track in ('','orbit','paper','signal')),
  music_at timestamptz,
  created timestamptz not null default now()
);
create index if not exists festival_schedule on warmth_air_private.premieres(item_id,number desc);
create index if not exists festival_current on warmth_air_private.premieres(due) where ended is null;
create table if not exists warmth_air_private.frames (
  premiere uuid not null references warmth_air_private.premieres on delete cascade,
  pos int not null check(pos between 1 and 240),
  scene int not null, cue int not null,
  at timestamptz not null,
  track text not null default '',
  chosen int,
  counts jsonb,
  primary key(premiere,pos)
);
-- A short private subscription earns wake-ups, not access to a show.
create table if not exists warmth_air_private.watch (
  premiere uuid not null references warmth_air_private.premieres on delete cascade,
  pid uuid not null references public.warmth_link_profiles on delete cascade,
  tab uuid not null, until_at timestamptz not null,
  primary key(premiere,pid,tab)
);
create index if not exists festival_watch_expire on warmth_air_private.watch(until_at);
create index if not exists festival_watch_pid on warmth_air_private.watch(pid,until_at);
-- Only the current ballot is associated with a viewer; past frames retain
-- aggregates. Voters are never listed to the director or other viewers.
create table if not exists warmth_air_private.responses (
  premiere uuid not null references warmth_air_private.premieres on delete cascade,
  pid uuid not null references public.warmth_link_profiles on delete cascade,
  pos int not null, vote int check(vote between 0 and 5),
  mark text check(mark in ('star','flower','clap','light')),
  primary key(premiere,pid)
);
create table if not exists warmth_air_private.receipts (
  pid uuid not null references public.warmth_link_profiles on delete cascade,
  nonce uuid not null, premiere uuid not null references warmth_air_private.premieres on delete cascade,
  signature bytea not null, act text not null, revision bigint not null, at timestamptz not null default now(),
  primary key(pid,nonce)
);
create index if not exists festival_receipt_time on warmth_air_private.receipts(at) where act in ('vote','mark');
create index if not exists festival_receipt_premiere on warmth_air_private.receipts(premiere);
alter table warmth_air_private.productions enable row level security;
alter table warmth_air_private.premieres enable row level security;
alter table warmth_air_private.frames enable row level security;
alter table warmth_air_private.watch enable row level security;
alter table warmth_air_private.responses enable row level security;
alter table warmth_air_private.receipts enable row level security;
revoke all on table warmth_air_private.productions,warmth_air_private.premieres,
  warmth_air_private.frames,warmth_air_private.watch,warmth_air_private.responses,
  warmth_air_private.receipts from public,anon,authenticated,service_role;

-- Extend the creator moderation queue. Existing assets and TABLE approvals
-- retain the same review path. A generic asset upload cannot publish a show.
do $$
begin
  if not exists(select from pg_constraint where conrelid='public.warmth_market_items'::regclass and conname='warmth_market_items_kind_v3_ck') then
    alter table public.warmth_market_items add constraint warmth_market_items_kind_v3_ck
      check (kind in ('app','theme','statusbar','wallpaper','icons','bubble','table','stage')) not valid;
    alter table public.warmth_market_items validate constraint warmth_market_items_kind_v3_ck;
  end if;
  alter table public.warmth_market_items drop constraint if exists warmth_market_items_kind_v2_ck;
end $$;
create or replace function public.warmth_market_items__guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f text; e text; n1 integer; n2 integer; tg text[];
begin
  if tg_op = 'UPDATE' then
    if old.kind='stage' then
      -- New prompts, credits or scene text need a new full review.
      new.author_name:=old.author_name; new.title:=old.title; new.descr:=old.descr;
      new.preview:=old.preview; new.tags:=old.tags; new.version:=old.version;
      if new.status='approved' and old.status<>'approved' and not exists(
        select from warmth_air_private.productions p where p.item_id=old.id and p.withdrawn is null
          and p.checksum=old.content->>'sha'
      ) then raise exception 'MARKET_NONE: 作者已撤回這場演出或缺少送審稿'; end if;
    end if;
    if old.kind='table' and new.status='approved' and old.status<>'approved' and not exists(
      select from warmth_table_private.editions e where e.item_id=old.id and e.withdrawn_at is null
    ) then raise exception 'MARKET_NONE: 作者已撤回這份模組或缺少原稿'; end if;
    -- 玩家沒有修改的權限；這裡只有營運與計數會進來。內容、作者、種類一律不能改
    new.author_id := old.author_id; new.kind := old.kind; new.content := old.content; new.size := old.size; new.created_at := old.created_at;
    if new.status is distinct from old.status or new.review_note is distinct from old.review_note then new.updated_at := now(); end if;
    return new;
  end if;
  if new.author_id is null then raise exception 'MARKET_AUTH: 請先登入餘溫帳號'; end if;

  new.title := left(btrim(coalesce(new.title, '')), 30);
  new.descr := left(btrim(coalesce(new.descr, '')), 300);
  new.author_name := left(btrim(coalesce(new.author_name, '')), 24);
  new.version := coalesce(nullif(left(btrim(coalesce(new.version, '')), 16), ''), '1');
  select coalesce(array_agg(t order by o), '{}') into tg from (
    select distinct on (lower(t)) t, o from (
      select left(btrim(regexp_replace(x, '[#,，、\s]+', ' ', 'g')), 12) as t, o from unnest(coalesce(new.tags, '{}')) with ordinality as u(x, o)) a
    where t <> '' order by lower(t), o) b;
  new.tags := tg[1:5];
  if new.title = '' then raise exception 'MARKET_EMPTY: 幫作品取個名字'; end if;
  if new.kind not in ('app', 'theme', 'statusbar', 'wallpaper', 'icons', 'bubble', 'table', 'stage') then raise exception 'MARKET_KIND: 沒有這個種類'; end if;

  if new.kind in ('table','stage') then
    if jsonb_typeof(new.content) is distinct from 'object'
      or new.content - array['format','sha','bytes'] <> '{}'::jsonb
      or new.content->>'format' is distinct from ('warmth.'||new.kind||'.edition/1')
      or coalesce(new.content->>'sha','') !~ '^[0-9a-f]{64}$'
      or coalesce(new.content->>'bytes','') !~ '^[0-9]{1,6}$'
      or new.preview is not null then raise exception 'MARKET_SHAPE: 作品索引格式不符'; end if;
  else
    e := public.warmth_market__shape(new.kind, new.content);
  end if;
  if e is not null then raise exception '%', e; end if;
  new.size := octet_length(new.content::text);
  if new.size > 600000 then raise exception 'MARKET_SIZE: 內容太大了（整份最多 600KB）'; end if;

  f := public.warmth_market__flag(concat_ws(' ', new.title, new.descr, array_to_string(new.tags, ' '), new.author_name, public.warmth_market__words(new.kind, new.content)));
  if f is not null then raise exception '%', public.warmth_market__msg(f); end if;

  select count(*) filter (where created_at > now() - interval '1 minute'), count(*)
    into n1, n2
    from public.warmth_market_items where author_id = new.author_id and created_at > now() - interval '1 day';
  if n1 >= 1 then raise exception 'MARKET_RATE: 上傳太快了，一分鐘後再試'; end if;
  if n2 >= 5 then raise exception 'MARKET_RATE: 一天最多上傳 5 件，明天再來'; end if;

  new.downloads := 0; new.likes := 0; new.reports := 0;
  new.created_at := now(); new.updated_at := now(); new.reviewed_at := null;
  new.status := 'pending'; new.hidden_by := ''; new.review_note := '';
  if new.kind not in ('app','table','stage') and new.preview is null and coalesce(new.content->>'image', '') = '' and coalesce(new.content->'wallpaper'->>'image', '') = ''
     and not public.warmth_market__cfg('market_review', true) then
    new.status := 'approved';
  end if;
  return new;
end $$;

-- Anonymous assets and ordinary installers never expose restricted editions.
create or replace function public.warmth_market_list(p_user uuid, p_kind text, p_sort text, p_q text, p_mine boolean, p_offset integer, p_limit integer)
returns json language sql stable security definer set search_path = public as $$
  with q as (select nullif(btrim(replace(replace(replace(coalesce(p_q, ''), '\', ''), '%', ''), '_', '')), '') as s)
  select coalesce(json_agg(z.j order by z.rn), '[]'::json) from (
    select row_number() over (order by
             case when p_sort = 'hot' then (i.downloads + i.likes * 3 + 1)::float8 / power(extract(epoch from (now() - i.created_at)) / 86400 + 2, 0.8) end desc nulls last,
             i.id desc) as rn,
           json_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'descr', left(i.descr, 140), 'tags', i.tags, 'version', i.version,
             'author_tag', i.author_tag, 'author_name', i.author_name, 'size', i.size, 'preview', i.preview, 'peek', public.warmth_market__peek(i.kind, i.content),
             'downloads', i.downloads, 'likes', i.likes, 'status', i.status,
             'review_note', case when i.author_id = p_user then i.review_note else '' end,
             'created_at', i.created_at, 'updated_at', i.updated_at, 'mine', p_user is not null and i.author_id = p_user,
             'liked', p_user is not null and exists (select 1 from public.warmth_market_likes l where l.item_id = i.id and l.user_id = p_user)) as j
      from public.warmth_market_items i, q
     where (case when coalesce(p_mine, false) then p_user is not null and i.author_id = p_user else i.status = 'approved' end)
       and i.kind not in ('table','stage')
       and (coalesce(p_kind, '') = '' or i.kind = p_kind)
       and (q.s is null or i.title ilike '%' || q.s || '%' or i.descr ilike '%' || q.s || '%' or i.author_name ilike '%' || q.s || '%'
            or exists (select 1 from unnest(i.tags) t where t ilike '%' || q.s || '%'))
     order by 1
    offset greatest(0, coalesce(p_offset, 0))
     limit greatest(1, least(coalesce(p_limit, 20), 50))
  ) z
$$;

create or replace function public.warmth_market_get(p_user uuid, p_id bigint) returns json
language sql stable security definer set search_path = pg_catalog,public as $$
  select case when i.id is null then null else json_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'descr', i.descr, 'tags', i.tags, 'version', i.version,
    'author_tag', i.author_tag, 'author_name', i.author_name, 'size', i.size, 'preview', i.preview, 'content', i.content,
    'downloads', i.downloads, 'likes', i.likes, 'status', i.status,
    'rights', s.rights,
    'previous_id', case when i.author_id=p_user or prior.status='approved' then prior.id else null end,
    'review_note', case when i.author_id = p_user then i.review_note else '' end,
    'created_at', i.created_at, 'updated_at', i.updated_at, 'mine', p_user is not null and i.author_id = p_user,
    'liked', p_user is not null and exists (select 1 from public.warmth_market_likes l where l.item_id = i.id and l.user_id = p_user)) end
  from (select 1) one
  left join public.warmth_market_items i on i.id = p_id and i.kind not in ('table','stage') and (i.status = 'approved' or (p_user is not null and i.author_id = p_user))
  left join public.warmth_market_submissions s on s.item_id=i.id and s.author_id=i.author_id
  left join public.warmth_market_items prior on prior.id=s.previous_id and prior.author_id=i.author_id
$$;

-- The existing service-only moderation endpoint reads the full manuscript.
create or replace function public.warmth_admin_market_get(p_id bigint) returns json
language sql stable security definer set search_path=pg_catalog,public as $$
  select json_build_object('id',i.id,'kind',i.kind,'title',i.title,'status',i.status,
    'content',case when i.kind='table' then jsonb_build_object(
      'manifest',i.content,'module',e.story,'withdrawn',e.withdrawn_at is not null)
      when i.kind='stage' then jsonb_build_object('manifest',i.content,'script',p.script,'withdrawn',p.withdrawn is not null)
      else i.content end,'preview',i.preview,'version',i.version,'rights',s.rights,
    'previous_id',s.previous_id,'previous_version',prev.version)
    from public.warmth_market_items i
    left join public.warmth_market_submissions s on s.item_id=i.id and s.author_id=i.author_id
    left join public.warmth_market_items prev on prev.id=s.previous_id and prev.author_id=i.author_id
    left join warmth_table_private.editions e on e.item_id=i.id
    left join warmth_air_private.productions p on p.item_id=i.id
    where i.id=p_id
$$;


-- Re-number role and scene references at the export boundary. Role notes,
-- media links, local actor IDs, private records and live prompts are rejected.
create or replace function warmth_air_private.stage_text(v jsonb,lim int,multi boolean default false)
returns text language plpgsql immutable set search_path='' as $$
declare s text;
begin
  if jsonb_typeof(v) is distinct from 'string' then raise exception 'LINK_FESTIVAL_SCRIPT: 請檢查必填文字'; end if;
  s:=v#>>'{}';
  if btrim(regexp_replace(s,'[[:space:]]','','g'))='' or char_length(s)>lim or
      s ~ U&'[\0001-\0009\000B-\001F\007F-\009F\202A-\202E\2066-\2069]' or (not multi and s like '%'||chr(10)||'%') then
    raise exception 'LINK_FESTIVAL_SCRIPT: 請檢查文字長度和換行';
  end if;
  if s ~* '(https?://|www\.|<\s*/?\s*[a-z!]|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,})' or
      public.warmth_market__flag(s) is not null then
    raise exception 'LINK_SAFETY: 請移除外部連結、標記和聯絡資料';
  end if;
  perform public.warmth_link__safe(s);
  return s;
end $$;
create or replace function warmth_air_private.validate_script(doc jsonb)
returns void language plpgsql immutable set search_path='' as $$
declare
  s jsonb; b jsonb; txt text; total int:=0; i int:=0; j int:=0; k int; n int;
  parts text[]:='{}'; names text[]:='{}'; captions text[]; arcs int[]; graph jsonb:='{}';
  reached int[]:=array[1]; work int[]:=array[1]; ready int[]:='{}'; moved boolean; ex text;
begin
  if jsonb_typeof(doc) is distinct from 'object' or octet_length(doc::text)>196608
    or doc-array['format','roles','scenes']<>'{}'::jsonb or doc->>'format' is distinct from 'warmth.stage/1'
    or jsonb_typeof(doc->'roles') is distinct from 'array' or jsonb_typeof(doc->'scenes') is distinct from 'array'
    or jsonb_array_length(doc->'roles')>8 or jsonb_array_length(doc->'scenes') not between 1 and 40 then
    raise exception 'LINK_FESTIVAL_SCRIPT: 請選擇完整劇本';
  end if;
  for b in select value from jsonb_array_elements(doc->'roles') loop
    i:=i+1;
    if jsonb_typeof(b)<>'object' or b-array['name','part','id']<>'{}'::jsonb
      or b->>'id' is distinct from 'r'||i::text or b->>'part' is distinct from '' then
      raise exception 'LINK_FESTIVAL_SCRIPT: 請只使用舞台名';
    end if;
    txt:=lower(btrim(normalize(warmth_air_private.stage_text(b->'name',32),NFKC)));
    if txt=any(names) then raise exception 'LINK_FESTIVAL_SCRIPT: 舞台名重複'; end if;
    names:=array_append(names,txt);parts:=array_append(parts,b->>'id');
  end loop;
  n:=jsonb_array_length(doc->'scenes');
  for s in select value from jsonb_array_elements(doc->'scenes') loop
    j:=j+1;arcs:='{}';captions:='{}';ex:=s->>'exit';
    if jsonb_typeof(s)<>'object' or s-array['id','title','set','lines','exit','choices']<>'{}'::jsonb
        or s->>'id' is distinct from 's'||j::text or ex is null or ex not in ('next','choose','end')
        or coalesce(s->>'set','') not in ('twilight','library','coast','sky','station','plain')
        or jsonb_typeof(s->'lines') is distinct from 'array' or jsonb_typeof(s->'choices') is distinct from 'array'
        or jsonb_array_length(s->'lines') not between 1 and 48 then
      raise exception 'LINK_FESTIVAL_SCRIPT: 場景或順序格式有誤';
    end if;
    perform warmth_air_private.stage_text(s->'title',60);
    for b in select value from jsonb_array_elements(s->'lines') loop
      total:=total+1;
      if total>240 or jsonb_typeof(b)<>'object' or b-array['role','feeling','text']<>'{}'::jsonb
        or coalesce(b->>'feeling','') not in ('neutral','happy','angry','sad','surprised','shy','relaxed','think')
        or jsonb_typeof(b->'role') is distinct from 'string'
        or (b->>'role'<>'' and not b->>'role'=any(parts)) then
        raise exception 'LINK_FESTIVAL_SCRIPT: 請檢查台詞和說話者';
      end if;
      perform warmth_air_private.stage_text(b->'text',600,true);
    end loop;
    if ex='choose' then
      if jsonb_array_length(s->'choices') not between 2 and 6 then raise exception 'LINK_FESTIVAL_SCRIPT: 分支需要 2 至 6 個選項'; end if;
      for b in select value from jsonb_array_elements(s->'choices') loop
        if jsonb_typeof(b)<>'object' or b-array['caption','to']<>'{}'::jsonb or coalesce(b->>'to','') !~ '^s[1-9][0-9]?$' then
          raise exception 'LINK_FESTIVAL_SCRIPT: 請指定分支目標';
        end if;
        k:=substring(b->>'to',2)::int;
        txt:=lower(btrim(normalize(warmth_air_private.stage_text(b->'caption',72),NFKC)));
        if k>n or txt=any(captions) then raise exception 'LINK_FESTIVAL_SCRIPT: 目標不存在或選項重複'; end if;
        arcs:=array_append(arcs,k);captions:=array_append(captions,txt);
      end loop;
    elsif jsonb_array_length(s->'choices')>0 then raise exception 'LINK_FESTIVAL_SCRIPT: 無效的隱藏選項';
    elsif ex='next' and j<n then arcs:=array[j+1]; end if;
    graph:=graph||jsonb_build_object(j::text,arcs);
  end loop;
  -- Two bounded graph walks. Do not enumerate exponentially many paths.
  while cardinality(work)>0 loop
    i:=work[1];work:=work[2:];
    for k in select value::int from jsonb_array_elements_text(graph->i::text) loop
      if not k=any(reached) then reached:=array_append(reached,k); work:=array_append(work,k); end if;
    end loop;
  end loop;
  if cardinality(reached)<>n then raise exception 'LINK_FESTIVAL_SCRIPT: 有無法到達的場景'; end if;
  while cardinality(ready)<n loop
    moved:=false;
    for i in 1..n loop
      if not i=any(ready) and not exists(select from jsonb_array_elements_text(graph->i::text) a where not a.value::int=any(ready)) then
        ready:=array_append(ready,i); moved:=true;
      end if;
    end loop;
    if not moved then raise exception 'LINK_FESTIVAL_SCRIPT: 分支必須通往結局'; end if;
  end loop;
end $$;

create or replace function public.warmth_link_festival_publish(
  p_nonce uuid,p_title text,p_credit text,p_summary text,p_script jsonb,p_rights text,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); author uuid:=public.warmth_link__uid();
  x warmth_air_private.productions; entry public.warmth_market_items;
  op text:=replace(p_nonce::text,'-',''); sig bytea; seal text; published bigint; manifest jsonb;
begin
  if p_nonce is null or p_confirm is not true or coalesce(p_rights,'') not in ('original','licensed')
    or p_script is null or octet_length(p_script::text)>196608 then
    raise exception 'LINK_FESTIVAL_SCRIPT: 請先核對劇本與授權';
  end if;
  perform warmth_air_private.stage_text(to_jsonb(p_title),30);
  perform warmth_air_private.stage_text(to_jsonb(p_credit),24);
  perform warmth_air_private.stage_text(to_jsonb(p_summary),300,true);
  sig:=sha256(convert_to(jsonb_build_array(p_rights,p_title,p_credit,p_summary,p_script)::text,'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended('warmth-market:'||author::text,0));
  select s.item_id into published from public.warmth_market_submissions s where s.author_id=author and s.operation_id=op;
  if found then
    select * into x from warmth_air_private.productions where item_id=published and director=who;
    if not found or x.request_hash<>sig then raise exception 'LINK_FESTIVAL_CHANGED: 請求內容已變動';end if;
    return jsonb_build_object('id',x.item_id::text,'duplicate',true);
  end if;
  perform warmth_air_private.validate_script(p_script);
  seal:=encode(sha256(convert_to(p_script::text,'UTF8')),'hex');
  if exists(select from warmth_air_private.productions p join public.warmth_market_items i on i.id=p.item_id
    where p.director=who and p.checksum=seal and p.withdrawn is null and i.status in ('pending','approved')) then
    raise exception 'LINK_FESTIVAL_DUPLICATE: 已提交相同劇本';
  end if;
  manifest:=jsonb_build_object('format','warmth.stage.edition/1','sha',seal,'bytes',octet_length(p_script::text));
  published:=(public.warmth_market_submit(author,op,p_rights,null,btrim(p_credit),'stage',btrim(p_title),btrim(p_summary),
    array['ANGEL','Festival'],'v1',manifest,null)->>'id')::bigint;
  insert into warmth_air_private.productions(item_id,director,script,checksum,request_hash)
    values(published,who,p_script,seal,sig);
  return jsonb_build_object('id',published::text,'duplicate',false);
exception when raise_exception then
  if sqlerrm like 'MARKET_RATE:%' then raise exception 'LINK_FESTIVAL_RATE: 投稿每分鐘一件，每日最多五件';
  elsif sqlerrm like 'MARKET_TEXT:%' then raise exception 'LINK_SAFETY: 簡介或署名不符合全年齡規範';
  elsif sqlerrm like 'MARKET_%' then raise exception 'LINK_FESTIVAL_INPUT: 請檢查投稿內容';
  else raise; end if;
end $$;

-- Access is checked at read, ticket, performance and moderation time. Public
-- previews omit the script, role IDs, author PID, private feedback and voters.
create or replace function warmth_air_private.festival_ok(i public.warmth_market_items,p warmth_air_private.productions,who uuid)
returns boolean language sql stable set search_path='' as $$
  select i.kind='stage' and i.id=p.item_id and i.status='approved' and p.withdrawn is null
    and p.checksum=i.content->>'sha' and not public.warmth_link__is_blocked(who,p.director)
    and exists(select from public.warmth_link_profiles a where a.id=p.director and a.user_id=i.author_id)
$$;
create or replace function warmth_air_private.festival_card(i public.warmth_market_items,p warmth_air_private.productions,who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',i.id::text,'title',i.title,'summary',i.descr,'credit',i.author_name,
    'sha',p.checksum,'mine',p.director=who,'scenes',jsonb_array_length(p.script->'scenes'),
    'rights',(select rights from public.warmth_market_submissions where item_id=i.id and author_id=i.author_id),
    'status',case when p.withdrawn is not null then 'withdrawn' else i.status end,
    'review',case when p.director=who then i.review_note end)
$$;
create or replace function public.warmth_link_festival_catalog(p_mine boolean,p_before bigint default null,p_q text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); items jsonb;
begin
  if p_mine is null or p_q is null or char_length(p_q)>100 then raise exception 'LINK_FESTIVAL_INPUT: 請檢查查詢'; end if;
  select coalesce(jsonb_agg(entry order by id desc),'[]') into items from (
    select i.id,warmth_air_private.festival_card(i,p,who) entry
    from warmth_air_private.productions p join public.warmth_market_items i on i.id=p.item_id
    where (p_before is null or i.id<p_before)
      and case when p_mine then p.director=who and i.author_id=public.warmth_link__uid()
        else warmth_air_private.festival_ok(i,p,who) end
      and strpos(lower(i.title||' '||i.author_name||' '||i.descr),lower(btrim(p_q)))>0
    order by i.id desc limit 21) page;
  return jsonb_build_object('items',items-20,'next',case when jsonb_array_length(items)>20 then items#>>'{19,id}' end);
end $$;

create or replace function warmth_air_private.festival_phase(s warmth_air_private.premieres)
returns text language sql stable set search_path='' as $$
  select case
    when s.started is not null and (s.ended is not null or s.started+interval '3 hours'<=statement_timestamp()) then 'ended'
    when s.started is not null then 'live'
    when s.ended is not null or s.due+interval '1 day'<=statement_timestamp() then 'cancelled'
    else 'planned' end
$$;
create or replace function warmth_air_private.festival_show(s warmth_air_private.premieres)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',s.id,'number',s.number::text,'phase',warmth_air_private.festival_phase(s),
    'due',s.due,'started',s.started,'ended',coalesce(s.ended,
      case when s.started+interval '3 hours'<=statement_timestamp() then s.started+interval '3 hours' end),
    'rev',s.rev,'pos',s.pos)
$$;
create or replace function public.warmth_link_festival_program(p_section text,p_before bigint default null,p_work bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); items jsonb;
begin
  if p_section is null or p_section not in ('live','planned','ended','mine') then raise exception 'LINK_FESTIVAL_INPUT: 請檢查場次'; end if;
  select coalesce(jsonb_agg(entry order by number desc),'[]') into items from (
    select s.number,warmth_air_private.festival_show(s)||
      jsonb_build_object('work',warmth_air_private.festival_card(i,p,who)) entry
    from warmth_air_private.premieres s join warmth_air_private.productions p on p.item_id=s.item_id
    join public.warmth_market_items i on i.id=p.item_id
    where (p_before is null or s.number<p_before) and (p_work is null or s.item_id=p_work)
      and warmth_air_private.festival_ok(i,p,who)
      and case when p_section='mine' then p.director=who else warmth_air_private.festival_phase(s)=p_section end
    order by s.number desc limit 21) page;
  return jsonb_build_object('items',items-20,'now',statement_timestamp(),
    'next',case when jsonb_array_length(items)>20 then items#>>'{19,number}' end);
end $$;

-- Notifications carry no text or identifiers. Only active tabs receive
-- show cues, and host-only wakes coalesce individual reaction changes.
create or replace function warmth_air_private.festival_wake(sid uuid,who uuid,host_only boolean default false)
returns void language plpgsql set search_path='' as $$
declare ids uuid[];
begin
  select array_agg(distinct w.pid) into ids from warmth_air_private.watch w
    where w.premiere=sid and w.until_at>clock_timestamp() and (w.pid=who or not host_only)
      and not public.warmth_link__is_blocked(who,w.pid);
  if cardinality(ids)>0 then perform public.warmth_link__wake(ids,'festival'); end if;
end $$;
create or replace function warmth_air_private.festival_write(pid0 uuid,nonce0 uuid,s warmth_air_private.premieres,
    sig bytea,act0 text)
returns jsonb language plpgsql set search_path='' as $$
begin
  insert into warmth_air_private.receipts(pid,nonce,premiere,signature,act,revision)
    values(pid0,nonce0,s.id,sig,act0,s.rev);
  return jsonb_build_object('id',s.id,'revision',s.rev,'duplicate',false);
end $$;
create or replace function warmth_air_private.festival_receipt(pid0 uuid,nonce0 uuid,sig bytea)
returns jsonb language plpgsql set search_path='' as $$
declare r warmth_air_private.receipts;
begin
  if nonce0 is null then raise exception 'LINK_FESTIVAL_INPUT: 缺少操作識別碼'; end if;
  perform pg_advisory_xact_lock(hashtextextended('angel-festival:'||pid0::text,0));
  select * into r from warmth_air_private.receipts where pid=pid0 and nonce=nonce0;
  if found then
    if r.signature<>sig then raise exception 'LINK_FESTIVAL_CHANGED: 請求內容已變動';end if;
    return jsonb_build_object('id',r.premiere,'revision',r.revision,'duplicate',true);
  end if;
  return null;
end $$;
create or replace function public.warmth_link_festival_schedule(
  p_work bigint,p_sha text,p_due timestamptz,p_nonce uuid,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); sig bytea; known jsonb; s warmth_air_private.premieres;
  due_at timestamptz:=coalesce(p_due,statement_timestamp());
begin
  if p_confirm is not true then raise exception 'LINK_FESTIVAL_INPUT: 請確認公開場次';end if;
  sig:=sha256(convert_to(jsonb_build_array('schedule',p_work,p_sha,extract(epoch from p_due))::text,'UTF8'));
  known:=warmth_air_private.festival_receipt(who,p_nonce,sig);
  perform from public.warmth_market_items i join warmth_air_private.productions p on p.item_id=i.id
    where i.id=p_work and p.director=who and p.checksum=p_sha and warmth_air_private.festival_ok(i,p,who)
    for share of i,p;
  if not found then raise exception 'LINK_FESTIVAL_ACCESS: 請檢查公開授權與審核狀態';end if;
  if known is not null then return known;end if;
  if due_at<statement_timestamp()-interval '2 minutes' or due_at>statement_timestamp()+interval '30 days' then
    raise exception 'LINK_FESTIVAL_DATE: 請選擇三十日內的時間';
  end if;
  if exists(select from warmth_air_private.premieres x where x.item_id=p_work
    and warmth_air_private.festival_phase(x) in ('planned','live')) then
    raise exception 'LINK_FESTIVAL_EXISTS: 這齣劇已有預告或正在演出';
  end if;
  -- A performance ends within three hours. Guest receipts older than a
  -- week cannot authorise new actions. Retain director receipts for replay.
  delete from warmth_air_private.receipts where (pid,nonce) in (
    select pid,nonce from warmth_air_private.receipts where act in ('vote','mark')
      and at<statement_timestamp()-interval '7 days' order by at limit 512 for update skip locked);
  perform public.warmth_link__hit(who,'festival_day',4,'1 day','今天的公開預告已達上限');
  insert into warmth_air_private.premieres(item_id,due) values(p_work,due_at) returning * into s;
  return warmth_air_private.festival_write(who,p_nonce,s,sig,'schedule');
end $$;

-- A takedown closes ongoing performances and clears active seats. Reviewing
-- an appeal cannot restart a performance or renew a guest's old lease.
create or replace function warmth_air_private.festival_takedown() returns trigger
language plpgsql security definer set search_path='' as $$
declare show_id uuid; who uuid;
begin
  if new.kind='stage' and new.status<>'approved' and old.status='approved' then
    select director into who from warmth_air_private.productions where item_id=new.id;
    for show_id in select id from warmth_air_private.premieres where item_id=new.id order by id for update loop
      update warmth_air_private.premieres set ended=clock_timestamp(),rev=rev+1 where id=show_id and ended is null;
      perform warmth_air_private.festival_wake(show_id,who);
      delete from warmth_air_private.watch where premiere=show_id;
      delete from warmth_air_private.responses where premiere=show_id;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists festival_close on public.warmth_market_items;
create trigger festival_close after update of status on public.warmth_market_items
  for each row execute function warmth_air_private.festival_takedown();

create or replace function public.warmth_link_festival_review(
  p_work bigint,p_sha text,p_op text,p_confirm boolean,p_reason text default '',p_words text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare who uuid:=public.warmth_link__me(); viewer uuid:=public.warmth_link__uid(); p warmth_air_private.productions;
begin
  if p_confirm is not true or p_op is null or p_op not in ('withdraw','report') or
    p_words is null or char_length(p_words)>300 then raise exception 'LINK_FESTIVAL_INPUT: 請先確認操作';end if;
  perform public.warmth_link__hit(who,'festival_review',12,'1 minute','操作過於頻繁');
  select a.* into p from public.warmth_market_items i join warmth_air_private.productions a on a.item_id=i.id
    where a.item_id=p_work and a.checksum=p_sha and i.kind='stage'
      and case when p_op='withdraw' then a.director=who and i.author_id=viewer
        else a.director<>who and warmth_air_private.festival_ok(i,a,who) end for update of i;
  if not found then raise exception 'LINK_FESTIVAL_ACCESS: 無法操作這個作品';end if;
  if p_op='withdraw' then
    if p.withdrawn is null then
      update warmth_air_private.productions set withdrawn=now() where item_id=p_work;
      update public.warmth_market_items set status='hidden',hidden_by='',review_note='作者已撤回' where id=p_work;
    end if;
    return jsonb_build_object('withdrawn',true);
  end if;
  perform public.warmth_link__safe(p_words);
  return public.warmth_market_report(viewer,p_work,p_reason,p_words)::jsonb;
exception when raise_exception then
  if sqlerrm like 'MARKET_DUP:%' then raise exception 'LINK_FESTIVAL_REPORTED: 已送出檢舉';
  elsif sqlerrm like 'MARKET_%' then raise exception 'LINK_FESTIVAL_INPUT: 請檢查檢舉內容';else raise;end if;
end $$;


create or replace function warmth_air_private.festival_counts(s warmth_air_private.premieres,host uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'marks',jsonb_build_array(
      count(*) filter(where mark='star'),count(*) filter(where mark='flower'),
      count(*) filter(where mark='clap'),count(*) filter(where mark='light')),
    'votes',jsonb_build_array(
      count(*) filter(where vote=0),count(*) filter(where vote=1),count(*) filter(where vote=2),
      count(*) filter(where vote=3),count(*) filter(where vote=4),count(*) filter(where vote=5)))
  from warmth_air_private.responses r where r.premiere=s.id and r.pos=s.pos and r.pid<>host
    and not public.warmth_link__is_blocked(host,r.pid)
$$;

-- Show only performed lines and public choices at the current fork. A
-- spectator cannot fetch unplayed endings, role notes or the whole script.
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
  from (select doc->'scenes'->f.scene scene) a, lateral (select scene->'lines'->f.cue ln) b
$$;


create or replace function public.warmth_link_festival_state(
  p_show uuid,p_tab uuid,p_after int default 0,p_leave boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); s warmth_air_private.premieres; p warmth_air_private.productions;
  i public.warmth_market_items; phase text; grant_at timestamptz; frames jsonb; reaction jsonb;
  result jsonb; totals jsonb; seats int; enrolled boolean:=false;
begin
  if p_tab is null or p_show is null or p_after is null or p_after not between 0 and 240 or p_leave is null then
    raise exception 'LINK_FESTIVAL_INPUT: 場次參數錯誤';
  end if;
  if p_leave then
    delete from warmth_air_private.watch where premiere=p_show and pid=who and tab=p_tab;
    return '{"left":true}'::jsonb;
  end if;
  -- Lock the market item before the showing, in the same order as takedown.
  select m.* into i from public.warmth_market_items m join warmth_air_private.premieres a on a.item_id=m.id
    where a.id=p_show for share of m;
  select * into p from warmth_air_private.productions where item_id=i.id;
  if not found or warmth_air_private.festival_ok(i,p,who) is not true then
    raise exception 'LINK_FESTIVAL_ACCESS: 場次已停止提供';
  end if;
  select * into s from warmth_air_private.premieres where id=p_show for share;
  if not found or warmth_air_private.festival_phase(s)='cancelled' then
    raise exception 'LINK_FESTIVAL_ACCESS: 場次已停止提供';
  end if;
  phase:=warmth_air_private.festival_phase(s);
  if p_after>s.pos then raise exception 'LINK_FESTIVAL_CHANGED: 請重新同步場次';end if;
  if phase in ('planned','live') then
    select until_at into grant_at from warmth_air_private.watch where premiere=s.id and pid=who and tab=p_tab;
    if grant_at is null or grant_at<statement_timestamp()+interval '20 seconds' then
      perform pg_advisory_xact_lock(hashtextextended('festival-seat:'||who::text,0));
      perform pg_advisory_xact_lock(hashtextextended('festival-watch:'||s.id::text,0));
      delete from warmth_air_private.watch where (premiere,pid,tab) in (
        select premiere,pid,tab from warmth_air_private.watch where until_at<=statement_timestamp()
          order by until_at limit 100 for update skip locked);
      if grant_at>statement_timestamp() or (
        (select count(*) from warmth_air_private.watch where pid=who and until_at>statement_timestamp())<8 and
        (p.director=who or (select count(*) from warmth_air_private.watch where premiere=s.id
          and until_at>statement_timestamp() and pid<>p.director)<60)
      ) then
        grant_at:=statement_timestamp()+interval '60 seconds';
        insert into warmth_air_private.watch(premiere,pid,tab,until_at) values(s.id,who,p_tab,grant_at)
          on conflict(premiere,pid,tab) do update set until_at=excluded.until_at;
      end if;
    end if;
    enrolled:=coalesce(grant_at>statement_timestamp(),false);
    select count(distinct pid) into seats from warmth_air_private.watch w
      where w.premiere=s.id and w.until_at>statement_timestamp() and w.pid<>p.director
        and not public.warmth_link__is_blocked(p.director,w.pid);
  end if;
  if phase='ended' and s.ended is null then
    -- Seal a time-limited show exactly once. A shared seat read cannot
    -- change the last frame until the active cue writer has committed.
    update warmth_air_private.frames set counts=warmth_air_private.festival_counts(s,p.director)
      where premiere=s.id and pos=s.pos and counts is null;
  end if;
  -- Guests outside the wake-up capacity may still read via foreground pulls.
  select coalesce(jsonb_agg(warmth_air_private.festival_frame(f,p.script) order by f.pos),'[]') into frames
    from warmth_air_private.frames f where f.premiere=p_show and f.pos>p_after;
  if phase='live' then
    select jsonb_build_object('mark',r.mark,'vote',r.vote) into reaction from warmth_air_private.responses r
      where r.premiere=s.id and r.pid=who and r.pos=s.pos;
    totals:=warmth_air_private.festival_counts(s,p.director);
  elsif phase='ended' then
    -- Keep anonymous counts, retire per-seat input on the first return after
    -- a timed end. Never keep an expired ballot active on the next show.
    delete from warmth_air_private.responses where premiere=s.id;
    delete from warmth_air_private.watch where premiere=s.id;
  end if;
  result:=warmth_air_private.festival_show(s)||jsonb_build_object(
    'work',warmth_air_private.festival_card(i,p,who),'now',clock_timestamp(),'after',p_after,'frames',frames,
    'enrolled',enrolled,'audience',coalesce(seats,0),'totals',totals,'mine',reaction,
    'track',case when phase='live' then s.track else '' end,'musicAt',s.music_at);
  return result;
end $$;


-- All control and audience actions are scoped to a concrete performance,
-- server cue version and per-tab presence. A lost HTTP response can be
-- retried exactly once without advancing twice or attributing a second vote.
create or replace function public.warmth_link_festival_act(
  p_show uuid,p_tab uuid,p_rev bigint,p_nonce uuid,p_op text,
  p_pick int default null,p_value text default '',p_confirm boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=public.warmth_link__me(); i public.warmth_market_items; p warmth_air_private.productions;
  s warmth_air_private.premieres; sig bytea; prev jsonb; phase text; scene jsonb; votes jsonb;
  fork boolean; options int; highest int; at_time timestamptz; branch int; cut boolean:=false; is_viewer boolean;
begin
  if p_show is null or p_tab is null or p_rev is null or p_op is null or p_value is null or p_confirm is null or
    p_op not in ('start','next','music','end','cancel','vote','mark') or
    (p_pick is not null and p_op not in ('next','vote')) or
    (case when p_op='mark' then p_value not in ('','clap','star','light','flower')
      when p_op='music' then p_value not in ('','orbit','paper','signal') else p_value<>'' end)
    or (p_op in ('start','end','cancel') and not p_confirm) then
    raise exception 'LINK_FESTIVAL_INPUT: 請確認操作';
  end if;
  sig:=sha256(convert_to(jsonb_build_array('act',p_show,p_tab,p_rev,p_op,p_pick,p_value,p_confirm)::text,'UTF8'));
  prev:=warmth_air_private.festival_receipt(who,p_nonce,sig);
  select m.* into i from public.warmth_market_items m join warmth_air_private.premieres a on a.item_id=m.id
    where a.id=p_show for share of m;
  select * into p from warmth_air_private.productions where item_id=i.id;
  is_viewer:=p_op in ('mark','vote');
  if not found or warmth_air_private.festival_ok(i,p,who) is not true or is_viewer<>(p.director<>who) then
    raise exception 'LINK_FESTIVAL_ACCESS: 沒有操作權限';
  end if;
  if prev is not null then return prev;end if;
  select * into s from warmth_air_private.premieres where id=p_show for update;
  if not found or s.rev<>p_rev then raise exception 'LINK_FESTIVAL_CHANGED: 請核對目前進度';end if;
  phase:=warmth_air_private.festival_phase(s);
  at_time:=clock_timestamp();
  if phase<>(case when p_op in ('start','cancel') then 'planned' else 'live' end) then
    raise exception 'LINK_FESTIVAL_PHASE: 請更新場次狀態';
  end if;
  if not exists(select from warmth_air_private.watch w where w.premiere=s.id and w.pid=who and w.tab=p_tab and w.until_at>at_time) then
    raise exception 'LINK_FESTIVAL_SEAT: 請重新入場';
  end if;
  scene:=p.script->'scenes'->s.scene;
  fork:=s.cue+1=jsonb_array_length(scene->'lines') and scene->>'exit'='choose';
  options:=jsonb_array_length(scene->'choices');
  if is_viewer then
    perform public.warmth_link__hit(who,'festival_guest',30,'1 minute','請稍後再回應');
    if p_op='vote' then
      if not fork or p_pick is null or p_pick not between -1 and options-1 then
        raise exception 'LINK_FESTIVAL_VOTE: 請核對投票選項';
      end if;
      insert into warmth_air_private.responses(premiere,pid,pos,vote) values(s.id,who,s.pos,nullif(p_pick,-1))
        on conflict(premiere,pid) do update set pos=excluded.pos,vote=excluded.vote;
    else
      insert into warmth_air_private.responses(premiere,pid,pos,mark) values(s.id,who,s.pos,nullif(p_value,''))
        on conflict(premiere,pid) do update set pos=excluded.pos,mark=excluded.mark;
    end if;
    perform warmth_air_private.festival_wake(s.id,p.director,true);
    return warmth_air_private.festival_write(who,p_nonce,s,sig,p_op);
  end if;
  if p_op not in ('end','cancel') then
    perform public.warmth_link__hit(who,'festival_cue',75,'1 minute','請稍後再操作舞台');
  end if;
  if p_op='start' then
    if exists(select from warmth_air_private.premieres x join warmth_air_private.productions d on d.item_id=x.item_id
      where d.director=who and warmth_air_private.festival_phase(x)='live') then
      raise exception 'LINK_FESTIVAL_EXISTS: 請先結束目前的公開演出';
    end if;
    s.started:=at_time; cut:=true;
  elsif p_op='music' then
    s.track:=p_value;
    s.music_at:=case when p_value<>'' then at_time end;
    update warmth_air_private.frames set track=s.track where premiere=s.id and pos=s.pos;
  else
    if p_op='next' then
      if fork then
        if p_pick is null or p_pick not between 0 and options-1 then
          raise exception 'LINK_FESTIVAL_VOTE: 請選擇票數最高的分支';
        end if;
        votes:=warmth_air_private.festival_counts(s,p.director);
        select max(value::int) into highest from jsonb_array_elements_text(votes->'votes');
        if (votes->'votes'->>p_pick)::int<highest then
          raise exception 'LINK_FESTIVAL_VOTE: 票數已變動，請選最高票的分支';
        end if;
        branch:=p_pick;
        s.scene:=substring(scene->'choices'->p_pick->>'to',2)::int-1;s.cue:=0;
      elsif p_pick is not null then raise exception 'LINK_FESTIVAL_INPUT: 目前沒有分支';
      elsif s.cue+1<jsonb_array_length(scene->'lines') then s.cue:=s.cue+1;
      elsif scene->>'exit'='next' and s.scene+1<jsonb_array_length(p.script->'scenes') then s.scene:=s.scene+1;s.cue:=0;
      else raise exception 'LINK_FESTIVAL_END: 已到結局，請結束演出';end if;
      cut:=true;
    else
      s.ended:=at_time; s.track:='';s.music_at:=null;
    end if;
    if s.pos>0 then
      votes:=coalesce(votes,warmth_air_private.festival_counts(s,p.director));
      update warmth_air_private.frames set chosen=branch,counts=votes where premiere=s.id and pos=s.pos;
      delete from warmth_air_private.responses where premiere=s.id;
    end if;
  end if;
  if cut then
    s.pos:=s.pos+1;
    insert into warmth_air_private.frames(premiere,pos,scene,cue,at,track)
      values(s.id,s.pos,s.scene,s.cue,at_time,
        case when s.music_at+interval '48 seconds'>at_time then s.track else '' end);
  end if;
  update warmth_air_private.premieres set rev=s.rev+1,started=s.started,ended=s.ended,
    scene=s.scene,cue=s.cue,pos=s.pos,track=s.track,music_at=s.music_at
    where id=s.id returning * into s;
  perform warmth_air_private.festival_wake(s.id,p.director);
  if s.ended is not null then
    delete from warmth_air_private.watch where premiere=s.id;
  end if;
  return warmth_air_private.festival_write(who,p_nonce,s,sig,p_op);
end $$;

-- Privileged helpers stay private. Restore the explicit function ACLs when
-- upgrading older installations as well as on a clean database.
revoke all on function public.warmth_market_items__guard(),
  public.warmth_market_list(uuid,text,text,text,boolean,integer,integer),
  public.warmth_market_get(uuid,bigint),public.warmth_admin_market_get(bigint)
  from public,anon,authenticated;
grant execute on function public.warmth_market_list(uuid,text,text,text,boolean,integer,integer),
  public.warmth_market_get(uuid,bigint),public.warmth_admin_market_get(bigint) to service_role;
revoke all on function
  warmth_air_private.stage_text(jsonb,int,boolean),warmth_air_private.validate_script(jsonb),
  warmth_air_private.festival_ok(public.warmth_market_items,warmth_air_private.productions,uuid),
  warmth_air_private.festival_card(public.warmth_market_items,warmth_air_private.productions,uuid),
  warmth_air_private.festival_phase(warmth_air_private.premieres),
  warmth_air_private.festival_show(warmth_air_private.premieres),
  warmth_air_private.festival_wake(uuid,uuid,boolean),
  warmth_air_private.festival_write(uuid,uuid,warmth_air_private.premieres,bytea,text),
  warmth_air_private.festival_receipt(uuid,uuid,bytea),
  warmth_air_private.festival_counts(warmth_air_private.premieres,uuid),
  warmth_air_private.festival_frame(warmth_air_private.frames,jsonb),
  warmth_air_private.festival_takedown()
  from public,anon,authenticated;
revoke all on function public.warmth_link_festival_publish(uuid,text,text,text,jsonb,text,boolean),
  public.warmth_link_festival_catalog(boolean,bigint,text),
  public.warmth_link_festival_program(text,bigint,bigint),
  public.warmth_link_festival_schedule(bigint,text,timestamptz,uuid,boolean),
  public.warmth_link_festival_review(bigint,text,text,boolean,text,text),
  public.warmth_link_festival_state(uuid,uuid,integer,boolean),
  public.warmth_link_festival_act(uuid,uuid,bigint,uuid,text,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.warmth_link_festival_publish(uuid,text,text,text,jsonb,text,boolean),
  public.warmth_link_festival_catalog(boolean,bigint,text),
  public.warmth_link_festival_program(text,bigint,bigint),
  public.warmth_link_festival_schedule(bigint,text,timestamptz,uuid,boolean),
  public.warmth_link_festival_review(bigint,text,text,boolean,text,text),
  public.warmth_link_festival_state(uuid,uuid,integer,boolean),
  public.warmth_link_festival_act(uuid,uuid,bigint,uuid,text,integer,text,boolean) to authenticated;
notify pgrst,'reload schema';

commit;
