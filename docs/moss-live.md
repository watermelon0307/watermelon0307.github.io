# 設定 MOSS-Live 即時語音通話

MOSS-Live（[platform.moss.cn](https://platform.moss.cn)）是一個付費的即時語音服務。它可以一邊聽一邊說，你隨時插話它會停下來。餘溫把它做成通話的「即時語音引擎」選項，**預設關閉**。

選定 MOSS-Live 後，如果站台未設定、麥克風權限失效或連線中斷，通話會停止收音並保留文字輸入。若要換用其他語音服務，請在設定中重新選擇。

## 你要做的事

1. **註冊、拿金鑰**
   到 [platform.moss.cn](https://platform.moss.cn) 註冊帳號、儲值，在後台建立一把 API Key。
2. **把金鑰放進 Supabase**（不要放進網頁或 git）
   ```bash
   supabase secrets set MOSS_API_KEY=你的金鑰
   ```
3. **部署中轉函式**
   ```bash
   supabase functions deploy moss-live --no-verify-jwt
   ```
   一定要加 `--no-verify-jwt`。瀏覽器的 WebSocket 帶不了登入標頭，閘道的檢查一定會擋下來。登入改由函式自己檢查：沒登入餘溫的人連不上。
4. **在 App 裡打開**
   設定 → 聲音與通話 → 通話 → 語音引擎 → 選「MOSS · Live」，儲存後於下一通電話使用。
   下面會顯示後台狀態（已設定、沒設金鑰、還沒部署）。也可以選 MOSS 的聲音，清單是向 MOSS 讀的。

選填的 Secrets：

| 名稱 | 用途 | 預設 |
|---|---|---|
| `MOSS_MODEL` | 模型代號 | `moss-live-1.0` |
| `MOSS_ORIGINS` | 允許哪些網站連（逗號分隔） | `https://watermelon0307.github.io` |

## 價格提醒（2026-12-05 查的，以官方頁面為準）

- 語音通話約 **¥0.15／分鐘**（定價 ¥0.25，12/4 起打 6 折）。視訊約 ¥0.24／分鐘，這一版沒有開視訊。
- **每次接通先預扣 3 分鐘**。
- 同一個帳號最多同時 **3 條**。餘溫的函式另外限制每個人同時 1 條。
- 單次通話最長 60 分鐘，到了會自動掛斷，可以再打一次。
- 用量（`audio_duration_ms`）會寫在函式的 log 裡。這一版**不在餘溫扣點數**，語音通話要怎麼計費還沒定案。

## 還沒證實的事

- **語言**：官方文件沒寫支援哪些語言。繁體中文、粵語、日文、韓文能不能講好，要實際打一通才知道。
- **地區**：文件沒寫台灣或中國以外能不能用。
- **聲音**：文件只列了兩種（暖暖・女聲、木木・男聲）。用「註冊聲音」做的自訂聲音能不能在即時通話用，文件沒有寫。
- **Supabase 的 WebSocket**：函式用 Deno 的 `new WebSocket(url, { headers })` 帶金鑰連 MOSS。這是 Deno 專屬的寫法，Supabase Edge Runtime 應該支援，但還沒在真的專案上部署驗過。

## 怎麼運作

```
手機（餘溫）─ 你的登入憑證 ─▶ Supabase 函式 moss-live ─ Bearer MOSS_API_KEY ─▶ wss://api.mosi.cn/v1/realtime
```

- **轉送**：函式只轉送訊息和聲音，不看內容、不存聲音、不記對話，log 只記時長和用量。
- **聲音格式**：你的聲音是 16 kHz PCM，TA 的聲音是 24 kHz PCM。
- **角色設定**：角色的人設、外貌、背景、口癖、核心規則和說話語言，會組成 MOSS 的 `persona.prompt`。通話規則另外放在 `instructions`：守住角色、18+ 門檻照舊、沒做到的事不能說做了。
- **字幕**：角色講的不是中文時，字幕交給 `window.YWVoiceLang.subtitle()` 翻成中文。沒有這支程式就顯示原文。
- **字幕翻譯**　開啟雙語或翻譯字幕後，角色說完才交給裝置內已安裝的翻譯模型。沒有模型或遇到錯誤會保留原文，不會為字幕將內容另送雲端。MOSS 本身仍會接收通話音訊。
- **打字**：MOSS-Live 沒有文字輸入，所以通話中打字會照舊走原本的流程，MOSS 會先停下來。

程式：

- `supabase/functions/moss-live/index.ts`：中轉函式
- `supabase/functions/moss-live/moss_live_test.ts`：測試，執行 `node supabase/functions/moss-live/moss_live_test.ts`
- `yw-moss-live.js`：通話裡的引擎
- `os/voice.js`：設定頁
