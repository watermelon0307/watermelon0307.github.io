# 好友系統：怎麼上線、檔案在哪、怎麼測

好友系統包含通訊錄與好友資料、聊天室擴充、39 個小程式、個人主頁與名片、朋友圈真人動態、次元小窩。程式都在前端，資料在 Supabase（`warmth_link_*`）。

## 上線順序

1. **先更新資料庫**：依檔名順序套用 `supabase/migrations/20270311` 到 `20270337`。`20270310` 以前的可能已經在正式資料庫上，不要改內容。
2. **再發布前端**：把 `sw.js` 的 `VERSION`、`STARTUP_VERSION` 和 `index.html` 的 `yw-build` 換一個版本，跑過下面的清單和檢查之後才推到 `main`。

順序反過來也不會壞：資料庫還沒更新時，原本的聊天照常用，新的畫面會說明等更新（`tools/social-test/oldserver.e2e.mjs` 就是測這個）。

## 檔案

| 資料夾 | 內容 |
| --- | --- |
| `os/social/` | 共用元件（`kit.mjs`）、連線（`net.mjs`）、通訊錄、好友、隱私、帳號安全。每一頁怎麼打開列在 `go.mjs` |
| `os/link/` | 聊天室的擴充。怎麼加一個功能寫在 `ext.mjs` 開頭 |
| `os/mini/` | 小程式。清單在 `apps.mjs`，資料怎麼讀寫在 `store.mjs` |
| `os/profile/` | 個人主頁、名片、裝扮、主題工坊、禮物 |
| `os/den/` | 次元小窩：坑單、推角、周邊、收藏、同好 |
| `os/moments/` | 朋友圈的真人動態 |

`os/link.js` 的＋面板還留著以前四個「一起…」的入口，新版不顯示（`os/link/tools.mjs` 的 `OLD`）。以前發出去的邀請卡片照樣打得開。

## 改完要跑的

```bash
node tools/social-test/lint.mjs                  # 程式寫法
node tools/check/social-files.mjs --write        # 離線清單：改了 import 就要重寫
node tools/check/offline-carry.mjs --write
node tools/check/architecture.mjs --write-routes
PG_BIN="$(pg_config --bindir)" node tools/link-test/run-sql.mjs                       # 資料庫規則
PG_BIN="$(pg_config --bindir)" node tools/social-test/run.mjs                         # 兩三個帳號在真的瀏覽器裡操作
PG_BIN="$(pg_config --bindir)" node tools/social-test/run.mjs tools/link-test/friends.e2e.mjs   # 以前的好友流程
```

瀏覽器測試要有中文字型（`fonts-noto-cjk`），沒有的話直排的字會塌掉，`m6-clips2` 會因此不過。

離線：開過聊天室、通訊錄、主頁或小程式外殼的人，換版時會整組跟著換好。39 個小程式各自的檔案用到才下載。
