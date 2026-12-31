# 本機話尾判斷

這個輔助模型只回答一個問題。剛才那段話的收尾，是否很像還有下文？

在有本機人聲特徵的 AI 通話中，開啟語意斷句、語調與尾音、智慧防搶話及非語言聲音時，會隨第一批授權收音載入。這四項預設開啟。沒有 WebAssembly SIMD、下載失敗或偵測過期時，原先的語意、聲學、上下文和節奏判斷仍能使用。選用並啟動完整的 [聲音斷句包](../dialect/TURN.md) 時優先使用該包。

* `os/call-end.wasm` 為 21,042 位元組。與 Silero 共用既有的頻譜，每 32 毫秒取四格，壓到 32 個頻帶。只在通話的 Worker 短暫保留最多 2.56 秒的頻帶值。收音中斷、訊框遺失、狀態變化或使用者取消時清除。
* 至少已有 420 毫秒人聲，在一次暫停的 80 至 160 毫秒間發出一次查詢。以能量估計話尾位置，最多看最後 1.536 秒。模型經五層一維卷積後輸出一個分數。只有很像未完句時才傳出一個布林提示。超時、跨輪、說話恢復、切換輸入、關閉偵測時丟棄。
* 普通陳述得到提示時，自最後人聲起至少等 312、480 或 740 毫秒，取決於聆聽靈敏度。已經用在辨識的時間扣除，和其他判斷取較長者。模型沒有啟動回覆、覆蓋明確等待、延遲直接問題、縮短個人停頓或降音的權限。背景聲及他人說話仍有誤判風險。
* 不使用說話者身分或逐字稿。推論不保存或上傳聲學特徵。使用線上辨識時，語音仍會依使用者選擇交給該辨識服務。

## 來源與重建

資料由 Pipecat 提供，使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。來源為 [Smart Turn 3.1 train](https://huggingface.co/datasets/pipecat-ai/smart-turn-data-v3.1-train/tree/847083fbabb4fbcfae7fe71f24961acdb03de4e3/data) 前五片及 [Smart Turn 3.1 test](https://huggingface.co/datasets/pipecat-ai/smart-turn-data-v3.1-test/tree/22b4ec796d222da74beac14245603fba7653ac3f/data) 第一片。這裡將音訊轉為頻帶特徵，使用原有二元標記訓練小型分類器，再將權重量化為有號八位元。訓練工具不下載資料，成品沒有打包來源錄音或原文。輸出遵循同一署名條款。

在專案根目錄設定 `REPO=$PWD`，切換到空白的本機工作目錄，放入前述 train 檔案及 test 的 `train-00000-of-00009.parquet`。後者要另存為 `test-0.parquet`。測試環境使用 Linux x86-64、Python 3.12.14、CPU PyTorch 2.9.1、numpy 2.2.6、soundfile 0.14.0、duckdb 1.4.2、ziglang 0.14.1 及 Node 24。

```bash
D="$REPO/tools/call-vad/edge"
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
sha256sum -c "$D/data.sha256"
python3 "$D/extract.py" train-0000[0-4]-of-00077.parquet test-0.parquet
python3 "$D/train.py" train-0000[1-4]-of-00077.npz --steps 5600 --out four.pt
python3 "$D/evaluate.py" four.pt test-0.npz
python3 "$D/build.py" four.pt end.wasm
sha256sum end.wasm "$REPO/os/call-end.wasm"
python3 "$D/../dialect/prepare-turn.py" test-0.parquet cases
node "$D/replay.mjs" cases
node "$REPO/tools/call-test/edge.test.mjs"
```

第一片 train 的 3,512 段僅用於開發和選取門檻，另外四片有 14,052 段用於訓練。每 200 步檢查一次開發集損失，取第 5,400 步的移動平均模型。不同處理器或編譯器可能影響最後幾位。釋出的 SHA-256 為 `332fd53b05f03ca622c3aec66d4ffee1db73e0b2bc175802707cd2f286e22281`。

## 本機驗證

開發集選擇分數不高於 0.05 才提示，715 個未完句被提示，15 個完句也被提示。這是保守的分數門檻，無法解釋成真實使用者說完的機率。

| 測試 | 未完句得到提示 | 完句誤加等待 |
| --- | ---: | ---: |
| test 第一片，浮點模型 | 667 / 1,726 | 3 / 1,771 |
| 同片真人部分，浮點模型 | 71 / 317 | 2 / 333 |
| 其中四語平衡抽樣，應用程式 WASM | 73 / 160 | 0 / 160 |
| 其中英文真人，應用程式 WASM | 6 / 40 | 0 / 40 |
| 另取五語真人朗讀句尾，應用程式 WASM | 未測 | 3 / 566 |

四語抽樣其餘為華語、日語與韓語合成音，每類各 40 段完句和 40 段未完句。以獨立能量標記對齊句末，在其後 112 毫秒詢問。改成 48 或 192 毫秒時，分別提示 73 和 74 段未完句，兩者都沒有提示完句。五語朗讀沿用 [Google FLEURS（CC BY 4.0）語音初判的測試集](../dialect/README.md)，以完整朗讀結尾近似完句。重現時加上 `node "$D/replay.mjs" cases /path/to/eval`。這些數字衡量模型提示，實際是否多等一拍還要看語意、延遲和對話狀態。

真實人聲上的未完句召回率較低。這些片段沒有連續多人對話、裝置回音、真實插話時機或充分的地方口音覆蓋。通話中的錯誤搶話率、誤中斷率仍須另外量測。
