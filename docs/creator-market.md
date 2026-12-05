# WARMTH CREATOR MARKET · 創作者分潤與財務

2026-12-05 擁有者定案的制度（「09. 最終建議營利制度」＋「05. 創作者會員制度修正版」）。
這份文件說明制度、程式在哪裡、上線前一定要做的事。**目前還沒有接任何真實付款渠道，系統不會收款，也不會自動扣款。**

## 1. 制度

| 項目 | 設定 |
|---|---|
| 渠道費用 | **分潤前先扣除**：可分潤金額＝成交額－渠道費 |
| 平台抽成 | 創作者等級抽成與商品類別抽成**取較低者**，不疊加 |
| 普通創作者 | 平台抽成 35%（創作者 65%） |
| 付費創作者 | 平台抽成 10%–30% |
| 商品售價 | 創作者自己決定 |
| 結算 | T+7 天：成交 7 天後轉為可提現 |
| 最低提現 | ¥50，每天可以申請一次 |
| 提現手續費 | 按實際支付渠道成本（營運付款時填寫） |
| 退款 | 按原訂單比例撤銷渠道費、平台費、創作者收入 |
| 創作者錢包 | 獨立的人民幣收益帳本，**與虹幣完全分開**；虹幣不能提現 |
| 收入明細、帳單匯出 | 免費 |
| 結算明細 | 每一筆都公開成交額、渠道費、平台費、創作者收入 |
| 付費方式 | 明確確認，不自動扣款 |

### 創作者會員等級

| 等級 | 月費 | 創作者分潤 | 平台抽成 |
|---|---|---|---|
| FREE 普通創作者 | ¥0 | 65% | 35% |
| LITE 初級創作者 | ¥29 | 70% | 30% |
| PLUS 進階創作者 | ¥69 | 75% | 25% |
| PRO 專業創作者 | ¥129 | 80% | 20% |
| STUDIO 創作工作室 | ¥299 | 85% | 15% |
| ENTERPRISE 企業創作者 | ¥599 | 90% | 10% |

所有比例都按「扣除渠道費後的可分潤金額」計算。10% 抽成不一定覆蓋全部交易成本，不應對外承諾永久低抽成。

### 商品類別標準抽成

聊天主題、桌面主題、動態頭像框、角色服裝、電子手帳模板、繪畫筆刷 30%；原創角色卡、3D 家具、原創音色、動畫素材、劇本殺劇本、TRPG 劇情模組、大富翁地圖、世界地圖 DLC 25%；Live2D 模型、原創音樂、MCP 工具插件 20%；客製化委託 15%。
與等級抽成取較低的一個。例：普通創作者（35%）賣 Live2D（20%）→ 平台抽 20%。

### 渠道費率（公開費率，實際以簽約為準）

| 渠道 | 費率 | 生效日期 |
|---|---|---|
| iOS 中國大陸 標準／小型企業 | 25%／12% | 2026-03-15 起（之前 30%／15%） |
| iOS 台灣 標準 | 26% | 2026-10-31 起（之前 30%）；符合資格者的優惠費率待確認 |
| iOS 一般市場 標準／小型企業 | 30%／15% | |
| Google Play 標準／首 100 萬美元 | 30%／15% | |
| Google Play 新版費率市場 | 25%–30%（系統預設取 25%） | 依市場 |
| Google Play 新版市場・首 100 萬美元 | 10%＋5%＝15% | |
| 微信網站支付 | 0.6%–1%（系統預設取 1%） | 依商戶合約 |
| 支付寶網站支付 | 0.6% | 依商戶合約 |

簽約後在營運後台「財務中心 → 渠道費率」新增一筆**新的生效日期**；舊訂單照成交當天的費率計算，不受影響。

### 計算方式（範例：¥30、iOS 中國大陸標準 25%、平台 30%）

```
渠道費        ¥30 × 25%            = ¥7.50
可分潤金額    ¥30 − ¥7.50           = ¥22.50
平台服務費    ¥22.50 × 30%         = ¥6.75
創作者收入    ¥22.50 − ¥6.75        = ¥15.75
```

金額一律以「分」整數計算；只有渠道費、平台費各四捨五入一次，創作者收入用減法得出，三者加總永遠等於成交額。

## 2. 程式在哪裡

| 檔案 | 內容 |
|---|---|
| `os/market-settle.js` | 分潤引擎（純函式，網頁與 Node 共用）：費率版本、取低抽成、拆帳、退款、提現規則、盈利試算 |
| `supabase/migrations/20261214_warmth_creator_market.sql` | 資料表、RLS、記帳／退款／提現／營運函式（與上面同一套算法） |
| `os/Creator.html`、`os/creator.js`、`os/creator.css` | 創作者收益頁：待結算／可提現／提現中／已提現、逐筆明細、提現申請、CSV 匯出、規則與單件試算 |
| `ops/finance.js`（掛在 `ops/ops.js` 的「財務中心」分頁） | 營業總覽、渠道費率管理（含歷史版本）、分潤試算器 |
| `tools/market-test/run.js` | 引擎單元測試（含擁有者給的範例數字）：`node tools/market-test/run.js` |
| `tools/market-test/db.sql` | 資料庫測試（本機 Postgres），見 `tools/market-test/README.md` |

入口：錢包（Store）→「準備中 → 創作者計畫」→「分潤規則與試算」；外殼頁名 `Creator`。

### 資料庫重點

- `warmth_market_orders.order_key`＝渠道交易編號（唯一）：同一筆收據重送不會重複入帳，`warmth_entitlements` 也用 `on conflict do nothing`，**不會重複發貨**。
- `warmth_market_refunds.refund_key`＝渠道退款編號（唯一）：退款通知重送不會重複撤銷。全額退款會收回買家的權益。
- `warmth_creator_ledger`：sale（T+7 後可提現）、refund（立刻扣）、withdraw（申請時凍結）、withdraw_back（提現被退回）。餘額由帳本加總得出，不另外存。
- `warmth_creators.is_minor`／`guardian_consent_at`：未成年創作者在營運登記監護人同意之前**不能提現**（資料庫函式擋）。
- 寫入只能透過 SECURITY DEFINER 函式：記帳、退款、營運操作只給 service role；提現申請給登入者本人（函式裡用 `auth.uid()`）。
- 這份 migration 不讀也不寫虹幣。虹幣不在 `channel` 允許清單裡，**不能用來付創作者商品**（要不要開放、怎麼換算，等擁有者決定）。

## 3. 還沒做的（TODO）

1. **支付驗證層**（Edge Function，service role）：收到並驗證收據後才呼叫 `warmth_market_record_sale(...)`、`warmth_market_refund(...)`。
   - iOS：StoreKit 2 交易驗證＋App Store Server Notifications（退款）。`order_key` 用 `originalTransactionId`／`transactionId`。
   - Android：Play Billing 購買驗證（Google Play Developer API）＋Real-time developer notifications（退款）。`order_key` 用 purchase token。
   - 網頁：微信支付／支付寶的非同步通知（驗簽），`order_key` 用渠道交易號。
   - 這些都**還沒寫**。目前 `verified_by` 只允許 `manual` 等值，營運手動登記也要先核對收款。
2. **營運後端端點**：Edge Function「llm」要加
   - `GET /admin/market/overview?from=&to=` → `warmth_admin_market_overview`
   - `POST /admin/market/rates`（channel、label、rate_bp、effective_from、note、source）→ `warmth_admin_channel_rate`
   - 提現處理 `POST /admin/market/withdrawal`（id、status=paid|rejected、fee_fen、note）→ `warmth_admin_withdrawal`
   - 監護人登記 `POST /admin/market/guardian`（creator、is_minor、guardian）→ `warmth_admin_guardian`
   沒有這些端點時，財務中心會照實顯示「後端還沒接上」，試算器照常可用。
3. 創作者會員訂閱（LITE～ENTERPRISE）的購買流程：`warmth_creators.tier`／`tier_until` 目前只由營運或之後的訂閱流程寫入。
4. 商品上架、審核、商品頁：還沒做。

## 4. 上線前一定要確認

- **iOS／Android 的數位商品必須走商店內購**（StoreKit／Play Billing）。角色卡、聊天主題、3D 家具、虹幣、會員訂閱都屬於數位商品；**不能用虹幣充值、外部支付連結或 WebView 繞過商店收費**。不同地區另有例外與替代支付方案，要逐一確認後才能用。
- **稅務**：上面的「稅務預留」只是預算假設，不是應納稅額。營業稅、企業所得稅、創作者收入的扣繳義務與發票，上線前要請會計師依實際的公司註冊地與稅務身分核算。
- **商戶與合約**：實際渠道費率要以簽約為準；支付寶、微信要依商戶類別確認費率。
- **未成年人**：如果由未成年人籌辦，公司設立、支付商戶申請與相關合約都需要監護人協助處理；未成年創作者收款也要依適用規定取得監護人同意。
- 所有試算（創作者收益頁的單件試算、營運後台的分潤試算器）都是**假設值，不是正式報價或法定稅率**，不能直接當成最終淨利。

## 5. 要在 Supabase 執行的 SQL

Supabase 後台 → SQL Editor → 整份貼上 `supabase/migrations/20261214_warmth_creator_market.sql` 執行一次（需要先有 `20261202_warmth_billing.sql`）。可以重複執行，只新增不刪資料。
