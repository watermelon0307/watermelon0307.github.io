# B 站短網址解析（Supabase Edge Function「b23」）

「一起看」貼 B 站 App 分享的短網址（`b23.tv/…`、`bili2233.cn/…`）時，要先知道它指向哪一部影片，才能把播放器放進放映廳。
瀏覽器自己跟不了 b23.tv 的轉址（B 站沒有開放跨網域），所以由這個小函式在伺服器端代跟，只回傳最後的影片網址。

- **不需要任何金鑰**，也不用登入；不記錄網址、不存任何東西。
- 只接受 b23.tv、bili2233.cn 的網址，轉址的每一站都必須是 bilibili 的網域，最多跟 5 站。
- v2 起也解析抖音的 `v.douyin.com/…` 短網址：轉址的每一站都必須是抖音的網域，回 `{ url: "https://www.douyin.com/video/<id>", vid, kind: "douyin" }`。
- 回傳前會把分享追蹤參數（`share_source`、`mid`、`vd_source`、`unique_k`…）全部拿掉，只留分 P（`p`）與時間（`t`）。
- 只允許 `https://watermelon0307.github.io` 呼叫；每個來源 IP 每分鐘最多 30 次。
- 還沒部署時，一起看會照舊用「陪看模式」並說「短網址暫時解析不出來」，不會壞掉。解析過的短網址會記在那台裝置上，第二次不用再問。

## 部署（二選一）

### A. 在 Supabase 後台貼上（不用安裝任何東西）

1. 打開 [Supabase 後台](https://supabase.com/dashboard) → 餘溫的專案（`lsgxrixqabdtlabjqyuz`）→ 左邊的 **Edge Functions**。
2. 按 **Deploy a new function** → **Via Editor**。
3. 名稱填 `b23`，把 [`index.ts`](./index.ts) 的內容整個貼上，按 **Deploy function**。
4. 部署好後打開這個函式的設定，把 **Enforce JWT Verification**（驗證 JWT）**關掉**（這個函式不需要登入）。
5. 回到餘溫 → 一起看 → 貼一個 `b23.tv` 的短網址：提示會從「正在找是哪一部…」變成「bilibili 影片（短網址）」。

### B. 用指令（電腦有 Node.js）

```bash
npx supabase login
npx supabase functions deploy b23 --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
```

## 選填設定（Edge Functions → Secrets）

| 名稱 | 用途 | 預設 |
|---|---|---|
| `B23_ORIGINS` | 允許哪些網站呼叫（逗號分隔） | `https://watermelon0307.github.io` |
| `B23_PER_MIN` | 每個來源 IP 每分鐘最多幾次 | `30` |

## 介面

- `GET /functions/v1/b23?u=https://b23.tv/XXXX` → `{ url, bvid?, aid?, kind: "video"|"bangumi"|"live"|"paid" }`
- 失敗：`{ error, code }`，`code` 是 `not_short`、`gone`（短網址失效）、`not_bili`、`unknown`、`upstream`、`busy`、`loop`。
- `GET /functions/v1/b23`（不帶 `u`）→ `{ ok: true, v }`，用來確認有沒有部署好。
