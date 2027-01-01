# 聊天中的文件工具

一般聊天、列出資料夾和讀檔不會啟動文件編輯器。需要建立或修改內容時，工作區才會載入 `os/work-editor.mjs`。已開過「檔案」的裝置會隨該應用更新離線資源。

- 開啟確認卡前會用目前帳號重新核對角色、對話、訊息原文和版本。切換帳號或撤回分享會讓舊確認卡失效。
- 同一則訊息的操作只會登記一次。每筆紀錄保留十分鐘的防重複效力。具備 Web Crypto 的新瀏覽器只記錄帳號、對話和訊息編號組合的摘要與時間。更新前的紀錄仍有效，下一次成功登記會移除已過期的項目。
- 讀不到操作紀錄、儲存失敗或同時已有 512 筆有效紀錄時，這次操作會停止。瀏覽器支援 Web Locks 時會序列化不同分頁的登記。這是本機防重複措施，跨裝置交易仍由服務端核對。
- 取消操作或全部失敗只保留聊天中的狀態提示。同一則訊息有多項操作時，只把已成功的結果交給角色接話。使用者已確認的生成請求仍依實際使用量計費。

## 本機驗證

在專案根目錄執行。測試使用拋棄式帳號和本機資料庫。

```sh
node tools/work-test/docs.test.mjs
node tools/work-test/editor-load.e2e.mjs
CHECK_WEBKIT=1 node tools/work-test/editor-load.e2e.mjs
node tools/work-test/work.e2e.mjs
WORK_ONLY=handoff node tools/work-test/work.e2e.mjs
node tools/work-test/permissions.e2e.mjs
```

要驗證從上一版更新後立即斷網的情況，讓 `OFFLINE_BASE` 指向上一版完整網站，設定 `OFFLINE_FIND=1` 後執行 `node tools/check/offline-upgrade.e2e.mjs`。此項會核對檔案雜湊，並在沒有網路時真正載入編輯器。
