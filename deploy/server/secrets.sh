#!/usr/bin/env bash
# 餘溫自架版：設定秘密（模型金鑰、寄信密碼…）。用法：sudo warmth secrets
#
# 秘密只在這台伺服器的終端機裡輸入（畫面不顯示），存在 /opt/warmth/config/functions.env（權限 600，只有 root 讀得到）。
# 不會印出來、不會上傳。不要把它們貼到聊天、截圖或 GitHub。
set -Eeuo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"
need_root

FENV="$CONF/functions.env"; SENV="$STACK/.env"
[ -f "$SENV" ] || die "還沒安裝" "先執行安裝指令。"
touch "$FENV"; chmod 600 "$FENV"
has_tty || { warn "沒有終端機可以輸入（非互動模式），跳過秘密設定。之後用 sudo warmth secrets 補。"; exit 0; }
changed_fn=0; changed_auth=0

state() { [ -n "$(env_get "$1" "${2:-$FENV}")" ] && printf '已設定' || printf '還沒設定'; }

# set_item 名稱 說明 secret(1/0) [必填 1/0]
set_item() {
  local k="$1" desc="$2" secret="$3" must="${4:-0}" cur v
  cur=$(env_get "$k" "$FENV")
  say ""
  say "${C_B}$k${C_0}　$desc"
  if [ "$secret" = 1 ]; then
    [ -n "$cur" ] && say "  （$(state "$k")；直接按 Enter 保留原本的）"
    v=$(ask_secret "  請輸入")
  else
    v=$(ask "  請輸入（按 Enter 保留／略過）" "$cur")
  fi
  if [ -z "$v" ]; then
    [ -z "$cur" ] && [ "$must" = 1 ] && warn "$k 沒有填：官方對話服務會先關著（使用者可以用自己的金鑰）。之後用 sudo warmth secrets 補上。"
    return 0
  fi
  case "$v" in *"'"*|*$'\n'*) warn "值裡不能有單引號或換行，這一項沒有存。"; return 0 ;; esac
  [ "$v" = "$cur" ] && return 0
  env_set "$k" "$v" "$FENV" 1
  changed_fn=1
  ok "$k 已存好"
}

llm_items() {
  say ""
  say "${C_B}── 官方對話服務（雲端 Supabase → Edge Functions → Secrets 裡同名的那三個）──${C_0}"
  say "雲端後台看不到原本的值，要回到模型服務商（例如 DeepSeek、OpenRouter）的網站複製金鑰。"
  set_item WARMTH_LLM_BASE "上游的 OpenAI 相容網址，例如 https://api.deepseek.com/v1" 0 1
  set_item WARMTH_LLM_KEY "上游的 API 金鑰（sk- 開頭那種）" 1 1
  set_item WARMTH_MODEL_BASIC "一般對話用的模型名稱，例如 deepseek-chat" 0 1
}

optional_items() {
  say ""
  say "${C_B}── 選填（不知道是什麼就直接按 Enter 跳過）──${C_0}"
  set_item WARMTH_MODEL_ADV "「進階聊天」用的模型名稱（沒填就不提供進階）" 0
  set_item WARMTH_ADMIN_TOKEN "營運後台的管理員代碼（24 字以上；雲端用的那組）" 1
  set_item WARMTH_ELEVEN_KEY "官方語音（ElevenLabs）的金鑰" 1
  set_item MOSS_API_KEY "MOSS-Live 即時語音的金鑰" 1
  set_item GOOGLE_API_KEY "Google 的 API 金鑰（拍照辨識文字用）" 1
  set_item VAPID_PUBLIC_KEY "推播的公開金鑰（要跟雲端同一組，已訂閱的手機才收得到）" 0
  set_item VAPID_PRIVATE_KEY "推播的私密金鑰" 1
  set_item WARMTH_NOTIFY_URL "有人付款或回報錯誤時通知你的網址（Discord／Bark…）" 1
  say ""
  if yes_no "還有其他名稱的秘密要加嗎？（例如 STRIPE_SECRET_KEY、ALIPAY_APP_ID）" n; then
    local name
    while :; do
      name=$(ask "  名稱（全大寫英文，直接按 Enter 結束）" "")
      [ -z "$name" ] && break
      if ! printf '%s' "$name" | grep -Eq '^[A-Z][A-Z0-9_]{1,63}$'; then warn "名稱只能是大寫英文、數字、底線"; continue; fi
      case "$name" in SUPABASE_*|JWT_SECRET|VERIFY_JWT*|WARMTH_ORIGINS|WARMTH_SITE_URL) warn "$name 由伺服器自動設定，不用填"; continue ;; esac
      set_item "$name" "（自訂）" 1
    done
  fi
}

smtp_items() {
  say ""
  say "${C_B}── 寄信服務（SMTP）：註冊、登入、忘記密碼的六位數驗證碼要靠它寄出 ──${C_0}"
  say "跟雲端 Supabase 用同一家（例如 Resend、Brevo、QQ 信箱的 SMTP）。帳號密碼到寄信服務的網站拿。"
  say "在中國，25 埠通常被封，請用 465 或 587。"
  local host port user pass from name
  host=$(ask "  SMTP 主機（例如 smtp.resend.com；按 Enter 保留／略過）" "$(env_get SMTP_HOST "$SENV")")
  if [ -z "$host" ]; then
    warn "沒有寄信服務：註冊會直接通過、不寄驗證信；用「郵箱驗證碼」登入和忘記密碼會不能用（用密碼登入可以）。"
    return 0
  fi
  port=$(ask "  埠號" "$(env_get SMTP_PORT "$SENV" | sed 's/^2500$/465/')")
  user=$(ask "  帳號（Resend 填 resend）" "$(env_get SMTP_USER "$SENV")")
  pass=$(ask_secret "  密碼／API 金鑰（$(state SMTP_PASS "$SENV")；按 Enter 保留）")
  from=$(ask "  寄件人信箱（例如 no-reply@你的網域）" "$(env_get SMTP_ADMIN_EMAIL "$SENV" | sed 's/^admin@example.com$//')")
  name=$(ask "  寄件人名稱" "$(env_get SMTP_SENDER_NAME "$SENV" | sed 's/^fake_sender$/餘溫 WARMTH/')")
  case "$pass$name" in *"'"*) warn "密碼或名稱裡不能有單引號，沒有存。"; return 0 ;; esac
  env_set SMTP_HOST "$host" "$SENV"; env_set SMTP_PORT "$port" "$SENV"; env_set SMTP_USER "$user" "$SENV" 1
  [ -n "$pass" ] && env_set SMTP_PASS "$pass" "$SENV" 1
  env_set SMTP_ADMIN_EMAIL "$from" "$SENV"; env_set SMTP_SENDER_NAME "${name:-餘溫 WARMTH}" "$SENV" 1
  env_set ENABLE_EMAIL_AUTOCONFIRM false "$SENV"   # 有寄信服務了：註冊要先驗證郵箱（跟雲端一樣）
  changed_auth=1
  ok "寄信設定已存好"
}

list_names() {
  say ""
  say "已設定的秘密（只列名稱，不顯示內容）："
  grep -oE '^[A-Z0-9_]+=' "$FENV" | tr -d '=' | sed 's/^/  · /' || say "  （還沒有）"
  [ -n "$(env_get SMTP_HOST "$SENV")" ] && say "  · 寄信服務：$(env_get SMTP_HOST "$SENV")" || say "  · 寄信服務：還沒設定"
}

apply() {
  if [ "$changed_fn$changed_auth" = 00 ]; then return 0; fi
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^supabase-edge-functions$'; then
    info "套用新設定（重新啟動相關服務）"
    [ "$changed_fn" = 1 ] && dc up -d --force-recreate functions >/dev/null 2>&1
    [ "$changed_auth" = 1 ] && dc up -d --force-recreate auth >/dev/null 2>&1
    ok "已套用"
  fi
}

if [ "${1:-}" = "--first" ]; then
  say "接下來會問幾個秘密。輸入時畫面不會顯示；不知道的先按 Enter 跳過，之後隨時可以用 ${C_B}sudo warmth secrets${C_0} 補。"
  llm_items
  yes_no "要設定選填的秘密嗎（進階模型、營運後台、語音、推播…）？" n && optional_items
  smtp_items
  list_names
  exit 0
fi

while :; do
  list_names
  say ""
  say "要修改哪一部分？ 1) 官方對話服務  2) 選填與其他秘密  3) 寄信服務  4) 刪除某個秘密  0) 完成"
  case "$(ask "請輸入數字" 0)" in
    1) llm_items ;;
    2) optional_items ;;
    3) smtp_items ;;
    4) n=$(ask "要刪除的名稱" ""); [ -n "$n" ] && env_del "$n" "$FENV" && changed_fn=1 && ok "已刪除 $n" ;;
    *) break ;;
  esac
done
apply
