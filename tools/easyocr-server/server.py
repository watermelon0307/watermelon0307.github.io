"""
餘溫 WARMTH OS · 自建 OCR 後端（EasyOCR 的 HTTP 包裝）

EasyOCR 是 Python 函式庫、沒有內建 REST API，這支 FastAPI 把它包成一個端點，
而且講的是跟餘溫現有「後端辨識」一模一樣的格式，所以不用改客戶端：
到餘溫「設定 → AI 與語音 → 圖片文字辨識」，模式選「後端」，後端網址填這台的
  https://你的機器:8000/ocr
就能用。

端點
  GET  /health      後端活著嗎、載了哪些語言、用 GPU 還是 CPU
  POST /ocr         讀字，格式同餘溫後端：
                    收  { "image": base64 或 data:URL, "mime"?: "image/jpeg", "kind"?: "sticker"|"photo" }
                    回  { "text": "...", "engine": "easyocr", "ms": 123 }
                    出錯回  { "error": "...", "code": "..." }（與餘溫前端的錯誤處理相容）

環境變數
  EASYOCR_LANGS   辨識語言（逗號分隔），預設 ch_tra,en
                  ⚠ EasyOCR 不能把多個 CJK 混在一起：繁中=ch_tra、簡中=ch_sim、日=ja、韓=ko，
                    每種只能各自配 en。要同時支援多種 CJK 就跑多個這個服務、各用一個 port。
  EASYOCR_GPU     1（預設，自動偵測有無 CUDA）| 0 強制 CPU
  EASYOCR_ORIGINS 允許哪些網站的瀏覽器直接呼叫（CORS，逗號分隔），
                  預設 https://watermelon0307.github.io 與 localhost
  EASYOCR_MAX_MB  單張圖上限 MB（預設 8）

跑起來
  pip install -r requirements.txt
  uvicorn server:app --host 0.0.0.0 --port 8000
  # 有 GPU 才快；CPU 也能跑，一張圖約數秒
"""
import base64
import io
import os
import re
import threading
import time

import numpy as np
from PIL import Image
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

LANGS = [s.strip() for s in (os.environ.get("EASYOCR_LANGS") or "ch_tra,en").split(",") if s.strip()]
USE_GPU = (os.environ.get("EASYOCR_GPU") or "1").strip() not in ("0", "false", "False", "no")
ORIGINS = [o.strip().rstrip("/") for o in (os.environ.get("EASYOCR_ORIGINS") or
           "https://watermelon0307.github.io,http://localhost:8765,http://127.0.0.1:8765").split(",") if o.strip()]
MAX_BYTES = int(float(os.environ.get("EASYOCR_MAX_MB") or 8) * 1024 * 1024)

_reader = None
_lock = threading.Lock()   # 單張 GPU：一次只跑一張，不要併發搶顯存


def get_reader():
    global _reader
    if _reader is not None:
        return _reader
    with _lock:
        if _reader is None:
            import easyocr
            _reader = easyocr.Reader(LANGS, gpu=USE_GPU)
    return _reader


app = FastAPI(title="餘溫 EasyOCR")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["authorization", "apikey", "content-type", "x-client-info"],
    max_age=86400,
)


def err(status, code, message):
    return JSONResponse(status_code=status, content={"error": message, "code": code})


def decode_image(raw: str):
    """base64 或 data:URL → RGB numpy 陣列。"""
    s = (raw or "").strip()
    m = re.match(r"^data:[\w/+.-]+;base64,", s)
    if m:
        s = s[m.end():]
    s = re.sub(r"\s+", "", s)
    if not s:
        raise ValueError("沒有收到圖片")
    try:
        data = base64.b64decode(s, validate=False)
    except Exception:
        raise ValueError("圖片格式不對")
    if len(data) > MAX_BYTES:
        raise ValueError("圖片太大了")
    img = Image.open(io.BytesIO(data)).convert("RGB")
    return np.array(img)


def tidy(lines):
    out = []
    for ln in lines:
        t = re.sub(r"[ \t　]+", " ", str(ln or "")).strip()
        if t:
            out.append(t)
    return "\n".join(out)[:4000]


@app.get("/health")
def health():
    return {"ok": True, "ready": _reader is not None, "langs": LANGS,
            "device": "cuda" if USE_GPU else "cpu"}


@app.post("/ocr")
async def ocr(request: Request):
    t0 = time.time()
    try:
        body = await request.json()
    except Exception:
        body = None
    if not isinstance(body, dict) or not body.get("image"):
        return err(400, "bad_image", "沒有收到圖片")
    try:
        arr = decode_image(str(body.get("image")))
    except ValueError as e:
        msg = str(e)
        code = "too_big" if "太大" in msg else "bad_image"
        return err(413 if code == "too_big" else 400, code, msg)
    except Exception:
        return err(400, "bad_image", "圖片打不開")

    try:
        reader = get_reader()
        with _lock:
            # paragraph=True 把同一段的字併起來、保留閱讀順序；detail=0 只回文字
            lines = reader.readtext(arr, detail=0, paragraph=True)
    except Exception as e:
        return err(502, "upstream", "EasyOCR 讀字失敗：" + str(e)[:200])

    return JSONResponse(content={"text": tidy(lines), "engine": "easyocr",
                                 "ms": int((time.time() - t0) * 1000)},
                        headers={"Cache-Control": "no-store"})


# 也接受 POST /（有些人會把網址只填到根）
@app.post("/")
async def ocr_root(request: Request):
    return await ocr(request)
