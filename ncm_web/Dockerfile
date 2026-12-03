# 餘溫「雲端音樂」唯讀 API（ncm_web/cloud.py）：只用 Python 標準函式庫，不用裝任何套件
#   docker build -t warmth-ncm-api ncm_web
#   docker run -d --name warmth-ncm-api -p 8787:10000 --restart unless-stopped warmth-ncm-api
FROM python:3.12-alpine
RUN adduser -D -H app
WORKDIR /app
COPY server.py cloud.py ./
USER app
ENV PORT=10000 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD python3 -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:%s/health'%os.environ.get('PORT','10000'),timeout=4)" || exit 1
CMD ["python3", "cloud.py"]
