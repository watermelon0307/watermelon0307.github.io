# chizu-mcp

讓電腦上的程式使用芝芝：支援 MCP 的 AI 用戶端、終端機、自己寫的腳本。芝芝是靜態網頁，自己不能當伺服器，所以由這支小程式在電腦上當中間站，連到你開著的芝芝分頁。需要 Node 20 以上，沒有任何相依套件。

## 開始

1. 把這個資料夾（`tools/chizu-mcp`）下載到電腦。
2. 在終端機執行 `node index.mjs serve`，畫面會出現一組八位數字。
3. 打開芝芝，到「開發者中心 › 連接 › 電腦上的程式」，輸入數字，選好要開放哪些權限。
4. 另開一個終端機試試看：`node index.mjs tools 待辦`、`node index.mjs call create_task '{"title":"買牛奶"}'`。

## 給 MCP 用戶端

在用戶端的 MCP 設定檔加上（路徑換成你的）：

```json
{ "mcpServers": { "chizu": { "command": "node", "args": ["/路徑/chizu-mcp/index.mjs", "mcp"] } } }
```

用戶端啟動時會自己把中間站打開，不用另外執行 `serve`。還沒配對時，請對方使用 `chizu_status`，它會說出要輸入的數字。給對方的工具有 `chizu_status`、`chizu_find_tools`、`chizu_use_tool`、`chizu_kinds`、`chizu_list`、`chizu_read`、`chizu_create`、`chizu_update`；想把芝芝的每個工具都攤開，參數加上 `--all`。

## HTTP

同一個連接埠有一組給腳本用的網址，要帶 `Authorization: Bearer <Token>`（`node index.mjs token` 會顯示）。

| 網址 | 作用 |
| --- | --- |
| `GET /v1/status` | 有沒有連上 |
| `GET /v1/tools?q=待辦` | 找工具 |
| `POST /v1/tools/<名稱>` | 使用工具，內容是參數的 JSON |
| `GET /v1/kinds` | 有哪些種類 |
| `GET /v1/objects/<種類>?limit=50&since=2026-12-01&where={"status":"todo"}` | 列出內容 |
| `POST /v1/objects/<種類>` | 新增 |
| `GET` `PATCH` `DELETE /v1/objects/<編號>` | 讀、改、刪 |

## 安全

- 只聽 `127.0.0.1`，同一個網路的其他電腦連不到。
- 分頁這一頭檢查網址來源，預設只收 `https://watermelon0307.github.io` 和本機；放在別的網址要加 `--origin https://…`。
- 配對用一次性的數字（五分鐘、最多試五次），雙方互相證明；之後每次連線都用 HMAC 挑戰。設定檔 `~/.chizu-mcp.json` 裡有鑰匙，權限是只有自己能讀。
- 能做什麼由芝芝那一頭決定：看、新增、修改、刪除、對外的動作分開設定；刪除和對外的動作每一次都會在芝芝的畫面上問。健康、密碼、證件看不到。
- `node index.mjs forget` 會忘掉所有配對並換掉 Token。芝芝那邊也可以隨時移除。

## 限制

- 芝芝的分頁要開著。關掉或電腦睡著，呼叫會得到「芝芝沒有連上」。
- Safari 不讓 https 的網頁連本機程式，請用 Chrome、Edge 或 Firefox。瀏覽器如果問要不要讓網站連到區域網路，要選允許。
