-- 玩家論壇：角色被刪掉時，把「這位玩家用這個角色發的」貼文和留言一起刪掉
-- App 刪角色（角色資料 → 刪除）時呼叫 POST /llm/forum/purge-char { char_name }；只動自己帳號、kind = 'character'、名字完全相同的那些。
-- 貼文刪掉時底下的留言、讚、檢舉照外鍵 on delete cascade 一起刪；留言數由 warmth_forum_comments_count 觸發器重算。

create or replace function public.warmth_forum_purge_char(p_user uuid, p_char_name text) returns json
language plpgsql security definer set search_path = public as $$
declare nm text := left(btrim(coalesce(p_char_name, '')), 24); np integer := 0; nc integer := 0;
begin
  if p_user is null then raise exception 'FORUM_AUTH: 請先登入餘溫帳號'; end if;
  if nm = '' then raise exception 'FORUM_CHAR: 缺少角色的名字'; end if;
  delete from public.warmth_forum_comments where author_id = p_user and kind = 'character' and char_name = nm;
  get diagnostics nc = row_count;
  delete from public.warmth_forum_posts where author_id = p_user and kind = 'character' and char_name = nm;
  get diagnostics np = row_count;
  return json_build_object('ok', true, 'posts', np, 'comments', nc);
end $$;

revoke all on function public.warmth_forum_purge_char(uuid, text) from public, anon, authenticated;
grant execute on function public.warmth_forum_purge_char(uuid, text) to service_role;
