# syntax=docker/dockerfile:1
# 餘溫唱歌服務的容器。疊在 AI-RVC（mason369/AI-RVC v1.7.0，MIT）的官方容器上：
#   AI-RVC 的容器已經有 Python 3.10、torch、demucs、faiss、fairseq、ffmpeg，以及固定版本的 RVC 官方原始碼（MIT）。
#   這裡再加：VoxCPM（OpenBMB，Apache-2.0；只有 GPU 版）、RVC 訓練要的 tensorboard／matplotlib、我們自己的服務程式。
# 第三方的程式碼、模型都不在這個倉庫裡：AI-RVC 的容器由 install.sh 從固定的 tag 建（或下載官方映像），模型由 prepare.py 在第一次啟動時下載並核對雜湊。
#
#   GPU：docker compose build            （AIRVC_IMAGE 預設 warmth-airvc:1.7.0-cuda）
#   CPU：docker compose -f docker-compose.cpu.yml build
ARG AIRVC_IMAGE=warmth-airvc:1.7.0-cuda
FROM ${AIRVC_IMAGE}

ARG VARIANT=cuda
ARG VOXCPM_VERSION=2.0.3
ARG TORCH_VERSION=2.11.0
ARG TORCHAUDIO_VERSION=2.11.0
USER root

# RVC 官方訓練程式（train.py）要用、AI-RVC 只做推論所以沒裝的兩個套件。
# -c：AI-RVC 映像裡已經裝好的套件版本一個都不動（避免把它的 torch／numpy 換掉）
RUN --mount=type=cache,target=/root/.cache/pip \
    if [ "$VARIANT" = cuda ]; then \
      grep -v -E '^(-e |.* @ )' /opt/ai-rvc/python-packages.txt > /tmp/keep.txt && \
      /opt/venv/bin/pip install -c /tmp/keep.txt "tensorboard==2.22.0" "matplotlib==3.11.2" && rm /tmp/keep.txt; \
    fi

# VoxCPM 放在自己的 Python 環境（跟 AI-RVC 的 transformers 等版本分開）。CPU 版不能練聲音，所以不裝。
RUN --mount=type=cache,target=/root/.cache/pip \
    if [ "$VARIANT" = cuda ]; then \
      python -m venv /opt/voxcpm && \
      /opt/voxcpm/bin/pip install --extra-index-url https://download.pytorch.org/whl/cu128 \
        "torch==${TORCH_VERSION}+cu128" "torchaudio==${TORCHAUDIO_VERSION}+cu128" "voxcpm==${VOXCPM_VERSION}"; \
    fi

COPY --chown=1000:1000 server.py prepare.py entrypoint.sh requirements.txt /srv/sing/
COPY --chown=1000:1000 workers /srv/sing/workers
COPY --chown=1000:1000 sentences /srv/sing/sentences
RUN chmod 755 /srv/sing/entrypoint.sh && mkdir -p /data/sing && chown -R 1000:1000 /data

ENV SING_DATA=/data/sing \
    AIRVC_ROOT=/app AIRVC_PY=/opt/venv/bin/python VOXCPM_PY=/opt/voxcpm/bin/python \
    RVC_TRAIN_SRC=/app/_official_rvc_runtime/7ef19867780cf703841ebafb565a4e47d1ea86ff \
    HF_HOME=/data/cache/huggingface TORCH_HOME=/data/cache/torch XDG_CACHE_HOME=/data/cache \
    SING_VARIANT=$VARIANT PYTHONUNBUFFERED=1 PYTHONIOENCODING=utf-8

USER 1000:1000
WORKDIR /srv/sing
VOLUME ["/data"]
EXPOSE 8790
HEALTHCHECK --interval=60s --timeout=10s --start-period=30m --retries=3 \
  CMD ["/opt/venv/bin/python", "-c", "import os,urllib.request as u; u.urlopen(u.Request('http://127.0.0.1:8790/health', headers={'Authorization': 'Bearer ' + os.environ['SING_TOKEN']}), timeout=8)"]
ENTRYPOINT ["/usr/bin/tini", "--", "/srv/sing/entrypoint.sh"]
