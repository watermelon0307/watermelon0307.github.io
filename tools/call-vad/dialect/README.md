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

## 語音初判

「語音初判」和「粵語聽辨」可分開開啟。前者只提供通話畫面的暫時提示，無權鎖定語言、替換最終轉錄或決定角色何時開始說話。開啟後，分析從人聲開始約 896 毫秒起，每隔約 416 毫秒取一次，最長約 3.4 秒。預覽遇到回音、低信心、其他語言或過高負載時可以不顯示。每次發言最多顯示一次。

| 語料 | 訓練 | 開發 | 測試 | 測試時提出初判 | 其中正確 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 華語 | 780 | 64 | 115 | 50 | 49 |
| 粵語 | 683 | 64 | 115 | 53 | 51 |
| 日語 | 765 | 54 | 106 | 7 | 2 |
| 英語 | 780 | 64 | 115 | 47 | 46 |
| 韓語 | 740 | 64 | 115 | 58 | 56 |
| 其他八種語言 | 768 | 160 | 160 | 1 | 0 |
| 合計 | 4,516 | 470 | 726 | 216 | 204 |

其他八種包含西班牙語、越南語、法語、泰語、俄語、德語、印地語和印尼語，訓練時共用一個「不判定」類別。開發集用來選擇模型和門檻，測試集獨立保留。第一次權重達 0.995 或連續兩次相同候選的權重都達 0.94 才顯示提示。這些門檻沒有經過機率校準。216 次顯示中位時間為人聲開始後 1.72 秒。特別留意日語的低覆蓋與錯誤，測試外的語言也可能被誤判。

使用另一個空目錄，沿用上面的環境變數與工具。預覽資料集各語言的片段數量和檢查碼記錄在 [preview-order.txt](preview-order.txt)。預覽和粵語兩份訓練資料有重疊，不能將樣本數相加作為獨立測試數量。

```bash
python3 "$D/extract.py" "$FLEURS" --preview --test
python3 "$D/train.py" --preview --dest preview.th
python3 "$D/build.py" --preview preview.th --output preview.wasm
sha256sum preview.wasm "$REPO/os/call-lid.wasm"
node "$D/evaluate-preview.mjs" eval
```

本次預覽模型採用第 9,700 步的權重，網站版本的 SHA-256 是 `30ac4d74d24775f8fe14c916bce2282f903a6d39e7616205a5269b7178b59007`。

另可比較[選用的擴充語音初判包](LANGUAGES.md)，用相同的朗讀片段，按實際音訊時鐘在瀏覽器中測試兩種設定。

## 在瀏覽器中重現

從上述 `eval` 的五個主要語種各取最前面 16 段，共 80 段，總長 873.78 秒。測試透過 Playwright 於回環位址執行，沒有使用硬體麥克風。下列指令各自驗證不同的環節。

### 端點與語言路由

先以 [faster-whisper 1.2.1](https://github.com/SYSTRAN/faster-whisper) 和 [Systran/faster-whisper-small](https://huggingface.co/Systran/faster-whisper-small/tree/536b0662742c02347bc0e980a01041f333bce120) 的本機副本產生固定轉錄。Whisper 模型採用 MIT 授權。設定 `WHISPER` 為模型目錄。腳本只會讀取現有模型，不自動下載，不覆寫已存在的文字。

```bash
python3 "$D/transcribe.py" "$WHISPER" eval
node "$D/replay.mjs" eval
```

播放到 48 kHz 瀏覽器音訊圖，以實際分段觀察人聲起點，取最長一段的聽辨提示搭配**預先轉錄的整段文字**。最後一次重跑 80 段都找到人聲，單用文字與通用語言標記得到 64 段相符，加入粵語聽辨後為 73 段，其中粵語 9 / 16。即時回放的邊界和結果隨排程略有不同。此測試沒有量到語音服務延遲。

### 裝置多語包

`PACK` 是一個包含 [SenseVoiceSmall INT8 轉換版的 model.int8.onnx 和 tokens.txt](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/tree/2365baeacb507f821a0c8120fcee3d484dba7a07)，以及 [onnxruntime-web 1.31.1 的 ort-wasm-simd-threaded.wasm](https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm) 的本機目錄。路徑、大小、雜湊與安裝限制由正式程式 [call-pack.mjs](../../../os/call-pack.mjs) 驗證。測試只在本機提供上述檔案，不讀取外部網站、真實帳號、個人金鑰或錄音。請將資料保留在專案外。[授權與作者](../../../THIRD_PARTY_NOTICES.md)。

```bash
node "$D/evaluate-device.mjs" "$PACK" eval 80
DEVICE_CALL=1 node "$D/evaluate-device.mjs" "$PACK" eval 80
node "$D/offline-device.mjs" "$PACK" eval
DEVICE_RESUME=1 node "$D/evaluate-device.mjs" "$PACK" eval 2
```

最後一項只在迴圈位址測試中斷。2026-12-31 的 Linux Chromium 測試將五語模型下載連線分別在 72 和 180 MiB 處切斷。三次請求的起始位元組依序為 0、75,497,472 和 188,743,680。收到完整的 239,233,841 位元組後通過 SHA-256 檢查，關閉測試下載端後華語和日語各一段都有轉錄且語言相符。不同瀏覽器可能仍有少量資料在緩衝。測試用的下載替身會拒絕重頭下載、範圍錯置，以及帶入 Cookie 或來源頁。

續傳只在使用者選擇下載的 Worker 內發生。每個檔案最多補取兩次，要求明確的 HTTP 206 與相符的 Content-Range，不快取半份模型。每份讀取不論是否續傳都必須核對完整大小和雜湊。唯讀快取、測速、通話收音不會因此發出補取請求。

第一個指令將完整朗讀直接送進專用 Worker。一段超過 20 秒的檔案分成兩份，兩份都要正確。第二個指令從通話設定安裝，經過 48 kHz 靜音音訊圖、收音處理、人聲偵測、即時分段辨識與回覆語言路由，也檢查換帳號及移除。最後一個指令使用實際的 Service Worker，停用所有網路後從不同分頁啟動語音模型，驗證粵語轉錄。若要使用 Firefox 或 WebKit，可為前兩項加上 `ASR_FIREFOX=1` 或 `CHECK_WEBKIT=1`。

在這台測試機上，第一個指令的 80 份錄音都有轉錄且主要語言全部相符。每份錄音的辨識中位時間為 3,376 毫秒，P95 為 6,737 毫秒。這裡處理的是整份檔案，不包含麥克風、角色模型或合成延遲。這些數字不能用來推論字幕逐字正確率、自由對話的方言涵蓋率或真人感。

### 轉錄與回覆分開核對

在建立上述 `eval` 的目錄準備各語言相同版本的 `test.tsv` 和 `audio/test.tar.gz`，以 SHA-256 對到公開朗讀文字。設定 `FLEURS_LABELS` 才會啟用文字比對。參考文字只在輸出後計分，辨識器和路由器都看不到。日誌只記錄長度、編輯距離、語言、時間與發言狀態。

```bash
python3 "$D/labels.py" "$FLEURS"
export FLEURS_LABELS="$PWD/eval/labels.json"
node "$D/evaluate-device.mjs" "$PACK" eval 80 > recordings.log
DEVICE_CALL=1 node "$D/evaluate-device.mjs" "$PACK" eval 80 > microphone.log
node "$D/report-device.mjs" recordings.log
node "$D/report-device.mjs" microphone.log
```

* `matched` 在完整檔案模式核對轉錄語言，在通話模式核對最後一次的回覆語言。`matchedExactlyOne` 更要求每一段只發出一次正確回覆。保留沒有回覆、重複回覆、判斷錯誤的樣本，分開列出。每段播放後會等裝置完成轉錄，再接續下一段。這是一通輪流播放朗讀的電話。
* `normalized` 比對全段或每次實際分段取得的轉錄。`toRole` 只比對最終送至頁面內測試角色的文字。參考與實際文字都套用 NFKC 及小寫化，華語和粵語另用網站的繁簡對照表，只保留字母、組合符號和數字。字元錯誤率為總編輯距離除以所有參考字元數，沒有逐筆平均。
* `lastTranscriptMs` 從最後一段偵測到的發言結尾量到轉錄回來。`lastPolicyMs` 量到頁面內測試角色收到當輪回覆語言。不含真實回答、合成和聽到聲音的時間。分位數以有時間資料的筆數計，附分母。比對延遲前需固定裝置、引擎、模型預熱情況及背景負載。

在 Chromium 同一個測試環境的完整檔案複測中，80 段的語言都相符，字元錯誤率 284 / 4,276（6.64%）。改由通話實際分段的第一輪有 75 / 80 段最後回覆語言相符，72 / 80 段只產生一次相符回覆。修正跨段等待與短暫雜訊後的一輪分別為 79 / 80 和 78 / 80，轉錄字元錯誤率 288 / 4,276（6.74%）。該輪最後一段轉錄延遲 P50 為 2,566 毫秒、P95 為 5,682 毫秒。這是本機 CPU 在公開朗讀片段上的結果，未達低延遲雙向通話目標。

再調整粵語夾外語縮寫、日語短語及當輪停頓後的複測，最終語言 80 / 80 相符，僅回覆一次且相符 79 / 80。出現兩次回覆的是一段含多次停頓的日語朗讀。轉錄字元錯誤率 315 / 4,276（7.37%），最後一段轉錄延遲 P50 為 2,384 毫秒、P95 為 6,103 毫秒。該次背景同時有其他瀏覽器工作。重複跑同一批片段可檢查修正和回歸，不宜用來預測新語料表現。

修正短音後的收音、縮寫斷詞及連續停頓後，以上同一批 80 段共 873.78 秒，在瀏覽器實際分成 138 段，其中 28 段提前在停頓時開始解碼。這一輪每段朗讀都只交付一次且回覆語言相符，轉錄字元錯誤率 284 / 4,276（6.64%），最後一段轉錄延遲 P50 為 2,126 毫秒、P95 為 4,643 毫秒。此組已用於找問題與複測，不能當成獨立新語料的準確率保證。

### 停頓後是否需要合併下一段

在同一批五語朗讀上，多跑一輪開啟時間紀錄的測試。這是測試頁的選項，沒有寫入使用者設定。

```bash
DEVICE_TIMING=1 DEVICE_CALL=1 node "$D/evaluate-device.mjs" "$PACK" eval 80 > timing.log
node "$D/report-device.mjs" timing.log
```

* `starts` 是從這段錄音開始測試到程式確認人聲的毫秒數。每段轉錄的 `timing` 另列出估計的起訖、結果到達時間、句尾標點、音高與能量變化、最長句中停頓等。音高和能量是相對變化乘以 100 的整數，沒有聲紋、逐字稿或錄音。偵測的起點可能比真人開口晚。
* `boundaries.aligned` 只計能依序對應兩段以上起音與轉錄結果的錄音數，`edges` 是這些錄音裡的相鄰轉錄對數。`available` 只計前一段被判成普通完整句、當時沒有下一筆待處理轉錄、而且結果比下一個起音更早到達的對數。`released` 是其中已送出回覆要求的對數。這裡沒有替錄音標記應該換人說話的位置。
* `singleDispatchMs` 只看發出一次要求、且能對應到最後一段轉錄的錄音。每段各自量出收到轉錄至要求回覆的毫秒數，才計算分位數。這個數值包含等待和執行時間，不含語音辨識或合成。
* 同一份朗讀可以包含兩句完整句子，`multiple` 也可能來自過早斷句。無法以檔案長度或請求次數直接換算誤搶話率。實際通話要由評測者標記發言權轉移和聽到聲音的位置。

較早一次的 80 段測試全部只送出一次正確語言。轉錄較快的一次複測中，最後一個要求的語言仍有 80 / 80 相符，只有 75 / 80 剛好送出一次。這次裝置轉錄的 P50 / P95 為 1,429 / 3,110 ms，轉錄字元錯誤為 305 / 4,276。依實測調整裝置短句判斷後，會依同輪內短句的間隔、語調和停頓留出續說時間，扣除已經花在轉錄上的時間。問句、更正和明確的等待或恢復命令保留原本優先順序。送出前若出現新起音，只多檢查一次。已持續一陣子且未被人聲閘門接受的聲音，無法反覆展延。

### 中英混語

[加上環境聲的朗讀測試](NOISE.md)以相同的 80 段語音，搭配八類環境聲，分別核對訊噪比為 +10 dB 和 0 dB 時的轉錄及回覆。

[ASCEND 自然對話複測](MIXED.md)另行核對混語編輯距離、英文字詞和回答語言。朗讀、合成腳本及這些自發性對話的分母分開計算。

### 同一通電話的多輪語音

另有一組 40 段可自行合成的短句與噪音。使用 [Kokoro v1.0](https://huggingface.co/hexgrad/Kokoro-82M)（hexgrad，Apache 2.0）的 [ONNX 匯出版本](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231)。請保留來源及授權。在專案外另開 Python 3.12 環境，把該版本的 `onnx/model_quantized.onnx`、`tokenizer.json` 以及 `voices` 中的 `af_heart.bin`、`jf_alpha.bin`、`zf_xiaobei.bin` 放在同一個 `KOKORO` 目錄。測試腳本會查核這五個檔案的 SHA-256，不會從網站下載語音、權重或讀取現有通話。

```bash
python3 -m pip install numpy==2.2.6 onnxruntime==1.23.2 scipy==1.16.3 \
  'misaki[zh]==0.9.4' fugashi==1.5.2 jaconv==0.5.0 mojimoji==0.0.13 unidic-lite==1.0.8
python3 "$D/dialogue.py" --assets "$KOKORO" --output turns
DIALOGUE=1 node "$D/evaluate-device.mjs" "$PACK" turns > turns.log
node "$D/report-device.mjs" turns.log turns/turns.json
```

* `--tempo 1.08` 可換一組語速，`--voice zh` 可固定一個合成音色。混語在不同片段使用同一音色。語料是合成測試訊號，包括人為插入的停頓、鍵盤與風扇聲，無法代表真人連讀、真實多人交談或口音。
* 每段開始前保留同一位角色和前一輪的語言狀態。只有測試端會讀取 `turns.json` 中的答案。瀏覽器端依序播放音訊，經過同一個已安裝的本機模型、實際人聲偵測、轉錄與接話判斷。每段播放後等待待處理音訊交付。只記錄長度、雜湊、語言、次數、狀態與時間，不輸出逐字稿。
* `oneReply` 只計恰巧一次、語言正確的回覆。`keepQuiet` 要求沒有任何回覆。`mixed` 是前述項目的混語子集。`missed` 列出錯誤序號，從零起算。`full` 表示已播完整份清單。只要有收音第二次、送出語音或換帳號後仍收音，測試就會失敗。這組回歸樣本用來找出可重現的切換錯誤，並未用真人聲音校準機率。

第一輪一般速度的 40 段合成語料有 27 段通過。修正日文轉錄字間空格、恢復自動跟隨的同音字與多次停頓處理後，一般速度與 1.08 倍語速兩組各 40 / 40。每組 30 段只回覆一次且語言符合，另有 10 段保持安靜。這裡測量語言選擇和是否回覆，分句由測試端提供固定短答。

#### 追問、更正、停頓與交還話輪

加入 `--conversation` 可產生第二組 40 段測試。這組著重「要接話嗎」，包含明確要求等待、尚未完成的條件、改口和真正的問句。先把 `D`、`KOKORO` 與 `PACK` 設為前文所用的目錄。

```bash
for rate in 1.00 0.90 1.12
do
  name="conversation-$rate"
  python3 "$D/dialogue.py" --conversation --tempo "$rate" --assets "$KOKORO" --output "$name"
  DIALOGUE=1 node "$D/evaluate-device.mjs" "$PACK" "$name" > "$name.log"
  node "$D/report-device.mjs" "$name.log" "$name/turns.json"
done
```

在一次 Chromium 本機試跑中，一般及 1.12 倍各有 40/40 段符合預期，0.90 倍有 39/40 段。慢速日語有一次把「ちょっと待って」轉成其他詞，因而誤接話。這些是調校案例，沒有獨立抽樣。一次回覆且語言符合預期，不能推論混語逐字正確或聲音自然。只跑文字判斷可用 `node tools/call-test/conversation.test.mjs`。

### 要求等待和交回發言權

`--exchange` 會產生第三組連續 40 段。測試時先請角色等一等，補充內容後再說「好了，換你說」。18 段應保持安靜，另外 22 段各應回覆一次。前一輪若未解除等待，下一輪也可能受影響。可加 `--unmodified-zhe` 保留「接著講」原寫法。部分中文前端會把「著」唸成 zhù，預設產生器改用「接着讲」來引導中性讀音。

```bash
python3 "$D/dialogue.py" --exchange --assets "$KOKORO" --output exchange
DIALOGUE=1 node "$D/evaluate-device.mjs" "$PACK" exchange > exchange.log
node "$D/report-device.mjs" exchange.log exchange/turns.json
```

Chromium 本機調校時，修正讀音後的一輪有 39/40 段符合預期，包含 18/18 段等待。日語「いいよ、続けて」曾被聽成「引いよ続けて」，因而保持等待。語音模型輸出會隨分幀和播放裝置改變。此處的結果適合追蹤回歸，無法估計使用者實際通話的準確率。

### 台灣華語的口語停頓

第四組使用中文合成聲音朗讀台灣常見的說法。依序測試 40 段，13 段應該保持安靜，27 段各應回覆一次。包括「先讓我講完」、對家人說話、在句中停頓再補充，以及同一句話中的轉折。每段檢查接話次數與語言，無法代替真人口音、逐字正確率或音色自然度評測。這組也用於調校。

```bash
python3 "$D/dialogue.py" --colloquial --assets "$KOKORO" --output colloquial
DIALOGUE=1 node "$D/evaluate-device.mjs" "$PACK" colloquial > colloquial.log
node "$D/report-device.mjs" colloquial.log colloquial/turns.json
```

使用 `--followup --tempo 1.06` 可以重播另外 40 段，包含「幫我想想」與「我想想」的區別，還有「說得太快」、「語氣輕鬆些」的口語要求。預期 9 段安靜、31 段各答一次。這批也用於修正發現的誤判。自動報表只計回覆時機和語言，另用 `node tools/call-test/rhythm.test.mjs` 驗證不同文字如何影響實際語速、音高與口吻。

### 量到播放器的第一個非靜音訊號

`CALL_LOCAL_MODEL` 是可選的**離線測試夾具**，只接受上一節的合成對話。使用 [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/tree/7ae557604adf67be50417f59c2c2f167def9a775)（Qwen Team，Apache 2.0）及 [eSpeak NG](https://github.com/espeak-ng/espeak-ng)（GPLv3+）。兩者由測試者另行準備，不會打包至餘溫、傳送至瀏覽器或替換角色設定。模型檔、產生的音訊與逐字稿請留在專案外。

在 Python 3.12 虛擬環境中，將上述版本檔案放到 `Qwen` 目錄（config、tokenizer、vocab、merges、model.safetensors），並保留授權。先依平台安裝 CPU 版 torch 2.9.1，再執行以下命令。路徑 `D`、`PACK` 和合成資料 `turns` 同上。

```bash
python3 -m pip install ctranslate2==4.9.5 'numpy==2.2.6' 'transformers==4.57.6' \
  tokenizers==0.22.2 espeakng-loader==0.2.4 safetensors==0.8.0
echo "fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe  Qwen/model.safetensors" | sha256sum -c -
HF_HUB_OFFLINE=1 ct2-transformers-converter --model ./Qwen --output_dir ./quantized \
  --quantization int8 --copy_files tokenizer.json
CALL_LOCAL_MODEL="$PWD/quantized" DIALOGUE=1 node "$D/evaluate-device.mjs" "$PACK" turns > voice.log
node "$D/report-device.mjs" voice.log turns/turns.json
```

同一個預熱的 Chromium 通話會接收 48 kHz 音訊。裝置多語轉錄、發言權與回覆語言由產品程式決定。文字送到只在本機測試時提供的模型，保留上一輪，以兩條 CPU 執行緒串流產生最多 35 個 token。播放器使用真正合成的分句 WAV。Web Audio 分析器每約 8 毫秒檢查輸出，門檻為振幅絕對值 0.005。分析後增益為零，不從喇叭播出，不會混回測試輸入。收音和送出次數、掛斷後資源釋放、聲音缺失或錯誤降級都有斷言。

`playback.firstSignal` 從最後一段偵測到的發言結尾量到播放器輸出的第一段非靜音訊號。它只統計應作答、確實用指定語言要求模型回覆一次且有合成輸出的樣本，需連同 `oneReply`、`keepQuiet` 的分母、遺漏清單與 `full` 一起看。各階段分位數不可相加。沒有驗證小模型的回答品質、配音自然度或物理揚聲器延遲，也無法預測真機、藍牙或外部 AI 服務的結果。

2026-12-31，Linux x86-64、Chromium、容器 CPU 配額約四核，已安裝五語包，一通電話連續測試。背景另有一組 WebRTC 長通話。40 段全部完成，含 5 段混語。應答 30 / 30 僅要求一次正確的回覆語言，靜默 10 / 10。播放器輸出 56 段合成語音，30 個應答都量到非靜音訊號。此輪未達首聲 P50 800 毫秒、P95 1,500 毫秒的目標。

| 量測範圍 | 筆數 | P50 毫秒 | P95 毫秒 |
| --- | ---: | ---: | ---: |
| 偵測發言結尾至收到轉錄 | 30 | 895 | 1,874 |
| 轉錄至決定回覆 | 30 | 1 | 25 |
| 送出至第一段文字 | 30 | 442 | 1,064 |
| 第一段文字至首句 | 30 | 541 | 1,257 |
| 請求至取得第一段合成音訊 | 30 | 37 | 148 |
| 取得音訊至播放事件 | 30 | 23 | 55 |
| 發言結尾至播放事件 | 30 | 2,131 | 3,614 |
| 發言結尾至第一個非靜音訊號 | 30 | 2,172 | 3,629 |
### 比較同一套裝置辨識下的三種通話模式

使用上面產生的合成對話時，可指定角色通話的節奏。測試會在開麥前設好模式，並在每輪送出時核對通話實際使用的模式。使用的本機文字模型、生成設定和合成器相同，可以觀察等候、分句和播放的差異。供應商模型、付費語音通話與音質沒有參與這項比較。單次測量受機器負載影響，請勿從模式名稱推斷實測排序。

```bash
for pace in flash natural studio
do
  CALL_LOCAL_MODEL="$PWD/quantized" DEVICE_PACE="$pace" DIALOGUE=1 \
    node "$D/evaluate-device.mjs" "$PACK" turns > "voice-$pace.log"
  node "$D/report-device.mjs" "voice-$pace.log" turns/turns.json
done
```

2026-12-31 在相同 Linux x86-64 機器上，依極速、自然、細緻順序，各跑一通已預熱的 Chromium 電話。每通使用相同的 40 段合成輸入與上一節的裝置辨識、本機 Qwen 和 eSpeak NG。每通需回答的 30 輪均只送出一次，指定語言相符，另 10 輪均維持安靜。五段混語包含在內。表中前三組時間為 P50 / P95，單位均為毫秒。最後兩欄按實際有聲回答的輪數計算。

| 模式 | 話尾至裝置轉錄 | 收到轉錄至送出 | 話尾至非靜音輸出 | 800 ms 內 | 1,500 ms 內 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 極速 | 887 / 1,437 | 1 / 15 | 1,863 / 3,598 | 0 / 30 | 3 / 30 |
| 自然 | 1,067 / 2,075 | 1 / 38 | 2,314 / 3,928 | 0 / 30 | 0 / 30 |
| 細緻 | 824 / 1,484 | 1 / 10 | 2,435 / 4,012 | 0 / 30 | 1 / 30 |

90 輪有聲回覆中，有 62 輪只計轉錄就超過 800 ms。等待發言結束的時間已扣除轉錄花費的時間，不能把首音延遲全部歸因於靜音門檻。逐輪比較相同輸入，極速分別在 23 / 30 輪比自然早出聲、20 / 30 輪比細緻早出聲。錄音切段及執行期間系統負載會變動。這些輸入的第一語言和語句長度有限，也沒有人工評估語氣、口音或回覆品質。

### 裝置辨識速度比較

目前五語包優先使用[專用單執行緒編碼器](../sense/README.md)。比較加速前後可使用相同的瀏覽器、資料和一般網站環境，並記錄輸出中的 `speech engines`。`dot` 和 `simd` 代表兩種單執行緒運算路徑，`ort` 代表原有執行環境。

下方執行緒比較針對 ORT。一般網站在這條路徑上沿用單執行緒。只有已具跨來源隔離、可共用 WASM 記憶體、回報至少四個邏輯核心且非行動裝置的瀏覽器，才會嘗試兩個執行緒。若裝置明確回報記憶體低於 4 GB，仍使用單執行緒。這個調整沿用現有頁面隔離政策，不改網站標頭。初始化失敗時會關閉舊 Worker，改從已經過完整性檢查的快取重試一次。開始解碼後不重送音訊。

用相同路徑、相同樣本檢查本機差異。隔離選項只作用在測試用的迴圈位址。測試會印出瀏覽器請求的執行緒數，若瀏覽器不支援隔離或共享記憶體，請勿將這一輪計入多執行緒比較。

```bash
for iso in 0 1 1 0
do
  DEVICE_FALLBACK=1 DEVICE_ENGINE=ort DEVICE_ISOLATED=$iso DEVICE_COMPARE=1 node tools/call-vad/dialect/evaluate-device.mjs "$PACK" "$WAV" 10
done
```

`short.ms` 量測第 1 到第 3 秒的兩秒片段，`short.hash` 只比較這段公開語料的字串是否完全相同。完整朗讀的計時仍在 `ms`。兩項都從送入已預熱的模型算到收到轉錄為止。

2026-12-31 的開發實驗在 Linux x86-64 的隔離 Chromium 上固定相同的十段 FLEURS 錄音，分別以 1、2、3、3、2、1 個執行緒逐批測量。下表使用兩批合計 20 次的中位數。每批 10 段完整朗讀都選對語言，文字比對各有 31 個編輯差異。短片段每批選對 9 段，六批相同位置的結果雜湊一致。測量環境還在跑另一通 WebRTC 長測，執行時間會有波動。

| 實驗執行緒數 | 短片段 | 完整朗讀 |
| --- | ---: | ---: |
| 1 | 732 ms | 3,215 ms |
| 2 | 479 ms | 2,081 ms |
| 3 | 780 ms | 3,375 ms |

正式程式最高只開兩個執行緒。一般 GitHub Pages 頁面不符合跨來源隔離要求，上表不能視為正式站的速度或首聲延遲。

### 歌唱配詞的粵拼表

本機逐音配詞可選用 Unicode 16.0.0 Unihan 的 `kCantonese`。從 [Unicode 官方資料](https://www.unicode.org/Public/16.0.0/ucd/Unihan.zip) 抽出 `Unihan_Readings.txt`。壓縮檔 SHA-256 與 [輸入法的既有鎖定版本](../../ime/sources.lock.json) 相同。重建工具會先核對解壓後的來源，僅收錄 29,936 個有讀音的漢字，按 1,869 個帶調粵拼分組。輸出含原授權聲明，不含私人歌詞。字音選擇和聲調微調都在裝置上處理。

```bash
node tools/call-vad/dialect/jyutping.mjs /path/to/Unihan_Readings.txt --write
node tools/call-vad/dialect/jyutping.mjs /path/to/Unihan_Readings.txt
node tools/call-test/singing.test.mjs
CALL_SONG=1 node tools/call-test/call.e2e.mjs
```

省略 `--write` 可比對已簽入的字表。字表沒有多音字詞性或全句消歧資料，另由少量手寫規則處理「音樂」和「銀行」等詞。這個表只供配詞讀音使用，不參與通話中的語言或口音推斷。
