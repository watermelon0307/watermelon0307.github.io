# 通話中的本機文字語言判斷

當串流辨識器沒有提供語言，裝置也沒有已安裝的瀏覽器語言模型時，通話會嘗試在本機比對轉錄中的字詞。只發出一次向同站固定檔案的 GET，不附憑證、來源頁、語言或轉錄。只在開口後按需取得，聆聽預覽、停用偵測、裝置多語辨識包和節省流量等情形不啟動下載。計算與傳輸語音分開，不等待檔案，載入失敗沿用既有規則。載入後每輪仍可改變語言。

## 能力和界線

* `os/call-text.wasm` 在本機提供 62 種語言的文字線索。語系依拉丁、西里爾、阿拉伯與天城文四種文字分組，完整代碼見 [GROUPS](build.py)。同一語言的不同區域不在模型內另分。它不操作麥克風，不辨認說話者、聲音口音或籍貫。
* 由 [call-language.js](../../../os/call-language.js) 排除引文、極短附和與單個借詞。最多比對去引號後的 384 個 UTF-16 單元。每個片段只投一次票。新增判斷至少需要兩個有獨立證據的字詞。以首兩名權重差除以權重和加 192，取得相對差距。兩詞須達 0.31、三至四詞 0.22、五詞以上 0.16。這些分數沒有機率校準。單詞證據只能幫忙否決不可靠的猜測。
* 口頭指定回覆語言仍由同一個 Router 處理。裝置和辨識器提供的語言訊號優先。裝置的文字路徑不會單靠這個模型推斷粵語，亦不會單憑一個英文借詞改變中文回覆。共用書面文字的語言、近似拼寫、專有名詞和辨識錯字容易混淆。開啟原生語言模型、取得 ASR 標籤或手動指定語言後，實際結果可能不同。
* 每次計算後清空輸入、權重累積和標記陣列。Wasm 沒有匯入函式。載入前會核對長度及 SHA-256。部署檔案為 153,863 bytes，摘要 `03e689ea116aadc1b1d10a74c2cb05402a26a51738ee1f1b7b8938b15a13deff`。

## 語料與權重

[Google FLEURS](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd) 的文字源自 Conneau et al.（[2022](https://arxiv.org/abs/2205.12446)）。[Amazon MASSIVE 1.1](https://github.com/alexa/massive) 源自 FitzGerald et al.（[2022](https://arxiv.org/abs/2204.08582)），包含 [SLURP](https://aclanthology.org/2020.emnlp-main.588/)（Bastianelli et al., 2020）的原文及在地化內容。Copyright Amazon.com Inc. or its affiliates. 兩個資料集與衍生權重使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，見[來源與授權](../../../THIRD_PARTY_NOTICES.md)。

只用 train 訓練。FLEURS 同一語言相同句子編號保留第一次出現的轉錄。文字經 NFKC 正規化、轉小寫及分詞。對每句統計 2 到 5 字元的字串，標記詞首詞尾。按訓練集中出現的句數和兩組語料的平均句長調整權重。每個字串保留最具區別力的語言，近似平手捨棄。每個語言取 490 個字串，儲存共 30,380 組 32 位數值索引、語言編號與 8 位量化權重。阿爾巴尼亞語只使用 MASSIVE。按最高位元組分成 256 個區間，區間內保留其餘 24 位元，搜尋時能還原完整索引。建置會檢查被選中的索引互不重複，沒有附帶原句、音檔或說話者欄位。

## 重建與驗收

在專案根目錄用 Python 3.12、Zig 0.14.1 和 Node 24 重建。下載約 265 MiB，建議放在專案外。[sources.tsv](sources.tsv) 每行為 FLEURS 代碼和 train、dev、test 的檔案摘要，MASSIVE 完整壓縮檔的摘要在 [corpus.py](corpus.py)。已下載的資料可離線重用。

```bash
set -eo pipefail
P=tools/call-vad/polyglot
WORK=$(mktemp -d)
python3 -m venv "$WORK/env"
PY="$WORK/env/bin/python"
"$PY" -m pip install ziglang==0.14.1
"$PY" -B "$P/corpus.py" "$WORK" --fetch
"$PY" -B "$P/build.py" "$WORK" "$WORK/text.wasm"
cmp "$WORK/text.wasm" os/call-text.wasm
node tools/call-test/text.test.mjs
"$PY" -B "$P/corpus.py" "$WORK" --split test --offset 320 --limit 240 | PER_LANGUAGE=1 node "$P/evaluate.mjs"
"$PY" -B "$P/corpus.py" "$WORK" --split test --limit 1000000 | node "$P/evaluate.mjs"
```

## 測量結果

每句都從上一輪為 `zh-TW` 開始，無 ASR 標籤及原生語言模型。對照組只關閉新增的文字模型，保留原有的字形、詞庫與指令規則。按語言代碼的主要部分判定，合併同語言的不同地區。即使上一輪碰巧正確，信心不足也單列為保留。測量版本為本目錄的模型和路由，沒有測量口音、語音轉錄品質或角色回答。

| 文字樣本 | 句數 | 原路由判對 | 加入模型後判對 | 判錯 | 信心不足而保留 | 原先正確但改判或保留 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| FLEURS 每語言跳過 320 句，再取至多 240 句 | 1,516 | 423 | 1,340 | 36 | 140 | 0 |
| MASSIVE 同上 | 12,480 | 5,957 | 10,399 | 184 | 1,897 | 23 |
| FLEURS 全部 81 個設定 | 26,497 | 8,516 | 23,770 | 675 | 2,052 | 12 |
| MASSIVE 全部 52 個設定 | 154,648 | 74,023 | 129,352 | 2,180 | 23,116 | 362 |

前兩行是數值與規則確定後才評估的範圍，65 個 FLEURS 設定仍有可用句子。後兩行包含前兩行及開發時看過的測試樣本。兩組不能相加。訓練只採用各來源的 train，dev 用於測量分數門檻。個別用語和句型可能在不同資料切分重複。這批語料中的英文和其他高資源語言未代表實際使用比例。

完整集有 93,584 句採用文字模型決策，當中 285 句判錯。其餘由原有的文字、字形等規則判斷或維持上一輪。例如 FLEURS 粵語的 339 句書面轉錄只靠文字沒有一句能判為粵語，另見[加入聲學訊號的獨立測試](../dialect/README.md)。部分近似語言如波士尼亞語與克羅埃西亞語仍常混淆。

在開發機 Node 24.22.3 下，完整評估呼叫文字模型 212,562 次，單次函式 P50 約 0.011 ms、P95 約 0.054 ms。計時包括框選字串、正規化和本機查表。網路、首次下載與初始化、整輪語言路由、ASR、生成、播放都不在這段計時內。
