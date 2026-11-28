# 餘溫 WARMTH × 網易雲「一起聽」雲端部署
# 播放器＋點歌 MCP 來自 Anko3o/music-mcp-netease（CC BY-NC-SA 4.0，基於 eryu © Evelyn & River），
# 建置時直接從上游抓固定版本，本資料夾只放部署設定。禁止商用。
FROM caddy:2-alpine AS caddy

FROM python:3.12-slim
ARG UPSTREAM=https://github.com/Anko3o/music-mcp-netease.git
ARG REF=06e5a258a897ce497dabcba79c55a5252fbfd2fd
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates ffmpeg \
 && rm -rf /var/lib/apt/lists/*
RUN git init -q /app && cd /app \
 && git remote add origin "$UPSTREAM" \
 && git fetch -q --depth 1 origin "$REF" \
 && git checkout -q FETCH_HEAD \
 && rm -rf .git screenshots
# 「AI 耳朵」聽感分析（可選件）需要 numpy；有 Pillow 才會畫 PNG 歌曲卡（沒有就退 SVG）
RUN pip install --no-cache-dir numpy pillow
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
COPY start.sh embed_patch.py /opt/warmth/
RUN chmod +x /opt/warmth/start.sh && mkdir -p /app/server/data
WORKDIR /app
ENV PORT=10000 MUSIC_TZ_OFFSET=8 PYTHONUNBUFFERED=1
EXPOSE 10000
CMD ["/opt/warmth/start.sh"]
