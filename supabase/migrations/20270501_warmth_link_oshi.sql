-- 虛擬收藏（痛包、票根、書櫃、郵票…）存在 kind = 'vault' 的坑單裡。那是自己做的東西，不是作品：
-- 和朋友對照、同好匹配都不算進來，也不讓別人從作品重疊看出誰做了什麼。沒有新的資料表，可以重跑。
begin;
create or replace function public.warmth_link_den_same(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); o jsonb;
begin
  perform public.warmth_link__hit(me, 'den_of', 300, interval '10 minutes', '看得太快了，等一下再試');
  with mine as (select distinct on (split_part(i.key, '@', 1)) split_part(i.key, '@', 1) k, i.v ->> 'state' st, split_part(i.key, '@', 2) cat from public.warmth_link_den_items i join public.warmth_link_den_lists l on l.id = i.list
      where i.owner = me and i.gone is null and l.gone is null and l.kind <> all (array['goods','oshi','cafe','place','event','trpg','cosplay','artist','seiyuu','vtuber','vault']) and i.key <> '' and coalesce(i.v ->> 'state', 'wait') <> 'wait' order by split_part(i.key, '@', 1), i.at desc),
  theirs as (select distinct on (split_part(i.key, '@', 1)) split_part(i.key, '@', 1) k, i.v ->> 'title' title, i.v ->> 'state' st, i.v ->> 'topic' topic, split_part(i.key, '@', 2) cat, l.id list, i.at
      from public.warmth_link_den_lists l, lateral public.warmth_link__den_open_items(l.id) i where l.owner = p_user and l.gone is null and l.kind <> all (array['goods','oshi','cafe','place','event','trpg','cosplay','artist','seiyuu','vtuber','vault']) and i.key <> '' and public.warmth_link__den_see(me, l) is not null order by split_part(i.key, '@', 1), i.at desc),
  j as (select t.*, m.st mine, m.cat my_cat from theirs t left join mine m using (k))
  select jsonb_build_object('user', p_user, 'mine', (select count(*) from mine), 'theirs', (select count(*) from theirs),
    'same', (select coalesce(jsonb_agg(jsonb_build_object('key', k, 'title', title, 'cat', cat, 'state', st, 'mine', mine, 'other', cat <> my_cat, 'list', list) order by at desc), '[]'::jsonb) from (select * from j where mine is not null order by at desc limit 300) a),
    'only', (select coalesce(jsonb_agg(jsonb_build_object('key', k, 'title', title, 'cat', cat, 'state', st, 'topic', topic, 'list', list) order by at desc), '[]'::jsonb) from (select * from j where mine is null and st not in ('drop', 'out') order by at desc limit 300) b)) into o;
  return o;
end $$;

create or replace function public.warmth_link__den_works(p uuid, p_lists uuid[] default null) returns table (key text, title text, cat text, topic text, state text, score integer, kind text, list uuid)
language sql stable security definer set search_path = '' as $$
  select i.key, i.v ->> 'title', i.v ->> 'cat', i.v ->> 'topic', i.v ->> 'state', (i.v ->> 'score')::integer, l.kind, l.id
    from public.warmth_link_den_lists l, lateral public.warmth_link__den_open_items(l.id) i
   where l.owner = p and l.gone is null and not l.hidden and l.kind <> 'vault' and i.key <> '' and (p_lists is null or l.id = any (p_lists))
$$;

/* ---------- 權限 ---------- */
do $$
declare f record;
begin
  -- 只處理這個檔案自己的函式
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link_den_same', 'warmth_link__den_works']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
