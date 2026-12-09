# 劇本庫（os/Scripts.html）

大家寫的 AI 互動劇本：寫好上傳、營運審核通過後放到「社群」，任何人都能開始玩。AI 當說書人，照劇本裡的世界觀、角色、規則、狀態欄和結局陪玩家玩；玩家可以點建議行動，也可以自由輸入。

## 檔案

| 檔案 | 做什麼 |
| --- | --- |
| `os/Scripts.html`、`os/scripts.js`、`os/scripts.css` | 畫面：精選／社群／我的、劇本介紹、寫劇本、上傳、遊玩 |
| `os/script-card.js` | 劇本格式（`WarmthScript`）：欄位上限、`norm`、分級 `rate`、文字檢查 `check`（用 `char-card.js` 同一套字典）、官方範例 `SAMPLES` |
| `os/script-lib.js` | 社群劇本庫的資料層（`WarmthScriptLib`）：直接打 Supabase PostgREST（publishable key＋登入的 access token） |
| `supabase/migrations/20261232_warmth_script_library.sql` | 資料表、RLS、觸發器檢查、喜歡、遊玩次數、檢舉、營運函式 |
| `supabase/functions/llm/index.ts` | 營運用：`GET /admin/scr`、`/admin/scr/counts`，`POST /admin/scr/review` |
| `ops/ops-scr.js` | 營運後台「角色管理中心 → 劇本審核」 |

## 劇本格式

`{ title, tagline, intro, cover, hue, genre, tags[], romance, world, you, youAsk, cast[{name, age, role, desc}], opening, first[], rules, len, stats[{name, init, min, max, desc}], endings[{name, cond}], tips[] }`

- `opening` 照作者寫的原文顯示；`first` 是開場後的建議行動。
- `rules` 是給說書人的規則與文風，玩家在介紹頁看不到（營運審核時看得到）。
- `len`：每回合短／中／長（約 200／400／700 字）。
- 封面是前端壓到 480×270、220KB 以內的 data 圖片，不收外部網址。

## 遊玩

- 每回合 `POST /api/ai/design`（使用者自己的 AI 設定）。系統提示固定寫明內容界線，作者的規則排在後面、不能改變界線。
- AI 在劇情最後輸出一行 `<<STATE {"stats":{…},"choices":[…],"ending":null|"結局名稱"}>>`；前端把狀態夾在劇本的最小～最大值之間，只接受劇本裡有的結局名稱。
- 劇情超過 26 段時，較早的部分濃縮成前情提要，只留最近 10 段原文。
- 進度、三格存檔、解鎖的結局都存在這台裝置（`localStorage` 的 `warmth.scripts.play.v1`），不會上傳。自己寫的草稿在 `warmth.scripts.mine.v1`，可以匯出／匯入 `.json`。

## 分級與審核

- 戀愛向劇本：登場角色都要填 18 歲以上的年齡，不能像未成年（前端 `rate()`、資料庫 `minor_ck` 都擋）；玩家要在 App 裡確認滿 18、沒開未成年模式（`/api/theater/gate`）才能開始。說書人寫到曖昧、告白、牽手、擁抱為止。
- 成人向劇本（`card.adult`，寫劇本時打開「成人向（18+）」）：一定也是戀愛向，規則同上；說書人可以寫成年角色之間雙方自願的露骨親密場景。社群列表只給確認滿 18、沒開未成年模式的人看（`adultOK()`），開始玩之前 `gate()` 再確認一次。資料庫 `adult_ck` 要求 card 與 rating 的標記一致、而且是戀愛向。
- 不管哪一種劇本、作者怎麼寫規則，說書人都不寫未成年人的戀愛或性內容，也不寫強迫、下藥、威脅、控制他人身體這類非自願的情慾情境（寫在說書人的系統提示裡，作者的規則改不了）。
- 上傳到劇本庫的文字（名字、簡介、世界觀、角色、開場、規則…）不分成人向與否都要全年齡：成人字詞、聯絡方式、把強迫或藥物控制包裝成情慾玩法的內容，前端與資料庫觸發器都會擋。成人向的露骨描寫是說書人遊玩時寫的，不放在上傳的文字裡。
- 新上傳與改過內容的都是「審核中」，只有作者看得到；營運通過才上架。不通過、下架都要寫原因，作者在「我的上傳」看得到。
- 3 位不同玩家檢舉、營運還沒處理，就自動下架等複查。
- 上傳前要勾三項聲明（自己寫的／封面有權使用／沒有冒用真人、未成年戀愛或露骨內容）。每個帳號一天最多 10 本、總共最多 40 本。

## 上線

套用遷移、重新部署 `llm`：見 [`docs/deploy/README.md`](deploy/README.md)。沒套用之前，「精選」和自己寫的劇本照常能玩，「社群」分頁會顯示還沒開通。
