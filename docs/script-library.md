# 劇本庫（2026-12-25 已從 App 移除）

App 裡的劇本庫（寫劇本、社群、遊玩）依使用者決定刪除，前端 `os/Scripts.html`、`os/scripts.*`、`os/script-lib.js` 都不在了。這份文件留著說明**還在的部分**：

- 資料庫裡的社群劇本（`20261232_warmth_script_library.sql`）沒有動，營運後台的「劇本審核」還看得到、還能下架。
- 使用者裝置裡的舊草稿（`warmth.scripts.mine.v1`）與存檔（`warmth.scripts.play.v1`）沒有刪。
- 付費劇本停售（`supabase/functions/llm/index.ts` 的 `OFF_SALE`），買過的人仍能從 `GET /content` 取得內容。

| 檔案 | 做什麼 |
| --- | --- |
| `os/script-card.js` | 劇本格式（`WarmthScript`）：欄位上限、`norm`、分級 `rate`、文字檢查 `check`；營運後台與付費內容腳本在用 |
| `supabase/migrations/20261232_warmth_script_library.sql` | 資料表、RLS、觸發器檢查、檢舉、營運函式 |
| `supabase/functions/llm/index.ts` | 營運用：`GET /admin/scr`、`/admin/scr/counts`，`POST /admin/scr/review` |
| `ops/ops-scr.js` | 營運後台「角色管理中心 → 劇本審核」 |

## 劇本格式

`{ title, tagline, intro, cover, hue, genre, tags[], romance, world, you, youAsk, cast[{name, age, role, desc}], opening, first[], rules, len, stats[{name, init, min, max, desc}], endings[{name, cond}], tips[] }`

- `opening` 照作者寫的原文顯示；`first` 是開場後的建議行動。
- `rules` 是給說書人的規則與文風，玩家在介紹頁看不到（營運審核時看得到）。
- `len`：每回合短／中／長（約 200／400／700 字）。
- 封面是前端壓到 480×270、220KB 以內的 data 圖片，不收外部網址。

## 分級規則（審核時照這個看）

- 戀愛向劇本：登場角色都要填 18 歲以上的年齡，不能像未成年（`rate()`、資料庫 `minor_ck` 都擋）。
- 成人向劇本（`card.adult`）：一定也是戀愛向，規則同上；資料庫 `adult_ck` 要求 card 與 rating 的標記一致。
- 不管哪一種，都不能有未成年人的戀愛或性內容，也不能有強迫、下藥、威脅、控制他人身體這類非自願的情慾情境。
- 公開的文字不分成人向與否都要全年齡：成人字詞、聯絡方式、把強迫或藥物控制包裝成情慾玩法的內容都會擋。
- 不通過、下架都要寫原因；3 位不同使用者檢舉、還沒處理就自動下架等複查。
