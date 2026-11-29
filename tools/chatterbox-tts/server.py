"""
餘溫 WARMTH OS · 自建 TTS API（Chatterbox 的 HTTP 包裝）

Chatterbox 本身沒有 REST API（官方只有 Python API 與 Gradio app），
這支 FastAPI 把它包成一個端點，讓餘溫的「聲音設定 → 自建 TTS」直接呼叫。

端點
  GET  /health                     後端活著嗎、載了哪個模型、取樣率
  GET  /voices                     有哪些可選的克隆聲線（voices/ 底下的 .wav）
  POST /tts                        合成語音，回 audio/wav
       JSON: {
         "text": "要念的字",       必填
         "voice": "rin",           選填：用 voices/rin.wav 做克隆；不填＝模型預設聲音
         "exaggeration": 0.5,      選填：情緒強度（預設 0.5）
         "cfg_weight": 0.5,        選填：表情豐富／語速快時調到約 0.3
         "language_id": "zh"       選填：多語模型才有意義（見 MODEL=multilingual）
       }
       也接受 multipart/form-data：text 欄位 + reference 檔案（當場上傳克隆音檔）

環境變數
  CHATTERBOX_MODEL   original（預設）| turbo | nano | multilingual
  CHATTERBOX_DEVICE  cuda（預設，自動偵測）| cpu | mps
  CHATTERBOX_API_KEY 設了就要求 Authorization: Bearer <key>（公開端點務必設）
  CHATTERBOX_ORIGINS 允許哪些網站的瀏覽器直接呼叫（逗號分隔），
                     預設 https://watermelon0307.github.io 與 localhost
  CHATTERBOX_VOICES  克隆音檔資料夾（預設 ./voices）；turbo／nano 一定要有參考音檔

跑起來
  pip install -r requirements.txt
  uvicorn server:app --host 0.0.0.0 --port 8000
  # 需要 GPU 才快；CPU 也能跑但一句話可能要數十秒
"""
import io
import os
import re
import threading

import torch
import torchaudio
from fastapi import FastAPI, HTTPException, Request, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, JSONResponse

MODEL_KIND = (os.environ.get("CHATTERBOX_MODEL") or "original").strip().lower()
API_KEY = (os.environ.get("CHATTERBOX_API_KEY") or "").strip()
VOICES_DIR = os.environ.get("CHATTERBOX_VOICES") or os.path.join(os.path.dirname(__file__), "voices")
ORIGINS = [o.strip().rstrip("/") for o in (os.environ.get("CHATTERBOX_ORIGINS") or
           "https://watermelon0307.github.io,http://localhost:8765,http://127.0.0.1:8765").split(",") if o.strip()]
MAX_CHARS = int(os.environ.get("CHATTERBOX_MAX_CHARS") or 1200)


def pick_device():
    want = (os.environ.get("CHATTERBOX_DEVICE") or "").strip().lower()
    if want:
        return want
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


DEVICE = pick_device()
_model = None
_lock = threading.Lock()   # 一次只跑一段：單張 GPU 不要併發搶顯存


def load_model():
    global _model
    if _model is not None:
        return _model
    with _lock:
        if _model is not None:
            return _model
        if MODEL_KIND == "multilingual":
            from chatterbox.mtl_tts import ChatterboxMultilingualTTS
            _model = ChatterboxMultilingualTTS.from_pretrained(device=DEVICE, t3_model="v3")
        elif MODEL_KIND in ("turbo", "nano"):
            from chatterbox.tts_turbo import ChatterboxTurboTTS
            _model = ChatterboxTurboTTS.from_pretrained(device=DEVICE, nano=(MODEL_KIND == "nano"))
        else:
            from chatterbox.tts import ChatterboxTTS
            _model = ChatterboxTTS.from_pretrained(device=DEVICE)
        return _model


app = FastAPI(title="餘溫 Chatterbox TTS")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["authorization", "content-type"],
    max_age=86400,
)


def check_key(req: Request):
    if not API_KEY:
        return
    got = ""
    auth = req.headers.get("authorization") or ""
    m = re.match(r"^Bearer\s+(.+)$", auth, re.I)
    if m:
        got = m.group(1).strip()
    if not got:
        got = (req.query_params.get("key") or "").strip()
    if got != API_KEY:
        raise HTTPException(status_code=401, detail="金鑰不對（Authorization: Bearer <key>）")


def safe_voice_path(voice: str):
    """voices/ 底下的克隆音檔；擋掉路徑穿越。"""
    if not voice:
        return None
    name = re.sub(r"[^A-Za-z0-9_\-]", "", str(voice))[:64]
    if not name:
        return None
    for ext in (".wav", ".mp3", ".flac", ".ogg", ".m4a"):
        p = os.path.join(VOICES_DIR, name + ext)
        if os.path.isfile(p):
            return p
    return None


def to_wav_bytes(wav, sr):
    t = wav if torch.is_tensor(wav) else torch.as_tensor(wav)
    t = t.detach().to("cpu", dtype=torch.float32)
    if t.ndim == 1:
        t = t.unsqueeze(0)          # (frames,) → (1, frames)
    elif t.ndim > 2:
        t = t.reshape(t.shape[0], -1)
    buf = io.BytesIO()
    torchaudio.save(buf, t, int(sr), format="wav")
    return buf.getvalue()


def synth(text, voice=None, ref_path=None, exaggeration=None, cfg_weight=None, language_id=None):
    text = (text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="沒有要念的文字")
    if len(text) > MAX_CHARS:
        text = text[:MAX_CHARS]
    model = load_model()

    prompt = ref_path or safe_voice_path(voice)
    if MODEL_KIND in ("turbo", "nano") and not prompt:
        raise HTTPException(status_code=400, detail="turbo／nano 需要一段參考音檔：帶 voice= 或上傳 reference")

    kw = {}
    if prompt:
        kw["audio_prompt_path"] = prompt
    if exaggeration is not None:
        kw["exaggeration"] = float(exaggeration)
    if cfg_weight is not None:
        kw["cfg_weight"] = float(cfg_weight)
    if MODEL_KIND == "multilingual" and language_id:
        kw["language_id"] = str(language_id)

    with _lock:
        wav = model.generate(text, **kw)
    return to_wav_bytes(wav, getattr(model, "sr", 24000))


@app.get("/health")
def health():
    ready = _model is not None
    return {
        "ok": True,
        "model": MODEL_KIND,
        "device": DEVICE,
        "loaded": ready,
        "sr": getattr(_model, "sr", None) if ready else None,
        "voices": [os.path.splitext(f)[0] for f in sorted(os.listdir(VOICES_DIR))
                   if os.path.isfile(os.path.join(VOICES_DIR, f))] if os.path.isdir(VOICES_DIR) else [],
    }


@app.get("/voices")
def voices():
    if not os.path.isdir(VOICES_DIR):
        return {"voices": []}
    out = [os.path.splitext(f)[0] for f in sorted(os.listdir(VOICES_DIR))
           if os.path.isfile(os.path.join(VOICES_DIR, f)) and not f.startswith(".")]
    return {"voices": out}


@app.post("/tts")
async def tts(request: Request):
    check_key(request)
    ctype = (request.headers.get("content-type") or "").lower()

    if "multipart/form-data" in ctype:
        form = await request.form()
        text = form.get("text") or ""
        voice = form.get("voice") or ""
        exaggeration = form.get("exaggeration")
        cfg_weight = form.get("cfg_weight")
        language_id = form.get("language_id")
        ref_path = None
        up = form.get("reference")
        if isinstance(up, UploadFile):
            data = await up.read()
            if data:
                tmp = os.path.join(VOICES_DIR, "_upload_" + str(threading.get_ident()) + ".wav")
                os.makedirs(VOICES_DIR, exist_ok=True)
                with open(tmp, "wb") as fh:
                    fh.write(data)
                ref_path = tmp
        try:
            audio = synth(text, voice, ref_path, exaggeration, cfg_weight, language_id)
        finally:
            if ref_path and os.path.basename(ref_path).startswith("_upload_"):
                try:
                    os.remove(ref_path)
                except OSError:
                    pass
    else:
        body = await request.json()
        audio = synth(
            body.get("text"), body.get("voice"), None,
            body.get("exaggeration"), body.get("cfg_weight"), body.get("language_id"),
        )

    return Response(content=audio, media_type="audio/wav",
                    headers={"Cache-Control": "no-store"})


@app.exception_handler(HTTPException)
async def on_http_err(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"error": exc.detail})
