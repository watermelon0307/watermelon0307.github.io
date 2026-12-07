#!/usr/bin/env bash
# 餘溫自架版：一鍵檢查健康狀態。用法：sudo warmth status
# 全部 ✓ 就是正常；有 ✗ 的照後面那句話處理，或把整段畫面截圖給幫你的人（畫面上不會有任何密碼）。
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"

fails=0
pass() { ok "$1"; }
fail() { bad "$1　→ $2"; fails=$((fails + 1)); }

say "${C_B}餘溫自架版・健康檢查${C_0}（$(date '+%Y-%m-%d %H:%M')）"
[ -f "$STACK/.env" ] || { bad "還沒安裝（找不到 $STACK/.env）"; exit 1; }
url=$(public_url); anon=$(env_get ANON_KEY "$STACK/.env"); svc=$(env_get SERVICE_ROLE_KEY "$STACK/.env")
say "網址：$url"
say ""

say "${C_B}服務${C_0}"
if ! docker info >/dev/null 2>&1; then
  fail "Docker 沒有在跑" "sudo systemctl restart docker"
else
  declare -A label=(
    [supabase-db]="資料庫" [supabase-auth]="登入" [supabase-rest]="資料庫 API" [realtime-dev.supabase-realtime]="即時連線"
    [supabase-storage]="檔案儲存" [supabase-imgproxy]="圖片縮圖" [supabase-meta]="資料庫管理" [supabase-edge-functions]="Edge Functions"
    [supabase-envoy]="Supabase 閘道" [supabase-studio]="後台 Studio" [warmth-web]="網站（Caddy）" [warmth-ncm]="音樂伺服器"
  )
  for c in supabase-db supabase-auth supabase-rest realtime-dev.supabase-realtime supabase-storage supabase-imgproxy supabase-meta supabase-edge-functions supabase-envoy supabase-studio warmth-web warmth-ncm; do
    st=$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' "$c" 2>/dev/null || echo "missing")
    case "$st" in
      "running healthy"|"running ") pass "${label[$c]}" ;;
      "running starting") warn "${label[$c]}：還在啟動中（等一兩分鐘再檢查）" ;;
      missing) fail "${label[$c]}：沒有這個容器" "sudo warmth restart" ;;
      *) fail "${label[$c]}：$st" "sudo warmth logs ${c#supabase-} 看原因，或 sudo warmth restart" ;;
    esac
  done
fi

say ""
say "${C_B}從網址連進來（本機 127.0.0.1:8080，跟 Funnel 進來走同一條路）${C_0}"
code() { curl -s -o /dev/null -m 15 -w '%{http_code}' "$@" 2>/dev/null; }
[ "$(code http://127.0.0.1:8080/)" = 200 ] && pass "網站首頁" || fail "網站首頁打不開" "sudo warmth logs web"
curl -s -m 10 http://127.0.0.1:8080/yowen-auth-config.js | grep -q "$url/sb" \
  && pass "網站已改連自架後端（$url/sb）" || fail "網站的後端設定不對" "sudo warmth update 會重新產生"
[ "$(code -H "apikey: $anon" http://127.0.0.1:8080/sb/auth/v1/health)" = 200 ] && pass "登入服務（/sb/auth）" || fail "登入服務沒回應" "sudo warmth logs auth"
[ "$(code -H "apikey: $svc" -H "Authorization: Bearer $svc" "http://127.0.0.1:8080/sb/rest/v1/")" = 200 ] && pass "資料庫 API（/sb/rest）" || fail "資料庫 API 沒回應" "sudo warmth logs rest"
[ "$(code -H "apikey: $anon" -H "Authorization: Bearer $anon" http://127.0.0.1:8080/sb/storage/v1/bucket)" = 200 ] && pass "檔案儲存（/sb/storage）" || fail "檔案儲存沒回應" "sudo warmth logs storage"
llm=$(curl -s -m 30 http://127.0.0.1:8080/sb/functions/v1/llm 2>/dev/null)
case "$llm" in
  *'"ready":true'*) pass "官方對話服務（llm 函式）：ready" ;;
  *'"ok":true'*) warn "llm 函式有回應，但模型秘密還沒設好（ready:false）→ sudo warmth secrets" ;;
  *) fail "llm 函式沒回應" "sudo warmth logs functions" ;;
esac
[ "$(code http://127.0.0.1:8080/music/health)" = 200 ] && pass "音樂伺服器（/music）" || fail "音樂伺服器沒回應" "sudo warmth logs ncm"

say ""
say "${C_B}對外網址（Tailscale Funnel）${C_0}"
if command -v tailscale >/dev/null 2>&1; then
  if [ "$(tailscale status --json 2>/dev/null | jq -r .BackendState)" = Running ]; then pass "Tailscale 已連線"; else fail "Tailscale 沒有連線" "sudo tailscale up"; fi
  if tailscale funnel status 2>/dev/null | grep -q '127.0.0.1:8080'; then pass "Funnel 已開啟"; else fail "Funnel 沒有開" "sudo tailscale funnel --bg 8080"; fi
  if [ "$(code "$url/manifest.webmanifest")" = 200 ]; then pass "從外面打得開 $url"; else warn "這台伺服器自己連 $url 沒成功（有些網路連不回自己的 Funnel，請用手機的行動網路打開試試）"; fi
else
  warn "沒有安裝 Tailscale（測試模式？）"
fi

say ""
say "${C_B}備份與空間${C_0}"
last=$(find "$BACKUPS" -maxdepth 1 -name 'db-*.dump' -printf '%T@ %f\n' 2>/dev/null | sort -n | tail -n1 | cut -d' ' -f2)
if [ -n "$last" ]; then
  age=$(( ($(date +%s) - $(stat -c %Y "$BACKUPS/$last")) / 3600 ))
  [ "$age" -le 30 ] && pass "最近一次備份：$last（$age 小時前）" || fail "最近一次備份是 $age 小時前（$last）" "sudo warmth backup；再看 $LOGDIR/backup.log"
else
  warn "還沒有備份（每天 03:17 會自動備份；要現在備份：sudo warmth backup）"
fi
free=$(df -Pk "$WARMTH_HOME" | awk 'NR==2 {printf "%d", $4/1024/1024}')
[ "$free" -ge 5 ] && pass "硬碟剩 ${free}GB" || fail "硬碟只剩 ${free}GB" "刪掉不用的檔案，或執行 sudo docker system prune 清掉舊映像"

say ""
if [ "$fails" = 0 ]; then say "${C_G}${C_B}全部正常${C_0}"; else say "${C_R}${C_B}有 $fails 項要處理${C_0}"; fi
exit "$fails"
