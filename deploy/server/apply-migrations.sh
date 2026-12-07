#!/usr/bin/env bash
# 餘溫自架版：把倉庫的資料庫結構套用到自架資料庫（install.sh、update.sh 會自動呼叫）
#
#   1. supabase/migrations/*.sql：照檔名順序，只套用還沒套用過的（紀錄在 supabase_migrations.schema_migrations，跟 supabase CLI 同一張表）
#   2. supabase/sql/inbox.sql、push.sql、supabase/functions/studio/setup.sql：雲端是手動在 SQL Editor 貼上執行的；
#      這裡自動執行，內容有變才會再跑一次（它們本來就可以重複執行）。
#      push.sql 裡寫死的雲端網址會換成伺服器內部的網址（排程在伺服器裡直接呼叫 push 函式）。
#
# 每個檔案用一個交易：出錯就整個檔案不算數，資料庫不會停在一半。
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
APP="$(cd "$here/../.." && pwd)"
mkdir -p "$LOGDIR"

wait_db || die "連不上自架資料庫" "執行 sudo warmth status 看資料庫有沒有啟動。"
# 登入（auth）和檔案（storage）服務第一次啟動時會自己建它們的資料表；我們的遷移要用到，所以先等它們好
healthy() { [ "$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$1" 2>/dev/null)" = healthy ]; }
for i in $(seq 1 90); do
  if healthy supabase-auth && healthy supabase-storage \
     && [ "$(db_psql -At -c "select to_regclass('storage.buckets') is not null and to_regclass('auth.identities') is not null")" = t ]; then
    break
  fi
  [ "$i" = 1 ] && info "等登入和檔案服務建好它們的資料表"
  [ "$i" = 90 ] && die "登入或檔案服務一直沒有準備好" "執行 sudo warmth logs auth、sudo warmth logs storage 看原因。"
  sleep 2
done

# 跟雲端一樣用 postgres 這個角色建立資料表（物件的擁有者、權限才會一致）
run_sql() {  # run_sql 檔案（從 stdin 讀內容）
  docker exec -i -e PGOPTIONS="-c client_min_messages=warning" supabase-db psql -X -q -v ON_ERROR_STOP=1 --single-transaction -U postgres -h localhost -d postgres
}

db_psql <<'SQL'
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
create table if not exists supabase_migrations.warmth_scripts (name text primary key, sha256 text not null, applied_at timestamptz not null default now());
grant usage on schema supabase_migrations to postgres;
grant all on all tables in schema supabase_migrations to postgres;
SQL

applied=$(db_psql -At -c "select version from supabase_migrations.schema_migrations")
n=0
for f in "$APP"/supabase/migrations/*.sql; do
  base=$(basename "$f" .sql); ver="${base%%_*}"; name="${base#*_}"
  if printf '%s\n' "$applied" | grep -qx "$ver"; then continue; fi
  info "套用 $(basename "$f")"
  if ! run_sql <"$f" >"$LOGDIR/migration-last.log" 2>&1; then
    bad "$(basename "$f") 套用失敗："
    tail -n 15 "$LOGDIR/migration-last.log" >&2
    exit 1
  fi
  db_psql -c "insert into supabase_migrations.schema_migrations(version, name) values ('$ver', '$name') on conflict do nothing"
  n=$((n + 1))
done
ok "資料庫遷移：新套用 $n 個（全部 $(find "$APP/supabase/migrations" -name '*.sql' | wc -l) 個）"

# 手動執行的 SQL（內容有變才跑）
internal_fn="http://kong:8000/functions/v1"
for rel in supabase/sql/inbox.sql supabase/sql/push.sql supabase/functions/studio/setup.sql; do
  f="$APP/$rel"; [ -f "$f" ] || continue
  body=$(sed -E "s#https://[a-z0-9]+\\.supabase\\.co/functions/v1#$internal_fn#g" "$f")
  sum=$(printf '%s' "$body" | sha256sum | cut -c1-64)
  old=$(db_psql -At -c "select sha256 from supabase_migrations.warmth_scripts where name = '$rel'")
  [ "$old" = "$sum" ] && continue
  info "執行 $rel"
  if ! printf '%s\n' "$body" | run_sql >"$LOGDIR/migration-last.log" 2>&1; then
    bad "$rel 執行失敗："
    tail -n 15 "$LOGDIR/migration-last.log" >&2
    exit 1
  fi
  db_psql -c "insert into supabase_migrations.warmth_scripts(name, sha256) values ('$rel', '$sum') on conflict (name) do update set sha256 = excluded.sha256, applied_at = now()"
done
ok "推播、捷徑收件匣、錄音室的資料表與排程都是最新的"
