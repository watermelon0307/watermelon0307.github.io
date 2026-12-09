-- 聊天監控的「存取紀錄」打開（審計 M9，2026-12-09）
--   App 裡的告知（yowen-auth-config.js 的 chatMonitorNotice）同一次改成 true，告知與隱私權政策都寫「每一次查看都會留下紀錄」，
--   所以這裡把 warmth_config 的 chat_audit 改成 true：營運打開或搜尋對話時寫 warmth_ops_access_log（20261227_warmth_chat_audit_switch.sql）。
--   之後還是可以在後台「安全與權限 → 操作日誌」切換；這支 migration 只會跑一次，不會把之後的設定改回來。
--   要關掉之前先改告知與 legal/privacy.html，不然 App 說的跟實際不一樣。
insert into public.warmth_config(key, value) values ('chat_audit', 'true'::jsonb)
on conflict (key) do update set value = 'true'::jsonb, updated_at = now();
