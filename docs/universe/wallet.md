# 虹幣餘額與讀取時序

## 什麼時候讀取

- 「我的」首頁與錢包共用當前帳號的餘額。只在畫面需要時讀取，15 秒內可共用剛取得的數字。兩處都不讀寫舊版的 `warmth.coins`。
- 查看會員方案不先下載消費明細。進入錢包、取得報價或手動核對時，商城把最新餘額與明細放在同一份快照。讀取 200 筆明細期間，其他要求 40 筆的畫面只會拿到最新的 40 筆。
- 夢境選單不需要錢包。使用官方服務且費率出現在前景時才讀取，更新文字時保留輸入框、選取範圍和焦點。
- 讀取逾時可重新核對。餘額為零、資料未取得與結算待確認有不同顯示。舊查詢、舊帳號和已關閉的對話框都不能改寫新畫面。

## 收據與授權

| 通知 | 用途 |
| --- | --- |
| `yw-len-paid` | 已確認的聊天或語音支出。可更新本次費用及餘額。 |
| `yw-official-wallet-updated` | 任務、禮物、兌換或其他錢包異動。沒有確定的最新金額時只通知重新核對，不累加聊天支出。 |
| `yw-official-settlement-pending` | 結果尚未確認。清空舊數字、使確認畫面失效，保留手動核對。 |
| `yw-official-account` | 登入狀態變更。清除前一個帳號的暫存。 |

通知只用來更新顯示。權限、費率、餘額與訂單結果仍由伺服器決定。重新核對只會讀取資料，不自動購買。扣款結果不明時，應先查看交易明細和訂單。重開確認畫面代表新的操作。

## 同一筆虹幣確認

資料庫遷移 `20270313_warmth_wallet_confirm.sql` 新增只有伺服器能呼叫的 `warmth_wallet_confirm`。同一帳號與同一確認編號對應同一筆訂單。只有已付款、同類型與同品項的原訂單能被重用，重送只回傳原收據及當前餘額。不同品項、取消或已刪除的訂單不再扣款。新增確認紀錄不會回填舊訂單，也不改寫原始交易。

1. 部署時先預覽遷移清單，確認範圍後套用資料庫變更。原有服務可以繼續運行。
2. 先驗證結算、訂單和權益能在任一步驟失敗時一起回滾，再讓服務呼叫新函式。未切換的服務仍走舊路徑。
3. 客戶端須沿用原確認編號才能防止重試重複扣款。沒有確認編號的舊請求無法和後續的另一筆請求關聯。

## 本機驗證

在專案根目錄執行以下測試。需要 Node.js 22 和專案使用的 Playwright 瀏覽器。三支 `balance-*.e2e.mjs` 也可用 `CHECK_WEBKIT=1` 執行。測試使用獨立瀏覽器設定檔和本機回應，不會使用正式帳號、模型或金流。

```sh
node tools/check/balance-profile.e2e.mjs
node tools/check/balance-store.e2e.mjs
node tools/check/balance-dream.e2e.mjs
node tools/quick-test/balance-order.e2e.mjs
node tools/relay-test/quota-lifecycle.test.mjs
node tools/relay-test/voice-wallet.e2e.mjs
ROOM_CASE=wallet node tools/perf-test/chat-recovery.e2e.mjs
```

驗收時應另外檢查背景切換帳號、回應順序顛倒、原先的篩選條件與草稿是否保留。瀏覽器測試無法證明正式帳務已入帳。

有本機 PostgreSQL 測試環境時，另執行 `node tools/relay-test/wallet-confirm.test.mjs`。測試會新建臨時叢集，以 12 條連線同時等候同一個錢包，檢查扣款、退回、權益和訂單筆數。另會在扣款和開通後分別注入失敗。整個流程不需正式金鑰。
