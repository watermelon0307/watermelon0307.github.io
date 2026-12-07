-- 清掉 public、auth、storage 三個區塊裡的「資料」（資料表本身留著）：還原備份、搬家匯入之前用。
-- 一定要放在交易（begin … commit）裡面執行；系統紀錄（auth.schema_migrations、storage.migrations）不動。
set session_replication_role = replica;
do $$
declare r record;
begin
  for r in
    select format('%I.%I', schemaname, tablename) as t
    from pg_tables
    where schemaname in ('public', 'auth', 'storage')
      and not (schemaname = 'auth' and tablename = 'schema_migrations')
      and not (schemaname = 'storage' and tablename = 'migrations')
  loop
    execute 'truncate ' || r.t || ' cascade';
  end loop;
end $$;
