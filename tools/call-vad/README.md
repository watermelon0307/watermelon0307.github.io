# 通話中的本機人聲偵測

`os/call-vad.wasm` 使用 [Silero VAD 6.3](https://github.com/snakers4/silero-vad/tree/v6.3) 的 16 kHz 權重。模型由 Silero Team 提供，詳見 [MIT 授權](../../vendor/silero/LICENSE.txt)。餘溫在 `voice.c` 實作單路推論，由 `build.py` 核對來源、調整卷積排列並轉存半精度權重。常見指數用三個位元編碼，其他值保留原始指數，正負號和尾數完整保留。載入時還原為單精度運算。

同一份檔案的 `warmth.simd` 自訂區段包含一個選用的向量化運算核心，與通用版共用同一份權重和狀態。通用版匯入正弦和指數函數，向量版只讀取該實例的記憶體及指數函數。引擎不支援 SIMD 或區段缺失時，使用通用版，無須多發網路請求。

## 重建

在儲存庫根目錄使用 Python 3.12 與 Zig 0.14.1。建置過程可離線完成，使用上游發行的 [16 kHz 權重](https://raw.githubusercontent.com/snakers4/silero-vad/v6.3/src/silero_vad/data/silero_vad_16k.safetensors)。下列命令假設已經下載該檔案。

```bash
python3 -m venv /tmp/warmth-vad
/tmp/warmth-vad/bin/python3 -m pip install ziglang==0.14.1
/tmp/warmth-vad/bin/python3 tools/call-vad/build.py /tmp/silero_vad_16k.safetensors
node tools/call-test/vad.test.mjs
```

建置器只讀取 SHA-256 為 `64cf7fecff23d5f1c4053940a94290b21959efae78b32b6e535f69758591797d` 的權重。更新來源前需重新驗證推論結果。網站不需要安裝 Zig、Python 或雲端模型服務來執行此偵測器。

## 資料流與限制

- 通話開始且麥克風獲准後，本機分段的語音路徑才把音訊送給專用 Worker。只載入同站模組，每路輸入使用獨立的模型狀態。關閉「非語言聲音」後停用這個模型。
- 每幀 20 毫秒，重新取樣到 16 kHz。模型每 512 個樣本推論一次，沿用前一個區塊最後 64 個樣本和兩組循環狀態。辨識開始及結束使用不同門檻。音量、過零率、背景音量與短促噪音過濾仍生效。
- 音訊擷取不等待模型。模型載入失敗、回傳過慢或裝置無法使用 WebAssembly 時，會回到本機聲學判斷。最多送出六個尚未回報的區塊。重設後須等回覆才能再送新區塊。靜音、換裝置與結束通話會清除偵測狀態。
- 這一步只判斷片段內有沒有人聲，無法確定誰在說話、說了哪種語言、發言對象或語意是否完整。後續交由語音轉錄與智慧聆聽處理。使用雲端辨識或即時通話時，所選服務仍會接收處理通話所需的音訊。
- 需要校對推論時，將同一段 16 kHz 單聲道浮點訊號按 512 個樣本切分，主動清空新錄音的隱藏狀態，與上游同版 `silero_vad_16k_op15.onnx` 的 64 樣本上下文逐幀比較。分別檢查數值偏差、越過門檻的次數及最終送出結果。

## 插話、附和與誤中斷

在 WebRTC 角色通話中，先以短暫音量、過零率、波峰因數、週期性與最近的人聲訊號做可恢復的靜音。音訊區塊長 20 ms，模型每 32 ms 更新一次，兩個時鐘會逐漸錯開。最多保留十四格的音量值（280 ms），模型可以在最初 100 ms 的停頓期間對齊短音。人聲分數偏低時還要有近期的重疊語音線索、變化中的音量及至少 140 ms 的發聲。偵測器一時無法回報分數時，先由聲音判斷確認開頭，才補算發聲長度。這段資料不含音檔。連續的人聲證據或明確插話才可取消回覆。附和之後可以繼續說「等一下」，同一段輸入仍能轉成插話。

WebSocket 路徑的語意斷句交由服務處理。自動回覆與自動中斷都關閉，由用戶端掌握回覆權。短暫停播會保留 PCM 佇列和各段已播的取樣位置，確認附和後續播，真正取消時排除停播時間。WebRTC 在已有 AudioWorklet 而且音訊環境運行時，改由同一個音訊處理緒暫存最多兩秒的角色聲音。平常直接透傳，遇到附和就從還沒播的取樣接續。只有出現低於門檻的空白段才略為收回延遲，不改變角色音高。若回覆的結束事件先於緩衝區排空，會等尾段播完才記入聊天。取消會先在本機靜音及清空，若已知音訊項目則以渲染時鐘估計播放進度，額外要求服務端修剪。估計值不含系統混音或外接裝置緩衝。舊瀏覽器仍採用媒體元素靜音，恢復時可能略過部分音節。

重複的短音節可能被人聲模型當成固定背景。連續三個 32 ms 分析窗提供人聲證據後，再經過 384 ms 無人聲，重置模型的循環狀態。麥克風、訊框相位、底噪估計及語意等待維持原狀。這個重置與發言結束無關。測試分成模型內連續 120 次、80 種時間差和瀏覽器實際傳輸三項，三者使用相同一段合成語音，僅用來檢查時鐘和偵測器能否配合。

在專案根目錄使用現有 Node.js 和 Playwright 環境。第一項會把專案內同一段 160 ms 合成語音每次平移 2 ms，覆蓋兩個時鐘對齊前的 80 種相位，不需要外部服務。

```bash
node tools/call-test/answer.test.mjs
node tools/call-test/answer.e2e.mjs
node tools/call-test/vad.test.mjs
node tools/call-test/overlap.test.mjs
RTC_FIREFOX=1 RTC_SHORT=200 node tools/call-test/webrtc.e2e.mjs
node tools/call-test/stream.test.mjs
node tools/call-test/socket.e2e.mjs
RTC_FIREFOX=1 RTC_IMPAIR=1 node tools/call-test/webrtc.e2e.mjs
```

弱網測試僅在指定的 Firefox 測試環境開啟。暫時的瀏覽器設定檔讓本機測試頁直接取得兩個測試端點的 ICE 位址，測試結束就刪除。兩端必須同在這台機器的私有 IPv4 或本機回環位址。測試暫時在該位址開啟一個 UDP 連接埠，只接收及轉交這兩個測試端點之間的封包，不記錄位址、內容或金鑰。在通話中途雙向加入 36～74 ms 延遲與 7.4% 的隨機丟棄機率，使用真實 Opus 和資料通道，檢查弱網提示、五輪跨語言回覆和復原。轉錄和回覆事件由本機測試資料產生。不要在一般瀏覽器、公開介面或正式服務上執行這個測試工具。

### 另備測試語料

朗讀檔依[說明](dialect/README.md)準備各語言的 FLEURS 測試集，設定 FLEURS_AUDIO 指向 eval 目錄。合成短句則使用同頁的 dialogue.py，設定 DIALOGUE_AUDIO 指向該輸出目錄。這些檔案都不會收進網站。

```bash
RTC_FIREFOX=1 RTC_BARGE_SAMPLES="$FLEURS_AUDIO" node tools/call-test/webrtc.e2e.mjs
RTC_FIREFOX=1 RTC_BARGE_SAMPLES="$FLEURS_AUDIO" RTC_BARGE_OFFSET=16 node tools/call-test/webrtc.e2e.mjs
RTC_FIREFOX=1 RTC_BARGE_SAMPLES="$FLEURS_AUDIO" RTC_BARGE_MARKED=1 node tools/call-test/webrtc.e2e.mjs
RTC_FIREFOX=1 RTC_BARGE_SAMPLES="$DIALOGUE_AUDIO" RTC_BARGE_DIALOGUE=1 RTC_BARGE_COUNT=40 node tools/call-test/webrtc.e2e.mjs
```

每個測試以同一音訊時鐘排程麥克風訊號並量測接收端第一次套用靜音。按 10 ms 計 RMS，找到第一個超過第 99 百分位值 9% 且在連續九格中有至少六格超過門檻的位置，再取前 80 ms 到後 800 ms。第 99 百分位值縮放為 0.09。開頭若有底噪、低頻爆音或空白，這個能量參考點就可能早於實際人聲。單獨回報早於參考點、沒量到以及 150 ms 內三種情況。分位數只計非負有效樣本，不代表實體揚聲器、耳機、藍牙或服務端取消延遲。

另設 `RTC_BARGE_MARKED=1`，用各語言第 32–47 號檔案共 80 段，獨立於前兩組。取樣前先檢視這批朗讀的時頻圖，以 25 ms Hann 窗、4 ms 步長、512 點頻譜、10 ms 單位估計第一音節的起始，排除前置點擊聲、穩定底噪和呼吸聲。標記固定於 [barge.mjs](../call-test/barge.mjs)，不依賴待測人聲模型的輸出。保留標記前最多 360 ms 的實際環境和之後 800 ms 的訊號。這些參考點有數十毫秒的不確定性，不能視作人工核對的逐音素真值，結果也不能跟能量測試直接相減。

另可在本機準備 [Karol J. Piczak 的 ESC-10](https://github.com/karolpiczak/ESC-50#license) 環境音和 list.txt，每行為原始 WAV 檔名、空格、類別。僅採用該資料集 CC BY 子集，依[原作者標示](https://github.com/karolpiczak/ESC-50/blob/master/LICENSE)取得測試用素材。調整用的 64 段包括全部 sneezing 以及第一折的 dog、rain 和 clock_tick。另取第五折其餘九種聲音做獨立檢查。每輪額外有四段程式產生的非語音測試訊號。

```bash
RTC_FIREFOX=1 RTC_BARGE_COUNT=0 RTC_BARGE_SAMPLES="$ESC10" RTC_BARGE_NOISE="$ESC10" node tools/call-test/webrtc.e2e.mjs
```

環境音分開統計暫時靜音、送出分段及文字辨識前取消播放。測試結束後送入固定清理事件，沒有請雲端辨識音訊。錄音環境、高噪音下的判定和真實對話誤搶話率還需個別驗證。

### 本機複測結果

2026-12-31 在 Linux Firefox 以兩個本機 WebRTC 端點測試。每一列各含五種語言，每種 16 段。以網頁套用靜音的時間估計第一次讓出聲音的反應時間。資料通道使用測試用的轉錄和回覆，因此下表無法反映付費服務斷句的延遲，也沒有量測耳機或揚聲器端的音訊緩衝。

| 起點參考 | 0～150 ms 內靜音 | 逾 150 ms | 早於參考點 | 未靜音 | 有效筆數 | P50 / P95 | 本機進一步取消播放 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 自動能量，16～31 | 66 | 9 | 0 | 5 | 75 | 68 / 689 ms | 50 |
| 時頻圖，32～47 | 78 | 0 | 2 | 0 | 78 | 89 / 124 ms | 54 |

兩批音檔與參考點都不同，分位數只納入參考點之後的有效時間。時頻圖組的兩筆提早 212 和 60 ms，均沒有列為達標。暫時靜音後仍會辨別短附和、誤觸或插話，故暫時靜音與最終取消的次數不同。這兩輪都沒有達到每次插話均在 150 ms 內的要求。

自動能量組另加 72 段 ESC-10 第五折環境音和四段合成干擾。六段真實環境音讓播放器暫時靜音，這 76 段都沒有導致送出語音或取消回覆。當環境聲和人聲同時出現，另見[混合噪音轉錄測試](dialect/NOISE.md)。

弱網一輪實際延遲了兩個方向各 463、413 個封包，分別丟棄 36、32 個封包。網路狀態曾顯示封包遺失率 6.3%，五輪皆接到回覆。停止施加干擾後，同一連線解除了弱網提示。當時讀值為往返 138 ms、抖動 13 ms、封包遺失率 2.7%。

### 兩小時不掛斷換語言

使用同一個 Firefox 測試環境，透過本機兩端的實際 WebRTC 音軌互傳 Opus。測試聲源由程式提供，語音辨識、文字回答和服務端的續期事件使用固定測試資料。沒有撥給真人、連到外部語音模型或使用實體麥克風。測試只檢查連線、逐輪狀態、聲音接收及續線時的上下文。

```bash
RTC_FIREFOX=1 RTC_STALL_RECOVERY=1 RTC_SOAK_MINUTES=120 node tools/call-test/webrtc.e2e.mjs
```

第一小時連續使用中文，滿一小時後依序切換中文、日語、英語、粵語、韓語，再測中文夾英文和引用日文。每四輪觸發一次插話。開頭另測暫停背景偵測器，確認主執行緒短暫接手且能自動回到原音訊通道。通話中每輪核對收音軌和音訊傳輸，驗證語言決策，換連線時不重取裝置。掛斷後釋放收音。

2026-12-31 一次完整測試共 7,200,203 ms，726 輪，其中後半段 363 輪測語言跟隨，共插話 181 次，自動續線兩次。通過全部斷言，未記錄頁面錯誤。這裡的「跟隨」是對測試端給定字幕的反應，不能換算出真人口音辨識準確率、實際模型的回覆延遲或行動網路的服務可用率。
