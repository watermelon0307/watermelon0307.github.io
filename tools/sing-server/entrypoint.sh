#!/bin/sh
# 餘溫唱歌服務：容器啟動時跑的第一支程式
set -eu
if [ -z "${SING_TOKEN:-}" ] || [ "${#SING_TOKEN}" -lt 12 ]; then
  echo "✗ 沒有設定服務密碼 SING_TOKEN（至少 12 個字）：在主機上執行 warmth-sing password 設定，再 warmth-sing restart。" >&2
  exit 2
fi
# 1. AI-RVC 的資料夾與設定檔（/data/config.json 等）；用它自己的 entrypoint 初始化，不下載它的分離模型（我們用 demucs）
/opt/venv/bin/python /app/docker/entrypoint.py true
mkdir -p "$SING_DATA"
# 2. 下載模型（有了就跳過、會核對雜湊）。GPU 版預設 VoxCPM2；CPU 版不能練聲音，不下載 VoxCPM
if [ "${SING_SKIP_PREPARE:-0}" != 1 ]; then
  VAR="${VOXCPM_VARIANT:-}"
  [ -z "$VAR" ] && { [ "${SING_VARIANT:-cuda}" = cuda ] && VAR=VoxCPM2 || VAR=none; }
  /opt/venv/bin/python /srv/sing/prepare.py --data "$SING_DATA" --airvc /app --voxcpm "$VAR" \
    || echo "! 有模型沒下載成功：服務照樣啟動，App 的「測試連線」會說缺什麼。修好網路後執行 warmth-sing prepare。" >&2
fi
[ "${SING_VARIANT:-cuda}" = cpu ] && export SING_TRAIN="${SING_TRAIN:-0}"
# 3. 開服務（只聽容器內 8790；主機那一端預設只綁 127.0.0.1，外面要經過 Tailscale）
exec /opt/venv/bin/python -m uvicorn --app-dir /srv/sing server:app --host 0.0.0.0 --port 8790 \
  --proxy-headers --forwarded-allow-ips 127.0.0.1 --timeout-keep-alive 30
