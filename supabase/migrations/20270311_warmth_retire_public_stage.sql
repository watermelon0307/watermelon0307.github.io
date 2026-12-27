-- 停用全部公開演出入口，保留歷史原稿、授權紀錄和檢舉處理資料。
-- 只撤銷公開介面的執行權，不碰私人劇場與電台共用的資料表和函式。
begin;
do $$
declare api regprocedure;
begin
  for api in
    select p.oid::regprocedure
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and p.prokind='f'
       and starts_with(p.proname,'warmth_link_festival_')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', api);
  end loop;
end $$;
notify pgrst,'reload schema';
commit;
