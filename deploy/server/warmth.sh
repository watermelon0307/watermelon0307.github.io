#!/usr/bin/env bash
# 餘溫自架版的總指令（安裝時連結成 /usr/local/bin/warmth）。直接打 sudo warmth 看說明。
set -Eeuo pipefail
real="$(readlink -f "${BASH_SOURCE[0]}")"; here="$(dirname "$real")"
# shellcheck source=lib.sh
. "$here/lib.sh"

usage() {
  cat <<EOF
${C_B}餘溫自架版・常用指令${C_0}（都要加 sudo）
  sudo warmth status            檢查是不是一切正常
  sudo warmth update            更新到 GitHub 上的最新版（會先備份）
  sudo warmth secrets           設定／修改秘密（模型金鑰、寄信密碼…）
  sudo warmth migrate --check   試跑「從雲端搬資料」：只檢查、不寫入
  sudo warmth migrate           真的從雲端搬資料過來（會先備份）
  sudo warmth backup            立刻備份資料庫（每天 03:17 也會自動備份）
  sudo warmth backup --list     看有哪些備份
  sudo warmth restore <檔名>    把資料庫還原成某一份備份
  sudo warmth restart           重新啟動全部服務
  sudo warmth logs <服務>       看某個服務最近的紀錄（db、auth、rest、storage、functions、web、ncm…）
  sudo warmth url               顯示網址
  sudo warmth dashboard         怎麼打開資料庫後台（Supabase Studio）
EOF
}

cmd="${1:-help}"; [ $# -gt 0 ] && shift
case "$cmd" in
  status) exec bash "$here/status.sh" "$@" ;;
  update) exec bash "$here/update.sh" "$@" ;;
  secrets) exec bash "$here/secrets.sh" "$@" ;;
  migrate) exec bash "$here/migrate-data.sh" "$@" ;;
  backup) exec bash "$here/backup.sh" "$@" ;;
  restore) exec bash "$here/backup.sh" --restore "$@" ;;
  restart) need_root; dc up -d >/dev/null && dc restart && ok "全部重新啟動了" ;;
  logs)
    need_root
    s="${1:-}"; [ -n "$s" ] || { say "要看哪一個？例如：sudo warmth logs functions"; dc config --services | sed 's/^/  /'; exit 0; }
    case "$s" in api|gateway|envoy) s=api-gw ;; site|caddy) s=web ;; music) s=ncm ;; edge-functions) s=functions ;; esac
    dc logs --tail "${2:-80}" "$s" ;;
  url) public_url; echo ;;
  dashboard)
    need_root
    cat <<EOF
資料庫後台（Supabase Studio）只開給這台伺服器自己，外面連不到（比較安全）。要看的話：
  1. 在你自己的電腦開一個新的終端機視窗，輸入（IP 和埠號換成你平常 SSH 用的）：
       ssh -p 你的SSH埠 -L 8000:127.0.0.1:8000 root@伺服器IP
     登入後這個視窗先不要關。
  2. 在自己電腦的瀏覽器打開 http://localhost:8000
  3. 帳號：$(env_get DASHBOARD_USERNAME "$STACK/.env")
     密碼：要看的話執行  sudo grep DASHBOARD_PASSWORD $STACK/.env
     （只在這台伺服器上看，不要貼到聊天或截圖）
EOF
    ;;
  help|-h|--help|*) usage ;;
esac
