# 餘溫自建 OCR 後端 — EasyOCR 的 HTTP API

[EasyOCR](https://github.com/JaidedAI/EasyOCR) 是免費裡繁中/中文辨識最強的那一類，
但它是 Python 函式庫、**沒有 REST API**。這支 FastAPI 把它包成端點，而且講的是
**跟餘溫現有「後端辨識」一模一樣的格式**，所以不用改餘溫的程式——把 OCR 後端
網址指到這台就通。

> 這段要跑在**有 GPU 的機器**上才快（CPU 也能跑，一張約數秒）。瀏覽器裡跑不動，
> 餘溫這個網站也沒辦法幫你代跑。

## 跑起來

```bash
python3 -m venv .venv && source .venv/bin/activate
# GPU 版 torch：先照 https://pytorch.org 裝對應 CUDA 的版本，再裝其餘
pip install -r requirements.txt

uvicorn server:app --host 0.0.0.0 --port 8000
# 第一次會下載辨識模型，要等一下
```

健康檢查：`curl http://localhost:8000/health`

## 語言（重要）

EasyOCR **不能把多個 CJK 混在同一個 Reader**：

| 想讀 | `EASYOCR_LANGS` |
|---|---|
| 繁中 + 英（預設） | `ch_tra,en` |
| 簡中 + 英 | `ch_sim,en` |
| 日 + 英 | `ja,en` |
| 韓 + 英 | `ko,en` |

要同時支援多種 CJK，就跑**多個這個服務**、各用一個 port（例如繁中 8000、日文 8001），
餘溫那邊照需要切後端網址。

## API

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET | `/health` | 活著嗎、載了哪些語言、GPU/CPU |
| POST | `/ocr` | 讀字，回 JSON |

`POST /ocr`（跟餘溫後端同格式）：

```json
{ "image": "data:image/jpeg;base64,...（或純 base64）", "mime": "image/jpeg", "kind": "sticker" }
```

回：

```json
{ "text": "讀到的字\n第二行", "engine": "easyocr", "ms": 820 }
```

快速測試：

```bash
B64=$(base64 -w0 test.jpg)
curl -X POST http://localhost:8000/ocr \
  -H "Content-Type: application/json" \
  -d "{\"image\":\"$B64\"}"
```

## 接進餘溫

端點跑起來後，到餘溫「設定 → AI 與語音 → 圖片文字辨識」：

1. 模式選 **後端辨識**。
2. 後端網址填 `https://你的機器:8000/ocr`（建議掛在 HTTPS／反向代理後面，瀏覽器才肯直接呼叫）。
3. 按「測試辨識」確認。

## 環境變數

| 變數 | 預設 | 說明 |
|---|---|---|
| `EASYOCR_LANGS` | `ch_tra,en` | 辨識語言（CJK 不能互混，見上表） |
| `EASYOCR_GPU` | `1` | `1` 用 GPU（自動偵測）／`0` 強制 CPU |
| `EASYOCR_ORIGINS` | GitHub Pages + localhost | CORS 白名單（逗號分隔） |
| `EASYOCR_MAX_MB` | `8` | 單張圖上限 |

> 安全提醒：這支預設沒有金鑰驗證，靠 CORS 限制瀏覽器來源。如果你要把它開在公開
> 網路上，請自己在前面加反向代理 + 驗證（例如 Caddy／Nginx 帶 Basic Auth 或 token），
> 不要裸奔。
