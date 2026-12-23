-- A follow-up keeps the original public question and exact invited seat.
-- Read the source and append the reply under the same locks as direct_guest.
begin;
create or replace function public.warmth_link_reask(
  p_room uuid, p_owner uuid, p_key text, p_epoch uuid, p_body text,
  p_client_id text, p_reply bigint, p_edited timestamptz default null,
  p_answer bigint default null
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  me uuid:=public.warmth_link__me();
  caller public.warmth_link_members;
  r public.warmth_link_rooms;
  g public.warmth_link_guests;
  original public.warmth_link_messages;
  answer public.warmth_link_messages;
  cutoff bigint;
  cid text:=btrim(coalesce(p_client_id,''));
begin
  if p_reply is null or p_reply not between 1 and 9007199254740991 or
     p_answer is not null and (p_answer<=p_reply or p_answer>9007199254740991) or
     p_owner is null or coalesce(p_key,'')='' or length(cid) not between 1 and 64 or cid like 'away:%' then
    raise exception 'LINK_BAD: 請重新選擇點名的訊息';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,1));
  perform public.warmth_link__member(p_room,me);
  select * into r from public.warmth_link_rooms where id=p_room for update;
  caller:=public.warmth_link__member(p_room,me);
  cutoff:=public.warmth_link__after(p_room);
  if r.kind is distinct from 'group' or r.ai_epoch is distinct from p_epoch or cutoff is null then
    raise exception 'LINK_FORBIDDEN: 本群授權已變更，請重新確認';
  end if;
  -- Retrying a committed message must not depend on a moving history
  -- window. direct_guest verifies its room, text, reply ID and destination.
  perform 1 from public.warmth_link_messages where sender_id=me and client_id=cid for key share;
  if found then
    return public.warmth_link_direct_guest(p_room,p_owner,p_key,p_epoch,p_body,cid,p_reply);
  end if;
  select * into g from public.warmth_link_guests where room_id=p_room and owner_id=p_owner and key=p_key;
  if not found or public.warmth_link__is_blocked(me,p_owner) then
    raise exception 'LINK_GONE: 這位角色目前無法接話';
  end if;
  original:=public.warmth_link__visible(p_reply,me);
  if original.room_id<>p_room or original.kind<>'text' or original.edited_at is distinct from p_edited or
     original.meta->'to_guest' is distinct from jsonb_build_object('owner',p_owner,'key',g.key,'name',g.name) or
     original.created_at<caller.joined_at or
     not exists(select from public.warmth_link_members o where o.room_id=p_room and o.user_id=p_owner
       and original.id>o.cleared_before_id and original.created_at>=o.joined_at) then
    raise exception 'LINK_GONE: 原提問或角色已變更，請重新選擇';
  end if;
  if p_answer is not null then
    answer:=public.warmth_link__visible(p_answer,me);
    if answer.room_id<>p_room or answer.kind<>'bot' or answer.sender_id is distinct from p_owner or
       original.edited_at>answer.created_at or
       answer.meta->'answered' is distinct from to_jsonb(original.id) or
       answer.meta->>'name' is distinct from g.name or answer.meta->>'key' is distinct from g.key then
      raise exception 'LINK_GONE: 無法核對這則回覆，請重新選擇';
    end if;
  end if;
  -- Leave one of the twenty authorized dialogue rows for the new question.
  if not exists(select from (
      select id from public.warmth_link_messages where room_id=p_room and id>cutoff
        and recalled_at is null and kind in ('text','bot') order by id desc limit 19
    ) recent where recent.id=p_reply) then
    raise exception 'LINK_GONE: 原提問已超出角色可讀範圍，請完整寫出問題再點名';
  end if;
  return public.warmth_link_direct_guest(p_room,p_owner,p_key,p_epoch,p_body,cid,p_reply);
end $$;
revoke all on function public.warmth_link_reask(uuid,uuid,text,uuid,text,text,bigint,timestamptz,bigint)
  from public,anon,service_role;
grant execute on function public.warmth_link_reask(uuid,uuid,text,uuid,text,text,bigint,timestamptz,bigint)
  to authenticated;
notify pgrst,'reload schema';
commit;
