#!/bin/sh
# 啟動順序：檢查設定 → 寫入憑證檔（只在容器裡，不進映像檔）→ 播放器 → MCP → Caddy（對外）
set -eu
cd /app

if [ -z "${MUSIC_SECRET:-}" ] || ! printf '%s' "$MUSIC_SECRET" | grep -Eq '^[A-Za-z0-9_-]{16,128}$'; then
  echo "[warmth-music] 請設定 MUSIC_SECRET：16 個字以上，只能用英文字母、數字、- 或 _" >&2
  exit 1
fi
umask 077
printf '%s' "$MUSIC_SECRET" > server/.secret
if [ -n "${MUSIC_U:-}" ]; then
  printf 'MUSIC_U=%s\n' "$MUSIC_U" > server/.netease_cred
else
  echo "[warmth-music] 沒有設定 MUSIC_U：可以在播放器的設定裡用網易雲 App 掃碼登入（雲端免費方案重啟後要重掃）" >&2
fi

# 容器內部通道的暗號每次啟動隨機產生（外部的同名標頭已被 Caddy 丟掉）
MUSIC_GATEWAY_TOKEN="$(python3 -c 'import secrets; print(secrets.token_hex(24))')"
export MUSIC_GATEWAY_TOKEN

PUBLIC="${MUSIC_PUBLIC_BASE:-${RENDER_EXTERNAL_URL:-}}"
PUBLIC="${PUBLIC%/}"

# 讓 WARMTH（不同網域）把播放器嵌成面板時能互傳播放狀態
python3 /opt/warmth/embed_patch.py "${MUSIC_EMBED_ORIGINS:-https://watermelon0307.github.io}"

PORT=9090 HOST=127.0.0.1 python3 server/music.py &
PLAYER=$!

MUSIC_BASE=http://127.0.0.1:9090 MCP_HOST=127.0.0.1 MCP_PORT=18012 \
  MUSIC_CARD_BASE="${MUSIC_CARD_BASE:-$PUBLIC}" \
  MUSIC_PUBLIC_URL="${MUSIC_PUBLIC_URL:-${PUBLIC:+$PUBLIC/}}" \
  python3 mcp/music_mcp.py &
MCP=$!

trap 'kill $PLAYER $MCP 2>/dev/null' TERM INT
echo "[warmth-music] 播放器：${PUBLIC:-http://localhost:$PORT}/?token=（你的 MUSIC_SECRET）"
echo "[warmth-music] 點歌 MCP：${PUBLIC:-http://localhost:$PORT}/mcp-（你的 MUSIC_SECRET）/mcp"
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
