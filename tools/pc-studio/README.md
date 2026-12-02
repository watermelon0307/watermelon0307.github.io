# 家裡的錄音室（餘溫 · 翻唱最佳品質）

在你的 **Windows 電腦（NVIDIA 顯示卡）** 上，把一首歌「換成 TA 的聲音」：

> 歌檔 →（電腦）分離人聲和伴奏 → 人聲換成 TA 的聲音 → 混回伴奏 → 傳回 iPhone 播

iPhone 上的餘溫透過 **Tailscale** 找到你的電腦（就是你那份教學說的「Tailscale 負責找得到」）。
做好的歌**只存在你的 iPhone 裡、只給你自己聽**：不能分享、不能下載；電腦上的檔案存好後就刪掉。

- 換聲：**Seed-VC** 的 44.1 kHz 歌聲模型（零樣本：用 TA 念的一段 20 秒參考音，不用訓練）。你有自己的 **RVC** 模型也可以用。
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
| iPhone | 裝 **Tailscale** App，跟電腦登入**同一個帳號** |
| 時間 | 安裝 30–60 分鐘（大多在下載，可以去做別的事） |

---

## 第 1 步：兩邊都裝好 Tailscale

**電腦**（已經照你的教學裝過就跳過）
1. 用瀏覽器打開 `https://tailscale.com/download/windows`，下載、安裝。
2. 螢幕右下角（時鐘旁邊，可能要先按 **^** 小箭頭）會出現 Tailscale 圖示。點它 → **Log in**，登入你的帳號。

**iPhone**
1. App Store 搜尋「**Tailscale**」，安裝。
2. 打開 → 用**同一個帳號**登入 → 系統問「加入 VPN 設定」時按**允許**。
3. 確認畫面上方的開關是 **Connected**。

> 登好之後，在任一台的 Tailscale 裡都看得到另一台。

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
   8. Tailscale 檢查、桌面捷徑
4. 最後會問兩個問題：
   - 「要不要開機後自動啟動錄音室？」→ 想要就打 `Y` 按 Enter，不要就直接按 Enter。
   - 「現在就啟動錄音室嗎？」→ 直接按 Enter。

**想用自己的 RVC 模型**：把上面那行最後加上 ` -WithRVC`（前面有一個空格）再執行。

**顯示卡驅動太舊**時安裝會停下來，告訴你去 `https://www.nvidia.com/zh-tw/drivers/` 更新；更新、重開機後再貼一次那一行就好。

---

## 第 3 步：啟動，拿到網址和配對碼

1. 雙擊桌面的「**餘溫錄音室**」。會開一個黑色視窗——**這個視窗開著，錄音室才在運作**（可以縮小，不要關）。
2. **只有第一次**：可能會自動打開一個 Tailscale 網頁，要你按「**Enable**／啟用」（讓這台電腦有 https 網址）。按下去就好，黑色視窗會自己繼續。
3. 瀏覽器會打開「**配對頁**」（`http://127.0.0.1:9011/`，只有這台電腦打得開），上面有：
   - **配對碼**：像 `K7QM-2XPR-9HDT`，12 個字
   - **錄音室網址**：像 `https://你的電腦名.tailxxxx.ts.net`
   - **QR 碼**
   - 顯示卡、分離模型、Seed-VC、RVC 是不是都「已就緒」（綠點）

> 配對碼和 QR 碼不要拍給別人。萬一外流，在配對頁按〔重設配對碼〕。

---

## 第 4 步：在 iPhone 上配對

先確認 iPhone 的 Tailscale 是 **Connected**。

**方法 A（最快）**：用 iPhone 的**相機**對著配對頁的 QR 碼 → 點跳出來的連結 → 餘溫打開「家裡的錄音室」，網址和配對碼已經填好 → 按〔**連線**〕。

**方法 B（手動）**：在餘溫打開 `https://watermelon0307.github.io/#pcstudio`
→ 在「錄音室網址」貼上配對頁的網址、「配對碼」輸入 12 個字（大小寫、有沒有 `-` 都可以）→〔**連線**〕。

看到「**已連上**」和你的顯示卡名字就好了。之後不用再配對（除非重設配對碼）。

> 如果你平常是從「主畫面上的餘溫圖示」打開：QR 碼會用瀏覽器打開，兩邊的資料不共用。這時請在主畫面的餘溫裡用**方法 B**。

---

## 第 5 步：做一首翻唱

在餘溫的「家裡的錄音室」：

1. 〔**選一首歌**〕：從「檔案」App 選（mp3、m4a、wav、flac…）。Apple Music、Spotify 裡的歌拿不到檔案（有保護）。
2. **選角色**：列出有雲端聲音（ElevenLabs）的角色。
   第一次會用 TA 的聲音念一段約 20 秒的話當「參考音」（大約 100 credits，只做一次，之後重用）。可以先按〔聽聽參考音〕。
3. **原唱是男生還是女生**：餘溫會照 TA 的性別建議移調。
   - TA 是男生、原唱是女生 → 建議「降 12」（低一個八度）
   - TA 是女生、原唱是男生 → 建議「升 12」
   - 不確定 → 選「讓電腦聽」，電腦會比較原唱和 TA 的音高自己決定
   - 也可以自己用 −／＋ 調；不是 12 的倍數時，伴奏也會一起移調
4. 勾「**只供個人聆聽**」（做好的歌只存在這台裝置、不分享、不下載）。
5. 按〔**先試聽 30 秒**〕。電腦做好後按播放聽聽看。
6. 喜歡就按〔**做整首**〕；按〔**存起來**〕就會存進「TA 的聲音版」（只在這台裝置），電腦上的檔案同時刪掉。

**大概要多久**（估計，實際看顯示卡）：30 秒試聽約 1–3 分鐘；一首 4 分鐘的歌約 5–15 分鐘。第一次做完之後，畫面會用上次的速度估剩下的時間。做的時候 iPhone 可以先鎖螢幕，回來再看。

**電腦沒開或連不到**時，餘溫會老實說，並提供「改用雲端（ElevenLabs）」的退路（試唱實驗）。

---

## 常見問題

### iPhone 顯示「連不到家裡的電腦」
照順序檢查：
1. 電腦有開機、**沒有睡著**，桌面的黑色視窗（餘溫錄音室）**開著**。
2. 電腦右下角的 Tailscale 圖示是連線狀態（不是灰色）。點它看有沒有登入。
3. iPhone 的 Tailscale 是 **Connected**（VPN 開著），而且兩邊是**同一個帳號**。
4. 網址是 `https://…ts.net` 開頭（不是 `http://`、也不是 `100.x.x.x`：餘溫是 https 網站，只能連 https 的網址）。
5. 還是不行：關掉黑色視窗，重新雙擊「餘溫錄音室」，看視窗裡的訊息。

### 顯示「配對碼不對」
電腦上的配對碼被重設過了。看配對頁（雙擊「餘溫錄音室」會打開）上現在的配對碼，在餘溫重新輸入。

### 防火牆跳出「Windows 安全性警訊」
錄音室只在這台電腦內部聽（127.0.0.1），iPhone 是透過 Tailscale 轉進來的，**不需要開防火牆**。如果還是跳出來，只勾「私人網路」按〔允許〕，或按〔取消〕都不影響。

### 電腦會睡著
電腦睡著時 iPhone 就連不到。設定方法：**設定 → 系統 → 電源與電池**（Windows 10 是「電源與睡眠」）→「接上電源時，讓裝置進入睡眠」改成「**永不**」。螢幕關掉沒關係。
錄音室**正在做歌時**會自己讓電腦保持清醒，做完就放開。

### 顯示「顯示卡記憶體不夠」
1. 關掉遊戲、其他 AI 程式、開很多影片的瀏覽器，再按「再試一次」。
2. 顯示卡記憶體 6 GB 以下時錄音室會自動用「省記憶體」模式；也可以強制打開：用記事本打開 `%LOCALAPPDATA%\WarmthStudio\studio.json`，把 `"low_vram": "auto"` 改成 `"low_vram": "on"`，存檔後重新啟動錄音室。
3. 先做 30 秒試聽：比整首省很多記憶體。

### Tailscale 沒連上、或沒有 https 網址
- 電腦：點 Tailscale 圖示 → **Log in**；登入後關掉黑色視窗、重新啟動錄音室。
- 第一次要按「Enable」讓電腦有 https 網址（第 3 步）。錯過了的話，打開 `https://login.tailscale.com/admin/dns`，確認 **MagicDNS** 和 **HTTPS Certificates** 都是開的，再重新啟動錄音室。
- 配對頁的「錄音室網址」寫著「還沒有 https 網址」就是這個原因。

### 配對碼要換掉
在配對頁按〔重設配對碼〕；或打開 `%LOCALAPPDATA%\WarmthStudio\app`，雙擊「**重設配對碼.bat**」。之後 iPhone 要輸入新的配對碼。

### 安裝到一半失敗
大多是網路斷掉：**重新貼一次第 2 步那一行**，已經裝好的部分會跳過。還是失敗的話，把 `%LOCALAPPDATA%\WarmthStudio\install-log.txt` 傳給 Claude。
做歌失敗時，電腦上的 `%LOCALAPPDATA%\WarmthStudio\last-error.txt` 有詳細原因。

### 用自己的 RVC 模型
1. 安裝時加 ` -WithRVC`（見第 2 步）。
2. 在 `%LOCALAPPDATA%\WarmthStudio\rvc-models\` 裡為每個模型開一個資料夾（資料夾名字就是模型名字），放進 `.pth`（必要）和 `.index`（有的話）。
3. 重新啟動錄音室；餘溫的「換聲方式」就會多出這個模型。

### 更新、移除
- **更新**：重新貼一次第 2 步那一行。
- **移除**：
  1. 關掉黑色視窗。
  2. 在 PowerShell 執行 `& "$env:ProgramFiles\Tailscale\tailscale.exe" serve reset`（拿掉 https 網址的轉送）。
  3. 刪掉資料夾 `%LOCALAPPDATA%\WarmthStudio`、桌面的「餘溫錄音室」捷徑；按 Windows 鍵＋R 輸入 `shell:startup`，刪掉裡面的「餘溫錄音室」。

### 隱私
- 你的歌和 TA 的參考音只傳到**你自己的電腦**（經 Tailscale 加密），不會上傳到其他地方。電腦上的工作檔：做完就只留結果、存到 iPhone 後立刻刪；沒存的最多留 6 小時；錄音室重開也會清掉。
- 參考音是用 TA 的 ElevenLabs 聲音（你自己做的聲音）念出來的；只在你的電腦上、只給你自己聽。

---

## 給工程師

```
tools/pc-studio/
  server.py            FastAPI 伺服器：配對碼、CORS、排隊、工作檔、配對頁
  pipeline.py          ffmpeg 解碼／切片／移調／AAC、numpy 混音與音高估計、子程序執行與進度解析
  engines/separate.py  audio-separator（studio 環境）
  engines/rvc_convert.py  infer-rvc-python（rvc 環境，選用）
  engines/fake.py      假引擎（測試）
  install.ps1 / start-studio.ps1 / 啟動錄音室.bat / 重設配對碼.bat
  tests/               pytest（假引擎，不需要顯示卡）
```

API（每個請求帶 `Authorization: Bearer <配對碼>`；CORS 只放 `https://watermelon0307.github.io` 與 localhost）：

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET | `/health` | 版本、顯示卡、各引擎是否就緒、排隊、上限、公開網址 |
| POST | `/jobs` | multipart：`song`、`reference`、`semitones`（−12..12 或 `auto`）、`mode`（`preview`／`full`）、`previewStart`、`engine`（`seedvc`／`rvc`）、`rvcModel`、`title`、`steps` → 202 |
| GET | `/jobs`、`/jobs/{id}` | 進度：`state`、`stage`、`stages[]`、`queuePos`、`stageProgress`（知道才給）、`eta`（有過紀錄才給）、`error{code,msg}` |
| GET | `/jobs/{id}/result?part=mix\|vocals\|inst` | AAC（`audio/mp4`） |
| DELETE | `/jobs/{id}` | 取消（結束子程序）並刪檔 |
| DELETE | `/cache` | 清掉分離暫存 |

錯誤代碼：`token`、`slow_down`、`queue_full`、`too_big`、`not_ready`、`no_ref`、`decode`、`too_long`、`ref_short`、`ref_bad`、`vram`、`ram`、`disk`、`timeout`、`engine_missing`、`engine_failed`、`rvc_missing`、`internal`。

測試（任何電腦，需要 ffmpeg）：

```bash
cd tools/pc-studio
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-server.txt httpx pytest
python -m pytest -q tests
STUDIO_ENGINE=fake python server.py   # 假引擎模式起一個錄音室（埠 9011）
```
