#!/usr/bin/env bash
# =====================================================================
#  餘溫 WARMTH：唱歌服務（一鍵安裝）——讓 AI 角色唱歌
#
#  在「有 NVIDIA 顯示卡的電腦」上貼這一行（Ubuntu／Debian，或 Windows 的 WSL2 Ubuntu）：
#    curl -fsSL https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/main/tools/sing-server/install.sh | sudo bash
#
#  會做：裝 Docker（和 NVIDIA 的容器工具）→ 下載固定版本的 AI-RVC 建好容器 → 設定服務密碼
#        → 啟動並下載模型 → （選擇）用 Tailscale 讓你的手機連得到。可以重複執行：做過的會跳過，密碼不會被換掉。
#  白話說明：tools/sing-server/README.md
#
#  進階（一般不用管）：
#    SING_MODE=gpu|cpu                 強制用顯示卡版／CPU 版（預設自動偵測）
#    GH_PROXY=https://某個GitHub加速/   GitHub 連不上時，下載倉庫和 AI-RVC 改走這個前綴
#    HF_ENDPOINT=https://hf-mirror.com 模型下載改走 Hugging Face 的鏡像（中國大陸）
#    SING_TAILSCALE=serve|funnel|skip  不問，直接選「只有我的裝置／公開網址／先不要」
#    WARMTH_NONINTERACTIVE=1           不問問題（密碼自動產生）
#    SKIP_SYSTEMD=1                    不呼叫 systemctl（容器裡測試用）
# =====================================================================
set -Eeuo pipefail

REPO_URL_DEFAULT="https://github.com/watermelon0307/watermelon0307.github.io.git"
AIRVC_URL="https://github.com/mason369/AI-RVC.git"
AIRVC_TAG="v1.7.0"
AIRVC_COMMIT="baf52a116f8ba2351125108a83773be81f37e5cf"     # v1.7.0 這個 tag 指的 commit（MIT）；對不上就不用

# ---------- 第一段：抓倉庫，交給倉庫裡的同一支腳本繼續（跟 deploy/server/install.sh 同一個做法） ----------
bootstrap() {
  local home="${SING_HOME:-/opt/warmth-sing}" app url branch
  app="$home/app"; branch="${WARMTH_BRANCH:-main}"; url="${WARMTH_REPO_URL:-$REPO_URL_DEFAULT}"
  [ -n "${GH_PROXY:-}" ] && url="${GH_PROXY%/}/${url}"
  [ "$(id -u)" = 0 ] || { echo "✗ 要用管理員身分執行：在指令前面加上 sudo（例如 curl ... | sudo bash）" >&2; exit 1; }
  echo "【準備】餘溫唱歌服務安裝程式"
  if ! command -v git >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
    echo "  · 先安裝 git 和 curl"
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq && apt-get install -y -qq git curl ca-certificates jq >/dev/null \
      || { echo "✗ 安裝 git／curl 失敗：確認這台電腦能上網，再貼一次同一行指令。" >&2; exit 1; }
  fi
  mkdir -p "$home"
  if [ -d "$app/.git" ]; then
    git -C "$app" fetch --depth 1 origin "$branch" && git -C "$app" reset -q --hard FETCH_HEAD || echo "  ! 倉庫更新失敗，先用現有的版本繼續" >&2
  else
    echo "  · 下載餘溫的倉庫（約 200MB）"
    git clone -q --depth 1 --branch "$branch" "$url" "$app.tmp" || { rm -rf "$app.tmp"; echo "✗ 從 GitHub 下載失敗。可以加上 GitHub 加速再試：curl ... | sudo GH_PROXY=https://ghfast.top/ bash" >&2; exit 1; }
    mv "$app.tmp" "$app"
  fi
  local tty=/dev/null
  { : </dev/tty; } 2>/dev/null && tty=/dev/tty
  SING_STAGE=2 SING_HOME="$home" exec bash "$app/tools/sing-server/install.sh" "$@" <"$tty"
}
[ "${SING_STAGE:-1}" = 2 ] || bootstrap "$@"

# ---------- 第二段：真的安裝 ----------
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
# 共用的小工具（say、ok、warn、die、ask、ask_secret、env_get、env_set、retry）：跟自架主機同一套
# shellcheck source=../../deploy/server/lib.sh
. "$REPO/deploy/server/lib.sh"
SH="${SING_HOME:-/opt/warmth-sing}"
SRV="$SH/server"                  # compose 工作資料夾：程式＋.env（密碼，權限 600）
ENVF="$SRV/.env"
TOTAL=7
stepn() { step "第 $1 步／共 $TOTAL 步" "$2"; }
need_root
trap 'bad "第 ${BASH_LINENO[0]} 行出錯了"; say "  修好之後，再貼一次同一行安裝指令就好（做過的步驟會自動跳過）。"' ERR

# 1. 系統與顯示卡
stepn 1 "檢查這台電腦"
[ "$(uname -m)" = x86_64 ] || die "目前只支援 64 位元的 Intel／AMD 電腦（x86_64）" "Mac、樹莓派這類 ARM 機器跑不動這套模型。"
WSL=0; grep -qi microsoft /proc/version 2>/dev/null && WSL=1 && info "偵測到 Windows 的 WSL2"
MODE="${SING_MODE:-}"
if [ -z "$MODE" ]; then
  if command -v nvidia-smi >/dev/null 2>&1 && nvidia-smi -L >/dev/null 2>&1; then MODE=gpu; else MODE=cpu; fi
fi
if [ "$MODE" = gpu ]; then
  GPU=$(nvidia-smi --query-gpu=name,memory.total --format=csv,noheader 2>/dev/null | head -1 || true)
  ok "顯示卡：${GPU:-（讀不到型號）}"
  MEM=$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits 2>/dev/null | head -1 | tr -dc 0-9 || echo 0)
  if [ "${MEM:-0}" -gt 0 ] && [ "$MEM" -lt 7500 ]; then
    warn "顯示卡記憶體 $((MEM / 1024)) GB 偏少：唱歌可以；練聲音會改用比較省的 VoxCPM1.5（建議 8 GB 以上）"
    VOXV=VoxCPM1.5
  fi
else
  warn "沒有偵測到 NVIDIA 顯示卡（或驅動程式沒裝好），改裝「純 CPU 版」："
  say  "    ・只能用「匯入的 RVC 模型」唱歌，而且很慢（一首 4 分鐘的歌大約 15～40 分鐘）"
  say  "    ・不能練聲音（CPU 練一個聲音要好幾天）"
  say  "  有 NVIDIA 顯示卡的話：先裝好驅動程式（Ubuntu：sudo ubuntu-drivers install，重開機），再貼一次安裝指令。"
  yes_no "還是要先裝 CPU 版嗎？" y || die "先不裝" "裝好顯示卡驅動後再貼一次同一行指令。"
fi
FREE=$(df -BG --output=avail "$(dirname "$SH")" | tail -1 | tr -dc 0-9)
NEED=$([ "$MODE" = gpu ] && echo 40 || echo 20)
[ "${FREE:-0}" -ge "$NEED" ] || die "硬碟空間不夠：要 ${NEED} GB 以上（現在剩 ${FREE} GB）" "清出空間再試。模型和容器加起來很大。"
ok "硬碟還有 ${FREE} GB"

# 2. Docker（＋NVIDIA Container Toolkit）
stepn 2 "安裝 Docker"
if ! command -v docker >/dev/null 2>&1; then
  [ "$WSL" = 1 ] && warn "在 WSL2 裡建議用 Windows 的 Docker Desktop（設定 → Resources → WSL integration 打開這個 Ubuntu）；這裡先幫你裝 Linux 版的 Docker。"
  retry 3 bash -c 'curl -fsSL https://get.docker.com | sh' || { export DEBIAN_FRONTEND=noninteractive; apt-get install -y -qq docker.io docker-compose-v2 >/dev/null; } \
    || die "裝不起來 Docker" "照 https://docs.docker.com/engine/install/ 手動安裝後，再貼一次同一行指令。"
fi
[ -z "${SKIP_SYSTEMD:-}" ] && systemctl enable --now docker >/dev/null 2>&1 || true
docker info >/dev/null 2>&1 || die "Docker 沒有在跑" "執行 sudo systemctl start docker（WSL2 用 Docker Desktop 的話，先打開 Docker Desktop）。"
docker compose version >/dev/null 2>&1 || die "缺少 docker compose" "裝 docker-compose-plugin 後再試。"
ok "Docker 好了"
if [ "$MODE" = gpu ] && ! docker info 2>/dev/null | grep -qi nvidia; then
  if [ "$WSL" = 1 ] && docker info 2>/dev/null | grep -qi "Docker Desktop"; then
    ok "Docker Desktop 會自己接上顯示卡"
  else
    info "安裝 NVIDIA Container Toolkit（讓容器用得到顯示卡）"
    export DEBIAN_FRONTEND=noninteractive
    curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey | gpg --dearmor --yes -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg \
      && curl -fsSL https://nvidia.github.io/libnvidia-container/stable/deb/nvidia-container-toolkit.list \
         | sed 's#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#' >/etc/apt/sources.list.d/nvidia-container-toolkit.list \
      && apt-get update -qq && apt-get install -y -qq nvidia-container-toolkit >/dev/null \
      && nvidia-ctk runtime configure --runtime=docker >/dev/null \
      || die "NVIDIA Container Toolkit 裝不起來" "照 https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html 手動安裝，再貼一次同一行指令。"
    [ -z "${SKIP_SYSTEMD:-}" ] && systemctl restart docker
    ok "NVIDIA Container Toolkit 好了"
  fi
fi

# 3. AI-RVC 的容器（固定 v1.7.0）：先試官方映像，下載不到就從原始碼建
VAR=$([ "$MODE" = gpu ] && echo cuda || echo cpu)
AIMG="warmth-airvc:1.7.0-$VAR"
stepn 3 "準備 AI-RVC（RVC 唱歌引擎，MIT）"
if docker image inspect "$AIMG" >/dev/null 2>&1; then
  ok "已經有 $AIMG"
elif docker pull -q "ghcr.io/mason369/ai-rvc:1.7.0-$VAR" >/dev/null 2>&1; then
  docker tag "ghcr.io/mason369/ai-rvc:1.7.0-$VAR" "$AIMG"
  ok "下載了 AI-RVC 官方映像（ghcr.io/mason369/ai-rvc:1.7.0-$VAR）"
else
  info "官方映像下載不到，改從原始碼建（20～60 分鐘，大部分時間在下載 PyTorch）"
  src="$SH/ai-rvc-$AIRVC_TAG"; u="$AIRVC_URL"; [ -n "${GH_PROXY:-}" ] && u="${GH_PROXY%/}/$u"
  [ -d "$src/.git" ] || retry 3 git clone -q --depth 1 --branch "$AIRVC_TAG" "$u" "$src" || die "下載 AI-RVC 失敗" "加上 GH_PROXY=https://ghfast.top/ 再試。"
  got=$(git -C "$src" rev-parse HEAD)
  [ "$got" = "$AIRVC_COMMIT" ] || die "AI-RVC 的版本跟預期的不一樣（$got）" "可能被改過：刪掉 $src 再試一次；一直這樣請回報。"
  (cd "$src" && docker build -t "$AIMG" --build-arg VARIANT="$VAR" --build-arg VERSION=1.7.0 --build-arg REVISION="$AIRVC_COMMIT" .) \
    || die "建 AI-RVC 容器失敗" "多半是網路：再貼一次同一行指令（下載過的會留著）。"
  ok "建好 $AIMG"
fi

# 4. 唱歌服務的容器
stepn 4 "建唱歌服務的容器（第一次 10～20 分鐘）"
mkdir -p "$SRV"
rsync -a --delete --exclude .env --exclude data "$HERE/" "$SRV/" 2>/dev/null || { find "$SRV" -mindepth 1 -maxdepth 1 ! -name .env ! -name data -exec rm -rf {} +; cp -a "$HERE/." "$SRV/"; }
CF="docker-compose.yml"; [ "$MODE" = cpu ] && CF="docker-compose.cpu.yml"
touch "$ENVF"; chmod 600 "$ENVF"
env_set COMPOSE_FILE "$CF" "$ENVF"
env_set AIRVC_IMAGE "$AIMG" "$ENVF"
[ -n "${VOXV:-}" ] && [ -z "$(env_get VOXCPM_VARIANT "$ENVF")" ] && env_set VOXCPM_VARIANT "$VOXV" "$ENVF"
[ -n "${HF_ENDPOINT:-}" ] && env_set HF_ENDPOINT "$HF_ENDPOINT" "$ENVF"
(cd "$SRV" && SING_TOKEN=build docker compose build) || die "建容器失敗" "多半是網路（下載 VoxCPM、PyTorch）：再貼一次同一行指令。"
ok "容器建好了"

# 5. 服務密碼（只存在這台電腦的 $ENVF，權限 600；不會上傳到任何地方）
stepn 5 "服務密碼"
if [ -n "$(env_get SING_TOKEN "$ENVF")" ]; then
  ok "已經設過密碼（要換：sudo warmth-sing password）"
else
  say "App 要用這個密碼才能叫這台電腦唱歌。直接按 Enter 會自動產生一組很長的密碼（推薦）。"
  pw=$(ask_secret "自己設定密碼（至少 12 個字）")
  if [ -z "$pw" ]; then
    pw=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28)
    GENPW=1
  fi
  [ "${#pw}" -ge 12 ] || die "密碼太短（至少 12 個字）" "再貼一次同一行指令重新設定。"
  case "$pw" in *[\'\"\ \\]*) die "密碼裡不要有空白、引號或反斜線" "再貼一次同一行指令重新設定。" ;; esac
  env_set SING_TOKEN "$pw" "$ENVF" 1
  unset pw
  ok "密碼存好了（只在這台電腦的 $ENVF）"
fi

# 6. 啟動（第一次會下載模型：GPU 版約 6 GB、CPU 版約 1 GB）
stepn 6 "啟動，第一次會下載模型"
(cd "$SRV" && docker compose up -d) || die "啟動失敗" "執行 sudo warmth-sing logs 看原因。"
info "等服務好（下載模型要一段時間；可以另開視窗執行 sudo warmth-sing logs 看進度）"
tok=$(env_get SING_TOKEN "$ENVF"); PORT=$(env_get SING_PORT "$ENVF"); PORT="${PORT:-8790}"
for _ in $(seq 1 360); do
  if curl -fsS -m 5 -H @- "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 <<<"Authorization: Bearer $tok"; then UP=1; break; fi
  sleep 10
done
unset tok
[ "${UP:-0}" = 1 ] || die "等了一小時服務還沒好" "執行 sudo warmth-sing logs 看卡在哪（多半是模型下載太慢：設 HF_ENDPOINT=https://hf-mirror.com 再試）。"
ok "唱歌服務在 http://127.0.0.1:$PORT 跑起來了"
ln -sf "$SRV/sing.sh" /usr/local/bin/warmth-sing; chmod 755 "$SRV/sing.sh"
env_set SING_REPO "$REPO" "$ENVF"

# 7. 讓手機連得到（Tailscale）
stepn 7 "讓你的手機連得到（Tailscale）"
choice="${SING_TAILSCALE:-}"
if [ -z "$choice" ]; then
  say "  1) 只有我的裝置（最安全）：手機也裝 Tailscale App、登入同一個帳號"
  say "  2) 公開網址：手機不用裝 Tailscale；任何人都連得到網址，靠服務密碼擋（Tailscale Funnel）"
  say "  3) 先不要（之後執行 sudo warmth-sing tailscale）"
  case "$(ask "請輸入 1、2 或 3" 1)" in 2) choice=funnel ;; 3) choice=skip ;; *) choice=serve ;; esac
fi
if [ "$choice" = skip ]; then
  warn "先不設定。之後執行：sudo warmth-sing tailscale"
else
  bash "$SRV/sing.sh" tailscale "$choice" || warn "Tailscale 沒有設定好，之後可以再執行 sudo warmth-sing tailscale"
fi

say ""
say "${C_G}${C_B}安裝完成！${C_0}"
say "接下來在餘溫 App：設定 → 連線與服務 → 唱歌服務，填："
say "  網址：$(bash "$SRV/sing.sh" url 2>/dev/null || echo '（執行 sudo warmth-sing url 查）')"
if [ "${GENPW:-0}" = 1 ]; then
  say "  密碼：執行 ${C_B}sudo warmth-sing password --show${C_0} 看（只在這台電腦的畫面上顯示；不要貼到聊天或截圖）"
else
  say "  密碼：你剛剛設定的那一組"
fi
say "按「測試連線」，出現綠色的「連上了」就好了。常用指令：sudo warmth-sing（看說明）"
