# WARMTH CONNECT 背景主機

本機的 Node.js 24 服務，整合官方 MCP TypeScript SDK、持久化執行器與 SQLite。網頁版 Flow Studio 可獨立使用。需要關閉網頁後仍繼續、呼叫 Stdio、長時間任務、委派 OAuth 或配對裝置時，再啟動此主機。

## 第一次啟動

在儲存庫根目錄執行下列指令。需要 Node.js 24.12 以上及 npm。桌面 Stdio 啟動設定使用 POSIX 絕對路徑。

```sh
cd tools/warmth-connect
npm ci
npm run init
npm start
```

1. 初次設定會建立個人目錄 `~/.warmth-connect/` 及兩個檔案。若已有設定或資料，初始化會停止。之後直接執行 `npm start`。
2. `config.json` 定義可用的來源、工作區、模型與經審查的連接器。預設只啟用本機原生 MCP 時鐘。可用 `WARMTH_HOME` 指定私人目錄，用 `WARMTH_CONFIG` 指定設定檔。
3. `gateway.env` 存放 `WARMTH_MASTER_KEY` 與 `WARMTH_TOKEN`。主密鑰為 32 個隨機位元組的 Base64 編碼，請離線另存一份，遺失後無法解密。**只把 WARMTH_TOKEN 的值輸入本機主機連接視窗**。請勿貼進聊天、工作流、截圖或版控。系統環境變數優先於此檔案。
4. 保持程序開啟。在另一個終端機從儲存庫根目錄執行 `python3 -m http.server 3000 --bind 127.0.0.1`，在瀏覽器開啟 [本機 Flow Studio](http://localhost:3000/os/Flow.html)。若改用其他來源，將其完整 origin 加入主機 `origins` 後重啟。只允許自己控制的網站。現有網站與本機受信任的應用程式才適合輸入權杖。
5. 在右上角選單選「連接背景主機」，埠號預設 8796。主機與裝置模式的草稿、服務、授權及預算各自獨立。重新整理後須重新連接。瀏覽器封鎖本機網路連線時請使用上面的本機頁面。
6. 從「背景主機」新增工作流。選取觸發器，再加入 `WARMTH Native / warmth.time`、輸出卡片。發布並執行，在底部核對要求後按確認。應得到由主機取得的 UTC 時間與執行紀錄。若服務剛啟動，在選單的主機服務頁重新同步。

## 更新既有主機

V1.5.37 將網頁和背景主機的核准流程改為逐步檢視及一次確認。請一起更新，勿由舊版頁面重送操作。

1. 暫停新任務，先確認外部服務是否已收到執行中的工作。依下方「備份與演練還原」建立新快照，保存原有設定及金鑰，再停止舊主機。
2. 更新整份儲存庫。此主機也引用 `../../os/flow` 的執行引擎。在 `tools/warmth-connect` 使用 Node.js 24.12 以上執行 `npm ci`、`npm run check` 與 `npm test`。沿用原本的私人資料目錄，不必重新初始化。
3. 執行 `npm start`，更新並重新開啟所有工作室分頁，重新連接本機主機。對仍在等候的步驟逐筆重新核對。若發生問題先停機，保留兩份資料。在新目錄演練還原，不要用舊程式直接重播現有佇列。

管理端必須先 `POST /api/runs/<id>/review`，再由操作者確認以該次憑證送出 `approve`。參見[單步確認、過期與資料邊界](../../docs/universe/agent.md#單步確認)。

## 授權額外服務

每個工作區都要使用不同的長隨機權杖。權杖對應一個帳號與工作區，持有者能管理其全部資料。管理 API 僅監聽 `127.0.0.1`，請勿轉發到公網。使用者授權不會覆寫管理員的白名單。設定主機程式或變更來源後請重啟，重新同步並檢查受影響的流程。

例如，將下列物件加入 `workspaces[0].servers`。請先用 `node -p process.execPath` 和 `pwd` 取得這台電腦的實際絕對路徑。在 `gateway.env` 另設 `WARMTH_FILES_ROOT` 指向專供共享的文字檔目錄，遠離專案、備份和個人憑證。

```json
{
  "id": "notes",
  "name": "共享筆記",
  "transport": "stdio",
  "command": "/usr/bin/node",
  "args": ["/opt/warmth/tools/warmth-connect/files.ts"],
  "env": ["WARMTH_FILES_ROOT"],
  "grants": { "files.search": 1, "files.read": 1 },
  "readResources": true,
  "timeout": 30,
  "limit": 60
}
```

允許的每分鐘請求數為 `limit`。只有具備讀取標記、管理員指定為 L0、無參數且列入 `automaticPublicReads` 的工具才能無人值守執行。其他工具都會等待操作確認。L5 一律排除。Stdio 會以啟動主機的系統使用者身分執行，故只配置已審查程式，並以低權限帳戶運行。外部供應商設定與安全邊界見[完整說明](../../docs/warmth-connect-flow.md)。

## 備份與演練還原

```sh
npm run backup -- /private/backup/connect-2026-12-15.sqlite
```

先在網站原始碼之外建立私人備份目錄。備份使用 SQLite 線上快照，包含 WAL 已提交資料，檢查完整性和工作區金鑰後才產生新檔，拒絕覆寫。另行安全保存 `gateway.env` 和 `config.json`。切勿把備份視為可以公開的檔案。

還原只使用自己的可信備份。先關閉舊主機，在新的私人目錄放入原主密鑰對應的 `gateway.env` 與設定，建議另換管理權杖。目標不可存在資料庫或殘留的 WAL。以下目錄和檔名均需依環境調整。

```sh
export WARMTH_HOME=/private/restore
npm run restore -- /private/backup/connect-2026-12-15.sqlite
npm start
```

還原後緊急停用保持開啟，舊程序鎖會移除，進行中任務取消、排程全部停用。已配對裝置與 OAuth 登入狀態清除。請先向外部服務核對備份後的寫入、撤銷失效授權，再逐一恢復服務、配對與排程。舊資料庫與備份來源都不會被此命令改寫。這份備份不涵蓋瀏覽器 IndexedDB 或第三方資料。

## 測試

```sh
npm run check
npx playwright install chromium
npm test
```

Linux CI 使用 `npx playwright install --with-deps chromium`。可用 `CHROMIUM_PATH` 選擇現有 Chromium。整合測試需要本機連接埠、子程序及 OpenSSL。測試建立自己的暫存資料和測試憑證，不需要真實的雲端帳號。請勿在測試環境注入實際密鑰。
