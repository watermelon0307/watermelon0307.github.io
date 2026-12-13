#!/usr/bin/env bash
# 餘溫唱歌服務的小工具：sudo warmth-sing <指令>
#   （install.sh 會把它連到 /usr/local/bin/warmth-sing；也可以直接 bash sing.sh <指令>）
set -Eeuo pipefail

SELF="$(readlink -f "${BASH_SOURCE[0]}")"
SRV="${SING_SRV:-$(dirname "$SELF")}"
ENVF="$SRV/.env"

# 共用的小工具：優先用倉庫裡的 deploy/server/lib.sh，找不到就用最小的備用版
env_get_() { local l; l=$(grep -E "^$1=" "$2" 2>/dev/null | tail -n1) || true; l="${l#*=}"
  case "$l" in \'*\') l="${l:1:${#l}-2}" ;; \"*\") l="${l:1:${#l}-2}" ;; esac; printf '%s' "$l"; }
REPO="$(env_get_ SING_REPO "$ENVF")"
for lib in "$REPO/deploy/server/lib.sh" "$SRV/../../deploy/server/lib.sh"; do
  # shellcheck disable=SC1090
  [ -f "$lib" ] && { . "$lib"; LIB=1; break; }
done
if [ -z "${LIB:-}" ]; then
  say() { printf '%s\n' "$*"; }; info() { printf '·  %s\n' "$*"; }; ok() { printf '✓  %s\n' "$*"; }
  warn() { printf '!  %s\n' "$*" >&2; }; bad() { printf '✗  %s\n' "$*" >&2; }
  die() { printf '✗ %s\n' "$1" >&2; [ -n "${2:-}" ] && printf '  怎麼辦：%s\n' "$2" >&2; exit 1; }
  need_root() { [ "$(id -u)" = 0 ] || die "要用管理員身分執行" "在指令前面加上 sudo"; }
  env_get() { env_get_ "$@"; }
  env_set() { local k="$1" v="$2" f="$3"; [ "${4:-0}" = 1 ] && v="'$v'"; touch "$f"
    grep -vE "^$k=" "$f" >"$f.tmp" || true; printf '%s=%s\n' "$k" "$v" >>"$f.tmp"; chmod 600 "$f.tmp"; mv "$f.tmp" "$f"; }
  ask_secret() { local a=""; { : </dev/tty; } 2>/dev/null || return 0; stty -echo </dev/tty 2>/dev/null || true
    printf '%s（輸入時畫面不會顯示）：' "$1" >/dev/tty; IFS= read -r a </dev/tty || a=""; stty echo </dev/tty 2>/dev/null || true
    printf '\n' >/dev/tty; printf '%s' "$a"; }
fi

dc() { (cd "$SRV" && docker compose "$@"); }
port() { local p; p=$(env_get SING_PORT "$ENVF"); printf '%s' "${p:-8790}"; }
health() {  # 密碼走 stdin 給 curl，不會出現在 ps 看得到的指令列
  local tok; tok=$(env_get SING_TOKEN "$ENVF")
  curl -fsS -m 8 -H @- "http://127.0.0.1:$(port)/health" <<<"Authorization: Bearer $tok"
}
ts_dns() { tailscale status --json 2>/dev/null | sed -n 's/.*"DNSName": *"\([^"]*\)\..*/\1/p' | head -1; }

usage() {
  cat <<EOF
餘溫唱歌服務：sudo warmth-sing <指令>
  status              看服務有沒有在跑、有沒有顯示卡、能不能練聲音
  logs                看即時紀錄（Ctrl+C 離開）
  start | stop | restart
  update              抓最新的程式並重建容器（聲音模型不會不見）
  prepare             重新下載／檢查模型檔（下載壞掉時用）
  password            換一組新密碼（會自動產生；換完 App 也要改）
  password --set      自己輸入新密碼
  password --show     在這個畫面顯示目前的密碼（不要截圖或貼到聊天）
  url                 App 要填的網址
  tailscale [serve|funnel|off]
                      serve：只有登入同一個 Tailscale 的裝置連得到（推薦）
                      funnel：變成公開網址，任何人都連得到，靠密碼擋
EOF
}

cmd="${1:-help}"; shift || true
case "$cmd" in
  help|-h|--help) usage ;;
  status)
    dc ps
    if out=$(health 2>&1); then
      ok "服務正常"
      printf '%s\n' "$out" | python3 -m json.tool 2>/dev/null || printf '%s\n' "$out"
    else
      bad "連不上服務（剛啟動的話，第一次下載模型要一段時間）：sudo warmth-sing logs 看原因"
    fi ;;
  logs) dc logs -f --tail 200 ;;
  start) need_root; dc up -d && ok "啟動了" ;;
  stop) need_root; dc stop && ok "停了" ;;
  restart) need_root; dc up -d --force-recreate && ok "重新啟動了" ;;
  update)
    need_root
    [ -n "$REPO" ] && [ -d "$REPO/.git" ] || die "找不到原本的倉庫" "重新貼一次安裝指令就會更新。"
    git -C "$REPO" fetch --depth 1 origin "$(git -C "$REPO" rev-parse --abbrev-ref HEAD)" && git -C "$REPO" reset -q --hard FETCH_HEAD
    exec bash "$REPO/tools/sing-server/install.sh" ;;
  prepare)
    need_root
    dc exec sing /opt/venv/bin/python /srv/sing/prepare.py ${1:+--voxcpm "$1"} && ok "模型檔都好了" ;;
  password)
    need_root
    case "${1:-}" in
      --show)
        t=$(env_get SING_TOKEN "$ENVF"); [ -n "$t" ] || die "還沒設密碼" "執行 sudo warmth-sing password"
        say "目前的服務密碼（只顯示在這個畫面；不要截圖或貼到聊天）："; say "  $t"; unset t ;;
      --set|"")
        if [ "${1:-}" = --set ]; then
          pw=$(ask_secret "新密碼（至少 12 個字）")
        else
          pw=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28); GEN=1
        fi
        [ "${#pw}" -ge 12 ] || die "密碼太短（至少 12 個字）"
        case "$pw" in *[\'\"\ \\]*) die "密碼裡不要有空白、引號或反斜線" ;; esac
        env_set SING_TOKEN "$pw" "$ENVF" 1; chmod 600 "$ENVF"; unset pw
        dc up -d --force-recreate >/dev/null && ok "換好密碼了，App 那邊也要換成新的"
        [ -n "${GEN:-}" ] && say "要看新密碼：sudo warmth-sing password --show" ;;
      *) usage; exit 1 ;;
    esac ;;
  url)
    path=$(env_get SING_TS_PATH "$ENVF")
    if [ -n "$path" ] && command -v tailscale >/dev/null 2>&1 && d=$(ts_dns) && [ -n "$d" ]; then
      say "https://$d/sing"
    else
      say "http://127.0.0.1:$(port)   （只有這台電腦自己連得到）"
      say "手機要連：執行 sudo warmth-sing tailscale，會給你一個 https:// 開頭的網址。"
      say "（App 是 https 網頁，瀏覽器會擋掉 http:// 的區網網址，所以一定要走 Tailscale 或其他 https。）"
    fi ;;
  tailscale)
    need_root
    mode="${1:-serve}"
    if ! command -v tailscale >/dev/null 2>&1; then
      info "安裝 Tailscale"
      curl -fsSL https://tailscale.com/install.sh | sh || die "Tailscale 裝不起來" "照 https://tailscale.com/download 手動安裝後再執行 sudo warmth-sing tailscale"
    fi
    if ! tailscale status >/dev/null 2>&1; then
      say "請登入 Tailscale（會出現一個網址，用手機或電腦打開登入；手機上也要用同一個帳號登入 Tailscale App）"
      tailscale up || die "Tailscale 沒有登入" "執行 sudo tailscale up 登入後，再執行 sudo warmth-sing tailscale"
    fi
    case "$mode" in
      off)
        tailscale serve --https=443 --set-path /sing off >/dev/null 2>&1 || true
        tailscale funnel --https=443 --set-path /sing off >/dev/null 2>&1 || true
        env_set SING_TS_PATH "" "$ENVF"; ok "關掉了" ;;
      serve|funnel)
        # 只把 /sing 這條路掛上去：同一台機器上的其他服務（例如自架的餘溫 Funnel）不會被動到
        tailscale "$mode" --bg --https=443 --set-path /sing "http://127.0.0.1:$(port)" >/dev/null \
          || die "Tailscale $mode 設定失敗" "funnel 要先在 Tailscale 管理後台打開（執行時出現的網址照著按），再執行 sudo warmth-sing tailscale $mode"
        env_set SING_TS_PATH /sing "$ENVF"
        ok "好了。App 要填的網址：https://$(ts_dns)/sing"
        [ "$mode" = serve ] && say "  （只有登入同一個 Tailscale 帳號的裝置連得到：手機要裝 Tailscale App 並登入）"
        [ "$mode" = funnel ] && warn "這是公開網址，任何人都連得到：密碼不要外流，覺得外流了就 sudo warmth-sing password 換掉" ;;
      *) usage; exit 1 ;;
    esac ;;
  *) usage; exit 1 ;;
esac
