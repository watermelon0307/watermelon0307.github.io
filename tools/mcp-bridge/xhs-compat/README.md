# 餘溫小紅書相容版 v2.8.0-warmth.1

基於 [xpzouying/xiaohongshu-mcp v2.8.0](https://github.com/xpzouying/xiaohongshu-mcp/tree/795641f9ef051d8514b0ded54caf5a1658ce01b2)，依 [Apache 2.0](LICENSE) 發布。這是餘溫的下游版本，由個人部署包安裝在使用者電腦上。上游專案及小紅書、RedNote 均未參與此版發行。

## 修改範圍

- `overlay/xiaohongshu/login.go` 保留原有小紅書掃碼頁。如果平台轉往 RedNote 並顯示登入連結，進入官方登入頁，僅選擇「使用手機號或掃碼登入」與「QR code」。未自動勾選條款或送出任何登入表單。檢查 HTTPS 網域、可見性、PNG 內容和大小，取碼時限為 60 秒。判定登入需出現帳號導覽元件，首頁的一般使用者連結不算登入。
- `overlay/main.go` 新增 `--warmth-login` 供本人開啟桌面視窗，沿用上游本機登入檔及瀏覽器。MCP 工具介面、資料存放方式與其他工具維持上游實作。沒有將 RedNote 登入狀態改寫成其他網站的登入狀態。其他工具是否適用 RedNote 仍取決於上游支援。
- `overlay/xiaohongshu/warmth_login_test.go` 檢查網址、按鈕名稱、圖片格式及尺寸。沒有測試帳號或登入碼。

## 重建與核對

在 Linux x64 安裝 Git、Python 3 與 Go 1.27.4，在餘溫專案根目錄執行下列指令。建置工具會在暫存目錄核對上游提交，套用上述三份檔案，測試後交叉編譯。可用 `--source file:///path/to/checkout` 指定本機上游倉庫。

```sh
python3 tools/mcp-bridge/xhs-compat/build.py
python3 tools/mcp-bridge/personal/build.py
node tools/mcp-bridge/personal.test.mjs
node tools/mcp-bridge/xiaohongshu.test.mjs
```

`manifest.json` 記錄解壓後的 SHA-256 與檔案大小。壓縮包、[原始授權聲明及第三方聲明](../../../connect-local/xhs/v2.8.0-warmth.1/NOTICES.txt) 一同發布到 `connect-local/xhs/` 的版本目錄。升級時請使用新版本目錄並保留先前使用者依賴的檔案。個人部署包會在解壓大小上限內校驗，快取也需通過校驗才會執行。

驗收時用獨立的空設定檔連線，手動確認 `get_login_qrcode`，只記錄圖片是否能辨識及耗時。不在記錄、測試快照或問題回報中存放登入碼、登入網址、Cookie 或金鑰。
