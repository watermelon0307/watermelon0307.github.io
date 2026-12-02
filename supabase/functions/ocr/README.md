# 後端圖片文字辨識（Supabase Edge Function「ocr」）

餘溫的讀字設定（設定 → AI 與語音 → 圖片文字辨識 → 進階：用哪一種辨識）選「自動」或「只用後端」時，會先送到這個後端：

- Google 金鑰放在 Supabase 的 Secrets，網頁裡沒有、別人也看不到；換手機、加到主畫面都不用再貼金鑰。
- 只有登入餘溫的帳號能用（每次都向 Supabase 確認登入），每個帳號每分鐘最多 30 張、每天 800 張（可以調）。
- 先用 Google Cloud Vision 讀字；這把金鑰沒開 Vision（或專案沒綁帳單）就自動改用 Gemini。
- 後端還沒架好時，餘溫會改用「這台裝置的金鑰」或「離線辨識」，不會壞掉。

## 目前狀態

已經部署到餘溫的 Supabase 專案（函式名稱 `ocr`，JWT 驗證關閉、登入在函式裡檢查）。只差在 Secrets 加上 `GOOGLE_API_KEY`：
<https://supabase.com/dashboard/project/lsgxrixqabdtlabjqyuz/functions/secrets>（Key 填 `GOOGLE_API_KEY`，Value 貼金鑰，Save；不用重新部署）。

### 第 3 版（2026-12）：要重新部署一次

這一版只升級讀字的品質，**用途沒有變**（一樣只讀圖上的字，不描述照片、不做別的事），所以不需要重新同意什麼；但要照下面「部署」的步驟**重新部署一次**，新的讀法才會生效（沒重新部署也不會壞，只是照舊版讀）。

- 照片、截圖、文件、手寫、菜單改用 Cloud Vision 的 `DOCUMENT_TEXT_DETECTION`（段落和密集的字比較準），語言提示 `zh-Hant`、`en`；表情包照舊用 `TEXT_DETECTION`。
- Gemini 型號換成 `gemini-flash-lite-latest` → `gemini-flash-latest` → `gemini-3.5-flash-lite` → `gemini-3.8-flash`（2.0、2.5 已停用）；思考壓到最低、看圖用高解析度。
- 問法依照片種類分開寫：字形照抄、不做繁簡轉換、不改錯字；直排由右往左讀；手寫看不清楚的字標「？」；菜單保留分組與價格。
- 餘溫的讀字設定預設「只在我按的時候讀」，用的是這台裝置的離線辨識（照片不出裝置；第一次要下載約 10MB 的辨識資料，比較慢）——**照預設不會用到這個函式**。
- 要用這個函式：設定 → AI 與語音 → 圖片文字辨識，改成「需要時自動讀」（模型看不到圖、上傳表情包時）或「每張都讀」，辨識方式會自動換成「自動」；或者在「進階：用哪一種辨識」直接選「自動」「只用後端」，按「讀出圖片文字」時就走這裡。經過這個函式的照片會送到 Google（要登入餘溫）。

## 部署（二選一）

### A. 在 Supabase 後台貼上（不用安裝任何東西）

1. 打開 [Supabase 後台](https://supabase.com/dashboard) → 餘溫的專案（`lsgxrixqabdtlabjqyuz`）→ 左邊的 **Edge Functions**。
2. 按 **Deploy a new function** → **Via Editor**。
3. 名稱填 `ocr`，把 [`index.ts`](./index.ts) 的內容整個貼上，按 **Deploy function**。
4. 部署好後打開這個函式的設定，把 **Enforce JWT Verification**（驗證 JWT）**關掉**：登入會在函式裡自己檢查，關掉才不會擋到新版的登入憑證。
5. Edge Functions → **Secrets** → 新增 `GOOGLE_API_KEY`，值貼你的 Google API Key → **Save**。
6. 回到餘溫 → 設定 → AI 與語音 → 圖片文字辨識：看到「已連上」，按「測試辨識」試一次。

### B. 用指令（電腦有 Node.js）

```bash
npx supabase login
npx supabase functions deploy ocr --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
npx supabase secrets set GOOGLE_API_KEY=你的金鑰 --project-ref lsgxrixqabdtlabjqyuz
```

## Google 金鑰

- **最準**：[Google Cloud 主控台](https://console.cloud.google.com/) → 啟用 **Cloud Vision API** → 建立 API Key。Cloud Vision 要先幫專案綁定帳單（每月前 1000 張免費）。
- **不想綁帳單**：用 [Google AI Studio](https://aistudio.google.com/) 的 Gemini 金鑰也可以，後端會自動改用 Gemini 讀字。注意：Gemini **免費層**送去的內容可能被 Google 拿去改進產品，也可能有人工審閱；私人照片建議用付費層的金鑰（或用 Cloud Vision）。
- **限制金鑰**：給後端用的金鑰請加「API 限制」（只開 Cloud Vision API，要用 Gemini 再加 Generative Language API），**不要**設「網站（HTTP 參照網址）限制」——後端呼叫 Google 時沒有網址，會被擋下來。之前貼在聊天裡的那把建議作廢，另外建一把新的放進 Secrets。

## 可以調整的 Secrets

| 名稱 | 說明 |
| --- | --- |
| `GOOGLE_API_KEY` | 必填。Google 的 API Key |
| `GOOGLE_VISION_KEY` | 選填。Vision 用另一把金鑰 |
| `GEMINI_API_KEY` | 選填。Gemini 用另一把金鑰（例如 AI Studio 的） |
| `OCR_ENGINE` | `auto`（預設：先 Vision，不能用改 Gemini）、`vision`、`gemini` |
| `OCR_ORIGINS` | 允許呼叫的網站，逗號分隔（預設 `https://watermelon0307.github.io`） |
| `OCR_PER_MIN`、`OCR_PER_DAY` | 每個帳號每分鐘、每天最多讀幾張（預設 30、800） |

## 檢查有沒有架好

用瀏覽器打開 <https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/ocr>：

- `{"ok":true,"ready":true,...}`：好了。
- `"ready":false`：函式部署好了，但還沒設定 `GOOGLE_API_KEY`。
- 找不到（404）：函式還沒部署，或名稱不是 `ocr`。
