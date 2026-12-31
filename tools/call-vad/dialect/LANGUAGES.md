# 語音初判包

在「我的 → 通知與聲音 → 聲音與通話 → 智慧通話 → 語言」中開啟「語音初判」即可用輕量版。若想試更多語言，捲到同頁底部，按「下載初判包」，安裝後開啟「擴充語音初判」並按「完成」。安裝和測速均不使用麥克風。

初判只在聆聽語言為自動、開啟語言及非語言偵測，且通話已獲准使用麥克風的情況下顯示。語言提示可能有誤。轉錄開始後就以新的資訊為準，初判不設定回覆語言、修改歷史、啟動翻譯或換音色。原有五語輕量模型仍可先提供提示。擴充包缺少獨立的粵語類別，粵語可能顯示中文。轉錄服務的語種支援與音色限制照舊。

## 處理流程

* 支援 WebRTC、WebSocket、Scribe 和能取得單聲道數位訊號的角色通話。使用 WebSocket 時，初判與服務端斷句並行運作，兩者共用同一條獲授權的收音。此功能不將聲音傳給模型下載站，不保存錄音、聲紋或語言排名。通話本身的雲端服務仍會按所選引擎處理音訊。真人通話及歌房不使用此功能。
* [收音窗](../../../os/call-turn.mjs)採用 16 kHz。先保留最多 140 毫秒前音，累計人聲線索至少 300 毫秒，第一窗共 1.64 秒。若需要第二次確認，同一窗延伸到 2.70 秒。兩次都用同一個通話專用 Worker，不堆積工作，不等初判才送轉錄。已有輕量提示、角色正在播放、使用者靜音、出現轉錄、發言或通話已結束時，捨棄不合用的結果。
* [推論](../../../os/call-pack-worker.mjs)檢查 107 類輸出的總和與範圍。最大權重至少 0.995 才接受，若兩窗候選一致則第二窗至少 0.98。門檻以開發集試選，模型分數未經個人校準。無法判斷時保留空白。不根據語言推斷個人身分、出生地或母語。
* 執行單次超過 950 毫秒就丟棄，連續兩次過慢則暫停 30 秒。安裝時以兩次 1.64 秒靜音檢查速度，若都超過 720 毫秒，則只使用輕量模型。結束通話後可離線重測或移除。
* 下載須主動操作。三種語音包分別快取，若有已核對的相同執行環境，可省略重複下載。執行前再次檢查檔案長度及 SHA-256。移除擴充包不會刪除斷句包或裝置多語包。離線使用需要網站本身和本機檔案都還在。網頁儲存空間可能被裝置回收。

## 版本與出處

[krut42 轉換版](https://huggingface.co/krut42/voice-lid-ecapa-voxlingua107/tree/f050aac33e6908a2da7a74f6dde9790b79b69673)的 `lid-ecapa-voxlingua107.int8.onnx` 共 26,602,386 位元組。加上 ONNX Runtime Web 1.31.1 的 `ort-wasm-simd-threaded.wasm` 約 41.5 MB。完整雜湊與位址見 [call-pack.mjs](../../../os/call-pack.mjs)。網站保留原有 `lid-labels.txt` 順序（原檔 SHA-256 為 `8be3791b6a1dfe2db769f32e93d6e7571a42662f3336a33ad837409745d5af04`），在載入時以空格分隔，未修改模型權重。

* 原始模型為 [SpeechBrain 的 ECAPA-TDNN](https://huggingface.co/speechbrain/lang-id-voxlingua107-ecapa/tree/0253049ae131d6a4be1c4f0d8b0ff483a0f8c8e9)，[Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0)。參考 Mirco Ravanelli 等人，SpeechBrain，2021。
* 訓練語料出處為 Jörgen Valk 與 Tanel Alumäe，VoxLingua107，IEEE SLT 2021，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。網站沒有收錄訓練語料。
* 測試採用 Google 的 [FLEURS](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd/data) 13 種朗讀，Conneau 等人，2022，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。在本機解碼和擷取開頭，不隨網站發布錄音。[執行環境授權](../../../vendor/ort/LICENSE.txt)。

## 如何重現

依[五語初判的資料準備說明](README.md)取得 `--preview --test` 的 `eval` 目錄。將上述兩個模型包檔案存入 `pack`。在專案根目錄執行下列測試。前兩項不需下載模型。第三項只用內建輕量模型，第四項啟用擴充包。最後可選填筆數，例如加上 `13` 可先試每種語言各一段。

```bash
node tools/call-test/language-pack.test.mjs
node tools/call-test/pack.e2e.mjs
SMALL_ONLY=1 node tools/call-vad/dialect/evaluate-languages.mjs pack eval
node tools/call-vad/dialect/evaluate-languages.mjs pack eval
```

兩組測試皆由 Silero 決定相同起點，按每 20 毫秒一幀送進瀏覽器。每段取該起點後最多四秒，整段視為一次發言，顯示提示就結束。不向模型提供真實標籤，缺少起點或提示均計入總樣本。每次判斷後檢查原本的語言路由不變。測試期間沒有麥克風、語音轉文字或對話模型。實際通話若先收到文字，會直接停止初判，因此提示次數可能更少。
