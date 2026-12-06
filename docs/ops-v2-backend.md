# 營運後台 v2：還要接的後端（提案）

營運後台 v2（`ops/`，「WARMTH ADMIN CONSOLE」）把頁面都排好了。有後端資料的頁面讀真的資料；還沒有資料的頁面標「規劃中」，
畫面上照實寫「這裡還沒接上後端：需要 …」，**不放任何假數字**。這份文件是那些「需要 …」的提案：路由與資料表的草稿。

> 這只是提案，還沒有實作，也還沒有 migration。全部都在 `llm` 函式的 `/admin/*` 底下、用同一把管理金鑰（`x-admin-token`）驗證；
> 資料表一律開 RLS、不給任何政策，只讓 service role 透過資料庫函式讀寫（跟 `20261226_warmth_ops_monitor_gifts.sql` 一樣的做法）。
> 使用者一律用代號（`U-` 加 8 碼）顯示，不回信箱、手機或密碼。

## 已經接上的（不用做）

| 頁面 | 讀什麼 |
| --- | --- |
| 數據總覽 | `/admin/stats`、`/admin/visits`、`/admin/lib/counts`、`/admin/orders?status=paid`、`/admin/ping`、`GET …/llm`（ready） |
| 營運報表 | `/admin/visits?days=30`＋已開通訂單（前端排成每天一列、可下載 CSV） |
| 虹幣、會員訂閱、會員權限、Token 計費、新手禮、主題／家具／筆刷 | `GET …/llm/plans`（公開的等級、價格、檔位、扣點規則、商城清單） |
| 模型管理、API 渠道 | `GET …/llm`（ready、adv）、`/admin/ping`（收款管道） |
| 官方角色 | `ops/data/officials.json`（`node tools/ops-data/officials.mjs` 從 App 產生） |
| 聲音庫 | `os/voice-lib.js` |
| 版本管理、MCP | 每支函式 `GET …/functions/v1/<名字>` |
| 操作日誌、隱私合規 | `GET／POST /admin/chat/audit`、`/admin/chat/log` |

## 1. AI 用量與成本（今日 AI 成本、近 7 天營收 vs AI 成本、成本分析、模型管理）

最優先：數據總覽的「今日 AI 成本」和圖上的成本線都在等這個。

```sql
create table warmth_llm_usage (
  day date not null,                 -- 台北時間
  model text not null,               -- 只存「basic／adv」這種代號，不存上游的模型全名也可以
  tier text not null,
  calls int not null default 0,
  tokens_in bigint not null default 0,
  tokens_out bigint not null default 0,
  cost_cny numeric(12,4) not null default 0,
  primary key (day, model, tier)
);
-- 每次回覆完 upsert 累加；單價放 warmth_config（llm_price：每百萬 in／out 的人民幣），之後換模型只改設定
create function warmth_admin_cost(p_days int) returns jsonb ...;   -- { daily: [{ day, calls, cost_cny }], by_model: [...] }
```

路由：`GET /admin/cost?days=7` → `{ daily: [{ day, calls, tokens_in, tokens_out, cost_cny }], by_model, by_tier }`。

## 2. 使用者列表、使用者詳情（使用者中心）

- `GET /admin/users?q=&tier=&limit=&before=` → `[{ code, tier, member_until, created_at, last_seen_at, coins_paid, coins_gift }]`（`q` 可以是代號；用信箱搜尋只回代號，不回信箱）
- `GET /admin/user?code=` → 基本資料、虹幣進出（最近 50 筆）、訂單、送禮、回報
- `POST /admin/user/quota { code, extra }`：當天多給幾次對話（寫進額外對話額度）
- 每一次查看、修改都寫進第 7 項的管理操作紀錄

## 3. 封禁與申訴

```sql
create table warmth_bans (id bigserial primary key, user_id uuid not null, reason text not null, until timestamptz,
  created_by text not null, created_at timestamptz default now(), lifted_at timestamptz, lifted_by text);
create table warmth_appeals (id bigserial primary key, ban_id bigint references warmth_bans, body text, status text default 'new', reply text, created_at timestamptz default now());
```

路由：`POST /admin/ban { code, reason, days }`、`POST /admin/unban { id }`、`GET /admin/appeals?status=`、`POST /admin/appeals/reply`。
App 端：`llm` 的登入檢查遇到有效的封禁回 403 並帶原因；使用者可以 `POST /appeal`。

## 4. 方案與設定（會員訂閱、虹幣檔位、新手禮、簽到獎勵）

現在等級、價格、檔位寫在 `quota.ts`／`index.ts`，改了要部署。提案：放進 `warmth_config`，程式裡的值當預設。

- `GET /admin/config?keys=plans,packs,welcome,tasks` → 現在生效的值（含來源：程式預設或設定）
- `POST /admin/config { key, value, note }` → 驗證（價格不能是負的、等級不能少）後寫入，留版本（`warmth_config_history`），`llm` 讀設定時快取 60 秒
- 後台「會員訂閱」的草稿欄位就改成送這個路由（送出前顯示差異、要再按一次確認）

## 5. 每天的快照（營運報表的留存、付費轉換、續訂）

```sql
create table warmth_daily_stats (day date primary key, users int, members jsonb, coins bigint, revenue_cny numeric, new_users int, active_users int);
-- pg_cron 每天台北時間 0:05 寫一筆昨天的
```

路由：`GET /admin/report?days=90`。

## 6. 兌換碼、活動、簽到統計（營銷中心）

```sql
create table warmth_codes (code text primary key, batch text, reward jsonb not null, max_uses int default 1, used int default 0,
  expires_at timestamptz, revoked_at timestamptz, created_by text, created_at timestamptz default now());
create table warmth_code_uses (code text references warmth_codes, user_id uuid, at timestamptz default now(), primary key (code, user_id));
```

路由：`POST /admin/codes { batch, count, reward, max_uses, valid_days }`（回一次產生的碼，之後只看得到前 4 碼）、`GET /admin/codes?batch=`、`POST /admin/codes/revoke { batch }`；
App：`POST /redeem`（現在回 410，改成照新表兌換）。
簽到：`GET /admin/tasks/stats?days=30` → 每天各任務的領取人數（讀現有的每日任務表）。

## 7. 管理員與管理操作紀錄（安全與權限）

```sql
create table warmth_admins (id bigserial primary key, name text not null, role text not null check (role in ('owner','ops','support','viewer')),
  token_hash text not null unique, created_at timestamptz default now(), disabled_at timestamptz);
create table warmth_admin_actions (id bigserial primary key, at timestamptz default now(), admin text, action text, target text, detail jsonb);
```

- 先保留現在的 `WARMTH_ADMIN_TOKEN`（＝owner）；新增的管理員各自一把金鑰，只存雜湊。名字從金鑰對出來，不再靠自己填。
- 角色：support 只看回報與訂單、不能送禮或改設定；viewer 只能看數字。
- 所有 `POST /admin/*` 都寫一筆 `warmth_admin_actions`；`GET /admin/actions?limit=` 給「操作日誌」。
- 之後再加兩步驟驗證（TOTP）。

## 8. 退款

`POST /admin/refund { code, reason }`：照付款管道呼叫支付寶／微信／Stripe 的退款介面，成功後收回會員天數或虹幣（虹幣不夠就記負債、不扣成負數），訂單狀態改 `refunded`。
收款碼（人工）付款沒辦法自動退：只標記「已人工退款」並收回權益。

## 9. 客服工單

在 `warmth_feedback` 加欄位：`assignee text`、`internal_note text`、`due_at timestamptz`、`merged_into bigint`；
`POST /admin/feedback/assign`、`POST /admin/feedback/note`。「使用者建議」用同一張表的 `kind = 'idea'`，加 `votes int`。

## 10. ANGEL.NET、記憶、主動訊息（現在都在使用者裝置上）

這幾樣現在只存在使用者的裝置，後台看不到。要管理得先讓 App 同步一份到後端（像 `yw-chat-sync.js`），**而且要先更新隱私說明並告知使用者**：

- `POST /angel/sync`（貼文、留言）→ `GET /admin/angel/posts?q=&reported=`、`POST /admin/angel/hide { id }`
- 主動訊息：`POST /proactive/log`（只記時間與角色，不記內容）→ `GET /admin/proactive/stats`
- 記憶：建議只做統計（每位使用者幾筆、多大），不讀內容

## 11. 提示詞

```sql
create table warmth_prompts (key text, version int, body text not null, note text, created_by text, created_at timestamptz default now(), active boolean default false, primary key (key, version));
```

`GET /admin/prompts`、`POST /admin/prompts { key, body, note }`（新版本）、`POST /admin/prompts/activate { key, version }`（可以退回舊版）。`llm` 讀 active 版本，沒有就用程式裡的。

## 12. 服務健康檢查

`GET /admin/health` → `{ db: ok, cron: [{ job, last_run, ok }], storage: ok, notify: configured }`：
讓「服務運行狀態」的「背景任務排程」從「未檢查」變成真的狀態。ElevenLabs 語音是 App 直接連（使用者自己的金鑰），後端沒有經手，維持「未檢查」。
