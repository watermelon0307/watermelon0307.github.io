#!/usr/bin/env bash
# 餘溫自架版：各個腳本共用的小工具（install.sh、update.sh、status.sh、backup.sh、migrate-data.sh、secrets.sh 都會載入）
# shellcheck disable=SC2034  # 這裡定義的路徑給載入它的腳本用
# 這個檔案只定義函式與路徑，不會自己做任何事。

WARMTH_HOME="${WARMTH_HOME:-/opt/warmth}"
APP="${WARMTH_APP_DIR:-$WARMTH_HOME/app}"        # 倉庫（main 分支）：網站檔案、函式、遷移
STACK="$WARMTH_HOME/stack"                       # docker compose 的工作資料夾：.env、資料庫資料、上傳的檔案
CONF="$WARMTH_HOME/config"                       # 伺服器專用設定：函式秘密、音樂伺服器金鑰、前端設定
BACKUPS="$WARMTH_HOME/backups"                   # 每天的資料庫備份
LOGDIR="$WARMTH_HOME/logs"
SERVER_DIR="$APP/deploy/server"

if [ -t 1 ]; then
  C_B=$'\033[1m'; C_G=$'\033[32m'; C_Y=$'\033[33m'; C_R=$'\033[31m'; C_C=$'\033[36m'; C_0=$'\033[0m'
else
  C_B=""; C_G=""; C_Y=""; C_R=""; C_C=""; C_0=""
fi

say()  { printf '%s\n' "$*"; }
info() { printf '%s  %s%s\n' "${C_C}·${C_0}" "$*" ""; }
ok()   { printf '%s  %s\n' "${C_G}✓${C_0}" "$*"; }
warn() { printf '%s  %s\n' "${C_Y}!${C_0}" "$*" >&2; }
bad()  { printf '%s  %s\n' "${C_R}✗${C_0}" "$*" >&2; }
step() { printf '\n%s【%s】%s%s\n' "$C_B" "$1" "$2" "$C_0"; }
die()  {
  printf '\n%s✗ 停下來了：%s%s\n' "$C_R" "$1" "$C_0" >&2
  [ -n "${2:-}" ] && printf '  怎麼辦：%s\n' "$2" >&2
  printf '  修好之後，再貼一次同一行安裝指令就好（做過的步驟會自動跳過）。\n' >&2
  exit 1
}

need_root() { [ "$(id -u)" = 0 ] || die "要用管理員身分執行" "在指令前面加上 sudo，或先輸入 sudo -i 再貼一次。"; }

# 有沒有可以問問題的終端機（curl ... | sudo bash 時 stdin 是管線，要從 /dev/tty 讀）
has_tty() { [ -z "${WARMTH_NONINTERACTIVE:-}" ] && { : </dev/tty; } 2>/dev/null; }

# ask "問題" "預設值" → 印出答案
ask() {
  local q="$1" def="${2:-}" a=""
  if ! has_tty; then printf '%s' "$def"; return; fi
  if [ -n "$def" ]; then printf '%s [%s]：' "$q" "$def" >/dev/tty; else printf '%s：' "$q" >/dev/tty; fi
  IFS= read -r a </dev/tty || a=""
  printf '%s' "${a:-$def}"
}
# ask_secret "問題" → 輸入時畫面不顯示，答案只留在記憶體
ask_secret() {
  local q="$1" a=""
  has_tty || return 0
  stty -echo </dev/tty 2>/dev/null || true      # 先關掉回顯再印提示，貼得再快也不會顯示出來
  printf '%s（輸入時畫面不會顯示，貼上後按 Enter）：' "$q" >/dev/tty
  IFS= read -r -s a </dev/tty || a=""
  stty echo </dev/tty 2>/dev/null || true
  printf '\n' >/dev/tty
  printf '%s' "$a"
}
yes_no() {  # yes_no "問題" y|n → 0=是
  local a; a=$(ask "$1 (y/n)" "${2:-n}")
  case "$a" in y|Y|yes|是|好) return 0 ;; *) return 1 ;; esac
}

# ---------- KEY=VALUE 設定檔 ----------
# env_get KEY FILE：讀值（去掉外面的引號）
env_get() {
  local line
  line=$(grep -E "^$1=" "$2" 2>/dev/null | tail -n1) || true
  line="${line#*=}"
  case "$line" in \'*\') line="${line:1:${#line}-2}" ;; \"*\") line="${line:1:${#line}-2}" ;; esac
  printf '%s' "$line"
}
# env_set KEY VALUE FILE [quote]：有就換掉、沒有就加在最後；quote=1 時用單引號（值裡有特殊字元時，compose 不會去展開 $）
env_set() {
  local k="$1" v="$2" f="$3" q="${4:-0}" tmp
  [ "$q" = 1 ] && v="'$v'"
  tmp=$(mktemp "$f.XXXX")
  if [ -f "$f" ]; then
    K="$k" V="$v" awk 'BEGIN{k=ENVIRON["K"]; v=ENVIRON["V"]; done=0} index($0, k"=")==1 {print k"="v; done=1; next} {print} END{if(!done) print k"="v}' "$f" >"$tmp"
    chmod --reference="$f" "$tmp" 2>/dev/null || true
  else
    printf '%s=%s\n' "$k" "$v" >"$tmp"
  fi
  mv "$tmp" "$f"
}
env_del() { [ -f "$2" ] && sed -i "/^$1=/d" "$2"; return 0; }

# ---------- docker ----------
dc() { (cd "$STACK" && docker compose "$@"); }
db_psql() {  # 在自架資料庫裡用最高權限跑 psql；其餘參數照傳
  docker exec -i -e PGOPTIONS="-c client_min_messages=warning" supabase-db psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin -h localhost -d postgres "$@"
}
db_ready() { docker exec supabase-db pg_isready -U postgres -h localhost >/dev/null 2>&1; }
wait_db() {
  local i
  for i in $(seq 1 90); do db_ready && return 0; sleep 2; done
  return 1
}

# 等容器的健康檢查都跑完（不再是「啟動中」），最多等 $1 秒
wait_started() {
  local i
  for i in $(seq 1 $(( ${1:-180} / 5 ))); do
    [ -z "$(docker ps -q --filter health=starting)" ] && return 0
    sleep 5
  done
  return 1
}

public_url() { env_get WARMTH_ORIGIN "$STACK/.env"; }

# 失敗時重試幾次（網路不穩用）：retry 次數 指令...
retry() {
  local n="$1" i; shift
  for i in $(seq 1 "$n"); do
    "$@" && return 0
    [ "$i" -lt "$n" ] && { warn "沒成功，$((i * 10)) 秒後再試一次（第 $i/$n 次）"; sleep $((i * 10)); }
  done
  return 1
}
