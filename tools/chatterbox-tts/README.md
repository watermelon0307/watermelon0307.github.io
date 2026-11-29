# 餘溫自建 TTS — Chatterbox 的 HTTP API

[Chatterbox](https://github.com/resemble-ai/chatterbox) 是 Resemble AI 的開源 TTS／語音克隆模型，
但它本身**沒有 REST API**（官方只有 Python API 與 Gradio app）。這個資料夾把它包成一個
小小的 HTTP 端點，讓餘溫的「聲音設定 → 自建 TTS」直接呼叫。

> 這段要跑在**有 GPU 的機器**上（本機顯卡、或雲端 GPU）。CPU 也能跑，但一句話可能要數十秒。
> 瀏覽器裡跑不動，餘溫這個網站也沒辦法幫你代跑。

## 跑起來

```bash
# 1) 建議 Python 3.11
python3.11 -m venv .venv && source .venv/bin/activate

# 2) GPU 版 torch：先照 https://pytorch.org 裝對應你 CUDA 的版本，再裝其餘
pip install -r requirements.txt

# 3) 啟動（第一次會下載模型權重，要等一下）
export CHATTERBOX_API_KEY="自己取一串長密碼"   # 公開端點務必設
uvicorn server:app --host 0.0.0.0 --port 8000
```

健康檢查：`curl http://localhost:8000/health`

## 克隆聲線

把 7–15 秒、乾淨的參考人聲放進 `voices/`，檔名就是聲線名字：

```
voices/
  rin.wav        → 呼叫時帶 "voice": "rin"
  shen.wav       → "voice": "shen"
```

不帶 `voice` 就用模型預設聲音（`original` 模型可以；`turbo`／`nano` 一定要有參考音檔）。
也可以在單次請求用 multipart 當場上傳 `reference` 檔。

## API

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET | `/health` | 活著嗎、載了哪個模型、取樣率、有哪些聲線 |
| GET | `/voices` | 可選聲線清單 |
| POST | `/tts` | 合成，回 `audio/wav` |

`POST /tts`（JSON）：

```json
{
  "text": "今天也要好好吃飯喔。",
  "voice": "rin",
  "exaggeration": 0.5,
  "cfg_weight": 0.5
}
```

- `exaggeration`：情緒強度，預設 0.5。
- `cfg_weight`：表情豐富或語速快時調到約 0.3。
- 多語模型（`CHATTERBOX_MODEL=multilingual`）可加 `"language_id": "zh"`。

快速測試：

```bash
curl -X POST http://localhost:8000/tts \
  -H "Authorization: Bearer 你的金鑰" \
  -H "Content-Type: application/json" \
  -d '{"text":"你好，我是鈴。","voice":"rin"}' --output out.wav
```

## 環境變數

| 變數 | 預設 | 說明 |
|---|---|---|
| `CHATTERBOX_MODEL` | `original` | `original`／`turbo`／`nano`／`multilingual` |
| `CHATTERBOX_DEVICE` | 自動 | `cuda`／`cpu`／`mps` |
| `CHATTERBOX_API_KEY` | （無） | 設了就要求 `Authorization: Bearer <key>` |
| `CHATTERBOX_ORIGINS` | GitHub Pages + localhost | 允許哪些網站的瀏覽器直接呼叫（CORS，逗號分隔） |
| `CHATTERBOX_VOICES` | `./voices` | 克隆音檔資料夾 |
| `CHATTERBOX_MAX_CHARS` | `1200` | 單次最長字數 |

## 接進餘溫

端點跑起來後，到餘溫「設定 → AI 與語音 → 聲音」選「自建 TTS」，填：

- 端點網址：`https://你的機器:8000`（建議掛在 HTTPS 後面，瀏覽器才肯直接呼叫）
- 金鑰：上面設的 `CHATTERBOX_API_KEY`
- 聲線：對應 `voices/` 裡的名字

> 注意：Chatterbox 產生的每段音檔都含 Perth 浮水印（模型預設行為）。
