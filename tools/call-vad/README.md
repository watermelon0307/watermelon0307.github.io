# 通話中的本機人聲偵測

`os/call-vad.wasm` 使用 [Silero VAD 6.3](https://github.com/snakers4/silero-vad/tree/v6.3) 的 16 kHz 權重。模型由 Silero Team 提供，詳見 [MIT 授權](../../vendor/silero/LICENSE.txt)。餘溫在 `voice.c` 實作單路推論，由 `build.py` 核對來源、調整卷積排列並轉存半精度權重。載入後以單精度運算。執行時只匯入正弦和指數函數。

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
