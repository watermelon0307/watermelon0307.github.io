# WARMTH SOCIAL｜餘溫社交網絡

[開啟餘溫帳號版](https://watermelon0307.github.io/?social=friends) · [試用本機示範](https://watermelon0307.github.io/os/Social.html)

從[聊天首頁](https://watermelon0307.github.io/?social=chat)可直接開啟 [ANGEL.NET 角色動態](https://watermelon0307.github.io/?social=roles)或[興趣星球](https://watermelon0307.github.io/?social=angel)。管理好友時，在「聊天 → 通訊錄」或「聊天 → 發現」選擇 WARMTH SOCIAL。原有「聯機好友」入口保留。使用雲端帳號才能聯機。本機登入及直接打開 Social.html 時會標示「本機示範」，示範人物、申請和動態與雲端資料分開。遇到聯機錯誤，已登入的雲端帳號可以重試。

## 餘溫介面與載入

- 手機沿用聊天的晨霧山景、宋體標題、凹槽搜尋框、玻璃面板和浮動分頁列。從「設定 → 外觀與主題」更改系統配色。霧和夜可隨開場主題顯示水紋等材質，特別關注封面也會切換日夜。桌面版另外顯示應用側欄及近況。
- 捷徑接受 `?social=chat`、`?social=roles`、`?social=angel` 與 `?social=friends`，來電優先。登入返回使用同分頁的一次性標記，只記固定的入口種類與 15 分鐘到期時間。網址不含私訊、好友碼或帳號。
- 拼音字典在首次輸入至少兩個英文字母時才載入。未載入時仍支援直接比對 ID、暱稱與標籤。好友中心程式採按需載入，曾開啟過的裝置才會在更新時保留該入口。升級時只沿用已開啟好友中心且檔案內容通過核對的公開示範頭像，不會額外下載。頭像無法載入時會顯示名字首字或匿名圖示。離線重開不提供聯機資料。
- 聯機空間會在可見時重新核對分享權限。授權未改變且內容版本相同時，伺服器只回傳版本相同的提示。動態及空間靠 Realtime 提示及前景定期重查。停止分享可能有網路延遲，無法收回接收者先前已保存的副本。

## 試用路徑

1. 搜尋 `xiaochuan`、`xc` 或 `mio_0027`，在名片編輯備註、標籤與認識日期。回到首頁按星號取消關注，按「管理」加入好友。
2. 開啟「好友申請」接受、拒絕、忽略或恢復一筆申請。用「好友分組」旁的按鈕新增分組，可以拖曳或用上下箭頭排序。同一好友可在多個分組。分組名稱和成員可同步，圖示和色彩只留在這台裝置。好友申請卡僅會顯示已提供的共同興趣，現有聯機介面未回傳時會省略。
3. 從名片進入好友空間。示範可以直接新增待辦。聯機版會先邀請好友，對方在好友首頁接受後才可分享。任一方可清除整個空間。移除好友或封鎖會連帶清除空間，不會因重新加好友而恢復。
4. 「消息」提供分類。示範對話在此裝置儲存，沒有模型或真人在另一端。聯機對話會打開既有 Link 聊天室，AI 角色會回到餘溫聊天。群組、通話、相片、媒體與 AI 同意範圍由原服務管理。
5. 聯機「動態」預設僅自己可見。可以指定個別好友、收回分享、刪文、喜歡和留言。留言只在作者與該好友之間顯示。取消分享或隱藏動態會移除這一對的互動。示範版的範例討論串僅供本機操作。
6. 在「我的」管理隱私和名片。聯機帳號先在既有隱私設定選「在線」或「忙碌」，才可選擇自訂文字的對象與時限。隱身會清除自訂分享。現有未成年保護優先，保護中的帳號不提供在線狀態。
7. 從「更多選項 → 跨裝置同步」手動上傳或載入特別關注及分組。兩台裝置同時修改時，舊版本無法覆蓋較新的副本。示範模式可用「重設示範資料」清空本機操作。

「本機示範 → 消息 → 動漫研究社」可查看群組主頁、修改範例公告、編輯文字文件和試用表情。草稿會在返回聊天時保留。這些示範內容保存在目前的瀏覽器。登入後使用原有的 Link 群聊和成員權限。

## 資料與權限

| 邊界 | 實作 |
| --- | --- |
| 帳號與身分 | 先載入 yw-idn.js。聯機名片與雲端分組沿用帳號層級 Link profile。各裝置的備忘錄、私人標籤、遊戲好友標記、認識日期與忽略清單按登入帳號及本機身分隔離。備註暱稱沿用 Link 的伺服器欄位。 |
| 真人關係 | 沿用 WarmthLink 的好友碼、ID 或完整暱稱查找、QR Code、驗證訊息、群組、檢舉、封鎖及聊天。邀請連結的片段含好友碼，僅分享給信任的人。開啟連結不會自動申請。重設好友碼會使舊連結失效。掃碼取決於瀏覽器的 BarcodeDetector。 |
| 共享內容 | 新表開啟 RLS 並撤銷直接存取權。RPC 從目前登入者取得名片，不接受自報發件人。狀態、共享文字和動態沿用 Link 的內容安全檢查。即時通知只傳變更提示，內容重新經過授權讀取。資料庫以明文儲存文字，尚未提供端對端加密。 |
| 限制互動 | 共享空間與動態需雙向好友、雙方允許訊息和邀請、沒有封鎖且既有保護標記一致。暫時限制期間無法讀取對方內容，解除限制後原有分享可能恢復。可主動撤回或關閉。 |
| AI 與其他應用 | 使用 OS 導覽、聊天意圖與角色清單。沒有把私人對話、動態、共享內容或匿名草稿送到模型。ANGEL.NET、新霓市、好友戰役、角色工坊和 ANGEL FM 使用原有入口及各自權限，尚未統一全部社交資料。 |
| WARMTH ECHO | 獨立臨時暱稱與本機漂流瓶，不把主帳號資料寫入漂流瓶。重新整理後清除。匿名信箱與聯絡人是範例，檢舉不會送到管理員。登入後從「匿名交流」進入 [ECHO 加密會話](warmth-echo.md)。登入後不必申請群組核驗。預設只和互相允許的雙向好友文字交流。語音另需成年與通話權限，且雙方都同意。匿名檢舉會寫入聯機檢舉佇列。已核驗成年成員可在同一次會話分別同意交換名片，後續好友申請需另行確認。 |
| [ANGEL.NET](warmth-angel-social.md) | 從探索開啟。興趣、匿名星友卡、同好推薦、星球、來信和語音房共用年齡分區、雙向權限和封鎖名單。每份檔案合計可儲存 50 個興趣。示範資料與聯機資料分開。 |
| 加密私聊 | 從雙向好友名片發出邀請，對方接受後才建立端對端加密會話。一般聊天、歷史訊息、共享空間與動態不在加密範圍內。 |

## 部署與驗證

前端是靜態 HTML、CSS 和原生 ES modules。GitHub Pages 從 main 分支發佈。資料庫沿用專案的 [後端部署流程](deploy/README.md)，先用 backend-deploy 的 migrations=dry-run 確認待套用清單，再用 migrations=apply 部署。兩次均選 functions=none、paid_content=skip 及 logs=skip。已安裝 Link 與 Friends 的資料庫按以下順序套用。

- [20270314_warmth_social.sql](../supabase/migrations/20270314_warmth_social.sql) 提供 social_space、social_directory、social_roster。
- [20270315_warmth_social_feed.sql](../supabase/migrations/20270315_warmth_social_feed.sql) 提供 social_feed。
- [20270316_warmth_echo.sql](../supabase/migrations/20270316_warmth_echo.sql) 提供 echo。
- [ANGEL.NET 的 20270317 至 20270326](warmth-angel-social.md#發布與維運) 提供興趣、星球、雙向名片交換、語音房、作品圖鑑、交流等候提示、星友卡裝扮、50 個興趣名額與[受信任的身分結果介面](warmth-social-identity.md)。

上述名稱由 WarmthLink.rpc 加上 warmth_link_ 前綴。跨應用使用同一個授權介面，不要另存登入權杖。移除前端入口不需要刪表。停止對外提供服務時，可先撤銷對應公開 RPC 的 authenticated 執行權並保留資料。

在專案根目錄執行以下檢查。瀏覽器測試需要 Playwright 及 Chromium，預設網站是 http://127.0.0.1:53555 。需要 PostgreSQL 的測試只可指向可建立與刪除臨時資料庫的本機測試叢集，使用專案的 stub-auth.sql 模擬登入者。

```sh
python3 -m http.server 53555 --bind 127.0.0.1
```

在另一個終端執行

```sh
node tools/echo-test/protocol.test.mjs
node tools/echo-test/database.test.mjs
node tools/echo-test/two-browser.e2e.mjs
node tools/social-test/appearance.e2e.mjs
node tools/social-test/social.e2e.mjs
node tools/social-test/space.sql.test.mjs
node tools/social-test/feed.sql.test.mjs
SOCIAL_PG=1 node tools/social-test/social.e2e.mjs
node tools/check/architecture.mjs --check
node tools/check/offline-carry.mjs
node tools/check/offline-install.test.mjs
node tools/check/check.mjs --pages Main.dc,Social,Link --jobs 2
```

SOCIAL_PG 測試用本機 HTTP 攔截器把瀏覽器 RPC 對應到實際 PostgreSQL 函式。沒有使用真實 JWT、託管 PostgREST、正式 Realtime 或外部推播。遷移中的保護標記來自現有 warmth_link__minor，資料缺失時沿用舊值規則，不能作為年齡驗證。

## 仍需獨立驗證的服務

- ECHO 已移除群組核驗。尚未串接正式身分供應商，沒有受信任的適齡結果時，只能在原有雙向好友與安全權限範圍內文字交流。擴大營運前仍需安排兒少檢舉處理流程。裝置端文字過濾有誤判與漏判的可能。
- 尚未建立跨應用的全域好友圖譜、好友桌面小工具、特別關注推播、完整媒體動態、共同養成或 3D 共享房間。ANGEL.NET 有小型語音房，尚未實作完整大型伺服器與 SFU 架構。
- 擴大聯機服務前仍需用多台真機及測試帳號驗證身分切換、權限撤銷傳播、資料保留與刪除、服務中斷重試及大群組負載。ECHO 不提供錄音。一般聊天及大型群組仍需另行設計金鑰管理。候選的 Redis、OpenSearch、NATS 或 Kafka、APNs 與 FCM 尚未在此版本部署。
