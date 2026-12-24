# 真人社交系統

真人好友和 AI 角色在同一個聊天介面。這一份說明它怎麼組成、哪些規則一定要守、怎麼上線、怎麼測。
基礎的連線、群內 AI 與通話設計在 [餘溫好友與即時聊天](../warmth-friends.md)；這裡只寫 2026-12-23 起新增與改變的部分。

- 檔案對照：[files.md](files.md)（從每個檔案的開頭註解產生）
- 資料庫函式：[api.md](api.md)（從 migrations 產生）
- 介面規格：[`os/skin/DESIGN.md`](../../os/skin/DESIGN.md)，文案與列高看 v2.3

## 入口

| 從哪裡 | 到哪裡 |
|---|---|
| 聊天底部四個分頁：訊息、通訊錄、發現、我的 | `os/wx.js`（清單與版面）、`os/friends.js`（真人資料） |
| 新增好友、新的朋友、好友頁、群組設定、隱私 | `os/Social.html#…`，畫面登記在 `os/social/go.mjs` |
| 真人聊天室 | `os/Link.html#room=<聊天室>`（`os/link.js`），附加功能走 `os/link/ext.mjs` |
| 聊天室小程式 | `os/Mini.html#room=<聊天室>&app=<小程式>`，或在聊天室裡蓋一層（`X.mini`） |
| 我的資料：頭像、暱稱、虹信號、簽名（全系統同一份） | `os/Social.html#me` |
| 名片、工坊、裝扮、主頁、坑單、推角、周邊 | `os/Profile.html#…`；`Profile.html` 是我的主頁，`Profile.html#u=<編號>` 是別人的 |
| 朋友圈 | `os/Moments.dc.html`；真人動態由 `os/moments/boot.js` 接上 |

對外連結：`index.html?add=好友碼`、`?card=名片碼`、`?group=群邀請`、`?ask=匿名箱`。`index.html` 先把它記在 `yowen_invite`，登入之後由 `yw-device-web.js` 打開對的畫面。推播連結是 `/link/room/…`、`/link/social/…`、`/link/moment/…`、`/link/mini/…`。

## 組成

- **畫面是函式**　每個畫面是 `open(stage, 參數)`，登記在 `os/social/go.mjs`，所以同一個好友頁可以在好友中心、聊天室、朋友圈裡打開。元件在 `os/social/kit.mjs`（`h`、`row`、`list`、`sheet`…），樣式只用 `--wk-*` 變數。
- **資料走資料庫函式**　瀏覽器碰不到任何一張表，全部呼叫 `warmth_link_*`（`os/social/net.mjs` 的 `rpc`）。錯誤是 `LINK_代碼: 中文說明`；`MISSING` 表示後端還沒更新。
- **即時**　Realtime 只送「哪一類有變」（`warmth_friend_pulse`），內容再用函式拿。斷線時退回定時查詢。
- **小程式引擎**（`20270407`）　每種資料登記一列規則（`warmth_mini_kinds`：誰能新增、修改、刪除、有沒有歷史版本、需不需要大家同意），小程式只寫畫面。離線時先記在這台裝置，連上再送。
- **照名字接上的函式**　新功能不用改共用的檔案，把函式取對名字就會被叫到：`warmth_link__card_<種類>`（聊天卡片的內容，伺服器現查）、`warmth_link__export_<功能>`（「匯出資料」裡的一份）、`warmth_link__reported_<種類>` 與 `warmth_link__hush_<種類>`（檢舉時留下的證據、被檢舉後先收起來）。
- **聊天室畫面會重複使用**　沒有變的那幾則不重畫（`os/link.js` 的 `msgNode`、`reconcileRows`）。在訊息上加東西的功能，把會影響外觀的值交給 `X.salt`，值變了那一則才會重畫；長好之後才量得出來的放 `X.look`。別處要跟著訊息變的，聽 `changed`。清空聊天用 `X.wipe(C)`，不要自己拆畫面。從同一個入口再點進來會回到最新一則（`arrive`），寫到一半的字留著。
- **坑單先存在裝置**　IndexedDB `warmth-den`，登入後同步到帳號，沒登入也能用。

### 新增一個小程式

1. `os/mini/apps.mjs` 登記（名稱、圖示、適合的聊天室），`os/mini/<名稱>.mjs` 匯出畫面。沒有伺服器資料的寫 `local: true`（例：共同小組件 `widget.mjs`）。同一個小程式要在抽屜裡多幾個入口就寫 `also`（例：投票的「每週觀影會」）。
2. 新的 migration 在 `warmth_mini_kinds` 登記資料種類與限制；需要特別檢查的內容，用觸發器在伺服器擋。
3. 資料庫測試放 `tools/link-test/mini-<名稱>.sql.test.mjs`，兩個帳號的瀏覽器測試放 `tools/social-test/mini-<名稱>.e2e.mjs`。CI 會自己找到。
4. `node tools/check/social-files.mjs --write` 更新離線清單。

### 新增一個好友中心的畫面

在 `os/social/go.mjs` 登記名稱、檔案、函式與是否需要登入，然後別處一律 `go(stage, '名稱', 參數)`。不要直接匯入別組的檔案。

## 資料放在哪張表

需求裡寫的 17 種資料，實際的表是這些（都在 `public`，前端碰不到，只能走函式）：

| 需求 | 實際的表 | 說明 |
|---|---|---|
| users | `auth.users` | 登入服務管的帳號 |
| user_profiles | `warmth_link_profiles`、`warmth_link_cards` | 個人資料一人一列；名片一人可以有很多張 |
| friend_requests | `warmth_link_requests`、`warmth_link_request_notes` | 申請、驗證問題的回答、來回的幾句話 |
| friendships | `warmth_link_friends` | 一個方向一列，兩列都在才是好友 |
| friend_settings | `warmth_link_friends` 的欄位、`warmth_link_pairs` | 個人備註、分組、星標、鈴聲、看得到什麼；共同暱稱在 `warmth_link_pairs` |
| friend_tags、friend_tag_members | `warmth_link_tags`、`warmth_link_tag_members` | |
| blocked_users | `warmth_link_blocks` | |
| conversations | `warmth_link_rooms` | 兩個人、群組、群組裡的頻道都是 |
| conversation_members | `warmth_link_members` | 靜音、置頂、清空到哪裡 |
| messages | `warmth_link_messages` | |
| message_receipts | `warmth_link_members` 的 `delivered_id`、`last_read_id` | 每個人在每個聊天室記到第幾則，不是一則一列 |
| user_privacy_settings | `warmth_link_profiles.privacy`、`warmth_link_prefs` | |
| friend_invites | `warmth_link_invites` | |
| shared_memories | `warmth_mini_items`（`app = 'memory'`） | |
| shared_spaces | `warmth_mini_rooms`、`warmth_mini_items`（`app = 'nest'`） | |
| user_reports | `warmth_link_reports` | 連同檢舉當時的內容一起留 |

## 一定要守的規則

1. **沒接受就不是好友**。四種加法（申請、邀請連結、面對面、群成員）最後都要雙方同意；四位數配對只比對數字，不用定位。
2. **AI 讀真人聊天要每個人各自同意**，分聊天室、分用途（`warmth_link_ai_scope`）。伺服器只交出同意的人說的話；撤回之後立刻停。要讀共同內容（記憶、回憶冊、空間主題）時，畫面會寫明讀什麼。
3. **備註、標籤、分組、書籤、收藏只有自己看得到**。要給對方看的東西一律用暱稱。
4. **好友預設看不到你的動態**（`see_me` 預設關），由本人開放。
5. **受保護（未成年）的帳號**：搜尋不到、固定隱身、收不到陌生訊息、不能參加同好匹配；AI 產生的內容對所有人都是全年齡。
6. **別人的內容**只能當文字畫，不能拼進 HTML、CSS 或網址；在這台裝置上的副本只放 `warmth.acct.social.*` 或 `warmth.local.*`，不進雲端存檔。
7. **固定價的 AI 功能**先給價格、再同意、才扣款；沒做成就退回；同一次重送不會扣兩次。價目在 `supabase/functions/llm/quota.ts` 的 `ACTIONS`，畫面上的數字從伺服器拿，不寫死。
8. **轉發的訊息帶著 `relay`**：說這句話的人沒有同意，所以不交給 AI，也不用雲端翻譯。小程式的內容記著每一個改過的人（`hands`），少一個人同意就不能給 AI 讀。
9. **兩個人的關係一次只改一件**：加好友、封鎖、解除都先拿 `warmth_link__pair_lock`，不會同時被加好友又被封鎖。
10. **推播不洗版**：同一個人反覆送申請、傳陌生訊息，一天只敲對方一次（`warmth_link__first`）。受保護的帳號看不到對方留的電話號碼（`warmth_link__veil`），傳的人看不出差別。
11. **網站會比後端先更新**。新的畫面遇到 `MISSING` 要說清楚，舊功能要照樣能用。
12. **一筆怪內容不能弄壞別人的畫面**。伺服器先擋，畫面也要撐得住：小程式畫不出來時會找出是哪幾筆、先收起來（`os/mini/store.mjs` 的 `heal`），其他照常。
13. **資料庫的文字規則照正式站**（ICU `en-US`，並開著 `safeupdate`）：每個 UPDATE／DELETE 都要有 WHERE；不寫 `\d \w \m \y` 和 `[[:digit:]]` 這類，它們會把全形數字、貼在英文旁邊的中文也算進去，改寫成 `[0-9]`、`(?<![a-z0-9_])`。`safe-update.test.mjs` 會擋下來。
14. **沒有網路也看得到最近的聊天**（`os/social/last.mjs`）：聊天列表和最近打開過的 30 個聊天室在這台裝置留一份，打開就先畫，連上之後一律換成伺服器的。退群、刪除好友、在別台清空過的，列表一更新就刪；登出就把好友寫的內容整份刪掉（`os/social/left.mjs`）。留著的頭像也算「手上有的」：`WarmthLink.knew(info, room)` 記下來，之後打開聊天室、群資料、小程式只拿換過的那幾張。連不上（`NET`）和登入失效（`AUTH`）要分開：連不上不可以叫人重新登入，也不可以說「還沒有聊天」。
15. **斷開來往之後，名字和大頭貼停在那一刻**。解除好友、封鎖都一樣，留著聊天的那一邊看不出差別，也不會知道對方後來換了什麼（`warmth_link_rooms.was`）。要顯示「某人在這個聊天室叫什麼」，一律用 `warmth_link__called(我, 聊天室, 他)`，不要自己去查名片。`social-gaps.sql.test.mjs` 會用被封鎖的人的身分把每一支開放的函式都叫一遍。
16. **管理者刪掉的，只有管理者放得回來**（`warmth_mini_items.pulled`：0 自己刪的、1 管理者、2 平台下架）。平台下架的在聊天室裡誰都放不回來。
17. **沒有逐筆通知就消失的東西，要讓手機整個重新拿**：有人註銷（`warmth_mini_rooms.wiped`）、我封鎖或解除了誰（`mini()` 回的 `veil`）。退群之後，小程式留在這台的那一份由 `os/social/last.mjs` 的 `sweep` 刪掉。
18. **別人存的資料，畫面只能當文字用**。該是字的地方可能被塞成 `{ onclick:…, style:… }`，直接交給 `h()` 就會變成屬性、在看的人那裡執行。伺服器回來的物件都有記號（`os/link-api.js`、`os/social/dom.mjs` 的 `asContent`），`h()` 看到就不當屬性；複製要用 `clone()`，不要用 `structuredClone` 或 `JSON.parse(JSON.stringify(…))`，記號會不見。從快取、即時連線自己拿出來的，要再標一次。`content.test.mjs` 會檢查。
19. **畫面先變、伺服器後存**。`store.save()` 一按下去畫面就是新的；接著要跟伺服器拿結果的（揭曉、結算），先看那一筆的 `busy`（`store.get(編號).busy`），存好了再問，不然網路慢的時候會拿到舊的。
20. **用過的編號別人不能接手**。圖片、貼圖包、主題、小程式的檔案刪掉之後，編號留在 `warmth_link_gone_ids`。貼圖包和主題只有原主能再用，不然別人拿舊編號放上自己的東西，以前的聊天就會換掉內容。傳完的圖片、聲音、檔案連原主也不能再用，不然給人看過的照片能悄悄換成別張，不會寫「已編輯」；要換圖就傳一張新的，用新的編號（沒傳完的可以照原本的編號重傳）。新增一種「大家記得編號」的東西，要加進 `20270505` 的觸發器清單。
21. **看別人的資料一律問 `warmth_link__lets(主人, 我)`**（是好友，而且他開著「允許查看資料」），不要只看是不是好友：狀態、在線、坑單、名片、主頁、只給好友的主題、收到的禮物都是。關掉之後那個人只剩公開的看得到，也不會知道是被關的。
22. **別台裝置把這一台登出之後**，下一次叫資料庫函式會得到 `LINK_AUTH`，前端就向登入服務再問一次（`YowenID.dropped()`），確定失效才回登入頁並說明原因。推播訂閱記著是哪一次登入的（`session_id`），登出那一台，它的通知就跟著停。
23. **被暫停發言的帳號，不能換個入口說話**（`20270505` 的兩份清單）。換上新的圖片、聲音也算（`warmth_link__new_file`），把看得到的範圍放大也算（只有自己→好友、好友→公開）；縮小範圍、停止分享、拿掉內容不擋。除了寫新的字，把處分之前就藏著的東西拿出來也算：刪掉的發言、待辦、照片、動態放不回來（`warmth_link__hush_text` 看 `gone`），存著沒戴過的頭像框字也不能換上（`warmth_link__wear_say`）。處分之後按錯刪掉的照樣能復原。新增「復原」或「換成另一份存好的」這種功能時，要一起想。坑單是整批同步，不能報錯（不然那台從此存不上去）：之後寫的新字、新圖照樣存，解除之前別人先看不到，只改進度的照常（`20270409` 的 `warmth_link__den_since`、`warmth_link__den_said`）；小考答錯的字不留給出題的人看。派對裡出題、畫畫也擋，輪到他就照原本的規則跳過或交白卷。別的「整批存」要照這個做法。

### 註銷帳號

提出後等 10 天才刪（`20270506`、`supabase/functions/account`、`os/social/closing.mjs`）。

- 這 10 天照常使用、隨時可以取消；一天最多提出 3 次。還有款項沒處理完不能提出。好友的聊天室會出現一則系統訊息寫明哪一天，讓對方有時間保存。
- 到期由 `warmth-account-sweep` 執行：先刪檔案，再刪帳號。自己開的群交給管理員，沒有管理員就交給最早進來的人（`warmth_link__room_pass`）；別人一起改過的共同內容留下、不留名字。
- 信箱、手機、裝置、付款人只留算不回去的雜湊，400 天，用來判斷「新帳號是不是領過新用戶的免費額度」。
- 新功能存了個人資料，就要決定註銷時刪掉、交給別人還是留下不記名，並同時改三個地方：資料庫（外鍵或 `warmth_link_profiles` 的刪除觸發器）、`closing.mjs` 的 `facts()`、`legal/privacy.html`。三處說法要一致。

## 容量

圖片、語音、檔案都存在資料庫。上限放在 `public.warmth_link_limits`，在 Supabase 後台的 Table Editor 改數字就生效，不用重新部署：

| 名稱 | 預設 MB | 管什麼 |
|---|---|---|
| `database` | 400 | 整個資料庫到這個大小就不再收新的圖片與檔案（文字照常） |
| `person` | 60 | 每個人的頭像、名片、動態等圖片 |
| `room` | 60 | 每個聊天室的小程式圖片（日記、相冊…） |
| `chat` | 120 | 每個人在聊天裡傳的附件 |
| `files`／`files_person` | 100／200 | 每個聊天室的檔案庫／每個人放進檔案庫的總量 |
| `day` | 80 | 每個人 24 小時內總共能放多少（所有功能加起來，刪掉的、舊版本、垃圾桶也算） |

免費方案的資料庫上限是 500 MB，超過會變成唯讀，所以預設值抓得小。升級方案之後再調高。

`day` 是一天的，沒有「一個人總共」的上限。同一個人每天都放滿，大約五天就到 `database`：不會變唯讀，但是全站都不能再放圖片。發現同一個人每天都排在下面那個清單的最前面，就停用他、把 `day` 調低，或升級方案。

**快滿的時候先停大的**：圖片與檔案先停；純文字多給 15%（`day` 到 92、`database` 到 460）；刪除、收回、設定多給 50%，永遠做得了。
另外照「實際寫進磁碟多少」每小時計一次，一直改同一份、一直失敗的請求也算（失敗的會整個退回，但是已經占了磁碟）。
要看誰放得最多，在 SQL Editor 執行：

```sql
select user_id, pg_size_pretty(sum(n)) from public.warmth_link_rate where what = 'bytes' and at > now() - interval '1 day' group by 1 order by sum(n) desc limit 20;
```

**加東西的時候**

- 放得下大段內容的新表、舊表新加的大欄位，都加進 `20270505` 的秤重清單（`warmth_weigh`），才算得到 `day`。`space-abuse.sql.test.mjs` 會列出漏掉的。早就上線的也在這份清單裡：一起玩、跑團、電台、共同創作、帳號身分、角色庫與劇本庫的投稿、全站討論區的貼文（還沒開過好友的帳號只算每小時寫了多少）。每次都蓋掉同一列的（草稿）用 `'over'`，留下來的只有一份；每做一次就多一小列、留很久的紀錄用 `'step'`，照次數算。雲端存檔用 `'save'`：不算進一天的量，快滿了也不停（備份最後才能停），只擋一個帳號一小時灌一百多 MB 的那種。刪除、封鎖、解除好友時順手存的東西也算：滿了就少存一點，動作本身一定要做得成（例：`warmth_link__drop_direct`）。
- 一次會改很多列、或沒有秤重的函式，用 `warmth_link__hit` 限次數；每個功能用自己的名字，不然次數會互相占用。一個名字只能配一種期限：過了期限的紀錄，下次用到時就清掉。
- 欄位指向訊息、小程式內容、動態、討論主題時要有索引。沒有的話，刪一個聊天室就會從頭找好幾萬遍，超過時間整個退回，永遠刪不掉。
- 刪聊天室一律用 `warmth_link__room_drop`：馬上誰都進不去，內容由 `warmth_link__dust` 每五分鐘分批清。
- 每分鐘的排程：一筆出錯只跳過那一筆、不等別人占住的聊天室、一輪有時間上限，沒輪到的下一輪接著做。每個人輪流一件，一個人排了幾百件不會擋住別人；這一輪發現誰（或哪個聊天室）正忙，他剩下的都留到下一輪。
- 自動化的規則一小時內做不成三次就先停，改過規則或過一小時才再試：不然一次勾完一百件待辦，每一件都把二十條做不成的規則再試一遍，整個群會鎖住幾十秒。
- 一次要叫醒很多人的（排程、自動化）：先把 `warmth.wakes` 設成 `;`，最後用 `warmth_link__wake_all()` 一起叫；替某個人發的通知先設 `warmth.from`，才算在他頭上。
- 一個人的內容引起的通知，10 分鐘最多 2,000 則、一天 10,000 則，超過的不排（聊天訊息不算在內）。推播全站一分鐘只送得出 100 則（`supabase/functions/push` 的 `TICK_MAX`），所以一個人一分鐘最多排 50 則，多的往後排，別人的才插得進來。叫醒別人的裝置（`warmth_link__wake`）10 分鐘最多 90,000 人次，「正在輸入」「看到哪裡」到 20,000 就先停；內容照樣存好。
- 算「最近一分鐘」時不要直接寫 `created_at > clock_timestamp() - …`，用不到索引；寫 `(select clock_timestamp() - interval '1 minute')`。索引有 `where data ? 'key'` 這種條件的，查的時候也要寫上同一個條件。
- 列表函式裡的 `warmth_link__me()` 寫成 `(select public.warmth_link__me() as id offset 0)`，不然每一列都會重查一次；頭像用 `p_known` 帶上手上有的短碼（`face`），沒變就不再傳。

## 上線

後端與網站分開部署，順序是**資料庫 → 函式 → 網站**。

一步一步的做法在 [後端部署指南](../deploy/README.md#真人社交系統2026-12-23-這一批)。要點：

1. 資料庫是 `20270403` 到 `20270506`，每一支都可以重複執行；不要單獨重跑前面的檔案（後面的會重新定義同名函式，重跑就要從那一支跑到最後）。
2. 函式要重新部署 `account`、`llm`、`push`、`inbox`、`studio`、`moss-live`、`voice-route`；`account` 之後在 SQL Editor 執行 `supabase/sql/account-closing.sql`（十天註銷的排程）。
3. 合併到 `main`，網站自動更新。網站先更新也不會壞：新功能寫「還沒開通」，好友碼加好友、聊天、群組照舊。
4. Supabase 後台要自己打開的開關：Passkey、手機號登入；兩步驟驗證預設就開著。沒打開時，App 會顯示「尚未開通」，其他功能不受影響。
5. `pg_cron` 要啟用：定時傳送、提醒、限時內容到期、自動化規則、十天註銷都靠它。沒有的話，這些會等到有人打開 App 才處理。

**回滾**：網站退回上一版即可，舊網頁可以配新的資料庫。資料表不要刪；要停用某個功能，撤掉對應函式給 `authenticated` 的權限就好。

## 測試

```bash
node tools/check/social-files.mjs                                       # 離線清單有沒有漏
node tools/check/social-docs.mjs                                        # 兩份對照表是不是最新
node --test tools/social-test/*.test.mjs tools/den-test/*.test.mjs      # 不用開瀏覽器的：登出刪乾淨、怪資料、文字規則、合併、推薦…
PG_BIN="$(pg_config --bindir)" node tools/link-test/sql.mjs             # 資料庫規則（可以接檔名開頭只跑幾支）
PG_BIN="$(pg_config --bindir)" node tools/social-test/run.mjs           # 兩三個帳號真的走一遍（1/3、2/3、3/3 可以分開跑）
```

資料庫測試除了每個功能一支，還有專門從「不懷好意的人」角度試的：`*-review.sql.test.mjs`、`*-abuse.sql.test.mjs`。改到權限、封鎖、AI 同意、容量時一定要跑。

臨時資料庫的文字規則跟正式站一樣（`tools/relay-test/pg-locale.mjs`）。測試不能看現在幾點、今天幾號：半夜、月底、跨年跑都要過，跟當地時間有關的就指定時區。

測試只用本機的 PostgreSQL 與假的登入服務（`tools/social-test/server.mjs`），不連正式環境。PostgreSQL 不能用 root 開。
