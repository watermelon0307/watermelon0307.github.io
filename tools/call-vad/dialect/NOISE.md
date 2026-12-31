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
