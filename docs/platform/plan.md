# 餘溫 WARMTH 正式後端：技術架構與分階段計畫（草案，2026-12-09）

> 依據同資料夾的 [audit-2026-12-09.md](audit-2026-12-09.md)。這份是計畫，**還沒有實作任何一項**。
> 每個階段開始前要營運方同意；第 11 節是需要營運方決定的事。

## 0. 原則

1. **不刪功能、不簡化畫面。** 新後端接在現有功能後面，畫面沿用現有視覺。
2. **錢與權益只信後端。** 虹幣交易、會員權益、商品解鎖都在後端判斷。前端送來的餘額、價格、等級一律不採信。
3. **先修會直接造成損失的漏洞，再擴充。**
4. **每一步都能退回：**
   - 新功能用 `warmth_config` 的旗標開關；
   - 資料庫只做「加欄位、加表」這類不破壞的變更，破壞性變更要先備份；
   - 前端出問題可以 revert main 上的那個 commit。
5. **沒有測試通過，就不算完成。** 不用假資料或沒有作用的按鈕充數。
6. **分支與備份：**
   - 開發在 `claude/ecstatic-lamport-a5wb7f`；`main` 是正在內測的版本，GitHub Pages 從 `main` 發布；每個階段經營運方同意才合併進 `main`。
   - 資料庫 migration 一律先 dry-run，套用前先確認備份。

---

## 1. 架構決策

### 1.1 保留 Supabase 當核心，現階段不改寫成 NestJS

提案的元件大多已經有對應：Supabase Auth、Postgres、Storage、Edge Functions、pg_cron。現在改寫成 NestJS＋Railway 的代價很高：

- **計費邏輯會有兩份。** 扣費、結算、退款、錢包、訂單、付款通知驗證已經在 llm 函式與 SQL RPC 裡，而且有測試（`supabase/functions/llm/handler_test.ts` 的計費矩陣等）。改寫等於重寫最容易出錯、也是這次最優先要保護的部分。
- **過渡期要維護兩套後端**，每個錯誤要修兩次。
- **權限已經由 Supabase 處理**（JWT ＋ RLS），改寫要重做一遍。

**什麼時候才加一個長時間執行的 Node 服務（Railway／Fly 等）：**

- 背景工作超過 Edge Function 單次執行的時間或 CPU 上限（以 Supabase 官方文件為準）；
- 或佇列量大到 Edge Function 處理不完。

即使到那時，也只把「佇列的消費端」搬過去，讀同一個 Postgres 佇列；API 與計費留在原地。

### 1.2 目標架構

```
App（Capacitor）／網站
 ├─ 本機資料庫保留當離線快取（現有 sql.js），寫入後同步到雲端
 ├─ 官方模型、錢包、付款 → llm 函式（拆成模組）
 └─ 同步 → Postgres（RLS）＋ RPC

Supabase
 ├─ Auth（信箱 OTP、手機、之後的 Apple／Google）
 ├─ Postgres
 │   ├─ 既有：錢包、訂單、會員、權益、額度、扣費、角色庫、劇本庫、論壇、市集…
 │   ├─ 新增：角色、對話、訊息、記憶（pgvector）、同步游標
 │   ├─ 新增：自主行為設定與紀錄、裝置推播 token、用量與成本、IAP 事件、營運帳號與稽核
 │   └─ 佇列：Supabase Queues（pgmq），以官方文件為準
 ├─ pg_cron ＋ pg_net ＋ Vault：排程呼叫背景工作（現在推播就是這樣做的）
 ├─ Storage：雲端存檔（過渡期保留）、付費內容、媒體
 └─ Edge Functions
     ├─ 既有 12 支，共用 _shared/（CORS 來源清單、JWT 驗證、資料庫、日誌遮罩）
     ├─ autonomy（新）：背景自主行為
     └─ iap（新）：商店內購通知

外部
 ├─ 模型上游（OpenAI 相容；要接 Claude API 時加在 llm 的上游設定）
 ├─ FCM／APNs（原生推播）
 ├─ RevenueCat 或商店 API（內購驗證）
 └─ ElevenLabs（官方語音，已接）
```

### 1.3 提案模組放在哪裡

| 提案模組 | 放在哪 |
|---|---|
| Model Gateway、Fallback Engine | llm 函式的 `models` 模組（已有備援模型設定） |
| Token Meter | llm 每次呼叫上游後寫 `warmth_api_usage` |
| Prompt Engine、Context Manager、Character Engine | 第 3 階段從前端移植到 `supabase/functions/_shared/prompt/`，前端與背景工作共用同一套規則 |
| Memory Engine | 第 2 階段：雲端 `warmth_memories` ＋ pgvector；本機向量保留給離線 |
| Safety Engine | `_shared/safety`：18+ 門檻、校園鎖角色只能友情、未成年保護，前後端同一套規則 |
| BYOK | 依第 11 節的決定 |
| 背景 Worker | `autonomy` 函式 ＋ pgmq |

---

## 2. 資料庫 Schema（草案）

### 2.1 保留的既有資料表

錢與權益：

- `warmth_wallets`、`warmth_coin_tx`、`warmth_orders`、`warmth_members`、`warmth_entitlements`
- `warmth_charges`、`warmth_usage`、`warmth_caps`、`warmth_qpacks`、`warmth_qpack_tx`
- `warmth_gifts`、`warmth_gift_claims`、`warmth_task_claims`、`warmth_claim_marks`、`warmth_channel_rates`、`warmth_call_free`

身分與存檔：

- `warmth_identities`、`warmth_identity_*`、`warmth_saves`

推播與收件匣：

- `warmth_push_subs`、`warmth_push_queue`、`warmth_inbox_*`

社群內容：

- `warmth_char_library*`、`warmth_script_library*`、`warmth_forum_*`
- `warmth_market_*`、`warmth_creator*`

營運與其他：

- `warmth_chat_convs`、`warmth_chat_msgs`（審查用聊天副本）
- `warmth_feedback`、`warmth_visits*`、`warmth_ops_access_log`
- `warmth_config`、`warmth_kv`、`warmth_sms_sends`

### 2.2 新增的資料表

欄位是草案，實作時寫成 migration 並附測試。

**第 0 階段**

```sql
-- 付費內容（例如 C008 全文）：沒有任何 policy，只有 service_role 讀得到；llm 確認權益後才回傳
warmth_paid_content(sku text primary key, body jsonb not null, updated_at timestamptz)
```

**第 1 階段**

```sql
-- 每次呼叫上游一筆：token 用量與成本（不存訊息內容）
warmth_api_usage(id bigserial pk, at timestamptz, user_id uuid, kind text,   -- chat｜proactive｜tts｜embed｜probe
                 model text, upstream text, prompt_tokens int, completion_tokens int,
                 cost_micro_cny bigint, charge text, status int)
warmth_model_prices(model text pk, in_per_mtok_micro bigint, out_per_mtok_micro bigint, updated_at timestamptz)

-- 營運人員帳號與角色、操作稽核
warmth_ops_users(user_id uuid pk references auth.users, role text check (role in ('owner','admin','finance','support','reviewer')),
                 active boolean default true, created_by uuid, created_at timestamptz)
warmth_ops_audit(id bigserial pk, at timestamptz, who uuid, role text, action text, target text, detail jsonb)
```

**第 2 階段（核心資料上雲）**

共同欄位：

- `user_id`；
- `scope`：主身分 `'origin'`，或小號的 identity id；
- `id`：沿用裝置上的 id；
- `rev`：伺服器指派、單調遞增，用來增量拉取；
- `updated_at`；
- `deleted_at`：墓碑，刪除也要同步到其他裝置。

```sql
warmth_characters(user_id, scope, id, data jsonb,            -- 人設、性格版本（data.versions）、模型設定
                  rev bigint, updated_at, deleted_at, primary key (user_id, scope, id))
warmth_conversations(user_id, scope, id, kind text, character_ids text[], title text, data jsonb,
                     last_message_at timestamptz, rev, updated_at, deleted_at, pk (user_id, scope, id))
warmth_messages(user_id, scope, id, conversation_id text, role text, content text, meta jsonb,
                created_at timestamptz, rev, updated_at, deleted_at, pk (user_id, scope, id))
  -- 索引 (user_id, scope, conversation_id, created_at)
warmth_memories(user_id, scope, id, character_id text, kind text, text text, importance smallint,
                status text,                                  -- active｜pending_consent（敏感內容等使用者同意）
                embedding vector(N), embedding_model text,    -- N 依選定的 embedding 模型
                rev, updated_at, deleted_at, pk (user_id, scope, id))
  -- 索引：HNSW (embedding vector_cosine_ops)
warmth_user_facts / warmth_lore / warmth_char_state(user_id, scope, id, data jsonb, rev, updated_at, deleted_at)
warmth_sync_cursor(user_id, scope, device_id text, pulled_rev bigint, pushed_at timestamptz, pk (user_id, scope, device_id))
```

- `rev` 由觸發器從同一個 sequence 取號。
- 本機 512 維雜湊向量和伺服器的 embedding 不在同一個空間，不能直接沿用，伺服器端要重新計算。

**第 3 階段（自主行為）**

```sql
warmth_autonomy_user(user_id pk, enabled boolean default false,            -- 總授權：預設關
                     consent_at timestamptz, consent_version text, stopped_at timestamptz)
warmth_autonomy_settings(user_id, scope, character_id, enabled boolean default false,
                         daily_cap smallint,                               -- 使用者設的上限，不能超過會員等級的上限
                         quiet_start time, quiet_end time, tz text,        -- 靜音時段，依使用者時區
                         paused_until timestamptz, updated_at, pk (user_id, scope, character_id))
warmth_blocks(user_id, scope, character_id, kind text,                     -- block｜mute
              created_at, pk (user_id, scope, character_id))
warmth_autonomy_log(id bigserial pk, at, user_id, scope, character_id, slot text unique,   -- 同一個時段只會做一次
                    decided text, reason text,                             -- sent｜skipped＋原因
                    message_id text, prompt_tokens int, completion_tokens int, cost_micro_cny bigint)
warmth_devices(id bigserial pk, user_id, platform text,                    -- ios｜android｜web
               token text unique, enabled boolean, app_version text, last_seen timestamptz)
```

全域開關放在 `warmth_config` 的 `autonomy` 鍵：`{ on, max_daily_by_tier }`，用 security definer 函式讀取。不要重犯角色庫開關的錯誤（audit M1）。

**第 4 階段（內購）**

```sql
warmth_products(product_id text pk, platform text, kind text, sku text,     -- 對應 llm 既有的 PLAN／ITEMS
                active boolean)
warmth_iap_events(id text pk,                                               -- 商店交易編號或 RevenueCat 事件編號：重送不會重複開通
                  user_id uuid, platform text, product_id text, kind text, status text,
                  raw jsonb,                                                -- 去識別化後才存
                  at timestamptz)
```

### 2.3 權限與 RLS

1. **使用者自己的資料**（角色、對話、訊息、記憶、自主行為設定、裝置）：
   - RLS 開啟，select 只能讀 `user_id = auth.uid()`；
   - 寫入一律走 security definer RPC。RPC 會檢查大小與數量上限、`scope` 是不是自己的身分、大量刪除保護。
2. **錢與權益**（錢包、訂單、會員、權益、扣費、IAP 事件）：
   - 用戶端永遠不能寫，只有 service_role 能寫；
   - 補上 `revoke all ... from anon, authenticated`，不只靠 RLS 預設拒絕（audit L4）。
3. **付費內容**：沒有 policy，只能經由 llm 確認權益後取得。
4. **營運**：
   - `warmth_is_ops(min_role)` 這個 security definer 函式查 `warmth_ops_users`；
   - llm 的 `/admin/*` 依路由要求不同角色。例如送虹幣要 finance 以上，審核要 reviewer 以上；
   - 每個寫入動作記進 `warmth_ops_audit`；
   - 共用 token 只留作緊急備援，每次使用都記錄，用完輪替。

| 角色 | 可以做的事 |
|---|---|
| owner | 全部、管理營運帳號 |
| admin | 除了管理營運帳號以外的全部 |
| finance | 訂單、送虹幣、退款、成本報表 |
| support | 查使用者、看回報（看聊天內容另外記錄） |
| reviewer | 角色庫、劇本庫、論壇、市集審核 |

---

## 3. API 路由規格（草案）

既有的 llm 路由寫在 `supabase/functions/llm/index.ts` 開頭的註解裡，保持相容。以下是新增或修改的部分。

| 階段 | 方法 | 路徑 | 驗證 | 說明 |
|---|---|---|---|---|
| 0 | POST | `/llm/chat`（修改） | 使用者 JWT | 重送同一個扣費編號：回 409 `DUPLICATE`，不再呼叫上游 |
| 0 | GET | `/llm/content?sku=` | 使用者 JWT ＋ 權益 | 回傳付費內容；沒有權益回 403 |
| 0 | POST | `/llm/admin/grant`（修改） | 營運 | 要帶 `op` 操作編號；同一個編號只送一次 |
| 0 | 全部 | relay | 使用者 JWT（函式內驗證） | 沒登入一律拒絕；上限以驗過的使用者 id 計 |
| 1 | GET | `/account/export` | 使用者 JWT | 後端保存的資料：訂單、虹幣明細、權益、聊天副本、回報、自己發布的內容 |
| 1 | GET | `/llm/admin/costs?days=` | 營運 finance＋ | 依模型、類別、日期彙總成本 |
| 1 | — | `/llm/admin/*`（修改） | 營運 JWT（或緊急 token） | 依角色限制 |
| 2 | RPC | `warmth_sync_push(scope, table, rows, device)` | 使用者 JWT | 批次寫入（每次最多 500 列）；大量刪除要 `confirm` |
| 2 | GET | `/rest/v1/warmth_*?rev=gt.X` | 使用者 JWT ＋ RLS | 增量拉取 |
| 2 | POST | `/llm/memory/embed` | 使用者 JWT | 伺服器計算記憶向量 |
| 2 | RPC | `warmth_memory_match(scope, character, embedding, k)` | 使用者 JWT ＋ RLS | 向量檢索 |
| 3 | GET／PUT | `/llm/autonomy/settings` | 使用者 JWT | 授權、每角色開關、每日上限、靜音時段 |
| 3 | POST | `/llm/autonomy/stop` | 使用者 JWT | 立刻停止全部主動行為 |
| 3 | POST | `/push/devices` | 使用者 JWT | 登記原生推播 token |
| 3 | POST | `/autonomy/tick` | Vault 密鑰（只有 pg_cron 會呼叫） | 背景工作入口，不對外 |
| 4 | POST | `/iap/webhook` | RevenueCat 授權標頭，或商店的簽章 | 收到後再向 RevenueCat／商店查一次，確認了才開通 |
| 4 | POST | `/iap/sync` | 使用者 JWT | 購買完成或「恢復購買」時，由伺服器查詢並補開通 |

**錯誤格式：** 沿用現在的 `{ error: { code, message } }`，加上 `x-should-retry` 標頭。用戶端看到 `false` 就不重試（P0 修補時加的）。

---

## 4. 資料遷移方案（裝置 → 雲端）

1. **先清點：** 在裝置上數各表的列數與大小，讓使用者看到「要上傳什麼」。這一步不改任何資料。
2. **同意：** 說明聊天內容會存在伺服器、保存多久、怎麼刪除，同意後才開始。隱私權政策同步更新。
3. **分批上傳：**
   - 順序：角色 → 對話 → 訊息（由舊到新）→ 記憶 → 事實／世界觀／狀態；
   - 中斷可以續傳，進度記在 `warmth.local.sync.mig`（`warmth.local.*` 本來就不進雲端存檔）。
4. **伺服器核對數量：** 每個身分的遷移結果寫進 `warmth_sync_cursor`。
5. **多台裝置：**
   - 第一台上傳；其他台用 id 合併（聯集），衝突看 `updated_at`；
   - 第一次合併不刪任何東西。
6. **防止 12/08 那種事故：**
   - 任何一次同步如果會刪掉超過一定比例的資料，伺服器拒絕，要使用者明確確認；
   - 空的本機永遠不會蓋掉雲端。
7. **過渡期：**
   - 本機資料庫保留當離線快取；
   - 現有的整包雲端存檔照常運作；
   - 新同步穩定一段時間後，才把它降為備份。
8. **退回：** `warmth_config.sync2` 關掉，用戶端就停用雲端資料表，本機資料不動。
9. **第一輪不搬的：** 各功能自己的 IndexedDB（記帳、相簿、畫板、虛擬形象…）、語音快取、遊戲存檔。照舊只在裝置，之後逐一評估。

---

## 5. 付款驗證

1. **用戶端只送商品編號。** 價格、數量、會員天數都由後端查表。
2. **價格只有一個來源：** `quota.ts` 或之後的 `warmth_products`。營運後台的試算表改成讀同一份，避免三套價格（audit 第 7 節）。
3. **付款通知：**
   - 驗簽章、比對金額與幣別；
   - 用外部交易編號去重；
   - 開通走既有的 `grant()`。
   - 支付寶補比對 `seller_id`（audit L2）。
4. **內購：**
   - 收到 webhook 後，不只看通知內容，要再向 RevenueCat 或商店查一次訂閱或交易狀態；
   - `warmth_iap_events.id` 唯一，防重送；
   - 退款或撤銷時收回權益。已花掉的虹幣怎麼處理，要先定規則；
   - 虹幣是消耗型商品，會員是自動續訂；iOS 要有「恢復購買」。
   - 數位商品在 iOS／Google Play 要走商店內購，可否提供外部付款依地區而不同，以兩家商店的現行規定為準。
5. **創作者市集：** 付款開通時呼叫 `warmth_market_record_sale`，創作者才有收入（audit 5.3）。
6. **裝置虹幣：** 依第 11 節的決定。改名成遊戲幣、和真錢與官方虹幣脫鉤，或搬上後端。

---

## 6. 背景任務架構（角色自主行為）

```
pg_cron（每分鐘）→ pg_net 呼叫 /functions/v1/autonomy/tick（帶 Vault 裡的密鑰）
autonomy/tick：
  0. 全域開關 warmth_config.autonomy.on 是 false → 直接結束
  1. 規劃：用 SQL 找出這一分鐘可以考慮的（使用者, 角色）
     - 使用者總授權已開、角色開關已開、沒有暫停、沒有按過「停止」
     - 不在靜音時段（依使用者時區）
     - 今天還沒到上限：取「使用者設定」與「會員等級上限」中較小的
     - 沒有封鎖或靜音這個角色
     - 距離上一則主動訊息夠久；連續 N 則沒回就停（沿用前端現在的規則）
  2. 放進 pgmq 佇列；slot＝使用者:角色:時段，重複的會被唯一鍵擋掉
  3. 一次取一小批處理：
     a. 再檢查一次上面的條件（使用者可能剛關掉）
     b. 扣額度（主動訊息類別；失敗退回，沿用 consume2／settle／refund）
     c. 用共用的 prompt 規則產生內容（18+ 門檻、校園鎖、未成年保護，與前端相同）
     d. 安全檢查不過就丟棄並記錄
     e. 寫進 warmth_messages → 原生推播（warmth_devices）
     f. 寫 warmth_autonomy_log（送出或略過、原因、token、成本）
  4. 失敗：pgmq 逾時後重試，最多 3 次，之後記錄為失敗，不再重試
```

**使用者的控制**（對應提案要求）：

| 要求 | 怎麼做 |
|---|---|
| 使用者授權 | 預設關，要明確同意，記下同意的時間與版本 |
| 每日上限 | 使用者自己設，伺服器再套用會員等級上限 |
| 停止開關 | 一鍵停止全部，也可以只停單一角色 |
| 靜音時段 | 依時區 |
| 封鎖限制 | 封鎖或靜音的角色不會主動 |

營運方另有全域開關與紀錄頁。

**為什麼不先用 Redis＋BullMQ：**

- 要多養一個服務（費用、維運、安全）；
- pgmq 和資料在同一個資料庫，排入佇列可以和資料變更放在同一個交易裡；
- 內測規模用不到。

**用 BYOK 的使用者：** App 關著時伺服器沒有他們的金鑰。要嘛只用官方模型跑自主行為，要嘛讓使用者選擇把金鑰交給後端保管（第 11 節）。

---

## 7. 部署與備份

**環境：**

- 目前只有正式專案 `lsgxrixqabdtlabjqyuz`；
- 建議第 2 階段前另開一個測試用的 Supabase 專案，先在那裡套 migration、跑測試（費用依方案）。

**順序：** migration（dry-run → 檢查 → apply）→ 函式 → 前端（main）→ App。

**備份：**

- 套用 migration 前，確認 Supabase 方案的自動備份或時間點還原；
- 另外匯出 schema（`supabase db dump`，只含結構）存成 CI artifact；
- 含個資的完整資料不放 GitHub artifact。

**退回：**

- 函式：重新部署上一個 commit；
- 前端：revert main 上的 commit；
- migration：每個都附「怎麼退回」的 SQL。

**Secrets：** 每個階段要新增的 Secrets 寫進 `docs/deploy/README.md`。例如 FCM 服務帳號、APNs 金鑰、RevenueCat webhook 密鑰、Vault 裡的背景工作密鑰。

**部署是對外動作：** 每一次部署與推上 main 都要營運方明確同意。

---

## 8. 分階段計畫與檔案清單

提案說「最優先是 Supabase＋正式後端＋虹幣交易安全，最後才是 App 打包」，順序照這個排。

**依賴關係：**

- 0 → 1 → 2 → 3；
- 第 4、5 階段在第 1 階段之後可以部分平行；
- 第 6 階段最後。

### 第 0 階段：立即修補

> **狀態（2026-12-09）：已完成並部署。** 每一項怎麼修、怎麼測、部署結果，見[審計報告](audit-2026-12-09.md)第 9、11 節。表裡的遷移後來改名成 `20261232`–`20261239`（避開 main 上的 `20261231`）。延後的：CSP 移到第 1 階段；M2 的 AI 服務金鑰與 `secret.key` 等第 11 節第 4 題。

| 項目 | 對應審計 | 會改的檔案 |
|---|---|---|
| 重送免費 | H1 | `supabase/functions/llm/index.ts`、`supabase/functions/llm/handler_test.ts`、`index.app.js`（顯示「這則已處理過」） |
| relay 開放代理 | H2 | `supabase/functions/relay/index.ts`（＋測試） |
| C008 全文公開 | H3 | `os/script-card.js`、劇本遊玩時讀內容的地方（實作時確認，可能是 `os/scripts.js`）、`supabase/functions/llm/index.ts`、新 migration `warmth_paid_content` |
| iOS／App 的 CORS | H4 | 新 `supabase/functions/_shared/origins.ts` ＋ 10 支函式的 `index.ts` |
| 角色名字的 XSS | H5 | `os/memory-vec.js`；新 migration（名字不收 `<`、`>`）；全站檢查 `innerHTML`；加 CSP（`index.html`、`os/*.html`，先用 report-only 觀察再強制） |
| 聊天副本的告知與查看紀錄 | M9 | `yowen-auth-config.js`（`chatMonitorNotice`）、`warmth_config` 的 `chat_audit`、`legal/privacy.html` |
| 404 轉址 | M10 | `404.html` |
| mcp 每人額度、擋內網 | M11、H2 | `supabase/functions/mcp/index.ts`、`supabase/functions/relay/index.ts` |
| 音樂伺服器固定版本 | M12 | `ncm_web/windows/start-warmth-music.bat`、`ncm_web/cloud.py` |
| 明文憑證不進雲端存檔 | M2 | `yw-cloud-save.js`（排除 `warmth.connect.servers`、`warmth.ocr`、`warmth.ncm.auth`、`warmth.ncm.cloud`）。`secret.key` 怎麼處理依第 11 節的決定 |
| 角色庫審核繞過與開關 | M1 | 新 migration（修 `_zauto` 觸發器與開關讀取） |
| 送虹幣防重送 | M5 | `supabase/functions/llm/index.ts`、`ops/ops-pages.js`、migration（唯一索引） |
| `20261211` 腳本 | M6 | 先查線上是否執行過，再移到 `supabase/sql/` |
| 固定時間比對 | L1 | `supabase/functions/llm/index.ts` |
| App 不打包營運後台 | L9 | `native/scripts/copy-web.mjs` |
| 價格定案 | 第 7 節 | `supabase/functions/llm/quota.ts`、`ops/ops.js`（CT 表）、相關文件 |
| 部署 | 第 9 節 | llm v8 ＋ 以上；三個待套用的 migration 先 dry-run |

**驗收：**

- 每一項都有自動測試：handler_test、SQL 測試、Playwright；
- 部署後在正式環境用測試帳號驗證。

### 第 1 階段：基礎

- **llm 拆模組，行為不變、測試全過：** `supabase/functions/llm/{billing,pay,admin,models,users,content}.ts`。
- **共用程式：** `supabase/functions/_shared/`（CORS、JWT 驗證、資料庫、日誌遮罩）。
- **Token Meter：**
  - migration（`warmth_api_usage`、`warmth_model_prices`）；
  - llm 記錄串流的用量（`stream_options.include_usage`，上游支援時）；
  - `ops/ops-pages.js` 新增成本頁。
- **營運帳號與角色（M4）：**
  - migration（`warmth_ops_users`、`warmth_ops_audit`）；
  - llm 的 `/admin/*` 驗證；
  - `ops/` 改成用帳號登入。
- **後端資料匯出（M7）：** `supabase/functions/account/index.ts`、`legal/privacy.html` 的文字對齊。
- **示範模式提示（M8）：** `index.app.js` 與聊天畫面。
- **錯誤追蹤：** Sentry 或自建（第 11 節）。不送訊息內容與金鑰。
- **CSP（第 0 階段延後）：** GitHub Pages 不能設回應標頭，`<meta>` 的 CSP 又不支援 report-only。先把 `index.html`、`os/*.html` 的行內程式與 `on…=` 事件搬進檔案，或換到能設標頭的主機，再用 report-only 觀察、最後強制。
- **部署文件：** `docs/deploy/README.md`、新 `docs/platform/deploy.md`。

### 第 2 階段：核心資料上雲

- **migration：** 第 2.2 節第 2 階段的表 ＋ `warmth_sync_push`、`warmth_memory_match`，啟用 pgvector。
- **前端：**
  - 新 `yw-sync.js`；
  - `index.app.js` 的本機 API 寫入成功後排入同步；
  - 首次遷移的介面，沿用現有視覺。
- **記憶：** 伺服器端 embedding（llm 新路由）、向量檢索。
- **依決定處理：** 兩套虹幣（M3）、BYOK 金鑰（M2）。
- **雲端存檔：** 過渡期並行。

### 第 3 階段：角色自主行為

- **migration：** 第 2.2 節第 3 階段的表 ＋ pgmq 佇列 ＋ pg_cron 排程。
- **後端：**
  - 新 `supabase/functions/autonomy/`；
  - 新 `supabase/functions/_shared/prompt/`：從 `index.app.js` 移植組 prompt 與安全規則，附測試，確保和前端一致。
- **前端：** 角色設定 → 主動訊息：授權、每日上限、靜音時段、停止開關、封鎖。
- **營運後台：** 全域開關與紀錄頁。

### 第 4 階段：付款與內購

- **內購驗證：** RevenueCat 或直接接商店 API（第 11 節）＋ 新 `supabase/functions/iap/` ＋ `warmth_iap_events`、`warmth_products`。
- **App：** 內購外掛（實作時確認套件與版本）、商城購買流程、恢復購買。
- **創作者收入：** 付款開通時呼叫 `warmth_market_record_sale`。
- **價格：** 單一來源。
- **中國大陸 Android 商店：** 各家的付款 SDK 另外評估。

### 第 5 階段：原生適配

- **原生推播：** `@capacitor/push-notifications`、FCM／APNs 憑證、`warmth_devices`；push 函式送原生推播。
- **登入：**
  - 深層連結（`appUrlOpen`）、OTP 登入；
  - 要加第三方登入的話，同時處理 iOS 的登入規定。
- **背景與權限：** 背景音樂（`UIBackgroundModes` audio）、Android 定位權限。
- **WebView 相容：**
  - 34 個用 `a.download` 的檔案改走 Filesystem／Share；
  - Android 沒有 Web Speech，要找替代方案；
  - CDN 程式改成內建。
- **授權與效能：** 釐清 Live2D 授權；3D 與重頁面做效能分級。

### 第 6 階段：測試與上架

- 真機測試（Android、iOS）、商店素材與截圖、審核用帳號；
- 隱私標籤（App Store 的隱私資訊、Google Play 的資料安全表單）、18+ 分級；
- Google Play 封閉測試（新個人帳號要求 12 位測試者連續 14 天，以現行規定為準）；
- 依上架地區確認法規。

---

## 9. 風險評估

| 風險 | 影響 | 可能性 | 對策 |
|---|---|---|---|
| 遷移或同步造成資料遺失 | 高 | 中 | 不刪本機資料、雲端存檔並行、大量刪除保護、分批上傳、旗標可退回 |
| 計費錯誤（拆模組、接內購） | 高 | 中 | 既有測試全過才部署、擴充計費矩陣、用 Token Meter 對帳 |
| LLM 成本失控（重送漏洞、自主行為） | 高 | 中 | 先修 H1；Token Meter；每日上限；全域開關；成本告警 |
| 商店審核被拒：只是包網頁（4.2）、親密內容（1.1.4）、資料蒐集（5.1）、內購（3.1.1）、登入（4.8） | 高 | 中 | 18+ 分級與內容控管、內購、隱私標籤、原生推播等原生功能 |
| 中國大陸上架法規：ICP 備案、生成式 AI 服務備案、未成年人保護、實名 | 高 | 不確定 | 要請專業人士確認；先決定上架地區 |
| 營運共用 token 外流 | 高 | 低 | 個人帳號＋角色；緊急 token 輪替 |
| 音樂依賴營運方家裡的電腦；非官方網易雲 API 的條款風險 | 中 | 高 | 標成實驗功能；上架版考慮隱藏或改用有授權的來源 |
| Live2D Cubism 授權 | 中 | 中 | 依 Live2D 官方條款確認（例如營收門檻） |
| 同人角色與二創的著作權 | 中 | 中 | 同人卡已走人工審核；官方內容不用他人 IP |
| 開發者帳號資格（個人或公司、地區） | 中 | 不確定 | 開始上架作業前先確認 |
| `index.app.js` 是編譯後的單一大檔，直接修改容易出錯 | 中 | 高 | 每次修改都跑 e2e；長期考慮恢復原始碼建置 |
| 網頁注入（XSS）偷走金鑰與登入狀態：所有功能同網域，金鑰也在同一個網域 | 高 | 中 | 修 H5、全站 CSP、憑證不進雲端存檔、營運後台換網域 |
| 聊天內容的隱私與告知 | 高 | 高 | 修 M9；上雲後更新隱私權政策並取得同意 |
| Edge Function 執行限制 | 中 | 中 | 小批次；需要時把消費端搬到 Node 服務 |

---

## 10. 成本

現在**沒有足夠資料**估出可靠的數字：llm 沒有記錄 token 用量。提案裡的金額沒有經過驗證，這裡不沿用。

**主要的成本來源：**

- Supabase 方案、Edge Function 呼叫次數、資料庫大小與流量；
- 模型 token、embedding、語音；
- 內購的平台抽成與 RevenueCat 費用；
- 開發者帳號年費。

金額都以各家官方定價為準。

建議第 1 階段的 Token Meter 上線、跑一到兩週之後，用實際用量算每位使用者的成本，再回頭檢查價格。

---

## 11. 需要營運方決定的事

1. ~~**第 0 階段：** 同意修補並部署嗎？~~ 2026-12-09 同意，已完成並部署（llm 第 9 版、推上 main）。
2. ~~**價格：** 用哪一套？已經購買的人怎麼處理？~~ 2026-12-09 定案：6 級，月費 ¥28／48／68／98／168／298（加「暮光」¥68）；已經購買的人照原本買的內容用到到期。
3. **背景工作平台：** Supabase 內建（建議），或現在就上 Railway＋NestJS？
4. **使用者自己的 API 金鑰（BYOK）：**
   - 只留在裝置（建議，背景自主行為只用官方模型）；
   - 使用者自訂密碼加密；
   - 或交給後端保管。
5. **上架地區：** 包不包含中國大陸？
6. **裝置上的虹幣：** 改名成遊戲幣、和真錢脫鉤（建議），或搬上後端？
7. **內購：** RevenueCat（建議，比較快），或直接接商店 API？
8. **測試用的 Supabase 專案：** 要不要另外開？會多一份費用。
