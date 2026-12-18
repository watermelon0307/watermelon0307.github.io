-- WARMTH TABLE · free, moderated, all-ages editions.
-- Public market content is a manifest, never the adventure itself. Reuse the
-- existing submission receipt, approval, moderation, rate and report machinery.
-- No changes to membership, the ledger or the balance of any account.
begin;
set local lock_timeout = '6s';

create table if not exists warmth_table_private.editions (
  item_id bigint primary key references public.warmth_market_items(id) on delete cascade,
  series uuid not null,
  revision integer not null check (revision between 1 and 999999),
  story jsonb not null check (jsonb_typeof(story)='object' and octet_length(story::text)<=196608),
  checksum text not null check (checksum ~ '^[0-9a-f]{64}$'),
  work_hash bytea not null,
  request_hash bytea not null,
  withdrawn_at timestamptz,
  unique (series,revision)
);
create index if not exists table_editions_work on warmth_table_private.editions(work_hash);
alter table warmth_table_private.editions enable row level security;
revoke all on table warmth_table_private.editions from public, anon, authenticated;

-- Migration can be replayed on populated databases. The old constraint is
-- only replaced once, inside the same transaction as the validation changes.
do $$
begin
  if not exists(select from pg_constraint where conrelid='public.warmth_market_items'::regclass and conname='warmth_market_items_kind_v2_ck') then
    alter table public.warmth_market_items add constraint warmth_market_items_kind_v2_ck
      check (kind in ('app','theme','statusbar','wallpaper','icons','bubble','table')) not valid;
    alter table public.warmth_market_items validate constraint warmth_market_items_kind_v2_ck;
  end if;
  alter table public.warmth_market_items drop constraint if exists warmth_market_items_kind_ck;
end $$;

-- Only explicitly typed fields are accepted. Unknown extension fields and
-- hidden action/config objects cannot ride along with the text of a scene.
create or replace function warmth_table_private.edition_keys(o jsonb, texts jsonb, extras text[] default '{}')
returns void language plpgsql immutable set search_path = '' as $$
declare k text;
begin
  if jsonb_typeof(o) is distinct from 'object' then raise exception 'LINK_TABLE_STORY: 模組必須是資料物件'; end if;
  for k in select jsonb_object_keys(o) loop
    if texts ? k then
      if jsonb_typeof(o->k) <> 'string' then raise exception 'LINK_TABLE_STORY: 文字欄位格式不符'; end if;
      if (o->>k) ~ U&'[\0001-\0008\000B\000C\000E-\001F\007F-\009F]' then
        raise exception 'LINK_SAFETY: 請移除不可見控制字元';
      end if;
      perform warmth_table_private.txt(o->k,(texts->>k)::int);
    elsif not (k = any(extras)) then
      raise exception 'LINK_TABLE_STORY: 請移除未支援的欄位';
    end if;
  end loop;
end $$;

create or replace function warmth_table_private.validate_edition(m jsonb)
returns void language plpgsql immutable set search_path = '' as $$
declare v jsonb; s jsonb; p jsonb; z jsonb; a jsonb; k text; f text; low integer; high integer;
  scene_ids text[]; forwards text[]; backwards text[];
begin
  perform warmth_table_private.validate_story(m);
  if not m ?& '{id,title,en,system,author,translator,license,players,minutes,genre,tone,rating,warn,theme,cover,blurb,hook,pcHint,truth,npcs,clues,scenes,endings}'::text[]
    or (m->>'id') in ('w-bell','w-tea','w-train') or m->>'id' like 'edition-%' then
    raise exception 'LINK_TABLE_STORY: 請提供以模組工坊儲存的獨立原稿';
  end if;
  perform warmth_table_private.edition_keys(m,
    '{"id":40,"title":60,"en":60,"system":20,"author":60,"translator":60,"license":200,"tone":60,"rating":20,"theme":20,"blurb":600,"hook":1500,"pcHint":300,"truth":3000,"mapKind":20}',
    '{players,minutes,genre,warn,cover,npcs,clues,scenes,endings,map}');
  perform warmth_table_private.ident(m),warmth_table_private.txt(m->'author',60,true),
    warmth_table_private.txt(m->'license',200,true);
  if coalesce(m->>'system','') not in ('warmth','generic') or m->>'rating' is null then
    raise exception 'LINK_TABLE_STORY: 請標明規則與全年齡分級';
  end if;
  f:=public.warmth_market__flag(m::text);
  if f is not null then raise exception 'LINK_SAFETY: 模組需符合全年齡分享規範'; end if;
  if m::text ~* '(https?://|www\.|javascript:|data:[a-z]+/|<\s*/?\s*[a-z!]|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}|[[:cntrl:]])'
    or m::text ~ U&'[\202A-\202E\2066-\2069]' then
    raise exception 'LINK_SAFETY: 請移除外部連結、標記、控制字元和聯絡資料';
  end if;
  foreach k in array array['players','minutes'] loop
    a:=warmth_table_private.list(m,k,2,2);
    low:=case k when 'players' then 1 else 10 end;
    high:=case k when 'players' then 8 else 600 end;
    low:=warmth_table_private.num(jsonb_build_object('v',a->0),'v',low,high);
    perform warmth_table_private.num(jsonb_build_object('v',a->1),'v',low,high);
  end loop;
  for v in select value from jsonb_array_elements(warmth_table_private.list(m,'genre',6)) loop perform warmth_table_private.txt(v,12,true); end loop;
  for v in select value from jsonb_array_elements(warmth_table_private.list(m,'warn',8)) loop perform warmth_table_private.txt(v,24,true); end loop;
  if m ? 'cover' then
    perform warmth_table_private.edition_keys(m->'cover','{"motif":20,"mood":24,"art":20}','{hue}');
    perform warmth_table_private.num(m->'cover','hue',0,359);
  end if;
  for v in select value from jsonb_array_elements(m->'npcs') loop
    perform warmth_table_private.edition_keys(v,'{"id":30,"name":30,"role":60,"look":300,"voice":120,"secret":500}','{hue}');
    if v ? 'hue' then perform warmth_table_private.num(v,'hue',0,359); end if;
  end loop;
  for v in select value from jsonb_array_elements(m->'clues') loop
    perform warmth_table_private.edition_keys(v,'{"id":30,"name":30,"text":500}');
  end loop;
  for v in select value from jsonb_array_elements(m->'endings') loop
    perform warmth_table_private.edition_keys(v,'{"id":30,"name":30,"text":1500,"kind":12}');
    if coalesce(v->>'kind','') not in ('best','normal','bad') then raise exception 'LINK_TABLE_STORY: 結局類型有誤'; end if;
  end loop;
  scene_ids:=warmth_table_private.ids(warmth_table_private.list(m,'scenes',20,1));
  perform warmth_table_private.refs(m,'map',12,scene_ids);
  for s in select value from jsonb_array_elements(m->'scenes') loop
    if not s ?& '{id,name,art,motif,read,gm,npcs,spots,exits,end}'::text[] then
      raise exception 'LINK_TABLE_STORY: 場景資料缺漏';
    end if;
    perform warmth_table_private.edition_keys(s,'{"id":30,"name":40,"art":20,"motif":20,"read":1500,"gm":1500,"mood":24,"tag":6,"sign":24,"signSub":30,"time":5}',
      '{npcs,spots,exits,finale,end,figure,focus,ero,lose}');
    foreach k in array array['end','figure','focus'] loop
      if s ? k and jsonb_typeof(s->k)<>'boolean' then raise exception 'LINK_TABLE_STORY: 場景開關有誤'; end if;
    end loop;
    if s ? 'ero' then perform warmth_table_private.num(s,'ero',0,100); end if;
    for k in select value from jsonb_array_elements_text(warmth_table_private.list(s,'lose',8)) loop
      if k in (scene_ids[1],s->>'id') or exists(select from jsonb_array_elements(m->'scenes') x where x->>'id'=k and jsonb_array_length(x->'finale')>0) then
        raise exception 'LINK_TABLE_STORY: 無法關閉起點、目前場景或結局';
      end if;
    end loop;
    for p in select value from jsonb_array_elements(warmth_table_private.list(s,'spots',8)) loop
      perform warmth_table_private.edition_keys(p,'{"id":30,"label":40,"text":800,"clue":30}','{at,check}');
      if p ? 'check' then
        z:=p->'check';
        perform warmth_table_private.edition_keys(z,'{"attr":10,"why":120}','{full,cost,miss}');
        foreach k in array array['full','cost','miss'] loop
          perform warmth_table_private.edition_keys(z->k,'{"text":800,"clue":30}','{hp,mind}');
        end loop;
      end if;
    end loop;
    perform warmth_table_private.list(s,'npcs',8);
    if coalesce((s->>'end')::boolean,false) is distinct from (jsonb_array_length(coalesce(s->'finale','[]'))>0) then
      raise exception 'LINK_TABLE_STORY: 場景和結局標記不一致';
    end if;
    for v in select value from jsonb_array_elements(warmth_table_private.list(s,'exits',6)) loop
      perform warmth_table_private.edition_keys(v,'{"label":60,"to":30}','{need}');
      perform warmth_table_private.list(v,'need',6);
    end loop;
    for v in select value from jsonb_array_elements(warmth_table_private.list(s,'finale',6)) loop
      perform warmth_table_private.edition_keys(v,'{"label":80,"ending":30,"hint":120}','{need}');
      perform warmth_table_private.list(v,'need',6);
    end loop;
  end loop;
  -- Reject unreachable branches and dead ends even if a separate route wins.
  with recursive edges as (
    select x->>'id' src,y->>'to' dest from jsonb_array_elements(m->'scenes') x cross join lateral jsonb_array_elements(x->'exits') y
  ), fwd(id) as (
    select scene_ids[1] union select e.dest from edges e join fwd f1 on e.src=f1.id
  ), rev(id) as (
    select x->>'id' from jsonb_array_elements(m->'scenes') x where jsonb_array_length(x->'finale')>0
    union select e.src from edges e join rev r on e.dest=r.id
  ) select array(select id from fwd),array(select id from rev) into forwards,backwards;
  if not (scene_ids <@ forwards and scene_ids <@ backwards) then raise exception 'LINK_TABLE_STORY: 每一幕都要能抵達並通往結局'; end if;
end $$;

-- Preserve the six existing upload formats and their guards. All TABLE editions
-- require manual review even where text-only decorative items auto-approve.
create or replace function public.warmth_market_items__guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f text; e text; n1 integer; n2 integer; tg text[];
begin
  if tg_op = 'UPDATE' then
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
  if new.kind not in ('app', 'theme', 'statusbar', 'wallpaper', 'icons', 'bubble', 'table') then raise exception 'MARKET_KIND: 沒有這個種類'; end if;

  if new.kind = 'table' then
    if jsonb_typeof(new.content) is distinct from 'object'
      or new.content - array['format','sha','bytes'] <> '{}'::jsonb
      or new.content->>'format' is distinct from 'warmth.table.edition/1'
      or coalesce(new.content->>'sha','') !~ '^[0-9a-f]{64}$'
      or coalesce(new.content->>'bytes','') !~ '^[0-9]{1,6}$'
      or new.preview is not null then raise exception 'MARKET_SHAPE: 模組索引格式不符'; end if;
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
  if new.kind not in ('app','table') and new.preview is null and coalesce(new.content->>'image', '') = '' and coalesce(new.content->'wallpaper'->>'image', '') = ''
     and not public.warmth_market__cfg('market_review', true) then
    new.status := 'approved';
  end if;
  return new;
end $$;

-- Keep the generic asset installer and anonymous item endpoints unaware of
-- protected editions. Only the dedicated TABLE RPC returns their manifests.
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
       and i.kind <> 'table'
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
  left join public.warmth_market_items i on i.id = p_id and i.kind <> 'table' and (i.status = 'approved' or (p_user is not null and i.author_id = p_user))
  left join public.warmth_market_submissions s on s.item_id=i.id and s.author_id=i.author_id
  left join public.warmth_market_items prior on prior.id=s.previous_id and prior.author_id=i.author_id
$$;

-- The existing service-only moderation endpoint reads the full manuscript.
create or replace function public.warmth_admin_market_get(p_id bigint) returns json
language sql stable security definer set search_path=pg_catalog,public as $$
  select json_build_object('id',i.id,'kind',i.kind,'title',i.title,'status',i.status,
    'content',case when i.kind='table' then jsonb_build_object(
      'manifest',i.content,'module',e.story,'withdrawn',e.withdrawn_at is not null) else i.content end,'preview',i.preview,'version',i.version,'rights',s.rights,
    'previous_id',s.previous_id,'previous_version',prev.version)
    from public.warmth_market_items i
    left join public.warmth_market_submissions s on s.item_id=i.id and s.author_id=i.author_id
    left join public.warmth_market_items prev on prev.id=s.previous_id and prev.author_id=i.author_id
    left join warmth_table_private.editions e on e.item_id=i.id
    where i.id=p_id
$$;

-- A nonce is scoped to the authenticated market author. The receipt cannot
-- be reused for a modified draft, different attribution or a different parent.
create or replace function public.warmth_link_table_publish(
  p_nonce uuid, p_story jsonb, p_summary text, p_rights text, p_previous bigint, p_agree boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid:=public.warmth_link__me(); author uuid:=public.warmth_link__uid();
  prior warmth_table_private.editions; parent warmth_table_private.editions;
  op text:=replace(p_nonce::text,'-',''); published bigint; state text;
  stamp bytea; work bytea; seal text; doc jsonb; reply jsonb;
  series_id uuid; seq integer; description text:=btrim(p_summary);
begin
  if p_nonce is null or p_agree is not true or p_rights is null or p_rights not in ('original','licensed')
    or char_length(coalesce(description,'')) not between 1 and 300
    or octet_length(p_story::text)>196608 or p_story is null then
    raise exception 'LINK_TABLE_INPUT: 請確認原稿、授權聲明與無劇透簡介';
  end if;
  stamp:=sha256(convert_to(jsonb_build_array(p_previous,p_rights,description,p_story)::text,'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended('warmth-market:'||author::text,0));
  select s.item_id into published from public.warmth_market_submissions s
    where s.author_id=author and s.operation_id=op;
  if found then
    select e.* into prior from warmth_table_private.editions e where e.item_id=published;
    if not found or prior.request_hash<>stamp then raise exception 'LINK_EDITION_STALE: 這筆投稿已變更或撤除，請先查看我的投稿'; end if;
    select i.status into state from public.warmth_market_items i where i.id=published and i.author_id=author;
    if state is null then raise exception 'LINK_EDITION_STALE: 作品已移除'; end if;
    return jsonb_build_object('id',published::text,'status',state,'revision',prior.revision,'duplicate',true)
      || case when prior.withdrawn_at is not null then '{"withdrawn":true}'::jsonb else '{}'::jsonb end;
  end if;
  if p_previous is null then
    series_id:=gen_random_uuid(); seq:=1;
  else
    select e.* into parent from warmth_table_private.editions e join public.warmth_market_items i on i.id=e.item_id
      where e.item_id=p_previous and i.author_id=author and i.kind='table'
        and (i.status in ('approved','rejected') or e.withdrawn_at is not null) for update of i;
    if not found or exists(select from warmth_table_private.editions e where e.series=parent.series and e.revision>parent.revision) then
      raise exception 'LINK_EDITION_STALE: 請從自己的最後一版投稿，等待審核結束';
    end if;
    series_id:=parent.series; seq:=parent.revision+1;
  end if;
  perform warmth_table_private.validate_edition(p_story);
  perform public.warmth_link__safe(description);
  if description ~* '(https?://|www\.|<\s*/?\s*[a-z!]|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,})'
      or description ~ U&'[\0001-\0008\000B\000C\000E-\001F\007F-\009F\202A-\202E\2066-\2069]' then
    raise exception 'LINK_SAFETY: 請移除外部連結、標記和聯絡資料';
  end if;
  work:=sha256(convert_to((p_story-'id')::text,'UTF8'));
  if exists (select from warmth_table_private.editions e join public.warmth_market_items i on e.item_id=i.id
    where e.work_hash=work and i.author_id=author and e.withdrawn_at is null and i.status in ('pending','approved')
      and (e.series<>series_id or (i.descr=description and e.item_id=p_previous))) then
    raise exception 'LINK_EDITION_DUP: 已有相同的模組，請查看我的投稿';
  end if;
  seal:=encode(sha256(convert_to(p_story::text,'UTF8')),'hex');
  doc:=jsonb_build_object('format','warmth.table.edition/1','sha',seal,'bytes',octet_length(p_story::text));
  reply:=public.warmth_market_submit(author,op,p_rights,p_previous,
    left(p_story->>'author',24),'table',left(p_story->>'title',30),description,
    array(select jsonb_array_elements_text(p_story->'genre')),'v'||seq::text,doc,null)::jsonb;
  published:=(reply->>'id')::bigint;
  insert into warmth_table_private.editions(item_id,series,revision,story,checksum,work_hash,request_hash)
    values (published,series_id,seq,p_story,seal,work,stamp);
  return jsonb_build_object('id',published::text,'status',reply->>'status','revision',seq,'duplicate',false);
exception when raise_exception then
  if sqlerrm like 'MARKET_RATE:%' then raise exception 'LINK_EDITION_RATE: 投稿每分鐘一件，每日最多五件';
  elsif sqlerrm like 'MARKET_TEXT:%' then raise exception 'LINK_SAFETY: 簡介或署名不符合全年齡規範';
  elsif sqlerrm like 'MARKET_%' then raise exception 'LINK_EDITION_STALE: 目前不能投稿，請先核對市場狀態';
  else raise; end if;
end $$;

-- Cursor order is by immutable item id. A pending or rejected revision never
-- replaces the most recent approved one. Nothing in the public projection is
-- derived from scene descriptions, hints, GM notes, party members or outcomes.
create or replace function public.warmth_link_table_editions(
  p_query text default '', p_before bigint default null, p_mine boolean default false, p_series uuid default null
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); viewer uuid:=public.warmth_link__uid(); wanted text:=lower(btrim(coalesce(p_query,''))); rows jsonb;
begin
  if char_length(wanted)>80 or p_mine is null then raise exception 'LINK_TABLE_INPUT: 搜尋條件有誤'; end if;
  select coalesce(jsonb_agg(entry order by item_id desc),'[]') into rows from (
    select i.id item_id,jsonb_build_object(
      'id',i.id::text,'series',e.series,'revision',e.revision,'status',i.status,
      'title',i.title,'summary',i.descr,'tags',i.tags,'credit',e.story->>'author','rights',s.rights,
      'license',e.story->>'license','translator',e.story->>'translator','warnings',e.story->'warn',
      'system',e.story->>'system','players',e.story->'players','minutes',e.story->'minutes',
      'sha',e.checksum,'bytes',i.content->'bytes','likes',i.likes,'downloads',i.downloads,
      'created',i.created_at,'author',i.author_tag,'mine',i.author_id=viewer,
      'liked',exists(select from public.warmth_market_likes l where l.item_id=i.id and l.user_id=viewer),
      'withdrawn',e.withdrawn_at is not null,
      'available',active.offered,
      'review',case when i.author_id=viewer then i.review_note end,
      'latest',case when i.author_id=viewer then not exists(select from warmth_table_private.editions n
           where n.series=e.series and n.revision>e.revision) end
    ) entry from public.warmth_market_items i join warmth_table_private.editions e on e.item_id=i.id
    join public.warmth_market_submissions s on s.item_id=i.id and s.author_id=i.author_id
    join public.warmth_link_profiles a on a.user_id=i.author_id
    cross join lateral (
      select i.status='approved' and e.withdrawn_at is null and not exists (
        select from warmth_table_private.editions n join public.warmth_market_items b on b.id=n.item_id
          where n.series=e.series and n.revision>e.revision and n.withdrawn_at is null and b.status='approved'
      ) offered
    ) active
    where i.kind='table' and (p_before is null or i.id<p_before)
      and (p_series is null or e.series=p_series)
      and not public.warmth_link__is_blocked(who,a.id)
      and (case when p_mine then i.author_id=viewer else active.offered end)
      and (wanted='' or position(wanted in lower(concat_ws(' ',i.title,i.descr,e.story->>'author',i.author_tag,array_to_string(i.tags,' '))))>0)
    order by i.id desc limit 21
  ) page;
  return jsonb_build_object('items',rows-20,'next',case when jsonb_array_length(rows)>20 then rows#>>'{19,id}' end);
end $$;

-- Check status, blocks and the exact reviewed content again at download time.
-- A game/seat or AI context is never an authority to read an edition.
create or replace function public.warmth_link_table_install(p_id bigint,p_sha text,p_spoilers boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); viewer uuid:=public.warmth_link__uid();
  entry warmth_table_private.editions; stamp jsonb; n json;
begin
  if p_spoilers is not true then raise exception 'LINK_EDITION_CONSENT: 需確認取得含主持人解答的版本'; end if;
  perform public.warmth_link__hit(who,'table_install',40,'1 minute','下載過於頻繁，請稍後再試');
  select e.* into entry from public.warmth_market_items i join warmth_table_private.editions e on e.item_id=i.id
    join public.warmth_link_profiles a on a.user_id=i.author_id
    where i.id=p_id and i.kind='table' and i.status='approved' and e.withdrawn_at is null and e.checksum=p_sha
      and not public.warmth_link__is_blocked(who,a.id)
    for update of i;
  if not found or exists(select from warmth_table_private.editions n2 join public.warmth_market_items i on i.id=n2.item_id
    where n2.series=entry.series and n2.revision>entry.revision and n2.withdrawn_at is null and i.status='approved') then
    raise exception 'LINK_EDITION_STALE: 這個版本不再提供，請重新整理';
  end if;
  if entry.checksum<>encode(sha256(convert_to(entry.story::text,'UTF8')),'hex') then
    raise exception 'LINK_EDITION_STALE: 原稿與版本標記不相符';
  end if;
  select jsonb_build_object('author',i.author_tag,'rights',s.rights,'sha',entry.checksum,
          'series',entry.series,'id',i.id::text,'revision',entry.revision)
    into strict stamp from public.warmth_market_items i join public.warmth_market_submissions s on i.id=s.item_id
    where i.id=p_id;
  n:=public.warmth_market_download(p_id,md5('table-install:'||viewer::text));
  return jsonb_build_object('source',stamp,'raw',entry.story::text,'downloads',n->'downloads');
end $$;

create or replace function public.warmth_link_table_edition_action(
  p_id bigint,p_sha text,p_action text,p_kind text default '',p_detail text default ''
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid:=public.warmth_link__me(); viewer uuid:=public.warmth_link__uid();
  item public.warmth_market_items; removed timestamptz;
begin
  if p_action is null or p_action not in ('like','unlike','report','withdraw')
    or char_length(coalesce(p_detail,''))>300 then raise exception 'LINK_TABLE_INPUT: 請檢查操作'; end if;
  perform public.warmth_link__hit(who,'table_shelf',60,'1 minute','操作過於頻繁，請稍後再試');
  select i.* into item from public.warmth_market_items i join warmth_table_private.editions e on e.item_id=i.id
    join public.warmth_link_profiles a on a.user_id=i.author_id
    where i.id=p_id and i.kind='table' and e.checksum=p_sha and not public.warmth_link__is_blocked(who,a.id)
      and case when p_action='withdraw' then i.author_id=viewer and (i.status in ('pending','approved') or e.withdrawn_at is not null)
        else i.status='approved' and e.withdrawn_at is null end
    for update of i;
  if not found then raise exception 'LINK_EDITION_STALE: 這個版本不再提供，請重新整理'; end if;
  if p_action='withdraw' then
    update warmth_table_private.editions set withdrawn_at=now()
      where item_id=p_id and withdrawn_at is null returning withdrawn_at into removed;
    if removed is not null then
      update public.warmth_market_items set status='hidden',hidden_by='',review_note='作者已撤回'
        where id=p_id;
    end if;
    return jsonb_build_object('withdrawn',true);
  end if;
  if p_action='report' then
    if item.author_id=viewer then raise exception 'LINK_EDITION_SELF: 只能檢舉其他作者的作品'; end if;
    perform public.warmth_link__safe(p_detail);
    return public.warmth_market_report(viewer,p_id,p_kind,p_detail)::jsonb;
  end if;
  return public.warmth_market_like(viewer,p_id,p_action='like')::jsonb;
exception when raise_exception then
  if sqlerrm like 'MARKET_DUP:%' then raise exception 'LINK_EDITION_REPORTED: 已送出這個版本的檢舉';
  elsif sqlerrm like 'MARKET_%' then raise exception 'LINK_EDITION_STALE: 操作未完成，請核對作品與檢舉類別';
  else raise; end if;
end $$;

revoke all on function warmth_table_private.edition_keys(jsonb,jsonb,text[]),
  warmth_table_private.validate_edition(jsonb) from public, anon, authenticated;
revoke all on function public.warmth_market_items__guard(),
  public.warmth_market_list(uuid,text,text,text,boolean,integer,integer),
  public.warmth_market_get(uuid,bigint),
  public.warmth_admin_market_get(bigint) from public, anon, authenticated;
grant execute on function public.warmth_market_list(uuid,text,text,text,boolean,integer,integer),
  public.warmth_market_get(uuid,bigint),
  public.warmth_admin_market_get(bigint) to service_role;

revoke all on function public.warmth_link_table_publish(uuid,jsonb,text,text,bigint,boolean),
  public.warmth_link_table_editions(text,bigint,boolean,uuid),
  public.warmth_link_table_install(bigint,text,boolean),
  public.warmth_link_table_edition_action(bigint,text,text,text,text) from public, anon, authenticated;
grant execute on function public.warmth_link_table_publish(uuid,jsonb,text,text,bigint,boolean),
  public.warmth_link_table_editions(text,bigint,boolean,uuid),
  public.warmth_link_table_install(bigint,text,boolean),
  public.warmth_link_table_edition_action(bigint,text,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
