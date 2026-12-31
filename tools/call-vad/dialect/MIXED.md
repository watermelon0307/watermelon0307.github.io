# 真人中英混語的離線複測

測的是「裝置多語」與角色的聆聽、斷句和語言選擇。分開計算兩個問題。第一，轉錄能保留幾個英文單字？第二，在中文裡只夾一個英文單字時，系統何時選擇用英文接話？

## 測試資料

使用 Holy Lovenia 等人於 LREC 2022 發表的 [ASCEND](https://huggingface.co/datasets/CAiRE/ASCEND/tree/737e9800ae31be9932ba8464c80366559bd28424)，完整名稱為 *A Spontaneous Chinese-English Dataset for Code-switching in Multi-turn Conversation*。授權為 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。本機篩出標為 mixed 的 validation 與 test 全部錄音，依原檔順序以不同編號取用。只拆出原始 16 kHz 單聲道 PCM 與對應文字，沒有使用說話者欄位，沒有訓練模型。標註和錄音不會打包或隨站台發布。

* 檔案組依輸入長度處理音檔，停頓、判斷要不要回答和上一輪的語言都不影響該組結果。
* 通話組使用 Chromium 的 Web Audio 將聲音依原速送進同一通測試角色電話。保持一般單執行緒的本機辨識設定，檢查收音切段、語言路由和是否發出請求。回覆服務用本機測試替身，沒有將音訊或字幕傳給模型供應商。統計的回覆語言只代表系統送往角色的指令，不包含生成和合成服務的實際回答。
* 兩組都不使用麥克風。參考文字留在測試程式，沒有送入辨識器。測試頁在當次轉錄完成後才比對，紀錄中只印出數量、語言標記、時間和狀態。

## 指標

先移除標註的 `[UNK]`，以 NFKC 正規化，統一大小寫並以站內的繁體轉換表處理中文字。字元編輯距離依字母、數字和組合符號計算。混語編輯距離則將每個漢字、一整段連續的英文字母 a 到 z 和一整段連續的阿拉伯數字分別算一個單位，撇號略去。每一段先計算最少插入、刪除和替代次數，再用總和除以所有參考單位數。兩種指標的分母不同。斷詞、數字、口語拼法與停頓都可能造成差異。這是這裡使用的定義，不能直接與論文或其他服務的官方數字比較。

只在標註同時含有漢字和英文字母的錄音中檢查「保留兩種文字」及「至少一個英文詞相符」。後者只要一個完整的英文單字吻合便記一筆，不要求其餘單字或順序正確。另取至少五個漢字、恰好一個英文單字的子集，檢查轉錄是否保留此詞、是否送出回覆請求、最後要求的回覆語言。這個條件只是檢視混語的近似分組。原始語料沒有「應該何時回答、應使用哪種語言」的標註。片段可能是附和、未完句或前一句的補充，前後也不一定來自同一段談話。

## 重現

使用 Python 3.11 以上與 DuckDB 1.4.4。從上方固定版本的 `main` 目錄取得 `validation-00000-of-00001.parquet` 和 `test-00000-of-00001.parquet`，放到工作目錄外的 `$DATA`。`prepare-mixed.py` 會核對雜湊，輸出路徑必須是還不存在的站外目錄。準備 Node.js、Playwright、Chromium 及[裝置多語包](README.md#裝置多語包)所用的 `$PACK`，從專案根目錄執行下列指令。

```bash
set -e
umask 077
python3 -m venv "$DATA/eval"
"$DATA/eval/bin/python" -m pip install duckdb==1.4.4
dir=tools/call-vad/dialect
node tools/call-test/reference.test.mjs
for split in validation test
do
  "$DATA/eval/bin/python" "$dir/prepare-mixed.py" "$split" \
    "$DATA/$split-00000-of-00001.parquet" "$DATA/mix-$split"
  for live in 0 1
  do
    log="$DATA/$split-$live.log"
    DEVICE_MIXED=1 DEVICE_CALL="$live" node "$dir/evaluate-device.mjs" \
      "$PACK" "$DATA/mix-$split" > "$log"
    node "$dir/report-mixed.mjs" "$log"
  done
done
```

`report-mixed.mjs` 核對每段序號、處理位置與整輪是否完成。可在 `evaluate-device.mjs` 最後指定較少筆數觀察執行，但只有 `full` 為真時才是完整分割。不要拼接不同的通話紀錄。
