# 家裡的錄音室（餘溫 · 翻唱最佳品質）

在你的 **Windows 電腦（NVIDIA 顯示卡）** 上，把一首歌「換成 TA 的聲音」：

> 歌檔 →（電腦）分離人聲和伴奏 → 人聲換成 TA 的聲音 → 混回伴奏 → 回到 iPhone 播

**電腦不用一直開著，iPhone 也不用裝任何東西。** iPhone 上的餘溫和電腦之間，是透過你自己 Supabase 專案裡的一個「**雲端信箱**」：

1. 在 iPhone 的餘溫選好歌、選好角色，按送出：歌和 TA 的參考音放進信箱。
2. 電腦**哪天開機**、錄音室開著，就會自己去信箱拿，做好放回信箱。
3. 你下次打開餘溫，就看得到「做好了」，按播放、存起來。

電腦很少開也沒關係：信箱會等（最多 7 天）。在 iPhone 上直接用 ElevenLabs 翻唱的「雲端」做法還在做；現在可以先在餘溫的「試唱實驗」聽聽 TA 換聲唱起來怎麼樣（用的是實驗自己的歌，不是你選的歌）。
你也可以直接坐在電腦前，用瀏覽器的「錄音室頁面」選歌做；做好的同樣可以放進信箱，iPhone 拿得到。

做好的歌**只給你自己聽**：只存在你的 iPhone（或電腦的暫存資料夾），不能分享、不能下載；信箱裡的檔案存好就刪、7 天後全部刪。

- 換聲：**Seed-VC** 的 44.1 kHz 歌聲模型（零樣本：用 TA 念的一段約 20 秒的參考音，不用訓練）。你有自己的 **RVC** 模型也可以用。
- 分離：**audio-separator** 的 RoFormer 模型（就是 UVR 裡人聲最乾淨的那一類）。
- 這些第三方程式都是安裝時才下載到你的電腦，不在餘溫的網站裡（授權見 [THIRD_PARTY.md](THIRD_PARTY.md)）。

---

## 需要什麼

| | |
|---|---|
| 電腦 | Windows 10 或 11（64 位元） |
| 顯示卡 | NVIDIA，顯示卡記憶體 **6 GB 以上比較穩**（4 GB 可以試，會自動用省記憶體模式） |
| 硬碟 | 至少 15 GB，建議 25 GB |
| 網路 | 第一次安裝要下載 8–12 GB |
| 帳號 | 你的**餘溫帳號**（email）；電腦和 iPhone 用同一個 |
| iPhone | 什麼都不用裝 |
| 時間 | 架信箱 5–10 分鐘＋安裝 30–60 分鐘（大多在下載，可以去做別的事） |

---

## 第 1 步：架好雲端信箱（只做一次，約 5–10 分鐘）

信箱放在餘溫用的 Supabase 專案裡（`lsgxrixqabdtlabjqyuz`）。**建議用電腦的瀏覽器做**（要複製整個檔案貼上，iPad 上手動選取很容易漏掉頭尾）。

> **怎麼一次複製整個檔案**：在 GitHub 的檔案頁，程式碼框右上角有一個「兩個方框」的圖示（滑鼠移上去寫 **Copy raw file**），按一下就把整個檔案複製好了，不用自己選取。

1. 打開 [Supabase 後台](https://supabase.com/dashboard)，登入，點餘溫的專案。
2. **建表**：左邊的 **SQL Editor** → 右上 **New query** → 打開 [`supabase/functions/studio/setup.sql`](../../supabase/functions/studio/setup.sql)，按右上角的〔**Copy raw file**〕（兩個方框的圖示）整個複製，回到 Supabase 貼上 → 右下 **Run**。看到 `Success. No rows returned` 就好。
3. **部署信箱函式**：左邊的 **Edge Functions** → **Deploy a new function** → **Via Editor**
   - 名稱填 `studio`
   - 打開 [`supabase/functions/studio/index.ts`](../../supabase/functions/studio/index.ts)，按右上角的〔**Copy raw file**〕整個複製（大約 570 行，第一行是 `// 餘溫 WARMTH OS`、最後一行是 `}`），回到 Supabase 先把編輯器裡原本的範例全部刪掉，再貼上
   - 按 **Deploy function**
4. 部署好後，在函式的頁面打開 **Details**（或 Settings），把 **Enforce JWT Verification**（驗證 JWT）**關掉**，存檔。登入會在函式裡自己檢查。
5. **設定誰能用**：左邊 **Edge Functions** → **Secrets**（或 Manage secrets）→ 新增一個：
   - Name（名字）填 `STUDIO_USERS`
   - Value（值）填**你登入餘溫的 email**
   - 按 **Save**。不用重新部署。

   為什麼要這一步：餘溫的網站開放註冊，只檢查「有沒有登入」的話，陌生人註冊一個帳號也能把檔案塞進你的 Supabase、把免費額度用光。設了之後，只有這個 email 的帳號能用信箱；沒設的話信箱什麼都不收。
6. **檢查**：用瀏覽器打開 <https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/studio>，看到 `"ready":true` 就好了。
   - 看到 `"code":"no_table"`：第 2 步沒有跑成功，再跑一次。
   - 看到 `"code":"no_users"`：第 5 步的 `STUDIO_USERS` 還沒存好。
   - 找不到（404）：第 3 步的名稱不是 `studio`，或還沒部署好。

> 除了 `STUDIO_USERS` 之外不用設定任何金鑰。信箱只有你的餘溫帳號讀得到（每次都確認登入）；表和檔案夾都是私人的。

---

## 第 2 步：在電腦上安裝錄音室

1. 按鍵盤的 **Windows 鍵**，打 `PowerShell`，點「**Windows PowerShell**」（不用「以系統管理員身分執行」）。
2. 複製下面**整行**，在藍色視窗裡**按滑鼠右鍵**（就會貼上），再按 **Enter**：

```powershell
iwr https://watermelon0307.github.io/tools/pc-studio/install.ps1 -UseBasicParsing -OutFile $env:TEMP\warmth-studio-install.ps1; powershell -NoProfile -ExecutionPolicy Bypass -File $env:TEMP\warmth-studio-install.ps1
```

3. 它會一步一步做（共 8 步），全部裝在 `%LOCALAPPDATA%\WarmthStudio`：
   1. 檢查 Windows、顯示卡驅動（會自己挑對的 CUDA 版本）、硬碟空間
   2. 放好錄音室的程式
   3. 下載工具（uv、ffmpeg）
   4. 裝 Python 和錄音室伺服器、人聲分離
   5. 裝 Seed-VC
   6. RVC（選用）
   7. **下載模型並試跑**（最久的一步）
   8. 桌面捷徑
4. 最後會問兩個問題：
   - 「要不要開機後自動啟動錄音室？」→ **建議打 `Y` 按 Enter**：電腦一開機錄音室就在，iPhone 放進信箱的歌會自己做。不要就直接按 Enter。
   - 「現在就啟動錄音室嗎？」→ 直接按 Enter。

**想用自己的 RVC 模型**：把上面那行最後加上 ` -WithRVC`（前面有一個空格）再執行。

**顯示卡驅動太舊**時安裝會停下來，告訴你去 `https://www.nvidia.com/zh-tw/drivers/` 更新；更新、重開機後再貼一次那一行就好。

---

## 第 3 步：第一次啟動，登入一次

1. 雙擊桌面的「**餘溫錄音室**」。會開一個黑色視窗——**這個視窗開著，錄音室才在工作**（可以縮小，不要關）。
2. 瀏覽器會自動打開「**錄音室頁面**」（`http://127.0.0.1:9011/`，只有這台電腦打得開）。
   - 如果頁面問「配對碼」：看黑色視窗裡「配對碼」那一行（像 `K7QM-2XPR-9HDT`），輸入後按〔進入錄音室〕。
3. 在頁面右邊的「**雲端信箱**」：
   - 輸入你的**餘溫帳號 email** 和**密碼** →〔登入〕。
   - 沒有設密碼（平常用驗證碼登入）：按〔寄驗證碼〕→〔寄驗證碼到信箱〕→ 到 email 找 6 位數的碼，填進去 →〔登入〕。
4. 看到綠點和「**已登入**」「上次看信箱：剛剛」就好了。
   右下角「這台電腦」的顯示卡、分離人聲、Seed-VC 都是綠點，就表示模型準備好了。

> 登入只要做一次，只存在這台電腦（用 Windows 的加密存起來）。之後每次開機、錄音室啟動，就會自己每 15 秒去信箱看一次。

---

## 第 4 步：在 iPhone 上做一首翻唱

在 iPhone 的餘溫裡：**設定 → 語音 → 捲到最下面「唱歌實驗」→〔家裡的錄音室〕**（試唱實驗頁面最下面也有一顆〔家裡的錄音室〕）。
用 Safari 分頁開餘溫的話，也可以直接打開 `https://watermelon0307.github.io/?pcstudio`。
要用你登入的餘溫帳號（不是示範帳號），而且跟電腦上登入的是同一個。

最上面會老實寫電腦現在的狀態：「**家裡的電腦開著**」、「**電腦上次開機：3 天前**」，或「還沒有電腦來過信箱」。

1. 〔**選一首歌**〕：從「檔案」App 選（mp3、m4a、wav、flac…，最大 50 MB）。Apple Music、Spotify 裡的歌拿不到檔案（有保護）。
2. **選角色**：列出有雲端聲音（ElevenLabs）的角色。
   第一次會用 TA 的聲音念一段約 20 秒的話當「參考音」（大約 100 credits，只做一次，之後重用）。可以先按〔聽〕。
3. **原唱是男生還是女生**：餘溫會照 TA 的性別建議移調。
   - TA 是男生、原唱是女生 → 建議「降一個八度」
   - TA 是女生、原唱是男生 → 建議「升一個八度」
   - 不確定 → 選「讓電腦聽」，電腦會比較原唱和 TA 的音高自己決定
   - 也可以自己用 −／＋ 調；不是 12 的倍數時，伴奏也會一起移調
4. 勾「**只供個人聆聽**」（做好的歌只存在這台裝置、不分享、不下載）。
5. 按〔**先試聽 30 秒**〕（電腦沒開時按鈕寫〔放進信箱：試聽 30 秒〕）。
   - **電腦開著**：幾秒內就開始做，畫面上看得到「分離 → 換聲 → 混音」。
   - **電腦沒開**：畫面寫「**在信箱裡，等電腦開機**」。可以關掉，等電腦開機做完，下次打開這裡就聽得到。
6. 做好了：按播放聽聽看。喜歡就〔**存起來**〕（存進「TA 的聲音版」，只在這台裝置；信箱裡的檔案同時刪掉），再按〔**做整首**〕。

「**信箱裡**」那一欄會列出所有還在信箱的工作：等電腦開機、電腦正在做、做好了、沒做成（附原因），電腦上做的也在。按左邊的圓鈕看進度或聽，按右邊的垃圾桶取消或刪掉。

**大概要多久**（估計，實際看顯示卡）：30 秒試聽約 1–3 分鐘；一首 4 分鐘的歌約 5–15 分鐘。

---

## 在電腦上直接做（不用 iPhone）

錄音室頁面（`http://127.0.0.1:9011/`）左邊的「**做一首**」：

1. 選一首歌（或把檔案拖進來）。
2. 「TA 的聲音」：iPhone 送過一次翻唱之後，TA 的參考音就會留在電腦上，直接點選；也可以〔用自己的參考音檔〕（10–30 秒、只有一個人在說話或清唱）。
3. 移調（−八度、−、＋、＋八度），或勾「讓電腦…自己決定」。
4. 勾「**只供個人聆聽**」；要讓 iPhone 也拿得到，再勾「**做好放進雲端信箱**」。
5. 〔先試聽 30 秒〕或〔做整首〕。做好可以聽「混好的／只有人聲／只有伴奏」；頁面不提供下載，電腦上的檔案幾小時後自動刪掉。

---

## 常見問題

### iPhone 上一直寫「在信箱裡，等電腦開機」
1. 電腦有開機、**沒有睡著**，桌面的黑色視窗（餘溫錄音室）**開著**。
2. 錄音室頁面右邊的「雲端信箱」是綠點、寫「已登入」。如果寫「**登入過期了**」或「還沒登入」，照第 3 步再登入一次。
3. 「雲端信箱」底下有黃色的字：照那段字做（常見的是信箱還沒架好，回到第 1 步）。
4. 按〔現在去信箱看看〕，不用等 15 秒。

### iPhone 顯示「要先登入餘溫帳號」
信箱只認你的餘溫帳號：在 iPhone 的餘溫登入（不是示範帳號），而且跟電腦上登入的是**同一個** email。

### iPhone 或電腦顯示「雲端信箱還沒架好」
回到第 1 步：SQL 有沒有跑成功、函式名稱是不是 `studio`、JWT 驗證有沒有關掉。用瀏覽器打開 <https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/studio> 看是不是 `"ready":true`。

### 顯示「連不上雲端信箱」
那一台（iPhone 或電腦）現在沒有網路，或 Supabase 暫時有問題。等網路好了再試；電腦這邊會自己重試，不用重開。一直不行的話，到 Supabase 後台 → Edge Functions → `studio` → **Logs** 看看。

### 電腦上寫「登入過期了」
很久沒開機、或你在別的地方改了密碼／登出所有裝置，電腦的登入就會失效。在錄音室頁面再登入一次就好，信箱裡的工作不會不見。

### 防火牆跳出「Windows 安全性警訊」
錄音室只在這台電腦內部聽（127.0.0.1），跟 iPhone 之間是經過雲端信箱，**不需要開任何防火牆**。按〔取消〕就好，不影響。

### 電腦會睡著
電腦睡著時錄音室就不會去信箱拿歌。錄音室**正在做歌時**會自己讓電腦保持清醒，做完就放開；但閒著的時候，Windows 照你的設定睡。
想讓它在你開著電腦的時候一直接歌：**設定 → 系統 → 電源與電池**（Windows 10 是「電源與睡眠」）→「接上電源時，讓裝置進入睡眠」改長一點或「**永不**」。螢幕關掉沒關係。
做到一半電腦睡著或關機：信箱 20 分鐘後會把那首放回排隊，下次開機重做（最多三次）。

### 顯示「顯示卡記憶體不夠」
1. 關掉遊戲、其他 AI 程式、開很多影片的瀏覽器，再送一次。
2. 顯示卡記憶體 6 GB 以下時錄音室會自動用「省記憶體」模式；也可以強制打開：用記事本打開 `%LOCALAPPDATA%\WarmthStudio\studio.json`，把 `"low_vram": "auto"` 改成 `"low_vram": "on"`，存檔後重新啟動錄音室。
3. 先做 30 秒試聽：比整首省很多記憶體。

### 錄音室頁面問「配對碼」
配對碼只是保護這台電腦上的頁面（別的程式、別的網站不能叫錄音室做事）。看黑色視窗裡的「配對碼」那一行輸入就好。要換一個：頁面右下〔重設配對碼〕，或雙擊 `%LOCALAPPDATA%\WarmthStudio\app` 裡的「**重設配對碼.bat**」（之後要重新啟動錄音室）。

### 安裝到一半失敗
大多是網路斷掉：**重新貼一次第 2 步那一行**，已經裝好的部分會跳過。還是失敗的話，把 `%LOCALAPPDATA%\WarmthStudio\install-log.txt` 傳給 Claude。
做歌失敗時，電腦上的 `%LOCALAPPDATA%\WarmthStudio\last-error.txt` 有詳細原因。

### 用自己的 RVC 模型
1. 安裝時加 ` -WithRVC`（見第 2 步）。
2. 在 `%LOCALAPPDATA%\WarmthStudio\rvc-models\` 裡為每個模型開一個資料夾（資料夾名字就是模型名字），放進 `.pth`（必要）和 `.index`（有的話）。
3. 重新啟動錄音室；錄音室頁面和 iPhone 的「誰來唱」都會多出這個模型（iPhone 要等電腦下一次去信箱）。

### 更新、移除
- **更新**：重新貼一次第 2 步那一行。
- **移除**：
  1. 關掉黑色視窗。
  2. 刪掉資料夾 `%LOCALAPPDATA%\WarmthStudio`（登入資料也在裡面）、桌面的「餘溫錄音室」捷徑；按 Windows 鍵＋R 輸入 `shell:startup`，刪掉裡面的「餘溫錄音室」。
  3. 信箱不想用了：Supabase → Edge Functions 刪掉 `studio`；SQL Editor 執行 `drop table public.studio_jobs; drop table public.studio_pcs;`；Storage 刪掉 `studio` 檔案夾。

### 隱私
- 歌和 TA 的參考音只放進**你自己的 Supabase**（私人 Storage，只有你的帳號讀得到，傳輸都是 https），再由**你自己的電腦**拿去做。電腦做完就刪掉歌和參考音；做好的歌在 iPhone 存好就刪；不管怎樣，信箱 7 天後全部刪。
- 電腦上：工作檔做完就只留結果、放回信箱後立刻刪（電腦上直接做的，最多留 6 小時）；錄音室重開也會清掉。TA 的參考音會留一份在 `%LOCALAPPDATA%\WarmthStudio\refs`，給錄音室頁面重用（錄音室頁面可以聽；要刪就刪那個資料夾）。
- 參考音是用 TA 的 ElevenLabs 聲音（你自己做的聲音）念出來的；只在你的電腦和你自己的信箱裡、只給你自己聽。
- 有一件事先讓你知道：參考音是 ElevenLabs 做出來的聲音，拿它去給別的換聲程式（Seed-VC、RVC）當參考，ElevenLabs 的使用條款怎麼看，我們還沒查證到原文。所以只建議自己聽、不要外流。

---

## 給工程師

```
supabase/functions/studio/
  index.ts             雲端信箱（Edge Function）：登入確認、只碰自己的資料、簽名網址、清理、電腦心跳與拿工作
  setup.sql            studio_jobs、studio_pcs（RLS 開、沒有政策）、私人 bucket studio
tools/pc-studio/
  server.py            FastAPI：本機 API（只給本機頁面：Host／Origin／配對碼）、排隊、工作檔
  cloudbox.py          電腦端的信箱：餘溫帳號登入（GoTrue；DPAPI 加密存）、背景輪詢、拿工作、回報進度、放回結果
  pipeline.py          ffmpeg 解碼／切片／移調／AAC、numpy 混音與音高估計、子程序執行與進度解析
  web/                 錄音室頁面（index.html、app.js、app.css）
  engines/separate.py  audio-separator（studio 環境）
  engines/rvc_convert.py  infer-rvc-python（rvc 環境，選用）
  engines/fake.py      假引擎（測試）
  install.ps1 / start-studio.ps1 / 啟動錄音室.bat / 重設配對碼.bat
  tests/               pytest（假引擎，不需要顯示卡；test_cloud.py 用 Node 起假 Supabase 跑真的 index.ts）
  cloud-test/          fake-supabase.mjs（假的 Auth／PostgREST／Storage＋真的函式）、studio.test.mjs
```

信箱的介面見 [supabase/functions/studio/README.md](../../supabase/functions/studio/README.md)。

下載核對（install.ps1）：uv 的 zip 跟官方 release 附的 SHA-256 比（寫死在腳本裡）；Seed-VC 是固定 commit 的 zip，GitHub 打包的 zip 不保證每次位元組一樣，所以核對裡面 `inference.py` 的 SHA-256；ffmpeg 兩個來源（gyan.dev `release-essentials`、BtbN `latest`）都是會更新的最新版，沒辦法事先寫死，只跟來源自己附的 `.sha256` 比（防下載壞掉，不防來源本身被換掉），拿不到核對碼時會在畫面上說「沒有核對」。不再用 `irm … | iex` 的備用安裝。
本機 API 的配對碼：帶了 Authorization 卻錯的，一分鐘超過 30 次就回 `slow_down`；對的配對碼一律放行；沒帶的不算次數（別的網站放一張指向 127.0.0.1 的圖，不會把她的頁面鎖住）。

本機 API（只聽 127.0.0.1；Host 必須是 127.0.0.1／localhost；帶 Origin 就必須是 `http://127.0.0.1:9011`；每個請求帶 `Authorization: Bearer <配對碼>`，頁面本身的 `/`、`/app.js`、`/app.css` 除外）：

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET | `/health` | 版本、顯示卡、各引擎是否就緒、排隊、上限、`account`（登入狀態）、`cloud`（上次去信箱、錯誤、拿了幾首） |
| POST | `/jobs` | multipart：`song`、`reference` 或 `refChar`、`semitones`（−12..12 或 `auto`）、`mode`（`preview`／`full`）、`previewStart`、`engine`（`seedvc`／`rvc`）、`rvcModel`、`title`、`steps`、`private=1`（必填）、`share=1`（放進信箱）→ 202 |
| GET | `/jobs`、`/jobs/{id}` | 進度：`state`、`stage`、`stages[]`、`queuePos`、`stageProgress`、`eta`、`error{code,msg}`、`origin`（`local`／`phone`）、`cloud{state}` |
| GET | `/jobs/{id}/result?part=mix\|vocals\|inst` | AAC（`audio/mp4`） |
| DELETE | `/jobs/{id}` | 取消（結束子程序）並刪檔；iPhone 送來的會告訴信箱「在電腦上取消了」 |
| DELETE | `/cache` | 清掉分離暫存 |
| GET／POST | `/account`、`/account/login`、`/account/code`、`/account/verify`、`/account/logout` | 餘溫帳號（雲端信箱用） |
| POST | `/cloud/check` | 現在就去信箱看一次 |
| GET／DELETE | `/refs`、`/refs/{charId}/audio`、`/refs/{charId}` | iPhone 傳來過的參考音 |
| POST | `/token/reset`、`/clear` | 重設配對碼；清掉做好的工作與暫存 |

設定（`%LOCALAPPDATA%\WarmthStudio\studio.json`，或環境變數）：`cloud`（`STUDIO_CLOUD`）、`cloud_poll_seconds`、`supabase_url`（`STUDIO_SUPABASE_URL`）、`supabase_key`（`STUDIO_SUPABASE_KEY`）、`cloud_url`（`STUDIO_CLOUD_URL`）、`low_vram`、`max_minutes`、`job_ttl_hours`…

錯誤代碼：`token`、`origin`、`not_local`、`private`、`slow_down`、`queue_full`、`too_big`、`not_ready`、`no_ref`、`decode`、`too_long`、`ref_short`、`ref_bad`、`vram`、`ram`、`disk`、`timeout`、`engine_missing`、`engine_failed`、`rvc_missing`、`internal`；信箱回報給 iPhone 的另有 `canceled_pc`、`stale`、`restart`、`upload`。

測試（任何電腦，需要 ffmpeg；信箱的測試要 Node 22 以上）：

```bash
cd tools/pc-studio
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-server.txt httpx pytest
python -m pytest -q tests
node --experimental-strip-types --test cloud-test/studio.test.mjs
node --experimental-strip-types cloud-test/fake-supabase.mjs --port 9015 &          # 假 Supabase
STUDIO_ENGINE=fake STUDIO_SUPABASE_URL=http://127.0.0.1:9015 STUDIO_SUPABASE_KEY=sb_publishable_test python server.py --open   # 假引擎錄音室
```
