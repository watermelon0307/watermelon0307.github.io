#!/usr/bin/env bash
# 餘溫自架版：把雲端 Supabase 的資料搬到這台伺服器
#
#   sudo warmth migrate --check   試跑：真的把資料抓下來、在自架資料庫裡完整匯入一次，最後「復原」→ 什麼都沒寫入
#   sudo warmth migrate           正式搬：先自動備份自架資料庫，再匯入（同一個交易，出錯就整個不算數）
#
# 會搬：
#   · public：餘溫全部的資料表（角色庫、存檔紀錄、虹幣、訂單、論壇…）
#   · auth：使用者帳號（郵箱、密碼雜湊、第三方登入的綁定）→ 大家用原本的密碼就能登入（只是要重新登入一次）
#   · storage：檔案夾設定（buckets）；檔案本身用雲端的 service key 一個一個下載再上傳（雲端存檔、錄音室的歌檔…）
# 不會動雲端：只讀不寫。雲端照常運作。
#
# 雲端連線字串只在這次執行的記憶體裡（輸入時畫面不顯示、不存檔、不出現在指令列）。
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
need_root

MODE=real
case "${1:-}" in --check|check|--dry-run) MODE=check ;; "") ;; *) die "不認得的參數：$1" "用 sudo warmth migrate --check（試跑）或 sudo warmth migrate（正式）" ;; esac
[ -f "$STACK/.env" ] || die "還沒安裝" "先執行安裝指令。"
db_ready || die "自架資料庫沒有在跑" "sudo warmth status"
has_tty || die "這個步驟要在終端機裡互動輸入" "用 SSH 登入伺服器後直接執行。"

WORK="$WARMTH_HOME/migrate-tmp"
rm -rf "$WORK"; mkdir -p "$WORK"; chmod 700 "$WORK"
cleanup() { rm -rf "$WORK"; docker exec supabase-db rm -f /tmp/warmth-migrate.sql >/dev/null 2>&1 || true; }
trap cleanup EXIT

if [ "$MODE" = check ]; then
  say "${C_B}從雲端搬資料・試跑（只檢查，不會寫入任何東西）${C_0}"
else
  say "${C_B}從雲端搬資料・正式${C_0}"
  say "${C_Y}注意：自架資料庫裡現有的帳號和資料會被雲端的資料「整份取代」（會先自動備份）。${C_0}"
  say "建議先跑過一次 sudo warmth migrate --check。"
  yes_no "要繼續嗎？" n || { say "沒有做任何事。"; exit 0; }
fi

# ---------- 1. 雲端資料庫連線 ----------
step "1" "連上雲端資料庫（只讀）"
say "到雲端 Supabase 後台 → 你的專案 → 上方的「Connect」按鈕 → Connection String →"
say "Method 選「${C_B}Session pooler${C_0}」（伺服器在中國，連不到只有 IPv6 的直連位址）→ 複製那串 postgresql://… 網址。"
say "網址裡的 [YOUR-PASSWORD] 不用改，等一下會另外問密碼。"
uri=$(ask_secret "貼上連線字串")
[ -n "$uri" ] || die "沒有輸入連線字串" "重新執行，貼上 postgresql:// 開頭的那一串。"
case "$uri" in postgres://*|postgresql://*) ;; *) die "連線字串要以 postgresql:// 開頭" "從 Connect 頁面複製「URI」那一格。" ;; esac
rest="${uri#*://}"
userinfo="${rest%@*}"; hostpart="${rest##*@}"
[ "$userinfo" != "$rest" ] || die "連線字串裡找不到 @" "從 Connect 頁面重新複製完整的一串。"
PGUSER="${userinfo%%:*}"
pw=""; [ "$userinfo" != "$PGUSER" ] && pw="${userinfo#*:}"
case "$pw" in ""|"[YOUR-PASSWORD]"|"YOUR-PASSWORD"|"[YOUR_PASSWORD]")
  say "資料庫密碼：雲端後台 → Project Settings → Database（忘了可以在那裡按 Reset database password 重設，網站不受影響）。"
  pw=$(ask_secret "雲端資料庫密碼") ;;
esac
[ -n "$pw" ] || die "沒有輸入密碼" "重新執行一次。"
case "$pw" in *%[0-9A-Fa-f][0-9A-Fa-f]*) pw=$(printf '%b' "${pw//%/\\x}") ;; esac   # 網址編碼過的密碼還原
hp="${hostpart%%\?*}"; PGDATABASE="postgres"
[ "$hp" != "${hp#*/}" ] && PGDATABASE="${hp#*/}"; hp="${hp%%/*}"
PGHOST="${hp%:*}"; PGPORT=5432; [ "$hp" != "$PGHOST" ] && PGPORT="${hp##*:}"
PGPASSWORD="$pw"; unset pw uri userinfo rest
PGSSLMODE="${MIGRATE_SSLMODE:-require}"
export PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE
export PGCONNECT_TIMEOUT=20

# 雲端專案代號（postgres.<ref> 或 db.<ref>.supabase.co）
REF=""
case "$PGUSER" in postgres.*) REF="${PGUSER#postgres.}" ;; esac
case "$PGHOST" in db.*.supabase.co) REF="${PGHOST#db.}"; REF="${REF%.supabase.co}" ;; esac

# 用自架資料庫容器裡的 psql 連雲端（密碼經由環境變數傳進去，不出現在指令列）
cloud() { docker exec -i -e PGHOST -e PGPORT -e PGUSER -e PGPASSWORD -e PGDATABASE -e PGSSLMODE -e PGCONNECT_TIMEOUT supabase-db psql -X -q -v ON_ERROR_STOP=1 "$@"; }
local_q() { db_psql -At -F $'\t' "$@"; }

if ! ver=$(cloud -At -c "select current_setting('server_version')" 2>"$WORK/err"); then
  sed -E 's#(postgres(ql)?://[^:/ ]+:)[^@ ]+@#\1***@#g' "$WORK/err" | tail -n 3 >&2
  if grep -qi 'password authentication failed' "$WORK/err"; then die "密碼不對" "到 Project Settings → Database 確認或重設密碼，再試一次。"
  elif grep -qi -E 'timeout|could not translate|Network is unreachable|No route' "$WORK/err"; then die "連不到雲端資料庫（網路）" "確認選的是 Session pooler 的網址（主機名稱是 ...pooler.supabase.com）；過幾分鐘再試。"
  else die "連不上雲端資料庫" "看上面的錯誤訊息；確認連線字串是 Session pooler 那一格。"; fi
fi
ok "連上了（雲端資料庫版本 $ver）"

# ---------- 2. 比對兩邊的資料表 ----------
step "2" "比對雲端和自架的資料表"
COLQ="select n.nspname || '.' || c.relname, a.attname
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = c.oid
  where c.relkind in ('r', 'p') and not c.relispartition
    and n.nspname in ('public', 'auth', 'storage')
    and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
  order by 1, a.attnum"
cloud -At -F $'\t' -c "$COLQ" >"$WORK/cloud.cols"
local_q -c "$COLQ" >"$WORK/local.cols"
# 要搬的表：public 全部；auth 除了系統紀錄與稽核紀錄；storage 只搬 buckets（檔案另外搬）
want() {
  case "$1" in
    public.*) return 0 ;;
    auth.schema_migrations|auth.audit_log_entries) return 1 ;;
    auth.*) return 0 ;;
    storage.buckets) return 0 ;;
    *) return 1 ;;
  esac
}
: >"$WORK/tables"; : >"$WORK/warn"
for t in $(cut -f1 "$WORK/cloud.cols" | uniq); do
  want "$t" || continue
  if ! grep -q "^$t"$'\t' "$WORK/local.cols"; then
    echo "雲端有、自架沒有的資料表（這張的資料不會搬）：$t" >>"$WORK/warn"; continue
  fi
  cols=""; skipped=""
  while IFS=$'\t' read -r _ c; do
    if grep -qx "$t"$'\t'"$c" "$WORK/local.cols"; then cols="$cols,\"$c\""; else skipped="$skipped $c"; fi
  done < <(grep "^$t"$'\t' "$WORK/cloud.cols")
  [ -n "$skipped" ] && echo "$t 有幾個欄位自架這邊沒有，不會搬：$skipped" >>"$WORK/warn"
  printf '%s\t%s\n' "$t" "${cols#,}" >>"$WORK/tables"
done
ntab=$(wc -l <"$WORK/tables")
ok "要搬的資料表：$ntab 張"
if [ -s "$WORK/warn" ]; then
  warn "有幾點要注意："; sed 's/^/     · /' "$WORK/warn" >&2
fi

# 每張表的筆數
cntq=""
while IFS=$'\t' read -r t _; do
  s="${t%%.*}"; n="${t#*.}"
  cntq="$cntq union all select '$t', count(*) from \"$s\".\"$n\""
done <"$WORK/tables"
cloud -At -F $'\t' -c "${cntq# union all }" | sort >"$WORK/cloud.count"
users=$(grep -P '^auth\.users\t' "$WORK/cloud.count" | cut -f2)
say "  雲端：使用者帳號 ${C_B}${users:-0}${C_0} 個；資料最多的幾張表："
sort -t$'\t' -k2 -nr "$WORK/cloud.count" | grep -v '^auth\.' | head -n 6 | awk -F'\t' '{printf "     %-40s %s 筆\n", $1, $2}'

# ---------- 3. 匯出 ----------
step "3" "從雲端匯出資料（存在伺服器的暫存資料夾，結束後自動刪除）"
SQL="$WORK/data.sql"
KEEPCOLS=$(local_q -c "select string_agg(quote_ident(attname), ',' order by attnum) from pg_attribute
  where attrelid = 'storage.objects'::regclass and attnum > 0 and not attisdropped and attgenerated = ''")
{
  echo "\\set ON_ERROR_STOP 1"
  echo "begin;"
  # 自架這邊已經搬過的檔案紀錄先記下來，匯入後放回去（再跑一次時，已搬的檔案才會跳過）
  echo "create temp table warmth_keep_objects on commit drop as select $KEEPCOLS from storage.objects;"
  cat "$here/sql/clear-user-data.sql"
} >"$SQL"
i=0
while IFS=$'\t' read -r t cols; do
  i=$((i + 1)); s="${t%%.*}"; n="${t#*.}"
  printf '  (%d/%d) %s\n' "$i" "$ntab" "$t"
  printf 'COPY "%s"."%s" (%s) FROM stdin;\n' "$s" "$n" "$cols" >>"$SQL"
  cloud -c "COPY (SELECT $cols FROM \"$s\".\"$n\") TO STDOUT" </dev/null >>"$SQL" || die "匯出 $t 失敗" "網路可能斷了，重新執行一次。"
  printf '\\.\n' >>"$SQL"
done <"$WORK/tables"
# 流水號（序列）接著雲端的號碼
cloud -At -c "select format('select setval(c.oid, %s, true) from pg_class c where c.oid = to_regclass(%L);', last_value, quote_ident(schemaname) || '.' || quote_ident(sequencename))
  from pg_sequences where schemaname in ('public', 'auth') and last_value is not null" >>"$SQL"
# 檔案的擁有者等資訊（檔案搬完之後補回去）
OBJCOLS=$(cloud -At -c "select string_agg(quote_ident(attname), ',' order by attnum) from pg_attribute
  where attrelid = 'storage.objects'::regclass and attnum > 0 and not attisdropped
    and attname in ('bucket_id', 'name', 'owner', 'owner_id', 'user_metadata', 'created_at', 'updated_at')")
{
  echo "create table if not exists supabase_migrations.warmth_cloud_objects (bucket_id text, name text, owner uuid, owner_id text, user_metadata jsonb, created_at timestamptz, updated_at timestamptz);"
  echo "truncate supabase_migrations.warmth_cloud_objects;"
  echo "COPY supabase_migrations.warmth_cloud_objects ($OBJCOLS) FROM stdin;"
} >>"$SQL"
cloud -c "COPY (SELECT $OBJCOLS FROM storage.objects WHERE name IS NOT NULL) TO STDOUT" >>"$SQL"
printf '\\.\n' >>"$SQL"
cloud -c "COPY (SELECT bucket_id, name, coalesce(metadata->>'mimetype', ''), coalesce(metadata->>'cacheControl', ''), coalesce((metadata->>'size')::bigint, 0) FROM storage.objects WHERE name IS NOT NULL ORDER BY 1, 2) TO STDOUT WITH (FORMAT csv)" >"$WORK/objects.csv"
nobj=$(wc -l <"$WORK/objects.csv")
osize=$(awk -F, '{s+=$NF} END {printf "%.1f", s/1024/1024}' "$WORK/objects.csv")
ncopy=$(grep -c '^COPY "' "$SQL" || true)
[ "$ncopy" = "$ntab" ] || die "匯出的資料表數量不對（$ncopy／$ntab）" "重新執行一次；還是一樣請截圖給幫你的人看。"
ok "匯出完成（資料 $(du -h "$SQL" | cut -f1)；雲端檔案 $nobj 個，約 ${osize}MB）"
echo "insert into storage.objects ($KEEPCOLS) select $KEEPCOLS from warmth_keep_objects k
  where exists (select 1 from storage.buckets b where b.id = k.bucket_id) on conflict do nothing;" >>"$SQL"
# 登入系統讀不了空值（NULL）的驗證碼欄位：手動建立或很舊的帳號可能有，統一改成空字串
cat >>"$SQL" <<'EOF2'
do $$
declare c text;
begin
  for c in select column_name from information_schema.columns
    where table_schema = 'auth' and table_name = 'users' and data_type in ('character varying', 'text')
      and column_name in ('confirmation_token', 'recovery_token', 'email_change_token_new', 'email_change',
                          'email_change_token_current', 'phone_change', 'phone_change_token', 'reauthentication_token')
  loop
    execute format('update auth.users set %1$I = '''' where %1$I is null', c);
  end loop;
end $$;
EOF2
# 匯入之後、交易結束之前，在自架資料庫裡數一次每張表的筆數（試跑也數得到）
cat >>"$SQL" <<EOF
\\pset format unaligned
\\pset tuples_only on
\\pset fieldsep '\\t'
\\o /tmp/warmth-migrate-counts.txt
${cntq# union all };
\\o
EOF

# ---------- 4. 匯入 ----------
if [ "$MODE" = check ]; then
  step "4" "試跑匯入（全部做一次，最後復原，不會寫入）"
  echo "rollback;" >>"$SQL"
else
  step "4" "正式匯入"
  bash "$here/backup.sh" --tag premigrate
  ok "匯入前的備份在 $BACKUPS（要退回：sudo warmth restore <那個檔名>）"
  echo "commit;" >>"$SQL"
fi
docker cp "$SQL" supabase-db:/tmp/warmth-migrate.sql >/dev/null
if ! docker exec supabase-db psql -X -q -U supabase_admin -h localhost -d postgres -f /tmp/warmth-migrate.sql >"$WORK/import.log" 2>&1; then
  grep -E 'ERROR|錯誤|CONTEXT' "$WORK/import.log" | head -n 8 >&2
  die "匯入失敗，自架資料庫沒有任何改變（整個交易已復原）" "把上面幾行錯誤截圖給幫你的人看（畫面上沒有密碼）。"
fi
if grep -q ERROR "$WORK/import.log"; then
  grep -E 'ERROR' "$WORK/import.log" | head -n 5 >&2
  die "匯入時有錯誤，已復原" "把上面幾行截圖給幫你的人看。"
fi
docker exec supabase-db cat /tmp/warmth-migrate-counts.txt | sort >"$WORK/local.count"
docker exec supabase-db rm -f /tmp/warmth-migrate-counts.txt
if diff -q "$WORK/cloud.count" "$WORK/local.count" >/dev/null; then
  same="每張表的筆數都跟雲端一樣"
else
  same="有幾張表的筆數不一樣（見上面）"
  warn "這幾張表匯入後的筆數跟雲端不一樣："
  join -t$'\t' "$WORK/cloud.count" "$WORK/local.count" | awk -F'\t' '$2 != $3 {printf "     %s：雲端 %s、自架 %s\n", $1, $2, $3}' >&2
fi
if [ "$MODE" = check ]; then
  ok "試跑成功：$ntab 張表、使用者 ${users:-0} 個都能順利匯入，$same（已復原，沒有寫入）"
else
  ok "匯入完成：$ntab 張表、使用者 ${users:-0} 個，$same"
fi

# ---------- 5. 檔案 ----------
step "5" "搬檔案（雲端存檔、錄音室歌檔…：$nobj 個，約 ${osize}MB）"
if [ "$nobj" = 0 ]; then
  ok "雲端沒有檔案要搬"
else
  say "檔案要用雲端的 service key 下載：雲端後台 → Project Settings → API Keys →"
  say "「Legacy API Keys」分頁的 service_role（按 Reveal 再複製），或新版 Secret keys 的 sb_secret_ 開頭那把。"
  say "（這把鑰匙權限很大：只在這裡貼上，不要貼到聊天或截圖。直接按 Enter＝先不搬檔案）"
  CLOUD_KEY=$(ask_secret "雲端的 service key")
  if [ -z "$CLOUD_KEY" ]; then
    warn "沒有輸入 service key，這次先不搬檔案（之後再執行一次 sudo warmth migrate 就會補搬；已搬的會跳過）"
  else
    url="https://$REF.supabase.co"
    [ -n "$REF" ] || url=$(ask "雲端專案網址（例如 https://xxxx.supabase.co）" "")
    url="${MIGRATE_CLOUD_URL:-$url}"
    local_q -c "copy (select bucket_id, name, coalesce((metadata->>'size')::bigint, 0) from storage.objects) to stdout with (format csv)" >"$WORK/existing.csv"
    export CLOUD_KEY LOCAL_KEY; LOCAL_KEY=$(env_get SERVICE_ROLE_KEY "$STACK/.env")
    args=(--objects "$WORK/objects.csv" --existing "$WORK/existing.csv" --cloud-url "$url" --local-url "${MIGRATE_LOCAL_URL:-http://127.0.0.1:8000}" --tmp "$WORK")
    [ "$MODE" = check ] && args+=(--check)
    if python3 "$here/storage_copy.py" "${args[@]}"; then
      if [ "$MODE" = real ]; then
        db_psql -c "update storage.objects o set owner = c.owner, owner_id = coalesce(c.owner_id, c.owner::text), user_metadata = c.user_metadata, created_at = coalesce(c.created_at, o.created_at), updated_at = coalesce(c.updated_at, o.updated_at)
                    from supabase_migrations.warmth_cloud_objects c where o.bucket_id = c.bucket_id and o.name = c.name" >/dev/null
        ok "檔案的擁有者資訊也補回去了"
      fi
    else
      warn "有些檔案沒搬成功（上面有清單）；再執行一次 sudo warmth migrate 會補搬（已搬的會跳過）"
    fi
    unset CLOUD_KEY LOCAL_KEY
  fi
fi

say ""
if [ "$MODE" = check ]; then
  say "${C_G}${C_B}試跑完成，沒有寫入任何東西。${C_0}沒有紅色的錯誤的話，就可以正式搬：sudo warmth migrate"
else
  say "${C_G}${C_B}搬家完成。${C_0}"
  say "  · 大家用原本的郵箱和密碼登入新網址就可以（要重新登入一次；只用驗證碼登入的人照樣收驗證碼）"
  say "  · 搬完之後雲端如果又有新資料，再執行一次 sudo warmth migrate 會用雲端的最新狀態整份取代"
  say "  · 要退回搬家前：sudo warmth backup --list 找 premigrate- 開頭的檔案，sudo warmth restore <檔名>"
fi
