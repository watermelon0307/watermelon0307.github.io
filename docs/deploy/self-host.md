# 把《餘溫》整套搬到自己的伺服器

> **切換前雲端照常運作，隨時可退回。**（Supabase 雲端＋github.io 網站都不受影響，這份說明的每一步都不會動到雲端。）
> 自架好之後會多一個新網址（`https://<機器名>.<你的 tailnet>.ts.net`），舊網址 `https://watermelon0307.github.io` 還是連雲端，兩邊各自獨立。

這份是給「會打開終端機、貼一行指令、照提示按」的人看的。遇到看不懂的畫面，**截圖給幫你的人就好**——所有腳本都不會在畫面上印出密碼。

---

## 0. 會裝好什麼

| 東西 | 原本在哪 | 搬到伺服器後 |
| --- | --- | --- |
| 網站（這個倉庫的 main 分支） | GitHub Pages | 伺服器上的 Caddy 直接提供，`sudo warmth update` 一鍵更新 |
| 後端：登入、資料庫、檔案、Edge Functions（llm 等全部 12 支） | Supabase 雲端 | 自架 Supabase（官方 Docker 版，版本釘在 `self-hosted/v0.8.6`） |
| 音樂伺服器（ncm_web） | 家裡的電腦 | 伺服器上的容器 |
| 對外網址 | — | Tailscale Funnel 給的 `https://<機器名>.<tailnet>.ts.net` |

同一個網址用「路徑」分開：

- `https://…ts.net/` → 網站
- `https://…ts.net/sb/…` → 自架 Supabase（登入 `/sb/auth/v1`、資料 `/sb/rest/v1`、即時 `/sb/realtime/v1`、檔案 `/sb/storage/v1`、函式 `/sb/functions/v1`）
- `https://…ts.net/music/…` → 音樂伺服器

> 為什麼用路徑、不用 Funnel 的 8443／10000 埠：同一個網址＝同一個來源，瀏覽器不用處理跨網域（登入的 Cookie／CORS 最單純），而且有些公司、學校、手機網路會擋非 443 的埠。實測登入的驗證信連結、檔案網址、即時連線（WebSocket）在 `/sb` 底下都正常。

從新網址打開網站時，網站會自動改連自架後端（伺服器產生一份自己的 `yowen-auth-config.js` 蓋過倉庫裡的）；**github.io 讀的是倉庫原本的檔案，照舊連雲端**，所以不會改壞現在線上的設定。

## 1. 先準備好（約 10 分鐘）

1. **伺服器**：Ubuntu 24.04 x64，至少 4GB 記憶體、20GB 空間（建議 8GB／50GB）。只要 SSH 連得進去就好，其他埠不用開。
2. **SSH 登入資訊**：服務商給的 IP、SSH 埠號、root 密碼（或金鑰）。
3. **Tailscale 帳號**：跟家裡音樂伺服器用的同一個。
4. **官方對話服務的三個值**（雲端 Supabase → Edge Functions → Secrets 裡的那三個；後台看不到原本的值，要回模型服務商的網站複製）：
   - `WARMTH_LLM_BASE`：上游網址，例如 `https://api.deepseek.com/v1`
   - `WARMTH_LLM_KEY`：上游的 API 金鑰
   - `WARMTH_MODEL_BASIC`：模型名稱
5. **寄信服務（SMTP）的帳號密碼**：跟雲端 Supabase 用的同一家（例如 Resend）。註冊、驗證碼登入、忘記密碼都靠它寄信。到寄信服務的網站拿。
6. （選用）營運後台管理員代碼 `WARMTH_ADMIN_TOKEN`、語音、推播等其他秘密——跟雲端 Secrets 同名，之後隨時可以補。

> **秘密只在伺服器的終端機裡輸入**（輸入時畫面不顯示），不要貼到聊天、不要截圖、不要寫進 GitHub。

## 2. 登入伺服器

在**你自己的電腦**打開終端機：

- Mac：按 ⌘＋空白鍵，輸入「終端機」或「Terminal」。
- Windows 10／11：開始選單搜尋「PowerShell」。

輸入（把 `埠號`、`IP` 換成服務商給的；**這兩個不要貼到公開的地方**）：

```
ssh root@IP -p 埠號
```

第一次會問 `Are you sure you want to continue connecting`，打 `yes` 按 Enter，再輸入 root 密碼（打字時畫面不會動，是正常的）。看到 `root@…:~#` 就是進去了。

## 3. 貼一行指令安裝（30～60 分鐘，大部分時間在下載）

```
curl -fsSL https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/main/deploy/server/install.sh | sudo bash
```

它會一步一步印出【第 N 步／共 10 步】，中途會請你做三件事：

1. **Docker 映像加速**（第 4 步）：如果它說「Docker Hub 連不上」，直接按 Enter 選 1（自動挑能用的加速站）。
2. **Tailscale 登入**（第 5 步）：畫面會出現一個 `https://login.tailscale.com/a/…` 網址。**用你自己電腦或手機的瀏覽器打開它**，登入 Tailscale（跟家裡音樂伺服器同一個帳號）、按 Connect，然後回到終端機等它自己繼續。
3. **輸入秘密**（第 7 步）：照提示輸入第 1 節準備的值。畫面不會顯示你輸入的東西，貼上後直接按 Enter。不知道的先按 Enter 跳過，之後用 `sudo warmth secrets` 補。
4. （第 10 步，只有第一次可能出現）如果出現「enable Funnel」的網址，一樣用瀏覽器打開、按同意。

最後看到「**安裝完成！**」和網址就好了。中途失敗的話，看紅色那句「怎麼辦」；修好後**再貼一次同一行指令**，做過的步驟會自動跳過、已產生的金鑰不會換掉。

> 金鑰（資料庫密碼、JWT 金鑰、anon／service key、音樂伺服器的加密金鑰）都是在伺服器上自動產生的，存在 `/opt/warmth/stack/.env`、`/opt/warmth/config/`（只有 root 讀得到）。

## 4. 確認成功

```
sudo warmth status
```

全部 ✓ 就是好了。接著用**手機的行動網路**（不要連 Wi-Fi，確認外面真的連得到）打開安裝最後印出的網址：

1. 網站打得開。
2. 註冊一個測試帳號（會收到六位數驗證碼的信；沒設寄信服務的話會直接通過）。
3. 跟角色聊一句（用官方對話服務）——回得出來就代表 Edge Functions、資料庫、模型金鑰都通了。
4. 打開音樂，搜尋一首歌（伺服器在中國，網易雲比在海外好拿到播放地址）。

## 5. 把雲端的帳號和資料搬過來

### 5.1 先試跑（只檢查，不寫入）

```
sudo warmth migrate --check
```

它會問：

1. **雲端資料庫連線字串**：雲端 Supabase 後台 → 你的專案 → 上方「**Connect**」→ Connection String → Method 選「**Session pooler**」→ 複製那串 `postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-….pooler.supabase.com:5432/postgres`。
   （一定要選 Session pooler：伺服器在中國，連不到只有 IPv6 的直連位址。）
2. **雲端資料庫密碼**：Project Settings → Database。忘了可以在那裡按「Reset database password」重設（網站不受影響；GitHub 的 `SUPABASE_DB_PASSWORD` secret 記得一起換）。
3. **雲端的 service key**（搬檔案用）：Project Settings → API Keys →「Legacy API Keys」分頁的 `service_role`（按 Reveal 再複製），或新版 Secret keys 的 `sb_secret_…`。這把權限很大，只在伺服器終端機裡貼。

試跑會真的把資料抓下來、在自架資料庫裡完整匯入一次，最後「復原」，所以什麼都沒寫入；它也會試下載一個檔案確認 service key 對不對。沒有紅色的錯誤就可以正式搬。

### 5.2 正式搬

```
sudo warmth migrate
```

- 匯入前會**自動備份自架資料庫**（`/opt/warmth/backups/premigrate-…dump`）。
- 會搬：`public` 全部資料表、`auth` 的使用者帳號（郵箱、**密碼雜湊**、第三方登入綁定）、`storage` 的檔案夾設定，以及檔案本身（雲端存檔、錄音室歌檔…，用 service key 一個一個下載再上傳；中斷了再跑一次會接著搬，已搬的跳過）。
- 匯入是一個交易：中途出錯就整個不算數。
- 搬完每張表的筆數會跟雲端比對。
- **大家用原本的郵箱和密碼登入新網址就可以**（因為是新網址、新的金鑰，每個人要重新登入一次）。
- 雲端只讀不寫；搬完雲端照常運作。之後雲端如果又有新資料，再跑一次 `sudo warmth migrate` 會用雲端最新狀態整份取代。

## 6. 切換、退回

**切換**＝告訴大家改用新網址（或把 App、捷徑裡的網址換掉）。建議順序：

1. 公告「幾點到幾點維護」，這段時間先不要在舊網址操作。
2. `sudo warmth migrate`（搬最新的資料）。
3. 公告新網址。舊網址 github.io 可以繼續開著當備用（它連的是雲端）。

**要讓 github.io 也改用伺服器的音樂**（選用）：把倉庫 `ncm_web/public-config.js` 的 `apiBase` 改成 `https://<你的網址>/music`。音樂伺服器已經允許 github.io 呼叫。

**退回雲端**：什麼都不用改——github.io 一直連著雲端。告訴大家回舊網址就好。注意：切換後在新網址產生的新帳號、新聊天不會自動回到雲端。
**退回搬家前的自架資料庫**：`sudo warmth backup --list` 找 `premigrate-` 開頭的檔案，`sudo warmth restore <檔名>`。

## 7. 日常

| 想做的事 | 指令 |
| --- | --- |
| 檢查狀態 | `sudo warmth status` |
| 更新到 GitHub 最新版（網站、函式、資料庫結構；會先備份） | `sudo warmth update` |
| 改秘密（模型金鑰、寄信密碼…） | `sudo warmth secrets` |
| 立刻備份 | `sudo warmth backup`（每天 03:17 自動備份，保留 7 天，在 `/opt/warmth/backups/`；搬家、更新、還原前自動做的備份留 30 天） |
| 看備份／還原 | `sudo warmth backup --list`、`sudo warmth restore <檔名>`（還原前會自動再備份一次現在的狀態；只還原資料庫，上傳的檔案另外打包在 `storage-….tar.gz`） |
| 服務怪怪的 | `sudo warmth restart`，再 `sudo warmth status` |
| 看某個服務的紀錄 | `sudo warmth logs functions`（也可以是 db、auth、rest、storage、web、ncm） |
| 打開資料庫後台（Supabase Studio） | `sudo warmth dashboard` 會教你用 SSH 通道打開（後台不對外開放） |

**備份只在這台伺服器上**：硬碟壞了會一起不見。重要的話，偶爾在自己電腦執行一次（下載最新的備份）：

```
scp -P 埠號 'root@IP:/opt/warmth/backups/db-*.dump' .
```

## 8. 中國網路的特別說明

- **Docker Hub、ghcr.io**（映像下載）在中國大多連不上。安裝程式會自動偵測，讓你選「自動挑公開加速站」或「輸入自己的加速網址」（例如雲服務商給的）。公開加速站常常換，失效時重新執行並指定：
  `curl -fsSL …/install.sh | sudo REGISTRY_MIRRORS=https://你的加速網址 bash`
  圖片縮圖服務（ghcr.io）連不上時會自動改用 DaoCloud 的鏡像。
- **GitHub**（下載倉庫、`warmth update`）可能很慢或失敗：加上 GitHub 加速前綴，例如
  `curl -fsSL https://ghfast.top/https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/main/deploy/server/install.sh | sudo GH_PROXY=https://ghfast.top/ bash`
  更新時：`sudo GH_PROXY=https://ghfast.top/ warmth update`（設一次之後會記住）。加速網站也會變動，都不行的話請幫你的人在自己電腦 `git clone` 後用 `scp -r` 傳到伺服器的 `/opt/warmth/app`，再執行 `sudo WARMTH_STAGE=2 bash /opt/warmth/app/deploy/server/install.sh`。
- **Ubuntu 軟體來源**連不上時，安裝程式會問要不要換成阿里雲的鏡像（會先備份原本的設定）。
- **npm、deno**：Edge Functions 不需要從網路下載任何套件（總機改寫成只用內建功能，見 `deploy/server/functions-main/index.ts`），所以不受影響。
- **Tailscale 裝不起來**：多半是暫時連不到 tailscale.com，過幾分鐘再貼一次安裝指令。

## 9. 已知限制與風險

- **Tailscale Funnel 的連線品質**：外面的人連到 `*.ts.net`，流量會先到 Tailscale 在海外的中繼，再回到西安的伺服器。在中國大陸可能比較慢、偶爾斷線，也有被干擾的可能；海外使用者反而比較順。
- **頻寬 30Mbps**：網站第一次打開要下載幾十 MB（3D、Live2D 等），同時很多新使用者會互相搶頻寬；之後瀏覽器有快取就快很多。大檔案（音樂、存檔）也走同一條。
- **Funnel 只開 443**：所以全部走同一個網址的不同路徑。
- **手機號登入（簡訊）自架版先關著**（雲端也還沒開）。
- **付款通知網址**：如果之後接了 Stripe／支付寶／微信支付，它們後台填的通知網址要改成 `https://<你的網址>/sb/functions/v1/llm/…`。
- **推播**：要沿用雲端的 VAPID 金鑰（`sudo warmth secrets` 的選填項目），已訂閱的手機才收得到。
- **大家要重新登入一次**；音樂也要重新掃碼登入一次（加密金鑰是新的）。
- **這不是 ICP 備案的網址**：`ts.net` 是 Tailscale 的網域，在中國可以用，但不保證長期穩定。
- 自架就要自己顧：硬碟、備份、更新（`sudo warmth update`）。Supabase 官方 Docker 版是社群支援的。

## 10. 給幫忙的工程師

- 檔案都在 `deploy/server/`：
  - `install.sh`（一鍵安裝，可重跑；`WARMTH_MODE=update` 是更新模式）、`update.sh`、`status.sh`、`backup.sh`（含 restore）、`migrate-data.sh`＋`storage_copy.py`、`secrets.sh`、`apply-migrations.sh`、`warmth.sh`（`/usr/local/bin/warmth`）、`lib.sh`
  - `supabase/`：官方 `supabase/supabase` 倉庫 `docker/` 在 tag `self-hosted/v0.8.6` 的檔案（Apache-2.0；只把官方示範金鑰換成佔位字，見該資料夾的 README）；`compose.warmth.yml` 是疊在上面的設定
  - `functions-main/index.ts`：Edge Functions 總機。官方的 `VERIFY_JWT` 是全域開關；這裡只對 `VERIFY_JWT_FUNCTIONS`（預設 `mcp`）檢查 JWT，跟 `.github/workflows/backend-deploy.yml` 的 `--no-verify-jwt` 一致；`WARMTH_*` 用 `env_file`（`/opt/warmth/config/functions.env`）帶進函式容器
  - `Caddyfile`：路徑分流；`mail-templates/`：六位數驗證碼信件範本
- 伺服器上的配置：`/opt/warmth/app`（倉庫）、`/opt/warmth/stack`（compose 工作資料夾、`.env`、資料庫與檔案資料）、`/opt/warmth/config`（秘密與伺服器產生的前端設定）、`/opt/warmth/backups`、`/opt/warmth/logs`
- 資料庫遷移紀錄在 `supabase_migrations.schema_migrations`（跟 supabase CLI 同一張表）；`supabase/sql/*.sql`、`supabase/functions/studio/setup.sql` 內容有變才重跑（`push.sql` 的雲端網址會換成內部的 `http://kong:8000`）
- Supabase 閘道只聽 `127.0.0.1:8000`；連線池 Supavisor 關掉（`profiles: [pooler]`）
- 子路徑 `/sb`：`API_EXTERNAL_URL=…/sb/auth/v1`、`SUPABASE_PUBLIC_URL=…/sb`；GoTrue 信件連結的路徑是從網域根目錄算的，所以 `MAILER_URLPATHS_*` 設成 `/sb/auth/v1/verify`
- 搬家匯入時會把 `auth.users` 裡 NULL 的 token 欄位補成空字串（GoTrue 讀到 NULL 會登入失敗）；Supabase Storage 不接受非 ASCII 的檔名，雲端本來就不會有這種檔案
- 測試用的環境變數：`SKIP_TAILSCALE=1 SKIP_SYSTEMD=1 PUBLIC_URL=http://localhost:8080 WARMTH_NONINTERACTIVE=1`
