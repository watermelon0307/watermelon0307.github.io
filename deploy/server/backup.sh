#!/usr/bin/env bash
# 餘溫自架版：備份資料庫（每天 03:17 自動執行，保留 7 天）
#
#   sudo warmth backup                 立刻備份一次
#   sudo warmth backup --list          看有哪些備份
#   sudo warmth restore <備份檔名>     把資料庫還原成那一份（會先自動再備份一次現在的狀態）
#
# 備份檔在 /opt/warmth/backups/db-年月日-時分.dump（整個資料庫：帳號、資料表、檔案的索引；權限 600）。
# 上傳的檔案本身（雲端存檔等）在 /opt/warmth/stack/volumes/storage，每天也打包一份 storage-年月日.tar.gz（太大時略過）。
# 這些都只在這台伺服器上：硬碟壞了就一起沒了，重要的話請定期下載一份到自己的電腦（docs/deploy/self-host.md）。
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
need_root
mkdir -p "$BACKUPS"; chmod 700 "$BACKUPS"
KEEP_DAYS="${KEEP_DAYS:-7}"

backup() {
  local tag="${1:-db}" ts f
  ts=$(date +%Y%m%d-%H%M%S)
  f="$BACKUPS/$tag-$ts.dump"
  db_ready || die "資料庫沒有在跑，不能備份" "sudo warmth status"
  info "備份資料庫 → $f"
  if ! docker exec supabase-db pg_dump -U supabase_admin -h localhost -d postgres -Fc --no-comments >"$f.part"; then
    rm -f "$f.part"; die "備份失敗" "看上面的訊息；硬碟滿了的話先清空間。"
  fi
  mv "$f.part" "$f"; chmod 600 "$f"
  ok "資料庫備份完成（$(du -h "$f" | cut -f1)）"
  # 上傳的檔案：小於 2GB 才打包（太大就只備份資料庫，免得把硬碟塞滿）
  if [ "$tag" = db ] && [ -d "$STACK/volumes/storage" ]; then
    local size; size=$(du -sm "$STACK/volumes/storage" | cut -f1)
    if [ "$size" -lt 2048 ]; then
      tar -C "$STACK/volumes" -czf "$BACKUPS/storage-$ts.tar.gz" storage && chmod 600 "$BACKUPS/storage-$ts.tar.gz"
      ok "上傳的檔案也打包了（${size}MB）"
    else
      warn "上傳的檔案有 ${size}MB，太大，這次只備份資料庫"
    fi
  fi
  # 每天的備份（db-*、storage-*）只留最近 7 天；搬家、更新、還原前自動做的（premigrate-*、preupdate-*、before-restore-*）留 30 天
  find "$BACKUPS" -maxdepth 1 \( -name 'db-*.dump' -o -name 'storage-*.tar.gz' \) -mtime +"$((KEEP_DAYS - 1))" -delete
  find "$BACKUPS" -maxdepth 1 \( -name 'premigrate-*.dump' -o -name 'preupdate-*.dump' -o -name 'before-restore-*.dump' \) -mtime +29 -delete
  find "$BACKUPS" -maxdepth 1 -name '*.part' -mmin +1440 -delete
  BACKUP_FILE="$f"
}

restore() {
  local f="$1"
  [ -f "$f" ] || f="$BACKUPS/$1"
  [ -f "$f" ] || die "找不到備份檔：$1" "用 sudo warmth backup --list 看有哪些。"
  say "${C_Y}要把資料庫還原成 $(basename "$f")。這之後新增的帳號、聊天、訂單都會消失。${C_0}"
  yes_no "確定要還原嗎？" n || { say "沒有還原。"; exit 0; }
  backup before-restore
  info "停下會寫資料庫的服務"
  dc stop auth rest realtime storage functions >/dev/null 2>&1 || true
  info "還原中（只還原 public、auth、storage 三個區塊的資料；系統內部的不動）"
  docker exec -i supabase-db sh -c 'cat > /tmp/warmth-restore.dump' <"$f"
  docker exec supabase-db sh -c 'pg_restore -l /tmp/warmth-restore.dump | grep -v -E "TABLE DATA (auth schema_migrations|storage migrations) " > /tmp/warmth-restore.list'
  # 清掉舊資料＋放回備份：同一個交易，中途出錯就整個不算數（資料庫維持還原前的樣子）
  if {
       echo "begin;"
       cat "$here/sql/clear-user-data.sql"
       docker exec supabase-db pg_restore --data-only -n public -n auth -n storage -L /tmp/warmth-restore.list -f - /tmp/warmth-restore.dump
       echo "commit;"
     } | db_psql >/dev/null; then
    ok "還原完成"
  else
    bad "還原失敗，資料庫維持還原前的樣子（上面是原因）；剛剛自動做的備份在 $BACKUP_FILE"
  fi
  docker exec supabase-db rm -f /tmp/warmth-restore.dump /tmp/warmth-restore.list
  dc up -d >/dev/null 2>&1
  ok "服務已重新啟動"
}

case "${1:-}" in
  --list|list)
    say "備份（$BACKUPS）："
    find "$BACKUPS" -maxdepth 1 -type f -printf '  %TY-%Tm-%Td %TH:%TM  %10s bytes  %f\n' | sort ;;
  --restore|restore)
    [ -n "${2:-}" ] || die "要指定備份檔名" "例如：sudo warmth restore db-20270101-031700.dump"
    restore "$2" ;;
  --tag)
    backup "${2:-db}" ;;
  "")
    backup db ;;
  *) die "不認得的參數：$1" "可以用：sudo warmth backup、sudo warmth backup --list、sudo warmth restore <檔名>" ;;
esac
