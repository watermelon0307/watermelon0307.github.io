# 餘溫 QQ Bot

## 手機綁定

在[萬物互聯](https://watermelon0307.github.io/os/Connect.html#qq)點「輸入 ID 和金鑰」，或直接開啟[連線管理](https://warmth-qq-gateway.yami0307.chatgpt.site/)。站點擁有者以 ChatGPT 登入，管理 API 會核對登入身分。其他人可以使用[指令面板](https://watermelon0307.github.io/qqbot/)試玩。

1. 在 QQ 開放平台同一張機器人卡片複製 AppID 和完整 AppSecret。查看或重置可能更新密鑰，請用最新的一組。如已外洩，先在 QQ 重置。
2. 選擇預設角色，按「測試連線並綁定」。伺服器向 QQ 申請存取權杖，成功後才以 AES-GCM 加密保存。拒絕或連線失敗會保留舊設定。密鑰只在這個後端管理頁輸入。
3. 到 [QQ 開放平台](https://q.qq.com/) 的開發設定選 HTTP 回呼，貼上管理頁產生的完整網址並訂閱單聊事件。只有具備群聊資格的機器人才能訂閱群組 @ 事件。更新密鑰後要重新複製回呼網址。
4. 在 QQ 私聊傳送 /狀態，重新整理管理頁查看最近收到的事件。憑證驗證、回呼挑戰、收到事件和 QQ 實際回覆是不同階段。部分僅限建立者的機器人沒有群組或 HTTP 回呼選項，可改用下方的前景連線。
5. 要同步私人存檔，私聊傳送 /綁定餘溫，五分鐘內在指令面板使用一次性綁定碼。需登入餘溫並確認授權。角色資料另受管理頁的記憶開關控制。/解除綁定 撤銷存取，/數據清除 確認 只清除所在空間的個人存檔。試玩資料保存在此瀏覽器，與 QQ 分開。

### 手機前景連線

找不到 HTTP 回呼設定時，在管理頁點「開啟前景連線」。後端透過 QQ WebSocket 登入，看到「QQ 已登入」再傳送 /狀態。只處理私聊。請勿同時執行其他接收端。前景連線每次最多 15 分鐘，頁面離開、網路變動或瀏覽器暫停背景分頁都可能提早中斷。停用後可手動重新開啟。此模式依賴 QQ 閘道授權及託管服務對串流和 WebSocket 的支援。

## MCP 擴充

原生模式只需 QQ 憑證。若要手動接收和回覆用戶授權的訊息，管理員須啟用雙向訊息同步、建立一組獨立的 MCP Token，再在萬物互聯選「帶入 MCP 設定」。Token 僅顯示一次，可以重設或撤銷。保管好登入裝置，MCP 客戶端會在本機保存這組 Token。

| 設定 | 值 |
| --- | --- |
| 名稱與領域 | QQ Bot · 通訊 |
| 端點 | https://warmth-qq-gateway.yami0307.chatgpt.site/api/qq/mcp |
| 協定與連線 | Streamable HTTP · 經轉送函式 · 60 秒 |
| 驗證 | 管理頁產生的 Bearer Token，前綴為 wqq_ |
| 記憶來源與寫入 | 均關閉 |

- 私聊用戶以 /轉交 內容 交給管理員，或輸入 /訊息同步 開 才會轉交接下來的一般私聊。/訊息同步 關 同時移除這位用戶的收件匣內容。記憶指令與群聊不進入收件匣。
- qqbot_status 查狀態。qqbot_list_pending 和 qqbot_list_history 分別查待回覆及最近授權紀錄。收件匣最多保存 50 則，僅列出最近 30 分鐘。qqbot_reply_event 只允許對未處理、四分鐘內的一則事件回覆一次。圖片需另開權限，QQ 另有限制。
- [telppa/QQBot 好友私訊](qqbot.md) 使用獨立的桌面程式、NapCat 及本機橋接器。

## 服務端設定

GitHub Pages 只提供前端。以 Node.js 22 以上執行 `node tools/qqbot/build.mjs /tmp/qq-worker.mjs` 產生 Worker 模組，會打包當時的公開角色庫、世界書及語伴學院開放題目。重新部署時保留 R2 綁定 BUCKET、伺服器端 WRAP_KEY（32 位元組隨機值的 64 位十六進位表示）及 SITE_OWNER_EMAIL。需要由平台保證登入身分標頭的真實性。若更換主機，必須先加入相應的身分驗證。保護加密金鑰，遺失後無法還原存檔。

| 選用伺服器設定 | 用途 |
| --- | --- |
| QQ_GRANTS | 以 developers 陣列與 groups 物件指定已授權的 OpenID。groups 的鍵為群代號，值為該群的管理員清單。預設沒有管理員。 |
| WARMTH_AI_URL、WARMTH_AI_KEY、WARMTH_MODELS | 兼容 Chat Completions 的完整 HTTPS 端點、存取金鑰與逗號分隔模型。啟用前應告知參與者文字、角色設定和允許使用的記憶會送至該服務。 |
| WARMTH_MEDIA_URL、WARMTH_MEDIA_KEY | 受信任的 HTTPS 生成服務。接受 task、prompt 並回傳 QQ 可取用的 url，需相符的媒體格式與平台授權。 |
| MCP_CONFIG | 以餘溫帳號 ID 的 SHA-256 為鍵，值包含 url、token、tools 和 flows。每項工具指定 name 和可選輸入欄位 field。每條工作流最多四步，只接受明確標註唯讀的工具。使用者還要在私聊 /工具權限 開。 |

各群與各私聊分開存放，群聊記憶預設停用。伺服器驗證 QQ 簽章後非同步執行命令，以條件寫入處理競爭。外部工具與文字模型失敗時最多重試一次，圖片生成與回覆不自動重送。取消會阻止結果發出，外部提供者已接收的工作不一定能中止。提醒會在到期後下一次互動時出現。沒有配置模型時可以查角色、簽到、學習和玩本地規則遊戲。網頁的 24 個按鈕是餘溫快捷面板，QQ 客戶端內的指令和富媒體須另經平台設定。

測試可執行 `node tools/qqbot/qqbot.test.mjs` 和 `node tools/qqbot/mobile.test.mjs`。後者需 Playwright 與 Chromium。測試使用模擬 QQ、身分驗證和模型服務，不會送出真實訊息。
