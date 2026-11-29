# 後端圖片文字辨識（Supabase Edge Function「ocr」）

餘溫讀表情包、照片上的字時，會先送到這個後端：

- Google 金鑰放在 Supabase 的 Secrets，網頁裡沒有、別人也看不到；換手機、加到主畫面都不用再貼金鑰。
- 只有登入餘溫的帳號能用（每次都向 Supabase 確認登入），每個帳號每分鐘最多 30 張、每天 800 張（可以調）。
- 先用 Google Cloud Vision 讀字；這把金鑰沒開 Vision（或專案沒綁帳單）就自動改用 Gemini。
- 後端還沒架好時，餘溫會改用「這台裝置的金鑰」或「離線辨識」，不會壞掉。

## 目前狀態

已經部署到餘溫的 Supabase 專案（函式名稱 `ocr`，JWT 驗證關閉、登入在函式裡檢查）。只差在 Secrets 加上 `GOOGLE_API_KEY`：
<https://supabase.com/dashboard/project/lsgxrixqabdtlabjqyuz/functions/secrets>（Key 填 `GOOGLE_API_KEY`，Value 貼金鑰，Save；不用重新部署）。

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
- **不想綁帳單**：用 [Google AI Studio](https://aistudio.google.com/) 的 Gemini 金鑰也可以，後端會自動改用 Gemini 讀字。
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
