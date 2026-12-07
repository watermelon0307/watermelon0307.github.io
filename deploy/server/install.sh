#!/usr/bin/env bash
# =====================================================================
#  餘溫 WARMTH：把整套搬到自己的伺服器（一鍵安裝）
#
#  在伺服器上貼這一行（用 root 或前面加 sudo）：
#    curl -fsSL https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/main/deploy/server/install.sh | sudo bash
#
#  會裝好：自架 Supabase（登入、資料庫、檔案、Edge Functions）＋網站＋音樂伺服器，
#  再用 Tailscale Funnel 拿一個 https://<機器名>.<tailnet>.ts.net 的公開網址。
#  可以重複執行：做過的步驟會跳過，已經產生的金鑰不會被換掉。
#  白話說明：docs/deploy/self-host.md
#
#  進階（一般不用管）：
#    GH_PROXY=https://某個GitHub加速/      GitHub 連不上時，下載倉庫改走這個前綴
#    REGISTRY_MIRRORS="https://a,https://b"  指定 Docker 映像加速（不填會自動偵測、問你）
#    TS_HOSTNAME=warmth                       Tailscale 上的機器名（網址的第一段）
#    SKIP_TAILSCALE=1 PUBLIC_URL=http://localhost:8080   不裝 Tailscale（本機測試用）
#    SKIP_SYSTEMD=1                           不呼叫 systemctl（容器裡測試用）
#    WARMTH_NONINTERACTIVE=1                  不問問題，全部用預設（秘密之後再用 sudo warmth secrets 補）
# =====================================================================
set -Eeuo pipefail

REPO_URL_DEFAULT="https://github.com/watermelon0307/watermelon0307.github.io.git"

# ---------------------------------------------------------------------
# 第一段：只負責把倉庫抓下來，然後交給倉庫裡的同一支腳本繼續
# （用 curl | bash 跑的時候，這支腳本還不在伺服器上）
# ---------------------------------------------------------------------
bootstrap() {
  local home="${WARMTH_HOME:-/opt/warmth}" app branch url
  app="${WARMTH_APP_DIR:-$home/app}"
  branch="${WARMTH_BRANCH:-main}"
  url="${WARMTH_REPO_URL:-$REPO_URL_DEFAULT}"
  [ -n "${GH_PROXY:-}" ] && url="${GH_PROXY%/}/${url}"

  if [ "$(id -u)" != 0 ]; then
    echo "✗ 要用管理員身分執行：在指令前面加上 sudo（例如 curl ... | sudo bash）" >&2; exit 1
  fi
  echo "【準備】餘溫自架安裝程式"
  if ! command -v git >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
    echo "  · 先安裝 git 和 curl（一兩分鐘）"
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq || { echo "✗ 系統的軟體來源連不上（apt-get update 失敗）。請確認伺服器能上網，或請服務商幫忙換成國內的 Ubuntu 鏡像來源。" >&2; exit 1; }
    apt-get install -y -qq git curl ca-certificates >/dev/null || { echo "✗ 安裝 git／curl 失敗，請把上面的訊息截圖給幫你的人看。" >&2; exit 1; }
  fi
  mkdir -p "$home"
  if [ -d "$app/.git" ]; then
    echo "  · 更新倉庫（$app）"
    git -C "$app" remote set-url origin "$url" || true
    git -C "$app" fetch --depth 1 origin "$branch" && git -C "$app" reset -q --hard FETCH_HEAD \
      || echo "  ! 倉庫更新失敗，先用伺服器上現有的版本繼續" >&2
  else
    echo "  · 下載倉庫到 $app（約 200MB；在中國可能要幾分鐘）"
    local i
    for i in 1 2 3; do
      git clone --depth 1 --branch "$branch" "$url" "$app.tmp" && break
      rm -rf "$app.tmp"
      [ "$i" = 3 ] && { echo "✗ 從 GitHub 下載倉庫失敗（在中國常見）。可以加上 GitHub 加速再試一次，例如：" >&2
        echo "    curl -fsSL <同一個網址> | sudo GH_PROXY=https://ghfast.top/ bash" >&2
        echo "  （加速網站會變動，找不到能用的就請幫你的人用 scp 把倉庫傳上來，說明見 docs/deploy/self-host.md）" >&2; exit 1; }
      echo "  ! 下載沒成功，$((i * 15)) 秒後再試（第 $i/3 次）" >&2; sleep $((i * 15))
    done
    mv "$app.tmp" "$app"
  fi
  local tty=/dev/null
  { : </dev/tty; } 2>/dev/null && tty=/dev/tty
  WARMTH_STAGE=2 exec bash "$app/deploy/server/install.sh" "$@" <"$tty"
}

# ---------------------------------------------------------------------
# 第二段：真正的安裝（從倉庫裡執行）
# ---------------------------------------------------------------------
TOTAL=10

main() {
  local here; here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  # shellcheck source=lib.sh
  . "$here/lib.sh"
  APP="$(cd "$here/../.." && pwd)"; SERVER_DIR="$here"
  need_root
  mkdir -p "$WARMTH_HOME" "$STACK" "$CONF" "$CONF/site/ncm_web" "$BACKUPS" "$LOGDIR"
  chmod 700 "$CONF" "$BACKUPS"
  exec > >(tee -a "$LOGDIR/install.log") 2>&1
  trap 'bad "第 ${CUR_STEP:-?} 步出錯了（上面幾行是原因）。完整紀錄在 $LOGDIR/install.log"' ERR

  say ""
  say "${C_B}餘溫 WARMTH 自架安裝${C_0}（$(date '+%Y-%m-%d %H:%M')）"
  say "切換前雲端照常運作；這個安裝不會動到雲端的任何東西。"

  if [ "${WARMTH_MODE:-}" = update ]; then
    # 更新模式（update.sh 呼叫）：網址沿用、金鑰保留、不問秘密
    TOTAL=3
    WARMTH_ORIGIN=$(env_get PUBLIC_URL "$CONF/install.conf")
    if [ -z "${SKIP_TAILSCALE:-}" ] && command -v tailscale >/dev/null 2>&1; then
      local dns; dns=$(tailscale status --json 2>/dev/null | jq -r '.Self.DNSName // empty' | sed 's/\.$//')
      [ -n "$dns" ] && WARMTH_ORIGIN="https://$dns"
    fi
    [ -n "$WARMTH_ORIGIN" ] || die "找不到原本的網址設定" "重新執行一次完整安裝指令。"
    env_set PUBLIC_URL "$WARMTH_ORIGIN" "$CONF/install.conf"
    CUR_STEP=1; s6_config
    CUR_STEP=2; s8_start
    CUR_STEP=3; s9_schema
    install_shortcuts
    dc up -d --force-recreate web functions >/dev/null 2>&1 || true
    info "等服務重新啟動好（最多 3 分鐘）"
    sleep 5; wait_started 180 || true
    bash "$SERVER_DIR/status.sh" || true
    say ""; say "${C_G}${C_B}更新完成${C_0}：$WARMTH_ORIGIN"
    return 0
  fi
  s1_check; s2_base; s3_docker; s4_mirrors; s5_tailscale; s6_config; s7_secrets; s8_start; s9_schema; s10_finish
}

CUR_STEP=0
stepn() { [ "${WARMTH_MODE:-}" = update ] || CUR_STEP=$1; step "第 ${CUR_STEP} 步／共 $TOTAL 步" "$2"; }

s1_check() {
  stepn 1 "檢查伺服器"
  [ -f /etc/os-release ] && . /etc/os-release
  if [ "${ID:-}" != ubuntu ]; then
    die "這支安裝程式只支援 Ubuntu（現在是 ${PRETTY_NAME:-不知道的系統}）" "請把伺服器重裝成 Ubuntu 24.04 x64。"
  fi
  [ "${VERSION_ID:-}" = "24.04" ] || warn "建議用 Ubuntu 24.04；現在是 ${VERSION_ID:-?}，可能會有小問題。"
  [ "$(uname -m)" = x86_64 ] || warn "這不是 x86_64 的機器（$(uname -m)），部分映像可能不能用。"
  local mem disk
  mem=$(awk '/MemTotal/ {printf "%d", $2/1024/1024}' /proc/meminfo)
  disk=$(df -Pk "$WARMTH_HOME" | awk 'NR==2 {printf "%d", $4/1024/1024}')
  ok "Ubuntu ${VERSION_ID:-?}，記憶體約 ${mem}GB，剩餘空間約 ${disk}GB"
  [ "$mem" -ge 3 ] || warn "記憶體少於 4GB，整套可能跑不動。"
  [ "$disk" -ge 15 ] || die "硬碟剩不到 15GB（映像檔就要 10GB 左右）" "清出空間，或換大一點的硬碟。"
}

apt_ok() { apt-get update -qq >/dev/null 2>&1; }
s2_base() {
  stepn 2 "安裝基本工具（curl、git、jq、openssl、cron、python3）"
  export DEBIAN_FRONTEND=noninteractive
  if ! apt_ok; then
    warn "Ubuntu 的軟體來源連不上。"
    if yes_no "要改用阿里雲的 Ubuntu 鏡像嗎？（會先備份原本的設定）" y; then
      local f=/etc/apt/sources.list.d/ubuntu.sources
      [ -f "$f" ] && cp -n "$f" "$f.warmth-backup"
      [ -f "$f" ] && sed -i -E 's#https?://[^ ]*/ubuntu/?#http://mirrors.aliyun.com/ubuntu/#g' "$f"
      [ -f /etc/apt/sources.list ] && sed -i -E 's#https?://[^ ]*/ubuntu/?#http://mirrors.aliyun.com/ubuntu/#g' /etc/apt/sources.list
      apt_ok || die "換成阿里雲鏡像之後還是連不上" "確認伺服器能上網（例如 ping mirrors.aliyun.com），或請服務商幫忙。"
    else
      die "軟體來源連不上" "確認伺服器能上網，或請服務商幫忙換成國內的 Ubuntu 鏡像來源。"
    fi
  fi
  apt-get install -y -qq curl git jq openssl ca-certificates cron python3 gzip gnupg >/dev/null \
    || die "安裝基本工具失敗" "把上面的訊息截圖給幫你的人看。"
  ok "基本工具都有了"
}

s3_docker() {
  stepn 3 "安裝 Docker（用來跑 Supabase、網站和音樂伺服器）"
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    ok "已經有 Docker：$(docker --version | sed 's/,.*//')，$(docker compose version --short 2>/dev/null || echo compose)"
  else
    info "從 Ubuntu 官方來源安裝 docker.io（國內鏡像通常很快）"
    if ! apt-get install -y -qq docker.io docker-compose-v2 >/dev/null 2>&1; then
      warn "Ubuntu 來源裝不了，改用阿里雲的 Docker 官方版本來源"
      install -m 0755 -d /etc/apt/keyrings
      curl -fsSL https://mirrors.aliyun.com/docker-ce/linux/ubuntu/gpg | gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg \
        || die "下載 Docker 安裝金鑰失敗" "確認伺服器能上網。"
      echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://mirrors.aliyun.com/docker-ce/linux/ubuntu $(. /etc/os-release; echo "$VERSION_CODENAME") stable" \
        >/etc/apt/sources.list.d/docker.list
      apt-get update -qq && apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin >/dev/null \
        || die "安裝 Docker 失敗" "把上面的訊息截圖給幫你的人看。"
    fi
    ok "Docker 裝好了"
  fi
  if [ -z "${SKIP_SYSTEMD:-}" ]; then
    systemctl enable --now docker >/dev/null 2>&1 || true
  fi
  docker info >/dev/null 2>&1 || die "Docker 沒有在跑" "試試 sudo systemctl restart docker，再重新執行。"
  local v; v=$(docker compose version --short 2>/dev/null | sed 's/^v//')
  if [ "$(printf '%s\n2.20.0\n' "$v" | sort -V | head -n1)" != "2.20.0" ]; then
    die "docker compose 版本太舊（$v，至少要 2.20）" "執行 sudo apt-get install --only-upgrade docker-compose-v2 再試。"
  fi
}

# Docker Hub、ghcr.io 在中國常常連不上：偵測後設定加速
reach() { curl -s -o /dev/null -m "${2:-8}" -w '%{http_code}' "$1" 2>/dev/null | grep -Eq '^(200|401)$'; }
DEFAULT_MIRRORS="https://docker.1ms.run https://docker.m.daocloud.io https://docker.xuanyuan.me"
s4_mirrors() {
  stepn 4 "檢查能不能下載 Docker 映像（中國網路要設加速）"
  local conf="$CONF/install.conf" mirrors="${REGISTRY_MIRRORS:-}" good="" m
  touch "$conf"; chmod 600 "$conf"
  [ -z "$mirrors" ] && mirrors=$(env_get REGISTRY_MIRRORS "$conf")
  if [ -z "$mirrors" ]; then
    if reach https://registry-1.docker.io/v2/; then
      ok "Docker Hub 連得上，不用加速"
    else
      warn "Docker Hub（官方映像站）連不上或很慢，這在中國很常見。"
      say "  要用哪一種加速？"
      say "    1) 自動挑一個能用的公開加速站（推薦）"
      say "    2) 我有自己的加速網址（例如雲服務商給的）"
      say "    3) 不用加速（可能會下載失敗）"
      case "$(ask "請輸入 1、2 或 3" 1)" in
        2) mirrors=$(ask "貼上加速網址（多個用逗號分開）" "") ;;
        3) mirrors="none" ;;
        *) mirrors="auto" ;;
      esac
    fi
  fi
  if [ -n "$mirrors" ] && [ "$mirrors" != none ]; then
    [ "$mirrors" = auto ] && mirrors="$DEFAULT_MIRRORS"
    for m in ${mirrors//,/ }; do
      if reach "${m%/}/v2/"; then good="$good ${m%/}"; ok "加速站可用：$m"; else warn "加速站現在連不上，略過：$m"; fi
    done
    [ -n "$good" ] || die "列出的加速站都連不上" "換一個加速網址再試：重新執行時加上 REGISTRY_MIRRORS=https://你的加速網址（docs/deploy/self-host.md 有說明）。"
    local json; json=$(printf '%s\n' $good | jq -R . | jq -s .)
    mkdir -p /etc/docker
    [ -s /etc/docker/daemon.json ] || echo '{}' >/etc/docker/daemon.json
    jq --argjson m "$json" '."registry-mirrors" = $m' /etc/docker/daemon.json >/etc/docker/daemon.json.new && mv /etc/docker/daemon.json.new /etc/docker/daemon.json
    env_set REGISTRY_MIRRORS "${good# }" "$conf"
    if [ -z "${SKIP_SYSTEMD:-}" ]; then
      systemctl restart docker && ok "已設定 Docker 映像加速並重新啟動 Docker" || die "重新啟動 Docker 失敗" "執行 sudo systemctl status docker 看原因。"
    else
      warn "（測試模式）已寫入 /etc/docker/daemon.json，但沒有重新啟動 Docker"
    fi
  elif [ "$mirrors" = none ]; then
    env_set REGISTRY_MIRRORS none "$conf"
  fi
  # 圖片縮圖服務的映像在 ghcr.io
  local img; img=$(env_get IMGPROXY_IMAGE "$conf")
  if [ -z "$img" ]; then
    if reach https://ghcr.io/v2/; then img="ghcr.io/imgproxy/imgproxy:v4.0.25"
    else img="ghcr.m.daocloud.io/imgproxy/imgproxy:v4.0.25"; warn "ghcr.io 連不上，圖片服務改從 DaoCloud 鏡像下載"; fi
    env_set IMGPROXY_IMAGE "$img" "$conf"
  fi
}

s5_tailscale() {
  stepn 5 "對外網址（Tailscale Funnel）"
  local conf="$CONF/install.conf" url="${PUBLIC_URL:-}"
  if [ -n "${SKIP_TAILSCALE:-}" ]; then
    url="${url:-http://localhost:8080}"
    warn "（測試模式）不裝 Tailscale，網址先用 $url"
  else
    if ! command -v tailscale >/dev/null 2>&1; then
      info "安裝 Tailscale"
      retry 3 bash -c 'curl -fsSL https://tailscale.com/install.sh | sh' \
        || die "安裝 Tailscale 失敗（在中國偶爾連不上 tailscale.com）" "過幾分鐘再試一次；一直不行的話請看 docs/deploy/self-host.md 的「Tailscale 裝不起來」。"
    fi
    [ -z "${SKIP_SYSTEMD:-}" ] && systemctl enable --now tailscaled >/dev/null 2>&1 || true
    if [ "$(tailscale status --json 2>/dev/null | jq -r .BackendState)" != Running ]; then
      say ""
      say "${C_B}現在要把這台伺服器加進你的 Tailscale（跟家裡音樂伺服器同一個帳號）：${C_0}"
      say "  1. 下面會出現一個 https://login.tailscale.com/... 的網址"
      say "  2. 用你自己電腦或手機的瀏覽器打開它（可以直接選取複製），登入 Tailscale、按 Connect"
      say "  3. 回到這裡，等它自己繼續（不用按任何鍵）"
      say ""
      tailscale up --hostname="${TS_HOSTNAME:-warmth}" </dev/tty \
        || die "Tailscale 登入沒有完成" "重新執行安裝指令，再打開新的登入網址一次。"
    fi
    local dns; dns=$(tailscale status --json | jq -r '.Self.DNSName' | sed 's/\.$//')
    [ -n "$dns" ] && [ "$dns" != null ] || die "拿不到這台機器的 Tailscale 網址" "在 Tailscale 管理頁（login.tailscale.com/admin/dns）確認有打開 MagicDNS 和 HTTPS Certificates。"
    url="https://$dns"
    ok "Tailscale 已連上：$url"
  fi
  url="${url%/}"
  env_set PUBLIC_URL "$url" "$conf"
  WARMTH_ORIGIN="$url"
}

rand_hex() { openssl rand -hex "$1"; }
rand_b64() { openssl rand -base64 "$1" | tr -d '\n'; }
b64url() { openssl enc -base64 -A | tr '+/' '-_' | tr -d '='; }
jwt_hs256() {  # jwt_hs256 secret payload
  local h p s
  h=$(printf '%s' '{"alg":"HS256","typ":"JWT"}' | b64url)
  p=$(printf '%s' "$2" | b64url)
  s=$(printf '%s' "$h.$p" | openssl dgst -binary -sha256 -hmac "$1" | b64url)
  printf '%s.%s.%s' "$h" "$p" "$s"
}

s6_config() {
  stepn 6 "產生設定和金鑰（只在這台伺服器上產生，不會上傳到任何地方）"
  local env="$STACK/.env" conf="$CONF/install.conf"
  # 官方 Supabase 檔案、我們的疊加設定：每次都更新成倉庫裡的版本（資料庫資料、上傳的檔案不會動）
  mkdir -p "$STACK/volumes"
  cp "$SERVER_DIR/supabase/docker-compose.yml" "$STACK/docker-compose.yml"
  cp "$SERVER_DIR/compose.warmth.yml" "$STACK/compose.warmth.yml"
  cp -R "$SERVER_DIR/supabase/volumes/." "$STACK/volumes/"

  if [ ! -f "$env" ]; then
    info "第一次安裝：產生資料庫密碼、JWT 金鑰、anon／service 金鑰"
    cp "$SERVER_DIR/supabase/env.example" "$env"
    chmod 600 "$env"
    local jwt iat exp
    jwt=$(rand_b64 30); iat=$(date +%s); exp=$((iat + 10 * 365 * 24 * 3600))
    env_set POSTGRES_PASSWORD "$(rand_hex 16)" "$env"
    env_set JWT_SECRET "$jwt" "$env"
    env_set ANON_KEY "$(jwt_hs256 "$jwt" "{\"role\":\"anon\",\"iss\":\"supabase\",\"iat\":$iat,\"exp\":$exp}")" "$env"
    env_set SERVICE_ROLE_KEY "$(jwt_hs256 "$jwt" "{\"role\":\"service_role\",\"iss\":\"supabase\",\"iat\":$iat,\"exp\":$exp}")" "$env"
    env_set DASHBOARD_PASSWORD "$(rand_hex 16)" "$env"
    env_set SECRET_KEY_BASE "$(rand_b64 48)" "$env"
    env_set REALTIME_DB_ENC_KEY "$(rand_hex 8)" "$env"
    env_set VAULT_ENC_KEY "$(rand_hex 16)" "$env"
    env_set PG_META_CRYPTO_KEY "$(rand_b64 24)" "$env"
    env_set LOGFLARE_PUBLIC_ACCESS_TOKEN "$(rand_hex 24)" "$env"
    env_set LOGFLARE_PRIVATE_ACCESS_TOKEN "$(rand_hex 24)" "$env"
    env_set S3_PROTOCOL_ACCESS_KEY_ID "$(rand_hex 16)" "$env"
    env_set S3_PROTOCOL_ACCESS_KEY_SECRET "$(rand_hex 32)" "$env"
    env_set MINIO_ROOT_PASSWORD "$(rand_hex 16)" "$env"
    env_set POOLER_TENANT_ID "warmth" "$env"
    # 沒設寄信服務之前：註冊直接通過（不寄確認信）；設了 SMTP 之後 secrets.sh 會改回要驗證
    env_set ENABLE_EMAIL_AUTOCONFIRM true "$env"
    env_set SMTP_HOST "" "$env"; env_set SMTP_USER "" "$env"; env_set SMTP_PASS "" "$env"
  else
    ok "金鑰已經產生過，保留原本的（不會讓已登入的人被登出）"
    # 官方範本新增的設定項目補進來（不改已經有的值）
    local k
    while IFS= read -r k; do
      grep -q "^$k=" "$env" || grep "^$k=" "$SERVER_DIR/supabase/env.example" >>"$env"
    done < <(grep -oE '^[A-Z0-9_]+' "$SERVER_DIR/supabase/env.example" | sort -u)
  fi

  # 每次都更新：網址相關（Tailscale 網址可能換了）
  local url="$WARMTH_ORIGIN"
  env_set COMPOSE_FILE "docker-compose.yml:compose.warmth.yml" "$env"
  env_set SUPABASE_PUBLIC_URL "$url/sb" "$env"
  env_set API_EXTERNAL_URL "$url/sb/auth/v1" "$env"
  env_set SITE_URL "$url/" "$env"
  # 信裡連結的路徑：Auth 會把它當「從網域根目錄算起」的路徑，所以要自己加上 /sb（實測少了會變成 404）
  local p
  for p in CONFIRMATION INVITE RECOVERY EMAIL_CHANGE; do env_set "MAILER_URLPATHS_$p" '"/sb/auth/v1/verify"' "$env"; done
  env_set ADDITIONAL_REDIRECT_URLS "$url/**,$url/intro/**,http://localhost:*/**,http://127.0.0.1:*/**" "$env"
  env_set API_GW_HTTP_PORT "127.0.0.1:8000" "$env"           # Supabase 閘道只開給本機（後台 Studio 用 SSH 通道看）
  env_set KONG_HTTP_PORT "127.0.0.1:8000" "$env"
  env_set ENABLE_PHONE_SIGNUP false "$env"                    # 手機號登入（簡訊）自架版先不開
  env_set STUDIO_DEFAULT_ORGANIZATION "餘溫" "$env" 1
  env_set STUDIO_DEFAULT_PROJECT "餘溫自架版" "$env" 1
  env_set WARMTH_APP_DIR "$APP" "$env"
  env_set WARMTH_CONF_DIR "$CONF" "$env"
  env_set WARMTH_ORIGIN "$url" "$env"
  env_set WARMTH_HTTP_BIND "${WARMTH_HTTP_BIND:-127.0.0.1:8080}" "$env"
  env_set IMGPROXY_IMAGE "$(env_get IMGPROXY_IMAGE "$conf")" "$env"
  env_set FUNCTIONS_MEMORY_LIMIT "1g" "$env"

  # 函式的秘密、音樂伺服器的金鑰（權限 600，只有 root 讀得到）
  [ -f "$CONF/functions.env" ] || { printf '# 餘溫 Edge Functions 的秘密（sudo warmth secrets 修改）\n' >"$CONF/functions.env"; }
  if [ ! -f "$CONF/ncm.env" ]; then
    printf '# 音樂伺服器：登入通行證的加密金鑰（換掉＝大家要重新掃碼）\nNCM_TOKEN_KEY=%s\n' "$(rand_hex 32)" >"$CONF/ncm.env"
  fi
  chmod 600 "$CONF/functions.env" "$CONF/ncm.env" "$env"

  write_site_config
  ok "設定檔在 $STACK/.env、$CONF/（只有 root 看得到）"
}

# 前端設定：從伺服器打開網站時改連自架後端；github.io 讀的是倉庫原本的檔案，照舊連雲端
write_site_config() {
  local url anon out="$CONF/site/yowen-auth-config.js"
  url=$(env_get WARMTH_ORIGIN "$STACK/.env"); anon=$(env_get ANON_KEY "$STACK/.env")
  mkdir -p "$CONF/site/ncm_web"
  sed -E \
    -e "s#^([[:space:]]*supabaseUrl:[[:space:]]*)\"[^\"]*\"#\\1\"$url/sb\"#" \
    -e "s#^([[:space:]]*supabasePublishableKey:[[:space:]]*)\"[^\"]*\"#\\1\"$anon\"#" \
    -e "s#^([[:space:]]*siteUrl:[[:space:]]*)\"[^\"]*\"#\\1\"$url\"#" \
    -e "s#^([[:space:]]*phoneEnabled:[[:space:]]*)true#\\1false#" \
    "$APP/yowen-auth-config.js" >"$out.new"
  grep -q "supabaseUrl: \"$url/sb\"" "$out.new" && grep -q "$anon" "$out.new" \
    || die "產生前端設定失敗（yowen-auth-config.js 的格式跟預期不一樣）" "請幫你的人看一下 deploy/server/install.sh 的 write_site_config。"
  sed -i "1i /* 這份是伺服器產生的（deploy/server/install.sh）：從 $url 打開網站時連自架後端。github.io 用的是倉庫裡的原檔。 */" "$out.new"
  mv "$out.new" "$out"
  printf '/* 伺服器產生（deploy/server/install.sh）：音樂改連這台伺服器的 /music */\nwindow.WARMTH_NCM_PUBLIC_CONFIG = Object.freeze({\n  apiBase: "%s/music"\n});\n' "$url" \
    >"$CONF/site/ncm_web/public-config.js"
  chmod 755 "$CONF/site" "$CONF/site/ncm_web"; chmod 644 "$out" "$CONF/site/ncm_web/public-config.js"
}

s7_secrets() {
  stepn 7 "輸入官方對話服務的秘密、寄信設定"
  if [ -z "$(env_get WARMTH_LLM_KEY "$CONF/functions.env")" ]; then
    bash "$SERVER_DIR/secrets.sh" --first
  else
    ok "已經設定過（要修改：sudo warmth secrets）"
  fi
}

s8_start() {
  stepn 8 "下載映像並啟動（第一次約 10 GB，30Mbps 大概 15～40 分鐘，請耐心等）"
  # 只下載這台還沒有的映像（版本是釘死的，有了就不用再問 Docker Hub，也比較不會碰到下載次數限制）
  local svc img missing=""
  while read -r svc img; do
    [ "$svc" = ncm ] && continue
    docker image inspect "$img" >/dev/null 2>&1 || missing="$missing $svc"
  done < <(dc config --format json | jq -r '.services | to_entries[] | "\(.key) \(.value.image)"')
  if [ -n "$missing" ]; then
    info "要下載的：$missing"
    # shellcheck disable=SC2086
    retry 3 dc pull $missing \
      || die "下載映像失敗" "多半是網路：重新執行一次（下載到一半的會接著下載）；還是不行就換一個加速站：REGISTRY_MIRRORS=https://你的加速網址。"
  fi
  ok "映像都下載好了"
  # 建置與啟動的詳細訊息很多，寫進紀錄檔；失敗才把最後幾行印出來
  local clog="$LOGDIR/compose.log"
  info "建置音樂伺服器、啟動所有服務（詳細訊息在 $clog）"
  retry 2 dc build -q ncm >>"$clog" 2>&1 \
    || { tail -n 15 "$clog" >&2; die "建置音樂伺服器失敗" "重新執行一次；把上面的訊息截圖給幫你的人看。"; }
  dc up -d --remove-orphans >>"$clog" 2>&1 \
    || { tail -n 15 "$clog" >&2; die "啟動失敗" "執行 sudo warmth status 看是哪一個服務有問題。"; }
  info "等資料庫啟動"
  wait_db || die "資料庫一直沒有啟動" "執行 sudo warmth logs db 看原因。"
  ok "服務都啟動了"
}

s9_schema() {
  stepn 9 "建立資料表（套用倉庫裡全部的資料庫遷移）"
  bash "$SERVER_DIR/apply-migrations.sh" || die "資料庫遷移失敗" "上面有出錯的檔名與原因；修好後再執行一次。"
  # 函式重新啟動，讀到最新的秘密
  dc up -d --force-recreate functions >/dev/null 2>&1 || true
}

# warmth 指令與每日備份排程（一律用 bash 執行腳本：更新時 git 會重設檔案權限，不依賴「可執行」標記）
install_shortcuts() {
  rm -f /usr/local/bin/warmth
  printf '#!/bin/bash\n# 餘溫自架版的管理指令（安裝程式產生）\nexec bash %s/warmth.sh "$@"\n' "$SERVER_DIR" >/usr/local/bin/warmth
  chmod 755 /usr/local/bin/warmth
  cat >/etc/cron.d/warmth-backup <<EOF
# 餘溫：每天凌晨 3:17 備份資料庫到 $BACKUPS（保留 7 天）
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
17 3 * * * root bash $SERVER_DIR/backup.sh >>$LOGDIR/backup.log 2>&1
EOF
  chmod 644 /etc/cron.d/warmth-backup
}

s10_finish() {
  stepn 10 "開啟公開網址、每日備份、健康檢查"
  install_shortcuts
  [ -z "${SKIP_SYSTEMD:-}" ] && systemctl enable --now cron >/dev/null 2>&1 || true
  ok "每日備份排程：每天 03:17，保留 7 天（指令：sudo warmth backup 可以立刻備份一次）"

  if [ -z "${SKIP_TAILSCALE:-}" ]; then
    if ! tailscale funnel status 2>/dev/null | grep -q "127.0.0.1:8080"; then
      say ""
      say "${C_B}打開公開網址（Funnel）：${C_0}如果下面出現一個網址說要「enable Funnel」，用瀏覽器打開它、按同意，回來等它繼續。"
      tailscale funnel --bg 8080 </dev/tty || die "Funnel 沒有打開" "到 Tailscale 管理頁允許這台機器使用 Funnel（docs/deploy/self-host.md「Funnel 打不開」），再執行一次。"
    fi
    ok "公開網址已開啟"
  fi

  info "等所有服務準備好（最多 3 分鐘）"
  local i
  for i in $(seq 1 36); do
    curl -fsS -m 5 -o /dev/null "http://127.0.0.1:8080/sb/auth/v1/health" -H "apikey: $(env_get ANON_KEY "$STACK/.env")" 2>/dev/null && break
    sleep 5
  done
  wait_started 120 || true
  bash "$SERVER_DIR/status.sh" || true

  say ""
  say "${C_G}${C_B}安裝完成！${C_0}"
  say "  網址：${C_B}$WARMTH_ORIGIN${C_0}"
  say "  下一步："
  say "    1. 先打開上面的網址看看網站，註冊一個測試帳號試試聊天"
  say "    2. 要把雲端的帳號和資料搬過來：sudo warmth migrate --check（只檢查、不寫入），沒問題再 sudo warmth migrate"
  say "    3. 以後更新：sudo warmth update；檢查狀態：sudo warmth status"
  say "  雲端照常運作；github.io 的網站還是連雲端。說明：docs/deploy/self-host.md"
}

if [ "${WARMTH_STAGE:-}" = 2 ]; then
  main "$@"
else
  bootstrap "$@"
fi
