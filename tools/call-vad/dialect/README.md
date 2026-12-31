# 粵語聽辨與語音初判實驗

這兩項都是餘溫角色通話的本機選用功能，預設關閉。粵語聽辨協助處理轉錄成一般書面中文的長句。語音初判只顯示暫時的語言線索。沒有分析說話者身分、籍貫、國籍或族群，也不能從裝置取得麥克風權限。

## 語料來源與授權

使用 Google 的 [FLEURS](https://huggingface.co/datasets/google/fleurs) 公開朗讀資料（Conneau 等人，[研究報告](https://arxiv.org/abs/2205.12446)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。採用[固定版本的資料](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd/data)。粵語聽辨模型只使用 `cmn_hans_cn` 和 `yue_hant_hk` 兩種朗讀。此處把聲音轉為對數梅爾頻譜特徵，在訓練時加入頻率、時間與雜訊擾動，訓練小型時間卷積網路，再合併正規化層及量化為 8 位元權重。沒有打包朗讀原音、逐字稿或朗讀者資料。Google 與語料作者未參與本產品的開發或評估。

| 用途 | 華語 | 粵語 |
| --- | ---: | ---: |
| 訓練 | 329 | 269 |
| 選擇模型與門檻 | 64 | 64 |
| 第一批測試 | 115 | 115 |
| 額外保留測試 | 185 | 185 |

## 如何執行

在受支援的收音路徑中開啟「粵語聽辨」，使用自動聆聽語言、方言線索與非語言偵測。WebRTC、Scribe 及有本機 PCM 分段的角色辨識會共用人聲偵測程序。WebSocket 原生服務端斷句、瀏覽器內建聽寫及 MOSS 沒有這一條本機音訊路徑。

1. 首次獲准收音才在專用 Worker 初始化。以人聲偵測的頻譜作輸入，不在 UI 或音訊渲染執行緒執行推論。
2. 每 8 毫秒形成一列 32 維的特徵。保留最近 384 列。首個視窗為 256 列，下一個為 384 列，其後每 96 列更新。太短的發言沒有提示。
3. 最近二至七個視窗的分數截斷在 ±4 之間。平均至少 1.8，最後兩個平均高於 0.3，且至少三個視窗時容許一個低於 0.5，只有兩個時兩者都需達到 0.5。差值是模型對兩類的原始輸出相減，不能視為準確率。只回傳是否達標與所屬輪次。
4. 僅在語言路由收到至少八字的未混語中文候選時採用。引用、明確指定語言、固定模式及低信心防護仍然有效。關麥、切換輸入、通話結束會停止處理，過期的結果不能套用到下一次發言。
5. 模型需要 WebAssembly SIMD。無法載入時保留主通話與原辨識路徑。連續兩次額外推論超過 38 毫秒會暫停這項分析。15 秒後在下一次發言重試，若仍然過慢則逐步延長至最多兩分鐘。

## 重現

在專案以外的空目錄操作。已驗證 Python 3.12、NumPy 2.6.0、PyTorch 2.9.1 CPU、ziglang 0.14.1 及 Node 24。環境變數 `REPO` 指向專案根目錄，`FLEURS` 指向固定版本的 data 資料夾。請保留各語言原始的 `audio/train.tar.gz`、`audio/dev.tar.gz` 與 `audio/test.tar.gz`。擷取程式會核對片段名稱與順序的雜湊。

```bash
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
D="$REPO/tools/call-vad/dialect"
python3 "$D/extract.py" "$FLEURS" --test
python3 "$D/train.py"
python3 "$D/build.py" reading.th --output reading.wasm
sha256sum reading.wasm "$REPO/os/call-yue.wasm"
node "$REPO/tools/call-test/dialect.test.mjs"
node "$D/evaluate.mjs" eval
node "$D/evaluate.mjs" eval 20
python3 "$D/extract.py" "$FLEURS" --follow-up
node "$D/evaluate.mjs" eval --follow-up
```

這次訓練選出第 2,300 步權重，以相同特徵重新訓練與編譯後，兩份檔案的 SHA-256 均為 `d70ed8ccd770c0ae4016264d10da64023d0efaa4f1f26f835ff42ae9adf4a557`。不同硬體和函式庫版本可能影響浮點結果。測試用的原音與中間檔留在工作目錄即可，請勿發布到網站。

## 測試範圍

以實際 Worker 與部署的 WASM 檔執行。每檔視為一段完整發言，在音檔結尾取一次提示。加入白噪音的測試使用固定亂數種子與該段錄音的均方根振幅。

| 朗讀條件 | 粵語觸發 | 華語誤觸發 |
| --- | ---: | ---: |
| 原始檔 | 91 / 115 | 0 / 115 |
| 20 dB 訊噪比 | 80 / 115 | 0 / 115 |
| 額外保留的原始檔 | 145 / 185 | 0 / 185 |

額外保留的原始檔使用兩種語言各自第 116 至第 300 個符合格式的測試片段，共有一個華語片段沒有足夠證據。此測試在開發集選定門檻之後執行，結果只涵蓋這批朗讀，並未測量自由對話、其他漢語變體、多人同時說話、裝置回音或雲端轉錄正確率。未達門檻表示無法提供線索，不能據此排除粵語。若希望確定使用粵語回答，可在通話中指定回覆語言。
