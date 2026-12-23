-- Send two independent, visible questions together. No new table, model
-- permission or extra rate allowance. The existing sender and room locks
-- serialize concurrent devices until the whole pair commits or rolls back.
begin;
create or replace function public.warmth_link_direct_pair(
  p_room uuid, p_epoch uuid, p_batch text,
  p_first_owner uuid, p_first_key text, p_first_body text,
  p_second_owner uuid, p_second_key text, p_second_body text
) returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare
  a jsonb;
  b jsonb;
  question text;
  batch text := 'pair:' || p_batch;
begin
  if p_batch is null or p_batch !~ '^[a-zA-Z0-9_-]{10,48}$'
     or p_first_owner is null or p_second_owner is null or p_first_owner = p_second_owner then
    raise exception 'LINK_BAD: 請選擇兩位不同的群組角色';
  end if;
  -- The authorized model window only contains the first 300 characters
  -- of a message. Never let a confirmation promise more than it can see.
  foreach question in array array[p_first_body,p_second_body] loop
    -- Count Unicode code points as in the editor. Allow internal LF and tab
    -- and emoji joiners, but never invisible-only or direction overrides.
    if char_length(btrim(coalesce(question,''),E' \n\r\t')) not between 1 and 300
       or question collate "C" ~ U&'[\0001-\0008\000B-\001F\007F-\009F\202A-\202E\2066-\2069]'
       or question collate "C" !~ U&'[^ \0009\000A\00A0\1680\2000-\200F\2028\2029\202F\205F\2060\3000\FE00-\FE0F\FEFF]' then
      raise exception 'LINK_BAD: 每個問題請填 1 到 300 字，請勿使用特殊控制字元';
    end if;
  end loop;
  -- Direct sends recheck membership, blocks, guest keys, the consent epoch
  -- and exact retry receipts. Do not catch a failure of the second send.
  a := public.warmth_link_direct_guest(
    p_room,p_first_owner,p_first_key,p_epoch,p_first_body,batch||':1',null);
  b := public.warmth_link_direct_guest(
    p_room,p_second_owner,p_second_key,p_epoch,p_second_body,batch||':2',null);
  return jsonb_build_array(a,b);
end $$;
revoke all on function public.warmth_link_direct_pair(uuid,uuid,text,uuid,text,text,uuid,text,text)
  from public,anon,service_role;
grant execute on function public.warmth_link_direct_pair(uuid,uuid,text,uuid,text,text,uuid,text,text)
  to authenticated;
commit;
