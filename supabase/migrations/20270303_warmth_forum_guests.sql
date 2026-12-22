-- 訪客只用論壇專屬的隨機憑證，不建立 auth 帳號。原有的審核、檢舉、限速觸發器照常執行。
-- author_id 仍用於判斷本人，會員刪帳時透過 account_id 一併刪文。
do $$
declare t text;
begin
  foreach t in array array['warmth_forum_posts','warmth_forum_comments'] loop
    execute format('alter table public.%I add column if not exists is_guest boolean not null default false', t);
    execute format('alter table public.%I add column if not exists account_id uuid generated always as
      (case when not is_guest then author_id end) stored references auth.users(id) on delete cascade', t);
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_author_id_fkey');
  end loop;
end $$;

-- 不把網路識別存進貼文。分時段統計，避免重設瀏覽器資料就能無限洗版。
create table if not exists public.warmth_forum_guest_hits (
  mark text not null,
  bucket timestamptz not null,
  hits integer not null,
  primary key (bucket, mark)
);
alter table public.warmth_forum_guest_hits enable row level security;
revoke all on public.warmth_forum_guest_hits from public, anon, authenticated;

create or replace function public.warmth_forum_guest_write(p_guest uuid, p_network text, p_post bigint,
  p_anon boolean, p_kind text, p_char_name text, p_board text, p_title text, p_body text, p_image text, p_thumb text)
returns json language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  n int;
  name text := case when p_anon then '' else '訪客' end;
  r public.warmth_forum_posts;
  c public.warmth_forum_comments;
begin
  if p_guest is null or exists (select 1 from auth.users where id = p_guest) then
    raise exception 'FORUM_AUTH: 訪客身分無效';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('forum:' || p_guest, 0));
  if nullif(p_network, '') is not null then
    delete from public.warmth_forum_guest_hits where bucket < now() - interval '2 hours';
    insert into public.warmth_forum_guest_hits as h(mark, bucket, hits)
      values (case when p_post is null then 'post:' else 'comment:' end || p_network, date_trunc('hour', now()), 1)
      on conflict (bucket,mark) do update set hits = h.hits + 1 returning hits into n;
    if n > (case when p_post is null then 30 else 240 end) then
      raise exception 'FORUM_RATE: 這個網路的訪客發言太頻繁，請稍後再試或登入';
    end if;
  end if;
  if p_post is null then
    insert into public.warmth_forum_posts(is_guest,author_id,author_name,anon,kind,char_name,board,title,body,image,thumb)
      values(true,p_guest,name,p_anon,p_kind,p_char_name,p_board,p_title,p_body,p_image,p_thumb) returning * into r;
    return json_build_object('id',r.id,'status',r.status,'hide_reason',r.hide_reason,'author_tag',r.author_tag);
  end if;
  insert into public.warmth_forum_comments(is_guest,post_id,author_id,author_name,anon,kind,char_name,body)
    values(true,p_post,p_guest,name,p_anon,p_kind,p_char_name,p_body) returning * into c;
  return json_build_object('id',c.id,'author_tag',c.author_tag,'created_at',c.created_at,
    'comments',(select comments from public.warmth_forum_posts where id = p_post));
end $$;
revoke all on function public.warmth_forum_guest_write(uuid,text,bigint,boolean,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.warmth_forum_guest_write(uuid,text,bigint,boolean,text,text,text,text,text,text,text) to service_role;
