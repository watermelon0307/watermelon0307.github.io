# 在連續語音裡加入環境聲

希望知道人聲與持續或間歇的噪音重疊時，是否還能保留原文、只要求角色回答一次，以及選對回覆語言。[插話測試](../README.md#插話附和與誤中斷)另行記錄只有環境音時是否錯停角色的聲音。

## 測試方法

使用同一批 [FLEURS 五語朗讀](README.md#轉錄與回覆分開核對)。華語、粵語、日語、英語、韓語各 16 段，每種語言各配兩次八種環境音。這些錄音是有標註的公開朗讀，沒有自然對話的發言權標記。每段以一次回覆作為本項工程測試的預期行為，不能換算出日常交流的搶話率。

環境聲取自 Karol J. Piczak 於 ACM Multimedia 2015 發表的 [ESC](https://github.com/karolpiczak/ESC-50) 資料集，僅使用 ESC-10 子集的第五折中八類共 64 段。[檔名與雜湊](esc10-order.txt)對應原始 WAV，原錄音作者、來源和個別授權見[逐檔署名](https://github.com/karolpiczak/ESC-50/blob/master/LICENSE)。[ESC-10 子集的授權為 CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。[Google FLEURS](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd) 由 Conneau 等人於 2022 年發表，採 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。沒有在專案或網站散布原始錄音、混合錄音和標註。

1. 將錄音轉為單聲道 16 kHz，背景使用 100 毫秒交叉淡化銜接，朗讀前後各保留 640 毫秒的環境聲。每一組含人聲 873.78 秒及額外背景 102.4 秒。
2. 朗讀從頭到尾的均方根和相同區間背景的均方根，依振幅比設定成 +10 dB 或 0 dB。朗讀本身的靜音也在計算範圍內。若超過峰值限制，等比例降低整段振幅。兩組配對與順序相同，沒有按語言調整參數。
3. 以原速送進 Chromium 同一通本機角色電話的 Web Audio 輸入。音訊經正式通話的收音、Silero、人聲切段、SenseVoiceSmall 裝置轉錄、語意判定與語言路由。實體麥克風、藍牙、硬體降噪和回音消除不在此量測範圍。回覆端採用測試程式，沒有雲端服務。
4. 對照標註計算字元編輯距離和要求角色使用的語言。若有多次請求，「最後語言相符」只取最後一次。「恰好一次且語言相符」另行計算。無請求也納入分母。

## 重現

依照[資料準備說明](README.md)完成含有 `labels.json` 的 `$WAV` 和 `$PACK`，並在 `$ESC10` 備妥上列原始環境音。設定 `$DATA` 為專案外目錄。從專案根目錄執行，測試結束可刪除產生的本機混音與標註。

```bash
set -e
umask 077
dir=tools/call-vad/dialect
python3 -m venv "$DATA/noise-env"
py="$DATA/noise-env/bin/python"
"$py" -m pip install numpy==2.6.0 scipy==1.18.1
for db in 10 0
do
  f="$DATA/level$db"
  "$py" "$dir/prepare-noisy.py" "$WAV" "$ESC10" "$f" --snr "$db"
  DEVICE_NOISE=1 DEVICE_CALL=1 FLEURS_LABELS="$f/labels.json" \
    node "$dir/evaluate-device.mjs" "$PACK" "$f" 80 > "$DATA/noise$db.log"
  node "$dir/report-device.mjs" "$DATA/noise$db.log"
done
```

## 只有聲音時，會不會誤答？

把兩種對照分開測。所有錄音都依序經過實際通話輸入，辨識器收不到參考標籤。角色端以本機回呼計數，沒有網路付費請求。研究問題是這個聲音會不會**觸發一次回答**，和它有沒有觸發人聲偵測、讓 AI 暫時降音、出現字幕或讓角色說完話不同。

* **純環境聲**取自上列 ESC-10。第二折供開發用，第三折留給測試。每折八十段，每段五秒，十類各八段，包括噴嚏、嬰兒哭聲、狗叫、時鐘和直升機聲。每四十段共用一通電話。完整檔名和 SHA-256 見 [esc10-quiet.txt](esc10-quiet.txt)。經轉換的聲音只在測試機使用。
* **簡短人聲**取自 [ASCEND](MIXED.md) 同一公開版本，使用 Holy Lovenia 等人的 2022 年語料，授權為 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。每個分割從 0.1 至 1.2 秒的錄音中依原標註選取四十段，以「好」「對」「嗯」等簡短回應為主。先取每個詞的第一筆、接著第二筆，直到湊滿數量，再按檔案原順序播放。同一輪可能只有聆聽回饋，沒有回答不一定是漏答。故僅呈現人聲起點、解碼與回應次數，勿把 `oneReply` 或 `all` 當作正確率。

沿用上方 Python 環境及 [ASCEND 檔案準備方式](MIXED.md#重現)。`ASCEND` 是兩份原始 Parquet 所在的資料夾，`ESC10` 指向未改動的音檔目錄。準備程式會核對每份輸入檔案，在網站目錄外建立三組測試輸入。結果摘要中 `full` 應為 `true`，`triggered` 表示至少觸發一次回答的錄音段數。

```bash
"$py" -m pip install duckdb==1.4.4
for split in validation test
do
  out="$DATA/controls-$split"
  "$py" "$dir/prepare-quiet.py" "$split" "$ESC10" \
    "$ASCEND/$split-00000-of-00001.parquet" "$out"
  for set in noise0 noise1 speech
  do
    DIALOGUE=1 node "$dir/evaluate-device.mjs" "$PACK" "$out/$set" > "$out/$set.log"
    node "$dir/report-device.mjs" "$out/$set.log" "$out/$set/turns.json"
  done
done
```

## 選用的本機環境聲過濾

在「聆聽」按「下載過濾包」，安裝完畢再開啟「過濾短促雜音」。需要保持「非語言聲音」啟用，預設不下載。開啟設定頁和測速都不啟動麥克風。安裝走相同的下載、來源驗證、離線重測和移除流程。

使用 [Google YAMNet](https://github.com/tensorflow/models/tree/master/research/audioset/yamnet) 的 [社群 ONNX 轉換](https://huggingface.co/bragigmbh/yamnet-onnx/tree/7491847842ee104f8639d82e3b3d9df359bd03a9)，Apache 2.0。原始模型輸出依照 521 個 AudioSet 類別排列。模型佔 16,061,896 位元組，連同與其他包共用的 ORT 執行檔，單獨安裝約 30.9 MB。安裝和讀取時都會檢查檔案長度和 SHA-256。其他功能不需安裝它。

* 在能取得本機 PCM 和分句邊界的 AI 角色通話內，跟著既有的發聲判斷，在短發聲後的停頓分析至多 975 ms 單聲道 16 kHz 語音。每次停頓至多送出一個視窗，沒有待辦佇列。繼續說話時舊結果失效，關麥或掛斷時釋放。畫面沒有音源身分或情緒標籤。
* Worker 只取 scores。在說話、低語、呼喊、唱歌與哼唱各項分數都低於 0.05，且排除靜音後另有聲音超過 0.30 時，才傳回一個雜音旗標。這兩個數字是測試用的保守界線，沒有校準為機率。單次超過 400 ms 或轉錄判斷已結束就不再等待。兩次過慢後停止使用。安裝時以零值音訊測速，兩次超過 300 ms 則先停用。
* 旗標只能請系統忽略一段孤立的疑似短促雜音，不能觸發回答、判定某人在場或更改回覆語言。要求等待、恢復、取消、直接呼叫、明確提問、補充更正及等候使用者回答時仍以原有規則為準。它不能阻擋雲端識別器收音或區分不同說話者。安靜或簡短的真正發言仍可能被忽略。

若要在上面的通話測試一併驗證這條路徑，先把此模型放到專案外的測試目錄，然後在執行 `evaluate-device.mjs` 時另加 `DEVICE_SOUND=1`。測試在隔離的瀏覽器中，以本機鏡像走完設定頁下載、測速、勾選、數十段通話輸入、關麥和刪除。下載完模型後鏡像拒絕新的模型請求。測試報表的 `soundChecks` 計入附帶偵測工作的轉錄片段所在錄音，`soundFlags` 則只記下轉錄時已有雜音旗標的錄音。旗標和實際阻止回覆要分開解讀。

```bash
model=yamnet_wave15600.onnx
url=https://huggingface.co/bragigmbh/yamnet-onnx/resolve/7491847842ee104f8639d82e3b3d9df359bd03a9
curl -fL "$url/$model" -o "$PACK/$model"
echo "eeb6971b50009526c918a324b8816c83b266856830c375cb3181efbce0f727a3  $PACK/$model" | sha256sum -c -

out="$DATA/controls-extra"
"$py" "$dir/prepare-quiet.py" test "$ESC10" \
  "$ASCEND/test-00000-of-00001.parquet" "$out" --holdout
for sound in 0 1
do
  for set in noise0 noise1
  do
    log="$out/$set-$sound.log"
    DIALOGUE=1 DEVICE_SOUND="$sound" node "$dir/evaluate-device.mjs" \
      "$PACK" "$out/$set" > "$log"
    node "$dir/report-device.mjs" "$log" "$out/$set/turns.json"
  done
done
```

使用 `--holdout` 時，環境聲改用另外的第四折，短人聲不變。重複的短人聲不可計為不同樣本。
