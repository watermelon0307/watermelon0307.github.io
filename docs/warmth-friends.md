# 餘溫好友與即時聊天

> **2026-12-23 起的好友中心、通訊錄、群組頻道、朋友圈、小程式與名片，見 [docs/social/README.md](social/README.md)。** 這一頁是第一版的基礎（資料庫檔 20270104 到 20270308、群裡的 AI 角色、代答與回覆速度），兩份都有效。畫面上的名稱以新版為準：「聯機好友」現在是「聊天」底部的「通訊錄」。

[帶自己的 AI 進群、設定關係與回覆速度](warmth-v1.5.34-release.md) · [群組電台與權限](universe/air.md) · [好友戰役](universe/table.md)

本頁記錄聯機通信的基礎設計與限制。群內角色、戰役及電台另有版本說明。雙帳號驗證使用隔離的登入服務與資料庫，實體雙裝置、不同電信網路及外部模型仍待實測。

在真人群聊點「＋」可開啟「群組電台」。首次讀取群資料期間，保留輸入與展開的面板，拿到權限後才顯示可用的群組功能。真人聊天與電台分開記錄，開播不會替你傳群訊。

## 使用方式與範圍

- 登入既有 Supabase 帳號，開啟「聊天」。列表可切換全部、AI 角色、好友、群聊、未讀。右側加好友圖示開啟好友碼、QR、申請、隱私和群聊管理。好友可以直接在首頁收發訊息，無須開啟 ANGEL.NET。
- 首次開啟好友功能沿用 `hello` 建立好友名片。既有使用者保留原來的公開 UUID 及可重設的八位英數碼。暱稱和 UUID 搜尋預設關閉。好友碼可以產生 QR，支援 BarcodeDetector 的瀏覽器可以讀取相片中的 QR。
- 真人、AI、真人群、AI 群及混合群有獨立標籤。系統及邀請顯示於所屬對話。AI 一對一與 AI 群繼續走原本的本機對話和 Group 頁。真人及混合群使用內嵌的 Link 房間。雲端訊息不寫入角色私聊、索引、記憶、世界書或本機角色存檔。
- 長按、右鍵或在文字訊息上按 Enter 可使用引用、編輯、收藏、置頂、表情回應、轉發、撤回及檢舉等相應操作。支援換行和粗體、斜體、行內程式碼、刪除線。聊天室資訊可篩選日期、圖片、檔案、文字，匯出 TXT、JSON、HTML 文字及附件名稱。匯出檔未加密。
- 「圖片」可多選，預設壓縮。從「檔案」選取一般相片時可確認送出原檔，可能含位置資料。語音使用 MediaRecorder，錄音最長 60 秒，確認後才上傳。舊語音條繼續文字朗讀。影片、音檔、GIF 及文件按需載入。
- 雙人活動由私聊加號選單建立。從邀請卡加入、準備、轉讓房主、由房主開局。重新開啟邀請卡可取回棋盤、畫布和共享時鐘。遊玩中選「退出」會結束雙人活動，收起面板可稍後再進入。通話則在關閉面板或切到背景時停止。
- 群主可設定本群世界書。每位真人可帶一個 AI。全部成員同意後，邀請端的模型才可收到授權後的最近 20 則文字，每則最多 300 字，以及對應聯機暱稱、群主與角色邀請人的身分、群聊角色設定和世界書。變更成員、角色或世界書需重新授權。撤銷會停止後續讀取。送到外部模型的內容無法收回。
- **群內人設與關係**　在聊天室頂端點自己帶來的角色，選「群內人設與關係」。可填這個群的說話習慣，另為邀請人、每位真人、其他 AI 分別設定稱呼和關係。從角色設定帶入只預填空白欄位，按儲存才會使用。只填群裡可以知道的資訊。角色依發言者身分、點名與授權內的引用接話。另一位 AI 插話使草稿重寫時，預設仍以原本點名的人為回覆對象。辨認到模型替其他人續寫的台詞時會截斷。不從暱稱推定交情，退群重進或換角色不套舊關係。
- 本機補充按聯機帳號、聊天室、邀請與角色存放在 `warmth.local.link.role.*`，不進一般雲端存檔。關係綁定群內成員和加入時間，另一位 AI 還要核對邀請人與角色代號。改暱稱能保留設定，退群重加不會沿用舊關係。私聊、好友備註和其他群的資料均不在範圍內。
- **代答的群內補充**　全員同意並開啟「我不在時也能聊」後，邀請人可選「儲存並同步到離線代答」，將本頁填寫的說話習慣與各人關係送到本群代答卡。直接按「儲存」只更新這台裝置，離線代答繼續使用上次同步的內容。可選「清除代答用的群內補充」保留本機設定。更改人設、停用代答或授權版本變動都會移除伺服器上的補充。
- **回應對象**　角色優先回應點名或引用自己的發言。同一個人的補充可以接續閱讀。選「每句都回」時，普通插話也不會取代點名者。模型收到這一輪需要的說話風格、關係與稱呼，不會收到成員識別碼。系統會攔截常見的代寫群友台詞和誤叫主人，但模型仍可能誤解對話。
- **最快回覆**　預設最快。第一位只合併 48 毫秒內的連發，模型回完即核對送出。可選 60、70 或 80 WPM，每 5 個 Unicode 字元計一詞，從開始請求起算，包含模型時間。選 80 WPM 時，20 字元約 3 秒，模型用了 2 秒就只補約 1 秒。實際速度仍受網路、模型、輪序、授權檢查和限速影響。
- **輪流接話**　依點名順序接話。前一位回答後立即喚醒下一位。最快模式下，如果前面只有一位被點名的角色，候位上限從約 9 秒縮短為 3.3 秒，每多一位增加 0.75 秒，最多 9 秒。選擇打字速度時仍最多等 9 秒。未點名時依引用、尚未發言者、上次發言時間和代號順序排列。已知只回應點名的角色不會空佔順位。無法確認時才為前一位保留 4.4 秒，其後每位多 0.18 秒，上限 9 秒。角色連說 4 句就等真人，同一角色兩句至少間隔 6 秒。換裝置時新版伺服器會回傳剩餘冷卻時間。新對話最多重寫一次，限速後重送沿用同一發言編號。
- **同時登入兩台裝置**　[生成前的檢查](../supabase/migrations/20270119_warmth_link_begin.sql)和授權對話共用一次請求。相同邀請、授權版本和對話摘要在 120 秒內只發給一台更新後的裝置。伺服器每個邀請只留最新一筆摘要與期限，不複製對話。角色離群時一併移除。已有離線代答進行中時，先讓該回合完成。重新授權、訊息變更、舊用戶端、到期重新接手或模型服務自行重試，仍可能引起另一次生成。這項防重複不代替服務商帳單和既有的額度收據。
- **查看速度**　在自己角色的「群內人設與關係」，可以看到這台裝置上次成功傳送的總耗時及各段時間。起點為網頁收到訊息，終點為收到送達回執。模型時間包含供應商網路往返，等待與覆核包含發言間隔和順序檢查。數字只存在目前網頁的記憶體。若已有原始點名，接著補充的一般文字也按同一成員身分合併，最多改寫一次。長句照抄前文、部分制式模型聲明或誤代他人發言會被攔截，沒有替補台詞。
- **背景與復原**　`os/link-guests.js` 由外殼執行，離開聊天室仍可回覆。支援 `navigator.locks` 的瀏覽器只由持鎖分頁回話。App 轉到背景後，短於 5 分鐘回來會補處理，超過時只處理新話。即時連線中斷會補查訊息，重新連網後在 Realtime 確認訂閱前保留輪詢。加入即時頻道後，在資料庫啟用通知時再補讀一次。等待就緒期間最多追加兩次短檢查。重新查詢不靠外頁提供的作者或文字。
- **主人不在時也能聊**（[代答角色卡](../supabase/migrations/20270113_warmth_link_away.sql)、[送出前檢查](../supabase/migrations/20270115_warmth_link_away_guard.sql)、`supabase/functions/llm` 的 `POST /llm/link/away`）。自網頁 1.5.83 起，新邀請的「我不在時也能聊」預設關閉。既有卡片保留原狀。邀請人[核對代答卡](../supabase/migrations/20270214_warmth_link_review.sql)並確認分享後，才把當次人設（最多 1200 字）和接話設定存到 `warmth_friend_cards`；只有 service role 的 `warmth_link__away_*` 讀得到，沒有任何 RPC 把人設回給成員，主人自己也拿不回。本機改人設不會自動替換已核對的代答卡。換人設會清除雲端的群內補充。關掉後以伺服器確認為準，連線中斷時需重新核對。換角色或角色離開時刪除。主人裝置開著 WARMTH、設定了 AI 時照舊自己回，並每 25 秒報一次「我在」（`guest_alive`），放到背景或關頁時立刻報「不在」。超過 60 秒沒報到時，叫到這個角色的成員的 App 請官方模型代說：只能為自己說的話或自己帶來的角色說的話請代說，費用走該成員自己的對話額度（一般聊天，每句 1 點；同一句重試不重複扣，沒貼出去會退回）。代說受同樣的限制：全員同意 AI 讀取、同一角色 6 秒一句、角色之間連著最多 4 句、內容檢查、一律全年齡；兩個都由官方代說的角色之間不會自己一直聊下去。代說的話記在角色名下，`client_id` 為 `away:觸發:看到哪一則`；主人裝置看到後把那之前的話算回過，不會再回一次。成員只看得到哪些角色開了這個功能（`guest_cards`），看不到主人在不在。
- **離線判定**　網頁能正常通知伺服器時，主人離開後即可交給官方模型。若突然斷網，伺服器會把最後一次在線回報保留 60 秒。發話者的網頁最多重試三次，每次等候最長約 20 秒，接近到期時依剩餘時間縮短。這段等待不呼叫模型。需要有人點名或引用角色，且發話者的網頁仍能連線。群裡沒人發言時不會自行開始對話。
- **取消過期的代答**　模型準備回話時，資料庫會暫存一份由授權界線、訊息編號與編輯時間計算的摘要，不另存對話內容。送出前會再次確認原本讀到的訊息。如果有人撤回或修改其中一句、清除記錄、修改人設或撤銷授權，這份代答就失效。主人重新上線或角色已自行回答時也會取消。已扣的對話額度由官方後端退回。新插話和相同設定的重送仍允許原稿送出，但仍須遵守連續發言上限。

## 上線與遷移

1. 在隔離資料庫演練並先備份。確認已套用 [20270104_warmth_link.sql](../supabase/migrations/20270104_warmth_link.sql)，具備 `auth.uid()`、`authenticated`、`anon` 及管理 publication 的權限。若有 `warmth_caps`，伺服器會讀取既有 `caps.minor`。不修改計費或會員資料。
2. 用專案管理的遷移流程依序套用 [20270109_warmth_friends.sql](../supabase/migrations/20270109_warmth_friends.sql)。也可在對應專案的 SQL Editor 以管理者身分執行整份檔案一次。此檔有交易邊界及 PostgREST schema reload。表結構變更會鎖表，請選低流量時段。
3. 確認 Realtime 已啟用。若有可編輯的 `supabase_realtime` publication，遷移會自動加入 `public.warmth_friend_pulse`。若自架環境缺少 publication，先依 Supabase 設定邏輯複寫、publication、驗證和 WebSocket 轉送，再重跑遷移。自架 Caddy 已有 `/sb/rest/v1/*` 與 `/sb/realtime/v1/*` 路由。不需另建 Gateway。僅發布喚醒表，請勿把原始訊息、附件、檢舉、通話訊號或帳號表加入。
4. 同步發布客戶端檔案並確認服務工作者更新。舊版客戶端沒有新 AI 授權檢查，發布前需替換舊資源，避免在已開啟的舊分頁中邀請角色。正式環境用 HTTPS/WSS，驗證現有 `YOWEN_AUTH_CONFIG` 和 Supabase session。前端只可使用公開金鑰。需要跨網路通話時供應 `friendIceServers`，格式遵循 RTCIceServer 陣列。使用短效 TURN 憑證，勿把長效密鑰寫入前端。
5. 確認全新與舊名片都能進入，檢查未讀、已讀、斷線回補、權限、封鎖與 AI 同意。WebSocket 不通時會退回定期 RPC，同步速度降低。正式環境仍需驗證網關對 Base64 請求及回應的大小限制。
6. 依序套用 [20270113](../supabase/migrations/20270113_warmth_link_away.sql)、[20270114](../supabase/migrations/20270114_warmth_link_turn.sql)、[20270115](../supabase/migrations/20270115_warmth_link_away_guard.sql) 和 [20270116](../supabase/migrations/20270116_warmth_link_circle.sql)，再獨立部署 `supabase/functions/llm` 第 14 版。先檢查遷移預覽，只套用尚未安裝且已核對的檔案。最新遷移新增兩個可空欄位，不複製舊訊息。若 3 秒內取不到鎖，交易失敗，請稍後重試。既有 `send_turn` 與代答函式仍支援舊網頁。
7. 生成前檢查需要 [20270119](../supabase/migrations/20270119_warmth_link_begin.sql)。服務尚未建立該函式並明確回報缺少函式時，才繼續沿用原始授權讀取路徑。授權失敗、忙碌或回應逾時均不啟動第二次讀取。此步驟不需部署其他函式。
8. 若有異常，停止受影響的寫入及 AI 回覆，保留新增資料，優先部署修正或相容上一版的讀取介面。完整回復需用事前備份在隔離環境演練並對帳遷移後的新訊息。直接刪表、還原舊 kind 限制或重跑舊版函式都可能破壞新資料或取消授權保護。

```sql
select pubname, schemaname, tablename from pg_publication_tables
where pubname='supabase_realtime' and tablename='warmth_friend_pulse';
```

遷移擴充 profiles、friends、members、rooms、messages 欄位，更新訊息種類約束、授權函式和觸發器，為既有名片補上喚醒列。新增的 `warmth_friend_*` 資料表為 pulse、reports、assets、marks、reactions、activities、calls。全部使用 RLS，僅本人可 SELECT 自己的 pulse，其餘透過授權 RPC 讀寫。原聯機碼、好友關係、歷史及群成員沿用。既有群內角色需重新取得同意。

## API

所有雲端操作使用 `POST <supabaseUrl>/rest/v1/rpc/warmth_link_<名稱>`，傳入 JSON，標頭為 `Content-Type: application/json`、`apikey: <公開金鑰>`、`Authorization: Bearer <使用者 JWT>`。以登入者認證決定操作者。下表以問號標示選填欄位。使用者與聊天室為 UUID，申請和訊息 ID 為 bigint，活動為 UUID。

| 名稱 | JSON 參數 | 行為 |
| --- | --- | --- |
| hello / my_pid | hello 接受 p_nick?、p_avatar? | 建立或取回名片 / 只回本人公開 ID |
| profile_set / code_reset | p_nick?、p_avatar? / 無 | 更新名片 / 換好友碼 |
| privacy | p_options? | 讀寫 requests、searchable、presence。狀態有 hidden、busy、online |
| find / search | p_code / p_query | 好友碼查找 / 已同意公開的完整暱稱或 UUID，最多 10 人 |
| request / request_id | p_code 或 p_id，另可傳 p_note | 傳送好友申請，驗證訊息最多 60 字 |
| requests / respond / request_cancel | 無 / p_id、p_accept / p_id | 收發清單、接受或拒絕、取消申請。接受後回 room |
| friends / remark / preferences | 無 / p_friend、p_remark / p_friend、p_options | 好友清單、備註、分組 label 與 messages、invites 權限 |
| unfriend / block / unblock / blocks | p_friend / p_user / p_user / 無 | 刪除、封鎖、解封、名單。解封不會自動恢復好友 |
| report | p_user、p_reason、p_id? | 原因可選騷擾、詐騙、不當內容、兒少安全、其他。指定訊息時保存最多 500 字證據 |
| direct / rooms / room / badge | p_friend / 無 / p_room / 無 | 私聊 ID、對話預覽、成員與角色、未讀和申請數 |
| group_create / invite | p_name、p_ids / p_room、p_ids | 建立群聊或邀請真人好友，沿用 50 人上限 |
| room_update / remove / owner_set / leave | p_room，另傳 p_patch / p_user / p_user / 無 | 個人置頂、靜音、群資料、移出、群主轉移或離開 |
| status | p_room?、p_action? | 心跳及狀態，可傳 typing、recording、stop。輸入提示約 6 秒失效，活躍約 65 秒 |
| send | p_room、p_kind、p_body?、p_meta?、p_client_id? | 回伺服器訊息，重試需使用原 client ID。引用用 p_meta.reply。文字上限 2000 字 |
| messages / changes | p_room、p_after?、p_before?、p_limit? / p_room、p_ids | 最新、增量或較早記錄，每頁最多 100 則。changes 最多 100 個 ID，用於更新編輯、回應及可見性 |
| delivered / read / clear | p_ids / p_room、p_upto? / p_room | 接收端確認已收到預覽或訊息、已讀位置與個人清除界線。多端游標只往前移 |
| manage / recall | p_id、p_action、p_body? / p_id | get、edit、save、unsave、pin，限本人編輯文字，限發送後 2 分鐘內撤回 |
| react / saved | p_id、p_emoji / p_room | 每人每則一個預設表情，傳 null 移除。個人收藏按房間顯示最近 50 筆 |
| asset | p_id | 驗證原訊息可見性後傳回 name、mime、size、Base64 data。傳送使用 send，種類 asset，p_meta 傳 name、mime、data |
| history | p_room、p_before?、p_query?、p_filter?、p_since?、p_until? | 不含檔案內容的可見紀錄，倒序每頁 100 筆。類型 all、images 或 files，時間範圍含起不含迄 |
| guest_set / guest_remove | p_room、p_name、p_key、p_avatar? / p_room、p_owner? | 加入、替換或移除群內 AI |
| guest_review | p_room、p_key、p_owner、p_op、p_expected?、p_persona?、p_every? | 僅限邀請人。read 讀狀態，share 與 mode 分別按原版本更新人設與接話設定，stop 撤銷。回傳新版本與狀態，不回人設 |
| guest_card | p_room、p_key、p_persona?、p_every? | 僅舊版相容。已用新版管理的邀請可撤銷、不能從舊版改寫或重新開啟。回 away |
| guest_profile | p_room、p_key、p_epoch、p_profile | 邀請人明確同步本群的 style 和 ties，分別限 180 字與每人 80 字。清除時 p_profile 傳 null。只回 shared 布林值 |
| begin_turn | p_room、p_key、p_epoch、p_origin、p_trigger | 核對成員、邀請、授權、觸發與四句上限。成功回已授權對話及版本，重複或已處理僅回 skip |
| send_checked | p_room、p_key、p_body、p_epoch、p_origin、p_trigger、p_seen、p_client_id、p_stamp | 寫入時在群鎖內核對授權、角色、訊息版本與重送。回訊息、stale 或 retryMs |
| guest_alive | p_rooms、p_off? | 主人裝置報「我在」（最多 50 個聊天室）；p_off＝App 放到背景，立刻讓別人代說 |
| guest_cards | p_room | 成員查哪些角色開了「我不在時也能聊」：owner、key、every、mine。不含人設與主人在不在 |
| ai | p_room、p_consent?、p_expected?、p_book?、p_context? | 回 consent、enabled、epoch、guests、book、pin 和本人有無同步補充的 shared。授權時帶畫面上的 epoch 作 p_expected。只有全員同意後的角色邀請人可用 p_context 讀取 lines 與 stamp |
| create_activity | p_room、p_type、p_client_id、p_track? | 僅雙方權限允許的私聊。grid、draw、study、music、video、voicecall、videocall。影音需同房附件 ID。回卡片訊息，meta.activity 是活動 ID |
| activity | p_id、p_action?、p_rev?、p_arg? | get、join、ready、unready、transfer、start、leave、finish、move、stroke、pause、resume。使用最新 rev，落子傳 cell 1 至 9，畫畫傳座標對陣列 |
| call | p_id、p_action?、p_sdp? | get、offer、answer、end。僅雙方可用，SDP 與聊天分開，邀請及訊號有效期各 2 分鐘，單次通話最長約 2 小時 |


例如，已登入的客戶端可以送出下列請求。重送同一則訊息時保留原 `p_client_id`。

```js
const response = await fetch(supabaseUrl + "/rest/v1/rpc/warmth_link_send", {
  method: "POST",
  headers: {
    apikey: publicKey,
    Authorization: "Bearer " + userAccessToken,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    p_room: roomId,
    p_kind: "text",
    p_body: "一起畫畫嗎？",
    p_client_id: clientId
  })
})
const message = await response.json()
if (!response.ok) throw new Error(message.message)
```

- 訊息權限依登入身分、房間成員、個人清除位置、好友關係及封鎖檢查。常見錯誤為 LINK_AUTH、LINK_NO_PROFILE、LINK_FORBIDDEN、LINK_BLOCKED、LINK_NOT_FRIEND、LINK_GONE、LINK_BAD、LINK_TOO_BIG、LINK_TOO_LATE、LINK_RATE 和 LINK_SAFETY。遇到 LINK_GONE 重新讀取最新範圍或活動版本，請勿自動同意。
- 伺服器鎖定房間排序，依寄件人和 client ID 去重。一般訊息限每分鐘 30 則，附件每天 30 件、單件 5 MiB，查找每 10 分鐘 40 次，申請每天 20 次，檢舉每天 10 次，新活動每分鐘 6 次。既有圖片限制 400 KiB，貼圖 100 KiB。額外附件存放在受保護的 PostgreSQL bytea，適合小檔案。公開上線前應規劃容量、保存期限與掃描機制。
- WebSocket 透過 Supabase Realtime 訂閱本人 `warmth_friend_pulse` 的 UPDATE。通知只有公開名片 ID、rev、topic。客戶端據此以使用者 JWT 補抓訊息、已讀、邀請與狀態。重新訂閱後以最後伺服器 ID 補抓。無通知時仍定期核對。傳送遇網路錯誤時，同一房間內重試最多兩次，再提供手動重試。離線接收會回補，關閉頁面後不保留待送佇列。
- 瀏覽器組提示時只依資料庫回傳的發言對位。`stamp` 涵蓋最近 20 則授權文字的編號、編輯時間和授權截點。新版直接送出 `send_checked`，有新話時才補抓。取不到可用版本時沿用 `send_turn` 前的完整檢查，已帶版本的請求失敗時不降級重送。
- 官方後端 `POST <supabaseUrl>/functions/v1/llm/link/away` 接受 room、owner、trigger（JSON，使用者 JWT）。後端透過 `warmth_link__away_claim` 檢查呼叫者身分。呼叫者必須是該句的發言者或發言角色的邀請人。群裡需要點名或引用角色，一對一聊天室也能選「每句都回」。主人最近 60 秒內仍在線時回傳 `skip` 和等待毫秒數 `again`，每次最長 20 秒。若同一角色正在代答，等待 8 秒再試。若另一個角色先被點名，最多等 30 秒讓它先回。
- 通過檢查後，後端使用呼叫者的對話額度。模型回覆交由 `warmth_link__away_post` 核對，成功時回 `{msg}`。失效草稿回 `{skip:true}` 並退回這次扣除的額度。額度不足回 402。缺少初始代答遷移時回 501，網頁會停止嘗試。
- 本機 `POST /api/link/card` 接受 characterId，回角色卡（人設 1200 字內）和 ready（這台設定了 AI）；拉黑的角色回空白。
- 本機 `POST /api/link/reply` 接受 characterId、roomId、messageId、owner 和 epoch。呼叫模型前向資料庫重新驗證授權，只使用伺服器返回的本房間範圍，不使用呼叫端拼裝的對話。回覆寫入時以 `send` 的 bot 種類和 p_meta.epoch 再檢查。重設範圍會使舊的回覆失效。
- 通話會請求裝置權限，透過 WebRTC 交換媒體，可能讓對方得知網路位址。掛斷時清除 SDP，逾時後 RPC 不再傳回 SDP。下一次通話寫入會清理逾時列。正式環境建議排程清除過期列，不要記錄 JWT、SDP 或附件內容。
- 雲端 `warmth_caps.caps.minor` 啟用時會限制被搜尋、狀態曝光、申請驗證中的連結與長數字及直接通話。本機已有 `warmth.acct.minor` 的裝置也會要求隱身、關閉公開搜尋並停用直接通話。未配置伺服器標記時，本機保護不能代替跨裝置年齡驗證。檢舉入庫後須由授權管理員審查。

## 修改檔案

| 檔案 | 內容 |
| --- | --- |
| `supabase/migrations/20270109_warmth_friends.sql` | 遷移、RPC、RLS、觸發器、授權及雙人活動 |
| `supabase/migrations/20270114_warmth_link_turn.sql` | 角色送出回覆時，在同一個聊天室鎖內確認授權、觸發訊息與最新一句 |
| `yowen-supabase.js`、`os/link-api.js` | 共用驗證連線、通知、補抓、帳號切換與送達回執 |
| `os/adapters.js`、`os/bridge.js`、`os/friends.js` | 本機 AI 群投影、內嵌房間、聯合列表和長列表視窗渲染 |
| `os/wx.js`、`os/wx.css`、`os/wx-liquid.js`、`os/chat-styles.js` | 主題列表、分類、搜尋、未讀計數與身分標籤 |
| `os/Link.html`、`os/link.js`、`os/link.css` | 名片、搜尋、隱私、訊息操作、授權、聊天樣式及匯出 |
| `os/link-media.js`、`os/link-call.js`、`os/link-together.js` | 附件、錄音、WebRTC 與雙人活動 |
| `index.app.js`、`sw.js` | 聯機模型入口權限、應用程式快取版本與資源 |
| `supabase/migrations/20270116_warmth_link_circle.sql` | 群內角色關係、代答補充、版本核對與輪候 |
| `supabase/migrations/20270115_warmth_link_away_guard.sql` | 代答送出前核對訊息、授權、人設、在線狀態、發言次數與有效期限 |
| `os/link-guests.js` | 外殼裡讓帶來的角色在背景回話；角色卡、報「我在」、請官方模型代說主人不在的角色 |
| `supabase/migrations/20270113_warmth_link_away.sql`、`supabase/functions/llm/index.ts` | 主人不在時代說的角色卡、在不在、搶先與貼出；官方後端 `/link/away` |
| `tools/link-test/away.sql.test.mjs`、`tools/link-test/away.e2e.mjs` | 代說的權限、角色卡不外流、叫名字與連聊上限；三個分頁的代說流程 |
| `tools/link-test/friends.e2e.mjs`、`tools/link-test/friends-upgrade.test.mjs`、`tools/link-test/link.sql.test.mjs` | 雙端瀏覽器、真實引擎 RPC、升級、保護及原功能回歸 |
| `docs/architecture-inventory.md`、`docs/warmth-friends.md` | 自動產生的架構盤點及本文件 |

## 重跑測試

只使用可丟棄的本機環境。SQL 測試會建立並移除自己的臨時資料庫，需在 PATH 內有 psql，測試角色能建立資料庫、角色及函式。瀏覽器及 RPC 測試會建立本機測試帳號與資料，不會自動刪除該專案。

```bash
node tools/link-test/friends-upgrade.test.mjs
WITH_FRIENDS=1 node tools/link-test/link.sql.test.mjs
node tools/check/architecture.mjs --check
```

執行 `node tools/link-test/guests.e2e.mjs` 驗證角色輪流、群內關係、邀請人與群主、同步和清除代答補充、最快模式、自訂速度和離開聊天室後的回話。它會用 psql 建立臨時資料庫，套用 20270104、20270109、20270113 至 20270116，將三個獨立瀏覽器環境的聯機請求轉給測試庫。模型由測試程式模擬。

以 `WARMTH_LINK_LEGACY=turn` 驗證只提供 `send_turn` 的過渡版本，或用 `WARMTH_LINK_LEGACY=1` 驗證尚未安裝 20270114 的舊資料庫。`node tools/link-test/guest-checked.test.mjs` 驗證資料版本、重送與輪候。`node tools/link-test/turn.sql.test.mjs` 驗證多人同時提交、權限、重複套用遷移和代答補充清除。

官方代答分三層驗證。

- `node tools/link-test/away.sql.test.mjs` 檢查權限、角色卡、重送、生成中的撤回與編輯、主人回來、發言次數和等待後的再次核對。
- `node supabase/functions/llm/handler_test.ts` 檢查 `/link/away` 的扣點、退點、輪序、送出時間和提示詞。
- `node tools/link-test/away.e2e.mjs` 在三個 Chromium 分頁測試主人離開與回來，使用同一份後端程式、隔離的 PostgreSQL 和測試模型。

瀏覽器測試需安裝 Node、Playwright 與 Chromium，啟動本機 Supabase，啟用測試 email 自動確認及 Realtime，套用兩份遷移。在專案根目錄以 `python3 -m http.server 53555 --bind 127.0.0.1` 提供網頁。另開終端設定本機專案公開金鑰 `LOCAL_ANON_KEY`。

```bash
export LOCAL_SUPABASE_URL=http://127.0.0.1:54321
export CHROME_PATH=/usr/bin/chromium
API_ONLY=1 node tools/link-test/friends.e2e.mjs
node tools/link-test/friends.e2e.mjs --messages-only
node tools/link-test/friends.e2e.mjs
```

第二條指令適用於只驗收訊息和授權的環境。它會啟動兩個瀏覽器，核對好友申請、即時訊息、斷線補收、混合群聊、重複送出和離線撤權。撤權後送達的舊回合應遭拒絕，重新同意後不能讀到先前未授權的文字。這個範圍不含影音通話、錄音和共聽，驗收這些功能須另跑第三條完整指令。

測試只接受 127.0.0.1 的本機 API。帳號以 GoTrue 註冊，瀏覽器從真正的登入工作階段恢復，不包含登入表單測試。可設定 `FRIEND_SHOTS` 存放截圖。在無法取得直連 ICE 位址的網路，可在 127.0.0.1 的 TCP 53778 提供本機 TURN，使用測試用戶 test，將臨時密碼放入環境變數 `LOCAL_TURN_KEY`。勿在測試中使用正式服務的金鑰。

## 本機驗收紀錄

| 測項 | 本次結果 |
| --- | --- |
| 升級演練 | 先用舊 schema 建名片、好友、備註、訊息、群組及 AI，套用兩次新遷移。ID、好友碼、歷史、備註、群內角色保留。既有角色預設沒有授權。RLS、內部函式權限及受保護帳號限制通過 |
| PostgreSQL 17.12 回歸 | 原遷移 222 項通過。加上新版遷移及全員授權檢查後 225 項通過，0 項失敗。兩次測試有重疊 |
| 真實登入與 RPC | GoTrue 2.199.0、PostgREST 14.18、Realtime 2.177.1、本機 PostgreSQL。三個獨立帳號，另為其中一個帳號取得第二個登入工作階段。驗證未讀與已讀、本人事件隔離、拒絕匿名與非成員、申請與拒絕、封鎖、隱私、重送去重、引用、編輯、表情、收藏、置頂、檢舉、撤回、附件讀取及輸入狀態 |
| 房間與 AI 邊界 | 拒絕他人加入與越權落子、準備、移交、雙人勝負及讀回、共畫筆畫、學習房與退出通過。另驗證跨房引用拒絕、全員授權前無上下文、舊版同意失效、授權後切點、撤銷、角色變動及退群拒絕 |
| 兩個獨立 Chromium 程序 | 同一主機兩個不同帳號，390 × 844 與 424 × 844 視窗。實際好友碼申請與接受、WebSocket 資料變更、雙向訊息、送達與已讀、重開歷史、編輯、表情、查詢跳轉、JSON 匯出、邀請卡、進房、準備、移交、雙端落子、關閉 socket 後離線回補、重新訂閱後的新事件、分類、群授權開關和 AI 群路由均通過 |
| 影音 | 兩端 Chromium 使用合成裝置與本機 coturn 4.6.3 TCP 中繼。驗證雙方收到 WebRTC 音訊與視訊軌、播放、掛斷、錄音上傳、按需下載播放，以及以錄音為來源的共享音訊房控制。此環境無法直連，未驗證跨 NAT 實機延遲與播放漂移 |
| 既有功能 | 離線快取、記憶召回範圍、群組記憶、群聊輪次、聊天品質、8 項年齡行為檢查、變更檔案 JS 語法和架構盤點通過。未對所有裝置、會員、虹幣及全部主題作端到端回歸 |

以上沒有使用假 RPC 代替真人聯機。兩端在同一台主機運行，無法據此判定兩台實體裝置已驗收。沒有向外部 AI 傳送測試內容。測試也沒有修改正式 Supabase。

### 尚未完成或僅部分覆蓋

- **P0** 已涵蓋本機跨帳號完整流程、前景未讀、重新訂閱和歷史回補。仍須正式環境部署、兩台實機與弱網驗收、背景推播、長時間斷線與高併發測試。聊天頁關閉後不保證送出先前失敗的訊息。系統提示依房間顯示，沒有獨立通知中心。
- **P1** 已有好友管理及檢舉寫入，尚無完整好友動態主頁、正在遊玩的授權展示、審核工作台、附件病毒與媒體內容辨識。現有文字安全規則有限。資料以傳輸層及資料庫權限保護，未實作端對端加密。檔案仍需物件儲存方案。單則轉發已接入，合併轉發、完整 Markdown、語音轉寫、翻譯、影片封面及專用相簿尚缺。原圖、影片、QR 辨識及所有檔案格式尚未逐一實機驗證。
- **Together** 目前為兩人私聊限定。房號是識別標籤，需從邀請卡加入。密碼、觀戰、三人以上、跨場次存檔、共享歌單、TRPG、虛擬世界與合作解謎未交付。同步觀看只接到房內已傳的影片，尚未端到端驗證影片播放。
- **P2** 混合群有獨立世界書、同意後的短期上下文和角色回覆限制。未完成長期自動摘要記憶、混合群複雜排程、主持人、翻譯及工作助手。外部模型未實測。WebRTC 僅前景雙人通話，正式 TURN、螢幕分享、背景來電及跨平台權限仍待接入與驗證。
- **顯示與其他功能** 採用原有主題變數，支援每房本機背景和氣泡。主列表超過 32 筆使用視窗渲染，尚未大量資料壓測。文字草稿只保存在本機分頁。舊版手動停用 wxui 的備用畫面未整合。完整 Theme Studio 自訂音效、動態背景、所有主題實機檢查、定時訊息、投票、共同待辦、同步筆記和 Windows 獨立聊天視窗尚未完成。

### 尚待雙實機驗收

以兩台實體裝置分別登入不同的測試帳號。A 展示好友碼，B 送出含驗證訊息的申請。A 接受後，確認兩側原聊天首頁都出現真人列。B 留在首頁，A 連發兩則，核對 B 未讀與 A 已送達。B 開啟聊天，確認未讀歸零及 A 已讀，再反向傳送文字和媒體。斷開 A 網路，B 傳送新訊息，A 重連後核對順序和筆數，再送一則確認推送恢復。完全關閉並重新登入，核對歷史、已讀與好友碼。最後測試房主轉移、遊戲進度回補、拒絕 AI 授權和封鎖。記錄實際裝置型號、平台版本、網路和觀察結果。
