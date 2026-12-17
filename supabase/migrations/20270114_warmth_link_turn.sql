-- 角色回話。接在 20270109_warmth_friends.sql 之後，不取代既有的 send。
-- 在同一個聊天室寫入鎖裡核對模型的最後一行，兩台裝置看到同一段
-- 對話時只接受先抵達的一份。過時回覆回傳 null，由收件端處理新話。
create or replace function public.warmth_link_send_turn(
  p_room uuid, p_key text, p_body text, p_epoch uuid, p_origin bigint,
  p_trigger bigint, p_seen bigint, p_client_id text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := public.warmth_link__me();
  cid text := btrim(coalesce(p_client_id, ''));
  r public.warmth_link_rooms;
  old_message public.warmth_link_messages;
  cutoff bigint;
  last_line bigint;
  consecutive boolean;
begin
  if length(cid) not between 1 and 64 or cid like 'away:%' then
    raise exception 'LINK_BAD: 訊息編號不正確';
  end if;
  -- 與 warmth_link_send 依同樣次序取鎖，成功後仍由它檢查速率、文字及封鎖。
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  perform public.warmth_link__member(p_room, me);
  select * into r from public.warmth_link_rooms where id = p_room for update;
  perform public.warmth_link__member(p_room, me);
  cutoff := public.warmth_link__after(p_room);
  if cutoff is null or p_epoch is distinct from r.ai_epoch or not exists(
    select from public.warmth_link_guests where room_id = p_room and owner_id = me and key = p_key
  ) then
    raise exception 'LINK_FORBIDDEN: 角色或 AI 授權已變更';
  end if;

  -- 同一請求補拿原回執，不能用它讀別的聊天室或清除前的內容。
  select * into old_message from public.warmth_link_messages where sender_id = me and client_id = cid;
  if found then
    if old_message.room_id <> p_room or old_message.kind <> 'bot' or old_message.id <= cutoff
       or old_message.recalled_at is not null or old_message.meta->>'key' is distinct from p_key
       or old_message.body is distinct from btrim(p_body, E' \n\r\t') then
      raise exception 'LINK_BAD: 訊息編號衝突';
    end if;
    return public.warmth_link__mj(old_message);
  end if;

  -- origin 是最初叫到角色的那句。重寫時 trigger 可能變成別的角色的新話。
  if p_origin is null or p_trigger is null or p_seen is null
     or p_origin <= cutoff or p_trigger < p_origin or p_seen < p_trigger then return null; end if;
  if exists (
    select from unnest(array[p_origin, p_trigger, p_seen]) required(id)
    where not exists (
      select from public.warmth_link_messages m
      where m.room_id = p_room and m.id = required.id and m.recalled_at is null
        and (m.kind = 'text' or (m.kind = 'bot' and m.sender_id <> me))
    )
  ) then return null; end if;
  -- 圖片或系統通知不算對話。只需看最後四行，不隨歷史訊息總數增加。
  select max(id), count(*) = 4 and bool_and(kind = 'bot') into last_line, consecutive
    from (select id, kind from public.warmth_link_messages where room_id = p_room
          and id > cutoff and recalled_at is null and kind in ('text', 'bot')
          order by id desc limit 4) lines;
  if last_line is distinct from p_seen or consecutive then return null; end if;
  if exists (
    select from public.warmth_link_messages where room_id = p_room and id > p_origin
      and kind = 'bot' and sender_id = me and recalled_at is null
  ) then return null; end if;

  return public.warmth_link_send(p_room, 'bot', p_body, jsonb_build_object('epoch', p_epoch), cid);
end $$;

revoke all on function public.warmth_link_send_turn(uuid,text,text,uuid,bigint,bigint,bigint,text) from public, anon, service_role;
grant execute on function public.warmth_link_send_turn(uuid,text,text,uuid,bigint,bigint,bigint,text) to authenticated;
notify pgrst, 'reload schema';
