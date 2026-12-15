# 在餘溫接入 QQBot 好友私訊

這個連接器使用 [telppa/QQBot](https://github.com/telppa/QQBot) 的好友私訊介面。它透過 [NapCat](https://napneko.github.io/guide/start-install) 使用個人 QQ 帳號，屬於非官方整合，帳號可能受到平台限制。只支援指定好友的文字與圖片。群聊、加好友與自動回覆都不會啟用。

## 1. 在同一台電腦準備 NapCat 和餘溫

1. 安裝 Node.js 22 最新修訂版或更新版本。用自己的 QQ 掃碼登入 NapCat。
2. 在 NapCat 的「網路設定」新增並啟用 **WebSocket 伺服器**，使用 OneBot v11、監聽 `127.0.0.1`、埠 `3001`，訊息格式選陣列（Array）。設定一組隨機長 Token。若使用其他埠，在啟動前設定 `WARMTH_NAPCAT_PORT`。
3. 另產生一組隨機長 Token 給餘溫的本機橋接器。兩組密鑰請分開保存。**只有橋接器 Token 要填進餘溫。** 不要公開本機埠，也不要將密鑰或登入碼貼到聊天裡。
4. 解壓橋接包，或直接使用含此功能的餘溫專案。在能看到 `tools` 資料夾的根目錄開啟終端機，依作業系統選一段指令執行。

## 2. 啟動橋接器

### Windows PowerShell

若要直接使用原庫，請安裝 **AutoHotkey v1.1 Unicode**，並在同一個 PowerShell 視窗先執行下列指令。已有上游倉庫時，將第一行改成倉庫所在目錄並跳過第二行。請核對執行檔路徑。

```powershell
$env:WARMTH_QQBOT_DIR = Join-Path $HOME 'QQBot'
git clone --depth 1 https://github.com/telppa/QQBot.git "$env:WARMTH_QQBOT_DIR"
$env:WARMTH_AUTOHOTKEY = 'C:\Program Files\AutoHotkey\AutoHotkeyU64.exe'
```

設定目錄時，橋接器會載入 `Lib\NapCat.ahk`。未設定時，Node.js 會直連相同的 NapCat WebSocket，不需安裝 AutoHotkey。兩種方式都繼續執行下方指令。

```powershell
$env:WARMTH_QQ = Read-Host '登入 NapCat 的 QQ 號'
$env:WARMTH_QQ_FRIENDS = Read-Host '允許的好友 QQ 號，多位用英文逗號分隔'
$env:WARMTH_NAPCAT_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'NapCat Token' -AsSecureString)).Password
$env:WARMTH_BRIDGE_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host '橋接器 Token' -AsSecureString)).Password
node tools/mcp-bridge/services.mjs telppa-qqbot
```

### macOS 或 Linux（Bash）

```bash
read -r -p '登入 NapCat 的 QQ 號 > ' WARMTH_QQ
read -r -p '允許的好友 QQ 號，多位用英文逗號分隔 > ' WARMTH_QQ_FRIENDS
read -rs -p 'NapCat Token > ' WARMTH_NAPCAT_TOKEN && echo
read -rs -p '橋接器 Token > ' WARMTH_BRIDGE_TOKEN && echo
export WARMTH_QQ WARMTH_QQ_FRIENDS WARMTH_NAPCAT_TOKEN WARMTH_BRIDGE_TOKEN
node tools/mcp-bridge/services.mjs telppa-qqbot
```

**傳圖片時**，啟動前請將可信任的圖片主機名稱填入 `WARMTH_QQ_IMAGE_HOSTS`，多個用英文逗號分隔。只填完整主機名稱，例如 `images.example.com`，不含協定或路徑。只允許這些主機的 HTTPS 圖片網址，不讀取本機檔案。留空時仍可傳文字與接收圖片連結。

## 3. 在餘溫測試連線

- 用同一台電腦開啟餘溫，在「萬物互聯 → 工具市集」搜尋 `telppa`，選 **QQBot 好友私訊 → 一鍵新增**。網址應為 `http://localhost:8808/mcp`，連線方式選「瀏覽器直連」。原有「QQ（NapCat）」用 8796，「QQ Bot」用 8805，兩者設定各自獨立。
- 在 Bearer Token 填入 `WARMTH_BRIDGE_TOKEN`，按「新增並測連線」。必要時允許瀏覽器存取本機網路。測連線會核對 NapCat 的登入帳號，成功時會出現三個工具。手機的 `localhost` 指向手機本身。
- 在「MCP Server」點 **3 個工具**，先執行「檢查 QQ 連線」。連線狀態的 `transport` 會顯示 `telppa/QQBot` 或 `NapCat WebSocket`。

| 工具 | 使用方式 |
| --- | --- |
| 檢查 QQ 連線 `get_qqbot_status` | 核對目前登入的 QQ 號，不會發訊息。 |
| 查看好友私訊 `read_qqbot_messages` | `user_id` 填允許的好友 QQ 號。預設顯示最近 5 則，`limit` 可填 1 到 20。收到的圖片以網址或「圖片」標記顯示。 |
| 傳送好友私訊 `send_qqbot_message` | 先到「工具權限」開啟「發文與傳訊息」。填 `user_id`，再填 `text` 或 `image_url`，也能同時填寫。每次都要核對對象與內容並確認。成功時顯示訊息編號。 |

## 私訊與斷線處理

- 角色預設無法使用這三個工具。若在「角色權限」開放讀取，工具結果可能送交該角色使用的模型。傳送最高為 L3，每次仍須確認。餘溫的確認規則只在餘溫內生效，請妥善保護橋接器 Token。
- 從第一次成功測連線開始接收。橋接器只在記憶體保留指定好友合計最近 100 則私訊。查看不會清除訊息，也不會把 QQ 設為已讀。停止橋接器會清空暫存，斷線期間的歷史不補抓。若要完整停止收訊，請在執行橋接器的終端機按 Ctrl+C。
- 登入帳號不符時會停止處理，請核對 `WARMTH_QQ` 與登入帳號，再測連線。變更環境變數後請重啟橋接器。傳送逾時或中斷時，請先到 QQ 查看是否已送達，橋接器不會自動重送。
