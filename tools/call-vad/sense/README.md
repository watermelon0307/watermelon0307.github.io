# 裝置五語包的離線加速器

適用於已安裝 [五語辨識包](../dialect/README.md#裝置多語包) 的單段語音。一般聊天、未啟用的麥克風、雲端辨識與其他選用模型不需要這個檔案。`os/call-encoder.wasm` 不含模型權重，也不會要求網站開啟跨來源隔離。

## 部署與回退

1. `os/call-pack-worker.mjs` 只為 `encoderFile.model` 指定的 ONNX 版本讀取同源加速器。先核對長度和 SHA-256。瀏覽器可用時，選擇 `warmth.dot` 內的整數點積版本。其他支援 Wasm SIMD128 的裝置使用外層模組。每次只建立一份執行記憶體。
2. 本機自檢比較小型矩陣和逐項整數乘積，涵蓋負值、離群值、奇數列和尾端填充。點積的第二個輸入限定為 0 到 127，兩項相加不會超過 16 位元的有號整數範圍。離群權重的差額分開加回。
3. 完整驗證模型、儲存原始檔後才重排私有副本中的 281 個矩陣。通話間不共用輸入、推理結果或麥克風。每次結束清空本次用到的特徵、工作區及輸出，掛斷時關閉工作執行緒。模組沒有匯入主機函式。
4. 版本不符、代碼載入失敗、瀏覽器不支援或初始化失敗，沿用原有已核對的本機 ONNX Runtime Web。模型本身驗證失敗時停止初始化。兩種情況都不改用遠端辨識。
5. 原有的特徵擷取、詞典、自訂詞彙、解碼器及語言路由不變。舊版離線頁面可繼續使用已快取的 ORT。新版本的裝置包會在首次啟用時快取加速器，網站初次載入不下載語音包。

## 從原始碼重建

在儲存庫根目錄執行。已驗證 Python 3.12、ziglang 0.14.1 和 onnx 1.21.0。只需要重建 Wasm 時可略過 onnx 與模型檔。

```sh
python3 -m pip install ziglang==0.14.1 onnx==1.21.0
python3 tools/call-vad/sense/layout.py "$PACK/model.int8.onnx"
python3 tools/call-vad/sense/build.py --check
node tools/call-test/encoder.test.mjs
```

`layout.py` 僅檢查固定版本的尺寸、類型、位址、對齊及可寫範圍。`--write` 才會輸出位址表。變更模型需重新審核圖形、資料格式和推理結果。修改 C 程式後，執行 `build.py` 產生模組，更新工作執行緒的長度及雜湊，再用 `node tools/check/offline-carry.mjs --write` 更新離線清單。發布前請核對 [第三方授權](../../../THIRD_PARTY_NOTICES.md)。

## 本機比較

`PACK`、`DIALOGUE_DIR`、`WAV` 依[語音測試說明](../dialect/README.md)準備。模型和音檔不隨原始碼提交。比較時使用同一批特徵，輪換先後順序。逐段比對所有時間點、所有詞元的浮點輸出位元組，另測六個控制向量及最短、最長輸入。僅統計推理呼叫耗時，不含前處理、端點判斷、語言模型、合成或播放。

```sh
node tools/call-vad/sense/compare.mjs "$PACK" "$DIALOGUE_DIR" 40 both
FLEURS=1 node tools/call-vad/sense/compare.mjs "$PACK" "$WAV" 80 auto
node tools/call-vad/dialect/offline-device.mjs "$PACK" "$WAV"
DEVICE_FALLBACK=corrupt node tools/call-vad/dialect/evaluate-device.mjs "$PACK" "$WAV" 3
DEVICE_FALLBACK=1 node tools/call-vad/dialect/evaluate-device.mjs "$PACK" "$WAV" 3
```

`auto` 使用當地可用的快速版本與單執行緒 ORT 比較。`both` 也測 SIMD128，`simd` 可單獨測外層模組。`DEVICE_FALLBACK` 是迴圈位址測試伺服器的選項，模擬檔案損壞或缺失。`DEVICE_ENGINE=dot`、`simd` 或 `ort` 可指定預期的實際路徑，無法強制瀏覽器繞過自檢。

2027-01-01，Linux x86-64、Node 24，開發機單次量測，單位為毫秒。所有參與比較的輸出逐位元一致。每段最多 22 秒。此比較檢驗相容性，無法推算真人語音辨識正確率。

| 資料 | ORT P50 / P95 | SIMD128 P50 / P95 | 整數點積 P50 / P95 |
| --- | ---: | ---: | ---: |
| 40 段合成對話 | 504 / 918 | 452 / 839 | 258 / 448 |
| 80 段 FLEURS 公開朗讀，五個語種 | 2,493 / 4,309 | 未量測 | 1,491 / 2,788 |
