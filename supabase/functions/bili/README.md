# B 站影片的公開資料（Supabase Edge Function「bili」）

「一起看」放 B 站影片時，網頁讀不到播放器裡的畫面，也讀不到 B 站的資料（B 站沒有開放跨網域）。
這個小函式在伺服器端讀 B 站**公開**的資料交給 TA，讓 TA 知道：

- **這部片在講什麼**：標題、UP 主、分區、簡介、分 P 標題、長度。B 站的片名也會自動帶進放映廳，不用自己填。
- **現在這段在說什麼**：CC 字幕（優先繁體中文，其次簡體、AI 自動字幕）。妳自己加了字幕檔的話，優先用妳的。
- **大家在刷什麼**：彈幕。只留時間和文字，不留發送者；很多時每 10 秒只留不重複的幾則（最多 3000 則）。TA 會知道「這一段大家在笑」，可以跟著笑或吐槽，並且知道那是陌生觀眾、不是妳說的。

範圍：
- **不需要任何金鑰，不登入 B 站**；不代任何人留言、按讚、投幣，也碰不到妳的 B 站帳號。
- 只讀所有人都看得到的資料。B 站有些字幕只給登入的人看，那種拿不到，TA 就只靠簡介和彈幕。
- 不記錄、不存任何東西。只允許 `https://watermelon0307.github.io` 呼叫，每個來源 IP 每分鐘最多 20 次。
- 還沒部署時，一起看照舊運作，只是 TA 讀不到這些資料。
- 番劇、課程、直播不讀（番劇和課程有版權限制，直播沒有固定內容）。

## 部署（二選一）

### A. 在 Supabase 後台貼上（不用安裝任何東西）

1. 打開 [Supabase 後台](https://supabase.com/dashboard) → 餘溫的專案（`lsgxrixqabdtlabjqyuz`）→ 左邊的 **Edge Functions**。
2. 按 **Deploy a new function** → **Via Editor**。
3. 名稱填 `bili`，把 [`index.ts`](./index.ts) 的內容整個貼上，按 **Deploy function**。
4. 部署好後打開這個函式的設定，把 **Enforce JWT Verification**（驗證 JWT）**關掉**（這個函式不需要登入）。
5. 回到餘溫 → 一起看 → 貼一部 B 站影片開始：會跳出「TA 讀到了這部片的簡介、字幕、N 則彈幕」；搭話設定裡也看得到 TA 讀得到哪些。

### B. 用指令（電腦有 Node.js）

```bash
npx supabase login
npx supabase functions deploy bili --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
```

## 選填設定（Edge Functions → Secrets）

| 名稱 | 用途 | 預設 |
|---|---|---|
| `BILI_ORIGINS` | 允許哪些網站呼叫（逗號分隔） | `https://watermelon0307.github.io` |
| `BILI_PER_MIN` | 每個來源 IP 每分鐘最多幾次 | `20` |

## 介面

- `GET /functions/v1/bili?bvid=BV…&p=1`（或 `aid=…`）→
  `{ title, owner, tname, desc, dur, part, pages, cid, sub: { lan, ai, cues: [{ s, e, t }] } | null, subWhy?, dm: [[秒, 文字], …], dmTotal, dmWhy? }`
- 加 `&sub=0` 不讀字幕、`&dm=0` 不讀彈幕。
- 失敗：`{ error, code }`，`code` 是 `bad_id`、`gone`（影片不存在）、`private`、`blocked`（B 站暫時擋住）、`upstream`、`busy`。
- `GET /functions/v1/bili`（不帶參數）→ `{ ok: true, v }`，用來確認有沒有部署好。

## 已知限制

- B 站的介面會改版，也可能擋下伺服器來的請求（回 `blocked`）。被擋時一起看照常運作，只是 TA 讀不到資料。
- 字幕走 B 站的 WBI 簽名介面（簽名用的金鑰來自 B 站公開的 `nav` 介面，不需要登入）。
- 彈幕先讀完整的 XML，讀不到再改讀新版分段格式（最多前 30 分鐘）。
