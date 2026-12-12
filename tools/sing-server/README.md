# 餘溫唱歌服務（讓 AI 角色唱你選的歌）

這是一個**架在你自己電腦上**的小服務。餘溫 App 把歌傳過去，它用「角色的聲音」把歌重新唱一遍，再把成品傳回 App，
角色就會在聊天室裡「唱給你聽」。

- 歌、聲音樣本、練好的聲音模型，**全部只在你自己的電腦上**，不會經過餘溫的伺服器。
- App 要有「服務網址」和「服務密碼」才能用；密碼只存在你的手機（不會上傳到餘溫的雲端存檔）。

> **只用你有權使用的聲音。** 不要拿真人歌手、網紅、朋友或任何別人的聲音來練——除非對方明確同意。
> 練出來的聲音只能拿來陪你，不能拿去冒充別人、騙人或散布假消息（VoxCPM 和 RVC 的作者也都這樣要求）。

---

## 它怎麼運作

```
你選的歌 ──► demucs 把「人聲」和「伴奏」拆開 ──► RVC 把人聲換成角色的聲音 ──► 跟伴奏混回去 ──► mp3／m4a
```

角色的聲音模型（RVC）可以：

1. **自己練**：給 10 秒～1 分鐘的聲音樣本 → VoxCPM 模仿這個聲音、念大約 10 分鐘內建的各種句子 → 用這些錄音練出 RVC 模型。
   樣本可以自己錄、也可以在 App 裡用「角色現在的語音」產生。
2. **匯入現成的**：已經有 RVC 的 `.pth`（加上 `.index` 更好）就直接匯入。

## 用到的三個開源專案和授權

| 專案 | 是什麼 | 授權 | 我們怎麼用 |
|---|---|---|---|
| [mason369/AI-RVC](https://github.com/mason369/AI-RVC) | 一鍵翻唱工作台：人聲分離＋RVC 換聲＋混音（內含官方 RVC 原始碼） | **MIT** | **預設引擎**。裝的時候下載固定版本 v1.7.0（commit `baf52a1`）的容器，換聲用它；練聲音用它內附的官方 RVC 訓練程式。 |
| [OpenBMB/VoxCPM](https://github.com/OpenBMB/VoxCPM) | 會模仿聲音的語音合成（VoxCPM2：2B 參數、30 種語言、48kHz） | **Apache-2.0**（程式和模型都可商用） | 練聲音時，用樣本的聲音念內建句子，產生 RVC 的訓練資料。固定 `voxcpm==2.0.3`、模型固定 Hugging Face 版本。 |
| [camenduru/so-vits-svc](https://github.com/camenduru/so-vits-svc) | so-vits-svc 4.0 的分支（加上推理介面） | **MIT**（這個分支） | **預設不裝**，只是選配，見下面說明。 |

**為什麼預設選 RVC，不選 so-vits-svc：**

- camenduru 的分支是 MIT，但它複製的是 2023 年 4 月的舊版，之後不再更新，需要 Python 3.8／3.9 和 PyTorch 1.13，跟其他元件裝不在一起。
- 上游的 svc-develop-team/so-vits-svc 後來改成 **AGPL-3.0**，而且使用條款寫明「只供學術交流、不可用於正式產品」、使用者要自己負責資料集的授權、二次創作要標示來源。
  AGPL 的意思是：如果你改了它的程式，又讓別人透過網路使用你的服務，就**必須把你改過的完整原始碼公開給這些使用者**。
- 它的預訓練底模是用一些動畫角色的聲音練的，聲音來源的授權不清楚。
- RVC 的效果、速度和社群資源都比較好，練一個聲音也比較快。

**真的要用 so-vits-svc 的話**（自己承擔授權責任）：自己準備好它的環境，設定 `SOVITS_ROOT`（程式資料夾，裡面要有 `hubert/checkpoint_best_legacy_500.pt`）和
`SOVITS_PY`（那個環境的 python），然後在 App 匯入模型時選 so-vits（要一起傳 `config.json`）。
用上游 AGPL 版本、又讓別人連到你的服務時，記得公開你改過的原始碼。

**模型檔來源（安裝時下載，倉庫裡沒有任何第三方程式或模型）：**

- RVC 底模、hubert、rmvpe：Hugging Face `lj1995/VoiceConversionWebUI`（固定版本，下載後比對 SHA-256）
- VoxCPM2／VoxCPM1.5：Hugging Face `openbmb/VoxCPM2`、`openbmb/VoxCPM1.5`（固定版本，比對雜湊）

## 需要什麼硬體

| | 可以唱歌 | 可以練聲音 | 說明 |
|---|---|---|---|
| **NVIDIA 顯示卡 8 GB 以上**（RTX 3060 12GB、4060 Ti 16GB、3080、4090…） | ✓ | ✓ | 推薦。12 GB 以上最順。 |
| NVIDIA 顯示卡 6 GB | ✓ | 勉強 | 自動改用比較省的 VoxCPM1.5；練的時候不要同時玩遊戲。 |
| 沒有 NVIDIA 顯示卡（純 CPU、AMD、Mac） | **只能換聲，很慢** | ✗ | 見下面「CPU 版」。 |

- 作業系統：Ubuntu 22.04／24.04、Debian 12，或 **Windows 10／11 的 WSL2**（裝 Ubuntu）。
- 記憶體 16 GB 以上（CPU 版 8 GB 可以）。
- 硬碟：GPU 版要留 **40 GB**（容器約 20 GB＋模型約 8 GB＋暫存），CPU 版 20 GB。
- 顯示卡驅動：Linux 執行 `nvidia-smi` 有看到顯示卡就好；WSL2 只要 Windows 裝了新版 NVIDIA 驅動。

### CPU 版的限制（請先看）

- **只能「換聲」**：要用匯入的 RVC 模型，不能在這台電腦上練聲音（CPU 練一個聲音要好幾天，所以直接關掉）。
- **很慢**：一首 4 分鐘的歌大約要 **15～40 分鐘**（人聲分離和換聲都在 CPU 上跑）。
- 適合：沒有顯示卡，但已經在別的地方練好模型、可以等的人。

### 大概要多久（GPU）

| 事情 | RTX 3060 12GB | RTX 4090 |
|---|---|---|
| 第一次安裝（下載容器和模型，看網速） | 30～90 分鐘 | 同左 |
| 練聲音：VoxCPM 念 10 分鐘的句子 | 約 10～15 分鐘 | 約 3～5 分鐘 |
| 練聲音：RVC 訓練（預設 200 輪） | 約 60～90 分鐘 | 約 25～40 分鐘 |
| 唱一首 4 分鐘的歌 | 約 2～4 分鐘 | 約 1 分鐘 |

練聲音的時候 App 會顯示百分比和剩下的時間，可以關掉 App，晚點回來看。

---

## 安裝（一鍵）

在要架服務的電腦上（Linux，或 Windows 的 WSL2 Ubuntu），貼這一行：

```bash
curl -fsSL https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/main/tools/sing-server/install.sh | sudo bash
```

它會一步一步做：

1. 檢查電腦（有沒有 NVIDIA 顯示卡、硬碟空間）
2. 安裝 Docker 和 NVIDIA Container Toolkit（讓容器用得到顯示卡）
3. 下載 AI-RVC v1.7.0 的容器（下載不到就從原始碼建，並確認版本沒被改過）
4. 建唱歌服務的容器（加裝固定版本的 VoxCPM）
5. **設定服務密碼**：直接按 Enter 會自動產生一組 28 個字的長密碼（推薦）
6. 啟動，第一次會下載模型（GPU 版約 6～8 GB）
7. 問你要不要用 Tailscale 讓手機連得到

可以重複貼同一行：做過的步驟會跳過，密碼不會被換掉。

**在中國大陸**：GitHub、Hugging Face 連不上的話，在 `sudo` 後面加上鏡像：

```bash
curl -fsSL https://raw.githubusercontent.com/.../install.sh | sudo GH_PROXY=https://ghfast.top/ HF_ENDPOINT=https://hf-mirror.com bash
```

### Windows（WSL2）

1. 用系統管理員開 PowerShell：`wsl --install -d Ubuntu`，重開機，照指示設定 Ubuntu 的帳號密碼。
2. 確認 Windows 已經裝好新版 NVIDIA 驅動（不用在 Ubuntu 裡另外裝驅動）。
3. （建議）裝 Docker Desktop，設定 → Resources → WSL integration 打開 Ubuntu。
4. 打開 Ubuntu 視窗，貼上面那一行安裝指令。
5. 電腦要開著、WSL 要在跑，手機才叫得到它唱歌。

## 服務密碼

- 密碼只存在服務那台電腦的 `/opt/warmth-sing/server/.env`（權限 600，只有管理員讀得到），**不在 git 裡、不會上傳到任何地方**。
- App 那邊的密碼只存在你的手機（和「API 金鑰」一樣，不會進雲端存檔、不會送到餘溫的伺服器）。
- 每次呼叫服務都要帶 `Authorization: Bearer <服務密碼>`；密碼錯了會被拖慢，連續錯很多次會更慢。

```bash
sudo warmth-sing password --show   # 在這個畫面看目前的密碼（不要截圖、不要貼到聊天）
sudo warmth-sing password          # 換一組新的（自動產生）
sudo warmth-sing password --set    # 自己輸入新的
```

換了密碼，App 的「唱歌服務」也要改成新的。

## 讓手機連得到（Tailscale）

服務只開在這台電腦自己（`127.0.0.1:8790`），不會直接對外開門。手機要連，用 Tailscale（自架的餘溫和音樂伺服器也是用它）：

```bash
sudo warmth-sing tailscale serve    # 推薦：只有登入同一個 Tailscale 帳號的裝置連得到（手機要裝 Tailscale App）
sudo warmth-sing tailscale funnel   # 公開網址：手機不用裝 Tailscale，但任何人都連得到網址，只靠密碼擋
sudo warmth-sing tailscale off      # 關掉
sudo warmth-sing url                # 顯示 App 要填的網址（像 https://my-pc.xxxx.ts.net/sing）
```

- 只會掛上 `/sing` 這條路，同一台電腦上的其他 Tailscale 服務（例如自架的餘溫）不受影響。
- App 是 https 網頁，瀏覽器會擋掉 `http://192.168.x.x` 這種區網網址，所以**一定要用 Tailscale 給的 https 網址**。

## 在 App 裡怎麼用（玩家）

1. **設定 → 連線與服務 → 唱歌服務**：填網址和密碼，按「測試連線」，看到「連上了」就好。
2. **角色設定 → 唱歌的聲音**：
   - 上傳一段角色的聲音樣本（10 秒～1 分鐘、只有人聲、沒有背景音樂最好），或按「用 TA 現在的語音產生樣本」；
   - 勾選「這是我有權使用的聲音」，按「開始練」，會顯示進度和剩下的時間；
   - 或者「匯入現成的模型」（`.pth`＋`.index`）。
3. **聊天室 → ＋ → 請 TA 唱歌 → 唱你選的歌**：從手機選一首歌（mp3、m4a、wav…），調整音高（男聲唱女歌可以 −4～−6，反過來 +4～+6），
   選「整首歌」或「清唱（已經是乾淨人聲）」，送出。處理時可以取消。
4. 唱好了，TA 會在聊天室傳一則「歌」：有播放鍵、波形、秒數和「這是 TA 唱的」標籤，可以收藏。

## 常用指令（架服務的人）

```bash
sudo warmth-sing status     # 有沒有在跑、偵測到的顯示卡、能不能練聲音
sudo warmth-sing logs       # 看即時紀錄
sudo warmth-sing restart
sudo warmth-sing update     # 更新程式並重建容器（練好的聲音不會不見）
sudo warmth-sing prepare    # 模型檔下載壞掉時，重新下載／檢查
```

資料都在 Docker 的 `warmth-sing_sing-data` volume：`voices/`（聲音模型）、`jobs/`（工作紀錄）、`tmp/`（處理中的檔案，24 小時後自動清掉）。
聲音樣本在練完之後就會刪掉，只留下模型。

## 安全提醒

- `.pth` 檔是 PyTorch 的格式，**惡意的 `.pth` 可能在載入時執行程式**。服務匯入時會先用安全模式（`weights_only`）檢查，
  但最好只匯入你信得過來源的模型。
- 用 funnel（公開網址）時，密碼就是唯一的門：用自動產生的長密碼，覺得外流了就馬上 `sudo warmth-sing password` 換掉。
- 服務的紀錄不會寫入密碼，也不會把密碼傳給 VoxCPM／RVC 這些子程式。

---

## API（給開發者）

所有路徑都要帶 `Authorization: Bearer <服務密碼>`。透過 Tailscale 時前面多一層 `/sing`（例如 `https://my-pc.ts.net/sing/health`）；
服務兩種都接受。錯誤一律回 `{"error": "白話說明"}`。

| 方法與路徑 | 說明 |
|---|---|
| `GET /health` | `{ok, version, mock, gpu:{cuda,name,vram_gb}, engines:{...}, can_sing, can_train, queue, running, voices, max_mb, notes[]}` |
| `POST /voices/train` | multipart：`samples`（1～12 個檔，總共 ≤80MB）、`name`、`sample_text`（樣本念的字，選填，填了更像）、`lang`（zh／en／ja）、`minutes`（3～20，預設 10）、`consent=yes`（必填）。回 202 `{job_id, voice_id, job}` |
| `POST /voices/import` | multipart：`model`（.pth）、`index`（.index，選填）、`name`、`engine`（rvc／sovits）、`config`（so-vits 才要）。回 `{voice}` |
| `GET /voices`、`GET /voices/{id}`、`DELETE /voices/{id}` | 聲音列表／單一／刪除 |
| `POST /sing` | multipart：`song`、`voice_id`、`pitch`（−12～12）、`mode`（song 整首／vocals 清唱，清唱會跳過人聲分離）、`format`（mp3／m4a）、`title`。回 202 `{job_id, job}`；加 `?wait=1` 會等做完直接回音檔 |
| `GET /jobs/{id}` | `{id, kind, state: queued/running/done/error/canceled, pct, stage, eta_sec, error, queue_pos, result:{url, mime, sec}}` |
| `GET /jobs/{id}/result` | 成品音檔（標頭 `X-Duration` 是秒數） |
| `POST /jobs/{id}/cancel` | 取消 |

### 測試模式（MOCK=1）

不載入任何模型、不需要顯示卡：唱歌會回一段自動產生的測試旋律，練聲音會跑假的進度。開發 App 或確認網路設定時很好用：

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
MOCK=1 SING_TOKEN=至少12個字的測試密碼 SING_DATA=./data .venv/bin/uvicorn server:app --port 8790
```

`MOCK_TRAIN_SEC`、`MOCK_SING_SEC` 可以調假進度的秒數；練聲音時多送一個 `mock_fail=1` 會模擬失敗。

### 自己用 docker compose

```bash
cd tools/sing-server
echo "SING_TOKEN='自己產生的長密碼'" > .env && chmod 600 .env    # .env 在 .gitignore 裡
docker compose up -d --build                         # NVIDIA 顯示卡版（要先有 warmth-airvc:1.7.0-cuda 這個映像，見 install.sh 第 3 步）
docker compose -f docker-compose.cpu.yml up -d --build   # CPU 版（只能換聲、很慢、不能練）
```
