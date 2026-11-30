# 餘溫 × 本地模型：Ling-3.0-tiny

[Ling-3.0-tiny](https://huggingface.co/inclusionAI/Ling-3.0-tiny)（inclusionAI）總參數 7.9B，推論時只啟動約 1.3B（稀疏 MoE：128 個路由專家，每個 token 用 8 個加 1 個共享專家；KDA 與 MLA 以 3:1 交替）。
可以在自己的電腦上跑，對話內容不必上傳到雲端。

> 這一段要在**你自己的電腦**上做。餘溫是網頁，沒辦法替你下載或執行模型。
> 下面的效能數字與支援狀況來自模型說明頁（2026 年 11 月），以 Hugging Face 上的最新說明為準。

| 項目 | 數值（官方說明） |
|---|---|
| 權重格式 | BF16、FP8、INT4 |
| 8K 上下文峰值記憶體 | 約 8.34 GiB |
| M4 Pro MacBook（FP8） | 約 86–90 tokens/秒 |
| NVIDIA DGX Spark | 約 100–105 tokens/秒 |
| 建議採樣 | `temperature=1.0`、`top_p=0.95`、`top_k=20` |
| 思考模式 | 預設開；每次請求可用 `chat_template_kwargs: {"enable_thinking": false}` 關閉 |

## 1. 啟動模型（三選一）

**SGLang**（NVIDIA 顯卡）

```bash
pip install "sglang[all]"
python -m sglang.launch_server --model-path inclusionAI/Ling-3.0-tiny \
  --trust-remote-code --port 30000
```

**vLLM**：模型說明頁指出要用官方倉庫的 `ling_3_0` 分支自行安裝（正式版 vLLM 是否已合併，請看說明頁）。裝好後：

```bash
vllm serve inclusionAI/Ling-3.0-tiny --trust-remote-code --port 8000
```

**Ollama（Apple Silicon）**：目前只有社群 PR #17643 的實驗性 MLX 支援，**尚未進正式版**。等它合併後，餘溫裡直接選「Ollama 本機」即可，不需要下面的轉接器。

先確認模型有在跑：

```bash
curl http://127.0.0.1:30000/v1/models      # SGLang
curl http://127.0.0.1:8000/v1/models       # vLLM
```

## 2. 啟動轉接器（讓網頁連得到你的電腦）

瀏覽器從 https 網頁呼叫 `http://localhost` 會被 CORS 與 Chrome 的「私人網路存取」擋下。
`proxy.py` 只用 Python 標準函式庫，不必安裝東西：

```bash
cd tools/ling-local
LING_UPSTREAM=http://127.0.0.1:30000 python3 proxy.py   # SGLang
# 或
LING_UPSTREAM=http://127.0.0.1:8000  python3 proxy.py   # vLLM
```

它會：

- 補上 CORS 與私人網路存取標頭；
- 請求沒指定時，自動帶入官方建議的 `temperature 1.0 / top_p 0.95 / top_k 20`；
- `LING_THINKING=0` 時預設關閉思考模式，聊天回得比較快（辯論、圓桌這類需要推理的活動可以保持開啟）；
- 串流原樣轉送；在餘溫按「停止」時，連線會中斷，轉接器也跟著停止轉送。

| 環境變數 | 預設 | 用途 |
|---|---|---|
| `LING_UPSTREAM` | `http://127.0.0.1:8000` | 模型伺服器位址 |
| `LING_PORT` | `8787` | 轉接器埠號 |
| `LING_THINKING` | `1` | `0`＝預設關閉思考模式 |
| `LING_PROXY_KEY` | （空） | 設了就要求 `Authorization: Bearer <金鑰>`；**開放給其他裝置連線時一定要設** |
| `LING_ORIGINS` | `*` | 允許的網站來源，例如 `https://watermelon0307.github.io` |

## 3. 在餘溫裡設定

設定 → AI 與語音 → 新增服務商 → **開源與聚合** → **Ling 本機（vLLM／SGLang）**

- 網址：`http://localhost:8787/v1`
- 模型：`inclusionAI/Ling-3.0-tiny`（選了 Ling 會自動填上；要和 `/v1/models` 回傳的名稱一致）
- 金鑰：有設 `LING_PROXY_KEY` 才填
- 思考模式：預設「自動」＝**聊天關閉思考**（回得快），**辯論、圓桌會議、角色生成等任務開啟思考**。也可以選一律開、一律關。

餘溫會在每次請求自己帶上官方建議的採樣參數與思考開關，所以轉接器的 `LING_THINKING` 只在「請求沒有指定」時才有作用。

按「測試連線」成功再儲存，並設成預設模型。（「指定某個角色改用本地模型」目前只在舊介面有，WARMTH OS 的角色資料卡還沒有這個入口，排在製作順序裡。）

> 模型伺服器的上下文長度建議至少 16K（`--context-length` 或 `--max-model-len`）：餘溫每輪會帶人設、最近 40 則對話與相關記憶。
> 如果回覆前面出現 `<think>…</think>`，代表伺服器沒有開思考內容解析；請用 `LING_THINKING=0`，或依模型說明頁替伺服器開啟 reasoning parser。

## 手機或平板怎麼用？

手機連不到電腦的 `localhost`。做法：

1. 電腦和手機在同一個 Wi-Fi，轉接器設 `LING_PROXY_KEY`，在餘溫填 `http://電腦的區網IP:8787/v1`。
   iOS Safari 會擋 https 網頁連 http 位址，這種情況要改用 2。
2. 用 Cloudflare Tunnel、Tailscale Funnel 等把轉接器包成 https 網址，再填進餘溫。**務必設 `LING_PROXY_KEY`**，否則任何人都能用你的電腦跑模型。

## 疑難排解

| 現象 | 原因與處理 |
|---|---|
| 測試連線顯示「連不到本地模型」 | 模型伺服器沒啟動，或 `LING_UPSTREAM` 埠號不對 |
| 瀏覽器主控台出現 CORS／Private Network 錯誤 | 沒有經過轉接器，或網址少了 `:8787` |
| 回覆前面多一段思考內容 | 設 `LING_THINKING=0` 重新啟動轉接器 |
| 401 | `LING_PROXY_KEY` 與餘溫裡填的金鑰不一致 |
