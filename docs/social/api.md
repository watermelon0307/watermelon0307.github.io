# 真人社交：資料庫函式

由 `node tools/check/social-docs.mjs --write` 從 `supabase/migrations` 產生，不要手改。

呼叫方式：`POST <supabaseUrl>/rest/v1/rpc/<函式名>`，帶登入者的 JWT。名字有兩條底線（`warmth_link__…`）的是內部函式，瀏覽器叫不到，這裡只列數量。參數型別與回傳的形狀寫在各檔案的註解裡。

## [20270403_warmth_link_contacts.sql](../../supabase/migrations/20270403_warmth_link_contacts.sql)

好友關係：虹信號與 UID、八種添加方式、邀請連結、面對面、驗證問題、陌生訊息、標籤與多層分組、星標、特別關注、暫時隱藏、共同暱稱、自訂狀態、紀念日與認識時間軸。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_privacy` | `p_options jsonb default null` |  |
| `warmth_link_hello` | `p_nick text default null, p_avatar text default null` |  |
| `warmth_link_profile_set` | `p_nick text default null, p_avatar text default null, p_sign text default null` |  |
| `warmth_link_handle_set` | `p_handle text` | 虹信號：第一次改不限時間，之後 30 天改一次；不分大小寫，全站唯一。已經有人用回 { taken: true }（不是錯誤，次數才算得到） |
| `warmth_link_mood` | `p_mood jsonb` | 個人狀態：學習中、遊戲中、忙碌、休息或自己寫；可以設多久後自動消失 |
| `warmth_link_block` | `p_user uuid` |  |
| `warmth_link_unblock` | `p_user uuid` | 解除封鎖：封鎖期間對方送的申請不會冒出來，但可以重新申請。0502 會換成也認得同好匹配名單的那一支（改這裡時那邊要一起改）。之後由 20270502 改寫 |
| `warmth_link_unfriend` | `p_friend uuid` | 0104 的兩支加上同一把鎖：對方正在封鎖或刪除好友的時候點開聊天，不會又把已經離開的人放回私聊 |
| `warmth_link_direct` | `p_friend uuid` |  |
| `warmth_link_lookup` | `p_by text, p_key text` | 找人。p_by：auto（虹信號、UID、好友碼、手機號碼自己判斷）、code、qr（掃到的好友碼）、invite、member（名片編號，或「名片編號:聊天室」）、card（訊息編號）找不到時 why：closed 對方沒開放這個方式；邀請另外分 gone 停用或打錯、expired 過期、used 用完 |
| `warmth_link_find` | `p_code text` | 舊版 App 用好友碼找人走這一支（20270104 就有）：關掉申請、不公開、註銷中的人，跟上面一樣說找不到；已經認識的照舊。關係用 __state 算：從同好匹配送出申請、封鎖過的，不能拿好友碼一個一個比對出是誰。之後由 20270405 改寫 |
| `warmth_link_search` | `p_query text` | 暱稱搜尋也留下「從哪裡看到」的紀錄，之後才能打開名片 |
| `warmth_link_phones` | `p_phones text[]` | 手機聯絡人：只比對、不保存。只回自己打開「可用手機號碼找到我」的人 |
| `warmth_link_mutuals` | `p_user uuid` | 共同好友有誰（名片上「共同好友 3 位」點開） |
| `warmth_link_ask` | `p_question text, p_answer text default ''` |  |
| `warmth_link_request_seen` | 無 | 打開「新的朋友」就把還沒送出的通知收回 |
| `warmth_link_apply` | `p_user uuid, p_note text default '', p_opts jsonb default '{}'::jsonb` | 送出申請。p_opts：answer、remark、tags、folder、see_me、talk（只傳一句話，不申請好友） |
| `warmth_link_requests` | 無 |  |
| `warmth_link_respond` | `p_id bigint, p_accept boolean, p_opts jsonb default '{}'::jsonb` |  |
| `warmth_link_request_note` | `p_id bigint, p_body text` | 還不是好友之前的對話留在這裡，不進聊天列表。申請人在對方回覆之前最多寫 3 句（含申請時寫的那一句） |
| `warmth_link_request_report` | `p_id bigint, p_reason text` | 收到騷擾：一次完成檢舉（附上對方寫的話）和封鎖。封鎖之後對方找不到我，也不會知道 |
| `warmth_link_request_cancel` | `p_id bigint` | 撤回申請。已經被婉拒的只從自己的清單收起來，不洩漏對方的決定 |
| `warmth_link_request` | `p_code text, p_note text default ''` | 舊版網頁用好友碼、餘溫 ID 申請：走同一條路，照樣要過驗證問題 |
| `warmth_link_badge` | 無 | 0405 會換成也不算隱藏聊天的那一支（要等 0404 的帳號設定）。之後由 20270405 改寫 |
| `warmth_link_invite_new` | `p_opts jsonb default '{}'::jsonb` |  |
| `warmth_link_invites` | 無 |  |
| `warmth_link_invite_drop` | `p_code text` |  |
| `warmth_link_meet` | `p_code text` | 面對面：同一時間輸入相同四位數的人互相看得到；兩邊都點對方才會成為好友。不使用任何定位 |
| `warmth_link_meet_act` | `p_id uuid, p_action text default 'get', p_user uuid default null` |  |
| `warmth_link_contacts` | `p_known jsonb default '{}'::jsonb` | p_known：{名片編號: 頭像指紋}。頭像沒變就不再傳一次，好友多也不會每次重新下載 |
| `warmth_link_friend_set` | `p_friend uuid, p_patch jsonb` |  |
| `warmth_link_tag_save` | `p_id uuid default null, p_name text default null, p_color integer default null, p_members uuid[] default null` |  |
| `warmth_link_tag_drop` | `p_id uuid` |  |
| `warmth_link_folder_save` | `p_id uuid default null, p_name text default null, p_parent uuid default null, p_pos integer default null` |  |
| `warmth_link_folder_drop` | `p_id uuid` | 刪掉分組不會刪好友：裡面的人和子分組往上一層放 |
| `warmth_link_pair_nick` | `p_friend uuid, p_action text, p_nick text default ''` | 共同暱稱：一個人提議，另一個人同意之後兩邊都看得到 |
| `warmth_link_day` | `p_friend uuid, p_action text, p_id uuid default null, p_data jsonb default '{}'::jsonb` | 紀念日與時間軸：自己看的直接存；共享的要對方同意 |
| `warmth_link_days` | `p_friend uuid default null` |  |
| `warmth_link_friends` | `p_known jsonb default '{}'::jsonb` | 舊版的好友清單多回新欄位；label 改成第一個標籤，舊畫面的分組照常能用。p_known 跟 contacts 一樣：手上有的頭像不再傳 |
| `warmth_link_preferences` | `p_friend uuid, p_options jsonb` |  |

內部函式 31 個。

## [20270404_warmth_link_base.sql](../../supabase/migrations/20270404_warmth_link_base.sql)

真人社交功能共用的底子：設定同步、個人媒體、推播、檢舉、AI 讀取授權、權限與訊息的掛勾。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_prefs` | `p_prefix text default ''` |  |
| `warmth_link_pref_set` | `p_key text, p_value jsonb default null, p_at timestamptz default now()` | p_value 是 null 就是刪掉。p_at＝這台裝置改它的時間：比伺服器舊的不收，回傳比較新的那一份 |
| `warmth_link_media_put` | `p_id uuid, p_data text, p_info jsonb default '{}'::jsonb` |  |
| `warmth_link_media` | `p_id uuid, p_part integer default 0` |  |
| `warmth_link_media_mine` | 無 | 我放過的檔案（管理空間、匯出用） |
| `warmth_link_media_drop` | `p_ids uuid[]` |  |
| `warmth_link_ai_scope` | `p_room uuid, p_feature text, p_on boolean default null, p_past boolean default false` |  |
| `warmth_link_ai_scopes` | `p_clear boolean default false` | 我同意過的全部（AI 權限中心）；p_clear＝全部收回 |

內部函式 15 個。

## [20270405_warmth_link_chat.sql](../../supabase/migrations/20270405_warmth_link_chat.sql)

真人聊天進階：卡片、靜音、撤回、訊息串、轉發、收藏、書籤、提醒、定時、查找、已讀回執。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_bundle` | `p_msg bigint, p_path uuid[] default '{}'` |  |
| `warmth_link_bundle_file` | `p_msg bigint, p_i integer, p_path uuid[] default '{}'` |  |
| `warmth_link_send` | `p_room uuid, p_kind text, p_body text default '', p_meta jsonb default '{}'::jsonb, p_client_id text default null` |  |
| `warmth_link_recall` | `p_id bigint` |  |
| `warmth_link_messages` | `p_room uuid, p_after bigint default null, p_before bigint default null, p_limit integer default 50` |  |
| `warmth_link_read` | `p_room uuid, p_upto bigint default null` | 看到哪裡了。p_upto 不給＝整個聊天室標成已讀，跟著的訊息串一起算 |
| `warmth_link_changes` | `p_room uuid, p_ids bigint[]` |  |
| `warmth_link_clear` | `p_room uuid` | 清空聊天記錄：只影響自己。訊息串的編號可能比聊天室最後一則新，一起清 |
| `warmth_link_react` | `p_id bigint, p_emoji text` |  |
| `warmth_link_manage` | `p_id bigint, p_action text, p_body text default ''` |  |
| `warmth_link_thread` | `p_msg bigint default null, p_room uuid default null` | 打開一則訊息的訊息串；還沒有就開一間（沒有人回之前，聊天室裡看不到） |
| `warmth_link_follow` | `p_room uuid, p_on boolean` |  |
| `warmth_link_threads` | `p_room uuid, p_before timestamptz default null` | 聊天室裡的訊息串，最近有人說話的在前面 |
| `warmth_link_favorite` | `p_ids bigint[], p_on boolean default true, p_note text default null` | 收藏、改備註、取消。取消不用看得到那一則（對方收回了也要能拿掉） |
| `warmth_link_favorites` | `p_kind text default 'all', p_query text default '', p_before bigint default null, p_limit integer default 30` |  |
| `warmth_link_topic` | `p_id uuid default null, p_name text default null, p_pos integer default null, p_drop boolean default false` |  |
| `warmth_link_bookmark` | `p_msg bigint, p_topic uuid default null, p_note text default null, p_on boolean default true` |  |
| `warmth_link_bookmarks` | `p_room uuid default null, p_before bigint default null` | 目錄：我的主題，和這個聊天室（不給就是全部）的書籤。最多 600 列，再多用 p_before（訊息編號）往前翻 |
| `warmth_link_remind` | `p_msg bigint, p_due timestamptz default null` | p_due 不給＝取消（看過了、不用了都算） |
| `warmth_link_reminders` | `p_room uuid default null` |  |
| `warmth_link_later` | `p_room uuid default null` |  |
| `warmth_link_later_set` | `p_id uuid, p_room uuid, p_body text, p_due timestamptz, p_meta jsonb default '{}'::jsonb` | 新增或修改（編號由客戶端給，重送不會變兩則） |
| `warmth_link_later_drop` | `p_id uuid` |  |
| `warmth_link_mine` | `p_room uuid` |  |
| `warmth_link_find` | `p_room uuid, p_query text default '', p_kind text default 'all', p_sender uuid default null, p_since timestamptz default null, p_until timestamptz default null, p_before bigint default null, p_limit integer default 30` | 一次一頁，從新到舊。p_kind：all text photo file link music voice card。訊息串裡的也找得到（列上會寫是哪一串） |
| `warmth_link_find_all` | `p_query text` | 聊天首頁的搜尋框：所有聊天室一起找說過的話，每個聊天室回最近的三則和總數。只看最近有說話的 50 個聊天室、每個最近 2000 則（more＝有聊天室更長，到裡面找）。隱藏的聊天不出現；頻道各自一列，名字是「群名・頻道」；訊息串到聊天室裡找 |
| `warmth_link_chat_days` | `p_room uuid, p_since timestamptz, p_until timestamptz, p_shift integer default 480` | 哪幾天有說過話：[{ d:'2026-12-23', n, id: 那天第一則 }]。p_shift＝使用者的時區跟 UTC 差幾分鐘 |
| `warmth_link_forward` | `p_ids bigint[], p_rooms uuid[], p_merge boolean default false, p_note text default '', p_client text default null` | 把看得到的訊息送到別的聊天室：逐條，或合成一張卡片。每個聊天室各自成功或失敗，失敗的原因一起回來 |
| `warmth_link_badge` | 無 | 主畫面「聊天」圖示的數字：會出聲的聊天裡還沒看的則數（免打擾、隱藏的不算），加上等我回覆的申請。取代 0403 的那一支 |
| `warmth_link_news` | `p_after bigint default null` | 現在有哪些聊天有新訊息（一個聊天室只給最新的一則，最多 8 則）。p_after＝已經提醒過的最後一個編號，沒給就只回現在到哪裡。該不該出聲在這裡就決定好：免打擾（特別關注照樣響）、靜音傳送、隱藏、封鎖、沒有在跟的訊息串都不會出現。call＝還在等人接的通話 |

內部函式 33 個。

## [20270406_warmth_link_friend.sql](../../supabase/migrations/20270406_warmth_link_friend.sql)

一位好友的所有事：關係卡、認識時間軸、共同暱稱、紀念日提醒、狀態與在線狀態給誰看、誰可以加我、共用的檢舉、專屬鈴聲的檔案、群聊清單、好友資料匯出。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_status` | `p_room uuid default null, p_action text default null` | 聊天室上面的「在線」：換掉 0109 的同名函式，最後那段改問上面這一支（同一套規則，不讓看資料的好友這裡也看不到） |
| `warmth_link_peek` | `p_user uuid` | 名片上的小狀態：還不是好友的人也可以問，答案照對方的設定 |
| `warmth_link_privacy_more` | `p_options jsonb default null` |  |
| `warmth_link_bond` | `p_friend uuid` |  |
| `warmth_link_report_send` | `p_user uuid, p_kind text, p_ref text default null, p_reason text default null, p_note text default '', p_mids bigint[] default null, p_block boolean default false` | p_kind：account（帳號）、message（訊息，p_ref＝訊息編號）、其他＝各功能自己的內容。其他種類由那個功能提供 warmth_link__reported_&lt;kind>(誰檢舉, 編號) → {owner, text}，看不到就回 null；三個不同的人檢舉過，再叫 warmth_link__hus… |
| `warmth_link_report_lines` | `p_user uuid, p_mid bigint default null` | 檢舉時可以勾選的訊息：只有我和對方說的、我現在看得到的。檢舉帳號給最近 20 則；檢舉一則訊息給它前後的 |
| `warmth_link_ring_files` | `p_ids uuid[]` | 哪一段給誰，存在 prefs 'ring:&lt;好友>'；這裡只負責讓每天的清理知道這些檔案還要 |
| `warmth_link_groups` | `p_known jsonb default '{}'::jsonb` | p_known：{群編號: 頭像指紋}，沒變就不再傳一次。頻道不算，只列主群 |
| `warmth_link_friend_export` | 無 |  |

內部函式 19 個。

## [20270407_warmth_link_mini.sql](../../supabase/migrations/20270407_warmth_link_mini.sql)

ANGEL MINI：聊天室小程式的共用資料層。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_mini` | `p_room uuid, p_app text default null, p_since bigint default 0` | 從 p_since 之後變過的東西。p_app 空白＝這個聊天室的全部小程式。回傳 json（不是 jsonb）：一頁四百件，少把整份搬兩次，快一半 |
| `warmth_link_mini_get` | `p_ids uuid[]` |  |
| `warmth_link_mini_put` | `p_room uuid, p_app text, p_kind text, p_id uuid, p_item jsonb, p_ver integer default null` | 新增或修改。p_ver＝我看到的版本；對不上就回最新內容，不蓋掉別人的修改 |
| `warmth_link_mini_drop` | `p_id uuid, p_back boolean default false` |  |
| `warmth_link_mini_mark` | `p_id uuid, p_kind text, p_value jsonb default 'true'::jsonb` | 投票、報名、按讚、同意、評分。p_value 傳 null 就是取消 |
| `warmth_link_mini_past` | `p_id uuid` |  |
| `warmth_link_mini_blob_put` | `p_room uuid, p_id uuid, p_data text, p_name text default ''` |  |
| `warmth_link_mini_blob` | `p_id uuid` | 之後由 20270420 改寫 |
| `warmth_link_mini_blob_drop` | `p_id uuid` |  |
| `warmth_link_mini_apps` | `p_room uuid, p_action text default 'list', p_app text default null, p_data jsonb default '{}'::jsonb` |  |
| `warmth_link_mini_share` | `p_room uuid, p_app text, p_item uuid default null, p_title text default '', p_client text default null` |  |
| `warmth_link_mini_mine` | `p_from timestamptz, p_to timestamptz` | 我所有聊天室裡的活動與指派給我的待辦：給行事曆與桌面小組件 |
| `warmth_link_mini_stats` | `p_room uuid, p_from timestamptz, p_to timestamptz` | 一段時間的統計，只有數量沒有內容：共同週報、足跡、年度回顧 |

內部函式 18 個。

## [20270408_warmth_link_moments.sql](../../supabase/migrations/20270408_warmth_link_moments.sql)

朋友圈：真人好友的動態。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_moments` | `p_before bigint default null, p_who uuid default null, p_known jsonb default '{}'::jsonb, p_limit integer default 20` | p_who 不給：我的時間線（自己的＋好友的）。給了：那個人的動態；不是好友只看得到公開的，而且要先從名片、群組或搜尋找到過他 |
| `warmth_link_moment` | `p_id bigint, p_msg bigint default null, p_known jsonb default '{}'::jsonb` | 打開一則。p_msg：從聊天裡的動態卡片打開時給那則訊息的編號（公開的動態可以這樣看，不用先找到過作者） |
| `warmth_link_moment_post` | `p jsonb` |  |
| `warmth_link_moment_edit` | `p_id bigint, p jsonb` | p 只放要改的：see＋see_ids（給誰看）、text、data、media。遊戲成績不能改，限時動態只能刪 |
| `warmth_link_moment_drop` | `p_id bigint, p_back boolean default false` | 刪掉：馬上誰都看不到；一天內可以復原（p_back），之後連內容、留言、圖片一起清掉 |
| `warmth_link_moment_like` | `p_id bigint, p_on boolean default true` |  |
| `warmth_link_moment_say` | `p_id bigint, p_text text, p_to bigint default null, p_key uuid default null` |  |
| `warmth_link_moment_unsay` | `p_comment bigint` | 刪留言：自己的，或自己動態底下別人的 |
| `warmth_link_moment_keep` | `p_id bigint, p_on boolean default true` |  |
| `warmth_link_moment_kept` | `p_before timestamptz default null, p_known jsonb default '{}'::jsonb` | 收藏的動態。作者刪掉或改成不給看的，只剩一格「已經看不到」，可以自己移除 |
| `warmth_link_moment_hide` | `p_id bigint, p_on boolean default true` |  |
| `warmth_link_moment_allow` | `p_on uuid[] default '{}', p_off uuid[] default '{}'` | 「允許查看動態」一次設好幾位（朋友圈第一次發給好友時會用到）。只動名單裡的，沒列到的不變 |
| `warmth_link_moment_stories` | `p_known jsonb default '{}'::jsonb` | 還沒過期的，照人分好。seen：我看過了沒 |
| `warmth_link_moment_seen` | `p_ids bigint[]` |  |
| `warmth_link_moment_views` | `p_id bigint, p_known jsonb default '{}'::jsonb` | 誰看過我的限時動態：只有作者看得到，只列現在還是好友的 |
| `warmth_link_moment_old` | `p_before bigint default null` | 過期的動態：只有本人 |
| `warmth_link_moment_notes` | `p_before bigint default null, p_known jsonb default '{}'::jsonb` |  |
| `warmth_link_moment_badge` | 無 | 入口的紅點：幾個人讚了、留言了；好友有沒有新動態（最新是誰）；有沒有沒看過的限時動態 |
| `warmth_link_moment_read` | `p_feed bigint default null, p_note bigint default null` | 記下看到哪裡。只往前，不往回（兩台裝置不會互相蓋掉） |
| `warmth_link_moment_report` | `p_id bigint, p_reason text, p_note text default '', p_comment bigint default null` | 檢舉一則動態，或底下的一則留言（p_comment）。看不到的不能檢舉。3 個不同的人檢舉就先收起來，只剩作者自己看得到，等人處理 |

內部函式 36 個。

## [20270409_warmth_link_den.sql](../../supabase/migrations/20270409_warmth_link_den.sql)

坑單：動漫作品坑單與另外二十種興趣坑單的雲端那一份（同步、誰看得到、分享碼、傳到聊天）。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_den_pull` | `p_since bigint default 0, p_full boolean default false, p_max integer default 800` | 拿這個號碼以後變過的。一次最多約 450 KB；more＝還有，拿著 rev 再來一次。reset＝太久沒同步，從 0 重新對。從 0 開始就是「全部拿一次」（不含墓碑）；全部拿的第二頁以後要帶 p_full，才不會又被當成太久沒同步 |
| `warmth_link_den_push` | `p_lists jsonb default '[]'::jsonb, p_items jsonb default '[]'::jsonb` | 存這台裝置改過的欄位。p_lists [{ id, kind, v:{改過的欄位}, t:{欄位:毫秒} }]、p_items [{ id, list, key, kt, v, t }]；kt＝key 是照哪個時間的名稱算的。回傳 base（存之前的號碼）、rev（之後的）、fix（這裡有比較新的欄位，照這個改）、no… |
| `warmth_link_den_share` | `p_list uuid, p_see text default null, p_ids uuid[] default null, p_reveal text[] default null, p_code text default null` | 這幾樣只有連得上的時候才能改（離線時先說好了、其實沒改，比不能改更糟）。p_code：new 換一組新的、off 收回 |
| `warmth_link_den_of` | `p_user uuid` | 這個人有哪些坑單是我看得到的（個人主頁、名片、好友資料用） |
| `warmth_link_den_open` | `p_id uuid default null, p_code text default null, p_after integer default 0, p_max integer default 300` | 打開一份：用編號，或用分享碼。看不到回 { none:true }。p_after＝已經拿了幾筆 |
| `warmth_link_den_same` | `p_user uuid` | 我和這個人的作品：都有的、對方有我沒有的。只看對方讓我看得到的坑單；同一部作品的不同改編算同一部，但各自寫出來只比作品；周邊、店家、地點、人物這些坑單不算進來。之後由 20270501 改寫 |
| `warmth_link_den_report` | `p_id uuid, p_reason text, p_note text default '', p_code text default null` |  |

內部函式 19 個。

## [20270411_warmth_link_cards.sql](../../supabase/migrations/20270411_warmth_link_cards.sql)

自我介紹卡：一個人最多 12 張（日常交友、OC、動漫、遊戲、創作者、自訂），改版留舊版，互相交換、收進名片夾，自介問卷與 100 問，最近在看／在玩／在聽。需要 0104、0109、0303、0304、0305。可以重複執行。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_cards` | 無 |  |
| `warmth_link_card_save` | `p_id uuid, p_card jsonb, p_rev integer default null` | 新增或修改。p_id 由這台裝置先產生：斷線重送不會變兩張。p_rev 是開始編輯時的版本，別台改過就把新的還給你自己決定 |
| `warmth_link_card_drop` | `p_id uuid` |  |
| `warmth_link_card_sort` | `p_ids uuid[]` |  |
| `warmth_link_card_code` | `p_id uuid` | 換一組分享碼：舊的連結、二維碼、用舊碼收著的都失效 |
| `warmth_link_card` | `p_id uuid default null, p_code text default null, p_user uuid default null, p_msg bigint default null, p_as text default null` | 用編號、分享碼、人（他的主要名片）、或聊天裡的那則訊息。看不到一律 { gone:true }，不說是沒有還是不給看 |
| `warmth_link_card_brief` | `p_user uuid` | 好友頁、名片頁上的一小塊：主要名片的摘要；沒有、或不給你看就是 null |
| `warmth_link_card_list` | `p_user uuid` | 這個人願意給我看的名片。另一個身分的不會在這裡，也不會說有 |
| `warmth_link_card_versions` | `p_id uuid, p_before integer default null` |  |
| `warmth_link_card_version` | `p_id uuid, p_n integer, p_act text, p_label text default ''` | label 替這段時期取名字、restore 還原成新的一版、drop 刪掉這一版 |
| `warmth_link_card_keep` | `p_id uuid, p_on boolean default true, p_code text default null, p_msg bigint default null` |  |
| `warmth_link_card_kept` | `p_opts jsonb default '{}'::jsonb` | p_opts：{ id 只要這一格（連同新舊兩個樣子）｜ purpose、tag、q、before 上一頁最後一張的時間, n, known 頭像指紋 } |
| `warmth_link_card_kept_set` | `p_id uuid, p_patch jsonb` | p_patch：note、tags、follow；take：'new' 換成新的樣子、'old' 保留當時的（這一版不再問） |
| `warmth_link_card_kept_drop` | `p_ids uuid[]` |  |
| `warmth_link_card_swaps` | 無 |  |
| `warmth_link_card_swap` | `p_act text, p_id uuid default null, p_user uuid default null, p_card uuid default null, p_note text default ''` | offer 遞一張給好友（p_user、p_card、p_note）、answer 選一張回給他（p_id、p_card）、decline 先不要、drop 收回（提出後反悔；或交換過之後兩邊一起收回） |
| `warmth_link_card_report` | `p_id uuid, p_reason text, p_note text default ''` |  |
| `warmth_link_card_now` | `p_items jsonb default null` | [{ c 類別, t 名稱, s 補充, at 日期, lib 從坑單帶來的 }]。只有放了「最近在看」那一欄的名片會帶出來 |
| `warmth_link_card_hundred` | `p_patch jsonb default null` | p_patch：{ 題號: { a, on } 或 null（刪掉） }。只有我自己拿得到全部；別人只看得到放上名片、而且逐題選了公開的 |
| `warmth_link_card_sheets` | 無 |  |
| `warmth_link_card_sheet_save` | `p_id uuid, p_title text, p_items jsonb` |  |
| `warmth_link_card_sheet_drop` | `p_id uuid` |  |
| `warmth_link_card_sheet` | `p_id uuid, p_msg bigint default null` | 出題的人：題目、我的回答、每個人填的。填的人：先看到題目，填完才看得到對方（有公開的）回答；別人填了什麼不會告訴你 |
| `warmth_link_card_sheet_fill` | `p_id uuid, p_answers jsonb, p_msg bigint default null` |  |

內部函式 35 個。

## [20270412_warmth_ai_actions.sql](../../supabase/migrations/20270412_warmth_ai_actions.sql)

固定價的 AI 功能：保留 → 成功才扣 → 失敗退回 → 同一個編號只扣一次。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_action_finish` | `p_user uuid, p_request uuid, p_complete boolean, p_result jsonb default null` | 結束一筆。p_complete＝有拿到可用的內容；否則照原本扣的那一筆退回 |
| `warmth_action_recover` | `p_user uuid` | 過期沒結束的退回。讀錢包、開始下一筆的時候都會先做 |
| `warmth_action_begin` | `p_user uuid, p_request uuid, p_action text, p_scope text, p_amount bigint, p_note text, p_cap bigint default null, p_about text default ''` | 開始一筆：扣款和保留在同一個交易裡，不會只做一半 |
| `warmth_action_sweep` | 無 | 沒有人再打開的帳號也要退：排程每 5 分鐘掃一次。順便把 30 天前的結果清掉（扣款紀錄留著） |
| `warmth_wallet_snapshot` | `p_user uuid, p_limit integer` | 跟 20270107 的一樣，多一行：看錢包的時候也把過期的 AI 保留單退回 |

## [20270413_warmth_link_groups.sql](../../supabase/migrations/20270413_warmth_link_groups.sql)

群組：頻道、身分組與權限、公告、加入審核、管家（歡迎、須知、反垃圾）、論壇、語音、管理紀錄、三人小群。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_rooms` | `p_known jsonb default '{}'::jsonb` | 頻道不自己占一列：最新的一則、未讀都算在主群那一列上。單獨關掉通知的頻道不算。p_known：{編號: 頭像的短碼 face}，手上有的頭像不再傳。這一支每 20 秒、每來一則訊息就問一次，幾百位好友的頭像一次是十幾 MB |
| `warmth_link_room` | `p_room uuid, p_known jsonb default '{}'::jsonb` |  |
| `warmth_link_group_create` | `p_name text, p_ids uuid[]` |  |
| `warmth_link_trio` | `p_user uuid, p_name text, p_avatar text default null, p_key text default ''` | 三人小群：我、一位好友、我帶的一個角色。新開一個群，原本的私聊不動；角色要等兩個人都同意 AI 讀這個小群才會開口 |
| `warmth_link_room_update` | `p_room uuid, p_patch jsonb` | 改聊天室：群名、頭像要「管理頻道與權限」，公告要「公告」；我的群暱稱、免打擾、置頂是自己的 |
| `warmth_link_invite` | `p_room uuid, p_ids uuid[]` | 邀請：有邀請權限的人可以拉自己的好友。設成「管理審核」時，一般成員的邀請先等管理者同意 |
| `warmth_link_remove` | `p_room uuid, p_user uuid, p_ban boolean default false` |  |
| `warmth_link_leave` | `p_room uuid` | 退出群聊：群主退出時先交給管理員，沒有就最早加入的人；沒人了就刪掉 |
| `warmth_link_owner_set` | `p_room uuid, p_user uuid` |  |
| `warmth_link_guest_remove` | `p_room uuid, p_owner uuid default null` | 讓角色離開：自己帶的；或有「管理成員」的人請別人帶來的離開 |
| `warmth_link_role_save` | `p_room uuid, p_role text default null, p_patch jsonb default '{}'::jsonb` |  |
| `warmth_link_role_drop` | `p_room uuid, p_role text` |  |
| `warmth_link_role_give` | `p_room uuid, p_user uuid, p_roles text[]` | 設定一個人的身分組（整份換掉）。「管理成員」或「管理頻道與權限」的人可以給；給不出自己沒有的權限 |
| `warmth_link_role_view` | `p_room uuid, p_role text` | 照這個身分預覽：跟真的判斷用同一支算法 |
| `warmth_link_chan_save` | `p_room uuid, p_id uuid default null, p_patch jsonb default '{}'::jsonb` |  |
| `warmth_link_chan_drop` | `p_room uuid, p_id uuid` |  |
| `warmth_link_chan_sort` | `p_room uuid, p_ids uuid[]` |  |
| `warmth_link_group_get` | `p_room uuid, p_known jsonb default '{}'::jsonb` |  |
| `warmth_link_group_set` | `p_room uuid, p_patch jsonb` |  |
| `warmth_link_rules_ok` | `p_room uuid` |  |
| `warmth_link_notices` | `p_room uuid, p_before timestamptz default null` |  |
| `warmth_link_notice_save` | `p_room uuid, p_id uuid, p_item jsonb` |  |
| `warmth_link_notice_drop` | `p_id uuid` |  |
| `warmth_link_notice_seen` | `p_id uuid` |  |
| `warmth_link_join_look` | `p_code text` |  |
| `warmth_link_join_apply` | `p_code text, p_note text default '', p_answers text[] default '{}'` |  |
| `warmth_link_join_cancel` | `p_code text` |  |
| `warmth_link_joins` | `p_room uuid` |  |
| `warmth_link_join_answer` | `p_id uuid, p_ok boolean, p_ban boolean default false` | 回 state：yes、no；off＝被邀的人已不接受邀請人的邀請，沒有加入 |
| `warmth_link_mute` | `p_room uuid, p_user uuid, p_minutes integer default null, p_why text default ''` | p_minutes：0＝解除；null＝直到解除 |
| `warmth_link_bans` | `p_room uuid` |  |
| `warmth_link_ban_off` | `p_room uuid, p_user uuid` |  |
| `warmth_link_wipe` | `p_id bigint` | 收回別人的一則訊息。只有同一個群裡比自己低的人的；紅包、轉帳不能收回 |
| `warmth_link_group_pin` | `p_id bigint` |  |
| `warmth_link_group_log` | `p_room uuid, p_before bigint default null` |  |
| `warmth_link_forum` | `p_room uuid, p_before timestamptz default null, p_tag text default '', p_query text default ''` |  |
| `warmth_link_forum_get` | `p_id uuid, p_after timestamptz default null` |  |
| `warmth_link_forum_save` | `p_room uuid, p_id uuid, p_item jsonb` |  |
| `warmth_link_forum_set` | `p_id uuid, p_patch jsonb` | 釘選、已解決、不再收回覆。已解決本人也能按；其他要管理者 |
| `warmth_link_forum_drop` | `p_id uuid` |  |
| `warmth_link_forum_say` | `p_topic uuid, p_id uuid, p_body text, p_photos uuid[] default '{}', p_to uuid default null` |  |
| `warmth_link_forum_unsay` | `p_id uuid` |  |
| `warmth_link_room_voice` | `p_room uuid, p_action text, p_session uuid, p_after bigint default 0, p_to uuid default null, p_body jsonb default '{}'::jsonb` | 跟 os/shared/voice.mjs 的 VoiceChannel 說同一套話（enter／sync／signal／leave）。這裡只交換連線信號，聲音是成員之間直接傳的。互相封鎖的兩個人在同一個頻道裡也不會連在一起 |
| `warmth_link_voice_route` | `p_kind text,p_room uuid,p_session uuid default null` | 通話中繼的短期憑證：跟 0125 的那一支一樣，多認得群組的語音頻道（p_kind＝'room'）。改那邊的規則時，這裡要一起改。之後由 20270429 改寫 |

內部函式 48 個。

## [20270414_warmth_link_outfit.sql](../../supabase/migrations/20270414_warmth_link_outfit.sql)

社交裝扮：頭像框、氣泡、聊天背景、進場特效、像素形象、多套裝扮、表情包、主題工坊。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_outfit` | 無 | 裝扮頁要的全部 |
| `warmth_link_wear` | `p_patch jsonb, p_tz text default null` | 穿上：p_patch 只放要改的；null＝脫掉那一項。穿了之後「白天晚上自動換」會關掉，不然馬上又被換走 |
| `warmth_link_worn` | `p_ids uuid[], p_room uuid default null` | 別人（與我）現在的樣子：好友、同一個聊天室的人，還有剛找到、還沒加的人（名片上要看得到頭像框與名片色）。看不到的人不會出現在結果裡，不說為什麼；同一個聊天室裡封鎖的給空的，跟沒打扮的人一樣 |
| `warmth_link_wear_room` | `p_room uuid, p_what text, p_bg jsonb default null, p_set uuid default null` | 這個聊天室的背景（p_bg）與綁哪一套（p_set）。p_what：'bg' 或 'set'；給 null＝拿掉 |
| `warmth_link_backdrop` | `p_id uuid, p_yes boolean default null` | p_yes 不給＝只問現在怎麼樣 |
| `warmth_link_fest_claim` | `p_fest text` |  |
| `warmth_link_wear_birth` | `p_day text, p_tz text default null` | 生日只用來領生日款，不會給任何人看；300 天才能改一次 |
| `warmth_link_wear_set` | `p_id uuid, p_name text, p_data jsonb default null` |  |
| `warmth_link_wear_set_drop` | `p_id uuid` |  |
| `warmth_link_wear_auto` | `p_auto jsonb, p_tz text default null` | 白天、晚上自動換：{ on, day, night, from, to }。伺服器照本人的時區算，不用開著 App |
| `warmth_link_stickers` | 無 | 我的加上我收下的（作者封鎖我、或整包被收起來的不給） |
| `warmth_link_sticker_pack_save` | `p_id uuid, p_name text, p_share boolean default null` |  |
| `warmth_link_sticker_pack_drop` | `p_id uuid` |  |
| `warmth_link_stickers_put` | `p_pack uuid, p_items jsonb` | 放進一包：[{ id, m 檔案編號, name, w, h, anim }]，一次最多 40 張；一張最大 300 KB（保留透明與動畫） |
| `warmth_link_stickers_set` | `p_do text, p_ids uuid[], p_to text default null` | p_do：name（p_ids 一張、p_to 名字）、move（p_to 包的編號）、sort（p_ids 照新的順序）、drop；packs＝p_ids 是包的新順序 |
| `warmth_link_sticker_pack` | `p_id uuid, p_keep boolean default null` |  |
| `warmth_link_themes` | `p_tab text default 'new', p_skip integer default 0` | p_tab：friends 好友做的、new 最新、hot 最多人喜歡、mine 我的、liked 我喜歡的。受保護的帳號只看得到好友做的 |
| `warmth_link_theme` | `p_id uuid` |  |
| `warmth_link_theme_save` | `p_id uuid, p_name text, p_note text default '', p_see text default 'friends', p_data jsonb default null` | 發布或修改。照片背景不能發布（別人的手機拿不到，也可能是私人照片）；節日框換成一般款由客戶端先處理，這裡再擋一次 |
| `warmth_link_theme_drop` | `p_id uuid` |  |
| `warmth_link_theme_mark` | `p_id uuid, p_do text, p_on boolean default true` | p_do：like（p_on）、use（套用過，一個人只算一次） |

內部函式 40 個。

## [20270415_warmth_link_ties.sql](../../supabase/migrations/20270415_warmth_link_ties.sql)

通訊錄 · 和每位好友的共同活動（通訊錄的篩選、遊戲搭子用）

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_ties` | 無 |  |

## [20270416_warmth_link_ai.sql](../../supabase/migrations/20270416_warmth_link_ai.sql)

AI 能讀什麼、讀過什麼，以及 AI 主持人（小程式 host）。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_ai_read` | `p_room uuid, p_feature text, p_app text default 'chat', p_ids uuid[] default null, p_from timestamptz default null, p_to timestamptz default null, p_max integer default 400` | 自己接模型的人：同一份規則、同一份內容，由自己的 App 拿去問自己的模型。之後由 20270505 改寫 |
| `warmth_link_ai_view` | `p_room uuid` | 這個聊天室的 AI 權限一覽：每個用途誰同意了、最近誰用過 |
| `warmth_link_ai_history` | `p_before timestamptz default null, p_drop uuid default null` | 我用過的付費 AI：花了多少、結果還在不在（留 30 天）。p_drop＝刪掉那一份結果（扣款紀錄留著） |
| `warmth_link_host_deal` | `p_room uuid, p_id uuid, p_type text` | 不花虹幣的一局：從原創題庫抽一題沒玩過的。海龜湯、猜詞由開局的人當主持人 |
| `warmth_link_host_mine` | `p_game uuid` | 只給我一個人看的：真人主持人的謎底、我拿到的詞、我這一輪投了什麼 |
| `warmth_link_host_do` | `p_game uuid, p_do text, p_id uuid default null, p_v jsonb default '{}'::jsonb` | 遊戲裡的一個動作（不經過 AI 的都在這裡） |

內部函式 17 個。

## [20270417_warmth_link_mini_calendar.sql](../../supabase/migrations/20270417_warmth_link_mini_calendar.sql)

共同日程與投票（os/mini/calendar、os/mini/poll）要的伺服器規則。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_cal_take` | `p_id uuid, p_pid uuid` | 群組裡有人提了別的時間：發起的人按「就這個時間」。提的人和我算會到，其他人重新確認 |
| `warmth_link_poll_add` | `p_id uuid, p_text text, p_work uuid default null` |  |
| `warmth_link_poll_close` | `p_id uuid, p_pick integer default null` | 結束投票：發起的人隨時可以；已經過了截止時間，誰打開都可以幫忙結算（結果一樣，只會算一次） |
| `warmth_link_cal_mine` | 無 | 我所有聊天室的約定、紀念日與寵物。只有本人看得到；解除好友、封鎖的不給 |

內部函式 14 個。

## [20270418_warmth_link_mini_notes.sql](../../supabase/migrations/20270418_warmth_link_mini_notes.sql)

共享筆記（含 Wiki、FAQ、設定集三種書架）、檔案庫、收藏夾：規則，與大檔案的存放。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_mini_file_put` | `p_room uuid, p_id uuid, p_part integer, p_data text, p_info jsonb default '{}'::jsonb` | 第一塊帶 p_info：{ name, mime, size, of }。同一塊重送不會變兩份，斷線可以從沒收到的那一塊接下去 |
| `warmth_link_mini_file` | `p_id uuid, p_part integer default null` | 不給 p_part＝只要資料；給了就連同那一塊的內容（base64） |
| `warmth_link_mini_files` | `p_room uuid` | 用掉多少空間 |
| `warmth_link_mini_file_drop` | `p_ids uuid[]` | 真的刪掉內容、把空間還回來。還有別的地方在用的不刪 |

內部函式 4 個。

## [20270419_warmth_link_mini_boards.sql](../../supabase/migrations/20270419_warmth_link_mini_boards.sql)

共享資料庫、參考板與便利貼、專案管理（os/mini/table、board、project）要的規則與兩支共用函式。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_mini_many` | `p_room uuid, p_app text, p_ops jsonb` | p_ops：[{ id, kind, item }]＝新增；[{ id, item }]＝改；[{ id, drop:true }]＝刪掉。最多 400 個。改的時候不比版本（後到的算數，data 一樣是合併），所以只拿來改位置、順序、搬欄這類東西；改字請用 warmth_link_mini_put。 |
| `warmth_link_mini_here` | `p_item uuid, p_value jsonb default '{}'::jsonb` | 「我在看這一份」加上手上正在動的東西（拖到哪、在改哪一格）。p_value 給 null＝離開。值變了、或上次超過 40 秒才算一次變更；只叫醒 100 秒內也在看同一份的人。 |

## [20270420_warmth_link_mini_memory.sql](../../supabase/migrations/20270420_warmth_link_mini_memory.sql)

ANGEL MEMORY：共同記憶、交換日記、時間膠囊、願望牆、好友足跡的伺服器規則。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_mini_blob` | `p_id uuid` | 跟 20270407 的一樣，多一件事：還封著的膠囊，裡面的照片與錄音誰都拿不到（寫的人自己知道編號，也不行）。只算寫信的人自己放的檔案：不能把別人的照片寫進膠囊，讓大家都打不開 |
| `warmth_link_mini_trail` | `p_room uuid, p_before timestamptz default null, p_type text default null, p_month text default null, p_tz text default 'Asia/Taipei', p_limit integer default 40` | 新的在前面，一次 p_limit 件。next 不是空的，就拿它當下一次的 p_before。月份與類型的數量只在第一頁給 |

內部函式 13 個。

## [20270421_warmth_link_mini_album.sql](../../supabase/migrations/20270421_warmth_link_mini_album.sql)

共同相冊、回憶拼貼、回憶冊、共同週報（os/mini/album* collage* yearbook* weekly*）。需要 20270407_warmth_link_mini。可以重複執行。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_album_put` | `p_room uuid, p_id uuid, p_data text, p_thumb text default null, p_item jsonb default null, p_name text default ''` | 放一張：原圖、縮圖、相冊裡的那一列一起成立。p_item 不給＝只放檔案（拼貼、回憶冊臨時加的照片）。同一個編號重送不會變兩張 |
| `warmth_link_album_thumbs` | `p_ids uuid[]` | 一次拿一批縮圖 { 編號: data URL }；沒有縮圖的不會在裡面（用原圖） |
| `warmth_link_album_move` | `p_ids uuid[], p_album uuid default null` | 一次搬很多張。只搬我可以改的，回傳搬了幾張 |
| `warmth_link_album_drop` | `p_ids uuid[], p_back boolean default false` | 一次刪很多張（或一次復原）：不能刪的跳過 |
| `warmth_link_album_close` | `p_id uuid, p_all boolean default false` | 拿掉一本相冊。照片留在「全部」；p_all＝連照片一起刪，但別人放的、我不能刪的還是留著 |
| `warmth_link_album_bin` | `p_room uuid` | 最近刪除：30 天內刪掉的照片。自己放的（管理者拿掉的不算，自己放不回來），管理者看得到全部 |
| `warmth_link_album_purge` | `p_ids uuid[]` | 永久刪除：空間馬上還回來。拼貼、回憶冊、筆記、聊天室外觀還在用的檔案留著；別人放的檔案只有管理者刪得掉 |
| `warmth_link_book_who` | `p_id uuid` | 這本書要等誰同意（畫面上列名字用） |
| `warmth_link_weekly_finds` | `p_room uuid, p_from timestamptz, p_to timestamptz` | 一段時間裡這個聊天室做過的事：週報、回憶冊挑材料用。只有我本來就看得到的（封起來的日記、膠囊不在裡面）。每一種最多 120 件 |
| `warmth_link_weekly_mine` | `p_from timestamptz, p_to timestamptz` | 我交過的每一份稿（各個聊天室都算）：年度回顧用 |

內部函式 8 個。

## [20270422_warmth_link_mini_trips.sql](../../supabase/migrations/20270422_warmth_link_mini_trips.sql)

一起學習（os/mini/study）要的伺服器規則，加上旅行、學習的幾個上限。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_study_hand` | `p_room uuid, p_answers jsonb, p_secs integer default 0` | 交卷。p_answers＝{ 測驗編號: { 題目編號: 答案 } }：一份就是整份交，好幾份就是從題庫抽的。沒寫的題目給 null。回傳這次的成績，還有這幾題的答案與解釋。 |
| `warmth_link_study_tries` | `p_room uuid, p_quiz uuid default null` | 看得到的成績：我自己做的，和別人做我出的題目。給 p_quiz 就連當時寫的答案一起 |
| `warmth_link_study_key` | `p_quiz uuid` | 答案與解釋：出題的人看全部；其他人只看自己交過的那幾題 |
| `warmth_link_study_bell` | `p_item uuid, p_who text default 'me'` | p_who：me＝只排我的；all＝計時器剛開始、暫停、跳過，在場的人全部重排；off＝我正看著畫面，先不用通知我 |

內部函式 6 個。

## [20270423_warmth_link_mini_pets.sql](../../supabase/migrations/20270423_warmth_link_mini_pets.sql)

共同寵物、像素農場、共享空間（os/mini/pet、farm、nest）。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_pet_adopt` | `p_room uuid, p_id uuid, p_name text, p_sp text, p_coat integer default 0, p_zone text default null` |  |
| `warmth_link_pet_care` | `p_pet uuid, p_act text, p_food text default null, p_n integer default 1` | 餵、玩、洗、摸。牠現在不需要的不算數（done:false），不扣東西也不加親密 |
| `warmth_link_pet_wear` | `p_pet uuid, p_slot text, p_key text default null` | 換裝。p_key 空的＝脫掉 |
| `warmth_link_farm_start` | `p_room uuid, p_zone text default null` |  |
| `warmth_link_farm_work` | `p_room uuid, p_act text, p_cells integer[], p_crop text default null` | 一次可以做很多格。做不了的格子跳過，回傳真的做了哪幾格 |
| `warmth_link_farm_trade` | `p_room uuid, p_key text, p_n integer default 1` | 用收成換東西 |
| `warmth_link_farm_place` | `p_room uuid, p_spot integer, p_key text default null` | 田邊的位置放哪個裝飾。同一個只能放一個地方；p_key 空的＝收起來 |

內部函式 14 個。

## [20270424_warmth_link_mini_create.sql](../../supabase/migrations/20270424_warmth_link_mini_create.sql)

默契問答、共同畫板、共同創作（接力小說、OC 設定、同人創作室）的規則，加上畫板的筆畫。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_draw` | `p_canvas uuid, p_since bigint default 0, p_batch uuid default null, p_ops jsonb default null, p_here jsonb default null` | p_since：我已經有到第幾批。p_ops＋p_batch：我新畫的。p_here：我也在這張紙前面 { cast: 連得上即時頻道, live: 正在畫的那一筆, bye: 離開 } |

內部函式 6 個。

## [20270425_warmth_link_mini_forge.sql](../../supabase/migrations/20270425_warmth_link_mini_forge.sql)

自訂小程式、自動化、共同待辦的加強、一起玩的邀請卡。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_game_new` | `p_room uuid, p_mode text, p_client text` | 開一間你畫我猜並把邀請卡發到聊天。有受保護的帳號在場，就開成全年齡房間，他才進得來 |
| `warmth_link_game_look` | `p_ids bigint[]` | 這幾張邀請卡現在的樣子。open 等人、play 玩到一半、over 結束了；in＝已經在裡面的人 |
| `warmth_link_game_later` | `p_id bigint, p_on boolean default true` | 晚點：讓發邀請的人知道不用等 |
| `warmth_link_todo_mine` | 無 | 分給我、還沒做好的：放進「待辦與行事曆」。只讀不複製，勾了就是勾原本那一件 |
| `warmth_link_forge_save` | `p_room uuid, p_id uuid, p_item jsonb, p_ver integer default null` |  |
| `warmth_link_forge_code` | `p_id uuid, p_v integer default null` |  |
| `warmth_link_forge_past` | `p_id uuid` |  |
| `warmth_link_forge_back` | `p_id uuid, p_v integer` | 退回某一版：把那一版抄成最新的一版，中間的還在 |

內部函式 21 個。

## [20270426_warmth_link_gifts.sql](../../supabase/migrations/20270426_warmth_link_gifts.sql)

虛擬禮物：聊天裡送的免費小東西，拆開、回謝、收進「收到的禮物」。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_gift_look` | `p_ids uuid[]` | 畫面上那幾張卡片現在怎麼樣。看不到的不回，也不說它存在 |
| `warmth_link_gift_open` | `p_id uuid` |  |
| `warmth_link_gift_thank` | `p_id uuid, p_text text` |  |
| `warmth_link_gifts` | `p_user uuid default null, p_before timestamptz default null` | 不給 p_user：我的，連同今天還能送幾份、好友看不看得到。給 p_user：好友打開了才有，只有種類與數量 |
| `warmth_link_gift_drop` | `p_id uuid, p_on boolean default true` |  |

內部函式 10 個。

## [20270427_warmth_link_moments_more.sql](../../supabase/migrations/20270427_warmth_link_moments_more.sql)

朋友圈的往來：投票、問答動態、匿名箱、共同動態、年度回顧。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_vote` | `p_id bigint, p_picks integer[]` | 投票、改票；空的＝收回。匿名的不通知作者「有變」，免得對著時間猜 |
| `warmth_link_vote_end` | `p_id bigint` |  |
| `warmth_link_box` | `p jsonb default null` | 我的匿名箱：看設定，或改（p 只放要改的；renew:true 換一個連結，舊的失效） |
| `warmth_link_box_of` | `p_user uuid default null, p_code text default null` | 別人的匿名箱：投之前看到的。p_code＝從連結進來 |
| `warmth_link_ask_send` | `p jsonb` |  |
| `warmth_link_asks_in` | `p_tab text default 'new', p_before text default null, p_limit integer default 30` | 信箱：new 還沒回的｜done 回過的｜cut 被過濾的。順序＝日期、同一天隨機；游標是「日期／編號」 |
| `warmth_link_ask_answer` | `p_id uuid, p_text text, p_how text default 'back', p jsonb default '{}'::jsonb` | 回答。匿名箱：how='post' 發成一則動態（p 帶 see、see_ids、look），'back' 只回給提問的人。問答動態：'post' 公開、'back' 只給提問的人 |
| `warmth_link_ask_drop` | `p_id uuid` |  |
| `warmth_link_ask_block` | `p_id uuid` | 封鎖這位投稿者：不說是誰。還沒送到的先收掉（本人不知道有那些）；已經收到的別封不動，不然會知道哪幾封是同一個人 |
| `warmth_link_ask_blocks` | `p_off uuid default null` |  |
| `warmth_link_ask_report` | `p_id uuid, p_reason text, p_note text default ''` |  |
| `warmth_link_asks_out` | `p_before timestamptz default null` | 我投出去的：回答了沒。被過濾、被刪掉都只說「已送出」 |
| `warmth_link_ask_undo` | `p_id uuid` | 收回：只有還沒送到的 |
| `warmth_link_joints` | 無 |  |
| `warmth_link_joint` | `p_id uuid` |  |
| `warmth_link_joint_save` | `p jsonb` | 發起、修改、加人（發起人）。p：{ id?, text, media, see, see_ids, people:[好友] }。改了文字或照片，已同意的人要重新同意 |
| `warmth_link_joint_part` | `p_id uuid, p jsonb` | 被邀請的人：寫自己的一段（text、media、see）；ok:true 同意、false 不參加。發布後還能改「給誰看」 |
| `warmth_link_joint_send` | `p_id uuid, p_now boolean default false` | 發布。還有人沒同意：p_now 才會先發，沒同意的人不會出現 |
| `warmth_link_joint_leave` | `p_id uuid` | 退出：發布前後都可以，他的字和照片馬上刪掉。發起人要拿掉整則用刪除（joint_drop、moment_drop） |
| `warmth_link_joint_drop` | `p_id uuid` | 發起人取消還沒發的 |
| `warmth_link_yearbooks` | `p_year integer default null` |  |
| `warmth_link_yearbook_save` | `p_year integer, p_data jsonb, p_media uuid[] default '{}'` |  |
| `warmth_link_moment_desk` | 無 | 匿名箱未讀、有人回覆我、等我回的共同動態 |

內部函式 24 個。

## [20270429_warmth_link_mini_stage.sql](../../supabase/migrations/20270429_warmth_link_mini_stage.sql)

一起聽、一起看、群組音樂台、直播。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_stage` | `p_room uuid, p_app text, p_item uuid default null, p_op text default 'look', p jsonb default '{}'::jsonb` | p_op：look 只看 · here 我在場（每 20 秒一次，p 放 solo、ready）· bye 離開play {t?, pos?} · pause {pos?} · seek {pos} · next {n} 換下一首（n＝我看到第幾次切換，慢一步的不會連跳兩首）· prev {n} · start 開演（… |
| `warmth_link_stage_now` | `p_room uuid` |  |
| `warmth_link_live` | `p_item uuid, p_action text, p_session uuid, p_after bigint default 0, p_to uuid default null, p_body jsonb default '{}'::jsonb` | enter／sync／signal／leave 跟語音頻道同一套規矩；主播只跟觀眾連，觀眾之間不連。like：p_body {n} 送幾個喜歡 |
| `warmth_link_voice_route` | `p_kind text,p_room uuid,p_session uuid default null` | 通話中繼的短期憑證：跟 0413 的那一支一樣，多認得直播（p_kind＝'live'）。改那邊的規則時，這裡要一起改；單獨重跑 0413 之後也要再跑一次這個檔 |

內部函式 9 個。

## [20270430_warmth_link_mini_club.sql](../../supabase/migrations/20270430_warmth_link_mini_club.sql)

ANGEL CLUB：共同坑單、作品討論室、年度榜單、交換片單、問答區的伺服器規則。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_club_share` | `p_room uuid, p_put jsonb default '[]'::jsonb, p_off jsonb default '[]'::jsonb` | 分享與收回。p_put：[{ k 比對鍵, t 名字, c 類別, s 狀態, n, of, r 評分 }]；p_off：[比對鍵…] 或 'all'。收回在解除好友之後也可以 |
| `warmth_link_club_peek` | `p_id uuid` | 我自己要先看這一則（防劇透擋住的）。只對我打開這一則，別人不會知道 |
| `warmth_link_club_result` | `p_id uuid` | 年度榜單的總票數。揭曉之前誰都拿不到，開榜單的人也一樣；揭曉之後也不說誰投給誰 |

內部函式 26 個。

## [20270501_warmth_link_oshi.sql](../../supabase/migrations/20270501_warmth_link_oshi.sql)

虛擬收藏（痛包、票根、書櫃、郵票…）存在 kind = 'vault' 的坑單裡。那是自己做的東西，不是作品：和朋友對照、同好匹配都不算進來，也不讓別人從作品重疊看出誰做了什麼。沒有新的資料表，可以重跑。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_den_same` | `p_user uuid` |  |

內部函式 1 個。

## [20270502_warmth_link_match.sql](../../supabase/migrations/20270502_warmth_link_match.sql)

同好匹配（自願參加、互相看得到才看得到）＋聊天裡的小遊戲問卷與成績卡。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_match` | 無 |  |
| `warmth_link_match_set` | `p_seat jsonb, p_on boolean default null` | 參加，或改自己的設定。p_seat：{ kinds, lines, lists, card, game, talk, show }；沒給的不動。p_on＝true 才會開始讓別人看到 |
| `warmth_link_match_leave` | `p_wipe boolean default false` | 離開：馬上從每個人那邊消失。p_wipe＝連設定與抽過的紀錄都刪掉。留下兩樣：今天已經抽過幾位（不能靠重來多抽）、「不再看到」的人（不然會又出現） |
| `warmth_link_match_draw` | 無 | 抽今天的：手上最多五張，一天最多五位。先從作品找（作品 → 人），再從同一種搭子裡補 |
| `warmth_link_match_act` | `p_token uuid, p_act text` | pass 這次先略過（三十天內不再出現）· never 不再看到（彼此都看不到）· block 封鎖這個帳號 · back 剛剛略過的放回來 |
| `warmth_link_match_ask` | `p_token uuid, p_note text, p_answer text default null` | 送一句話：就是一般的好友申請，來源是「同好匹配」。對方有驗證問題會回 { state:'ask', question } |
| `warmth_link_match_report` | `p_token uuid, p_reason text, p_note text default ''` |  |
| `warmth_link_blocks` | 無 |  |
| `warmth_link_unblock` | `p_user uuid` |  |

內部函式 20 個。

## [20270503_warmth_link_studio.sql](../../supabase/migrations/20270503_warmth_link_studio.sql)

名片美化工坊：外觀設定的檢查（自由排版、背景、粒子、音樂、自訂樣式），與別人看得到哪些零件。

內部函式 9 個。

## [20270504_warmth_link_home.sql](../../supabase/migrations/20270504_warmth_link_home.sql)

個人主頁：版面與模組、徽章、作品牆、留言板。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_badges` | 無 | 我的徽章。剛拿到的在這裡記下日期（之後把內容刪了也不收回），new＝這一次才出現的 |
| `warmth_link_home` | `p_user uuid default null, p_as text default null, p_draft boolean default false` |  |
| `warmth_link_home_brief` | `p_user uuid default null` | 朋友圈頂部、好友頁用：同一張封面 |
| `warmth_link_home_save` | `p_doc jsonb, p_publish boolean default false, p_rev integer default null` | p_doc null＝丟掉草稿，回到發布過的。p_rev：我看到的是第幾次；別的裝置改過就回 newer，不蓋掉 |
| `warmth_link_home_see` | `p_see text` |  |
| `warmth_link_home_cover` | `p_cover jsonb` | 只換封面（朋友圈頂部也是這一張）：馬上生效，草稿裡的也一起換 |
| `warmth_link_works` | `p_user uuid default null, p_skip integer default 0` |  |
| `warmth_link_work` | `p_id uuid` |  |
| `warmth_link_work_save` | `p_id uuid, p_work jsonb` |  |
| `warmth_link_work_drop` | `p_id uuid` |  |
| `warmth_link_work_sort` | `p_ids uuid[]` |  |
| `warmth_link_work_like` | `p_id uuid, p_on boolean default true` |  |
| `warmth_link_wall` | `p_user uuid, p_before bigint default null` |  |
| `warmth_link_wall_say` | `p_user uuid, p_text text` |  |
| `warmth_link_wall_drop` | `p_id bigint` | 留言的人收回自己的；主人可以刪任何一則，也可以回一句（p_back） |
| `warmth_link_wall_back` | `p_id bigint, p_text text` |  |

內部函式 25 個。

## [20270505_warmth_link_safety.sql](../../supabase/migrations/20270505_warmth_link_safety.sql)

真人好友：帳號安全、AI 權限中心、登入裝置、檢舉處理、資料匯出。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_link_fading` | 無 | 正在註銷的好友：{ 編號: 刪除日 } |
| `warmth_link_ai_center` | `p_before bigint default null` | 我開放了什麼、最近誰用 AI 讀過我在的聊天室。p_before＝往前翻 |
| `warmth_link_ai_stop` | `p_room uuid default null, p_feature text default null, p_results boolean default false` | 收回。p_room 空＝全部聊天室；p_feature 空＝全部用途（'chars'＝聊天室裡的 AI 角色）；p_results＝連同 AI 為我寫好的內容 |
| `warmth_link_ai_read` | `p_room uuid, p_feature text, p_app text default 'chat', p_ids uuid[] default null, p_from timestamptz default null, p_to timestamptz default null, p_max integer default 400` |  |
| `warmth_link_devices` | 無 |  |
| `warmth_link_device_drop` | `p_id uuid default null, p_device text default null` | p_id 空＝除了這台以外全部；p_device＝這台的推播裝置編號（只有它會留著）。空字串＝這台沒有開通知；沒帶＝不動通知（註銷流程自己會清） |
| `warmth_link_standing` | `p_read boolean default false` |  |
| `warmth_link_desk` | `p_state text default 'open', p_before timestamptz default null, p_who uuid default null` |  |
| `warmth_link_desk_do` | `p_src text, p_id bigint, p jsonb` | p：{ act:'keep'／'remove', level?, days?, reason?, lift? }；days 0＝沒有期限 |
| `warmth_link_safety_sweep` | 無 | 每天整理一次：結案 180 天後清掉證據；到期的「不公開」解除 |
| `warmth_link_export` | `p_part text default null` | 不帶 p_part：開始一次匯出，回傳有哪些部分；之後六小時內一份一份拿 |
| `warmth_link_export_read` | `p_what text, p jsonb` | 匯出時讀聊天與檔案：看得到什麼完全照原本的函式，差別只有好友功能停用時也讀得到自己的 |

內部函式 39 個。

## [20270506_warmth_account_closing.sql](../../supabase/migrations/20270506_warmth_account_closing.sql)

註銷帳號：提出後等 10 天才真的刪除，期間隨時可以撤回。可以重複執行。

| 函式 | 參數 | 說明 |
|---|---|---|
| `warmth_account_close` | `p_user uuid` |  |
| `warmth_account_keep` | `p_user uuid` |  |
| `warmth_account_closing` | `p_user uuid` | 給本人與 llm 查：沒有在註銷就是 null |
| `warmth_account_state` | 無 |  |
| `warmth_account_due` | `p_max integer default 5` | 到期的帳號，一次拿幾個；拿走的 15 分鐘內別人不會重複處理。試過還清不掉的排後面，不會一直擋住別人 |
| `warmth_account_begin` | `p_user uuid, p_marks text[] default '{}'` | 真的開始刪：再確認一次日期與欠款，留下雜湊。回 false 就先不要刪帳號（reason=busy：東西太多，下一輪接著清） |
| `warmth_gone_hit` | `p_marks text[]` |  |
| `warmth_account_sweep` | 無 |  |
| `warmth_second_ok` | 無 |  |
| `warmth_account_export` | 無 |  |

內部函式 7 個。
