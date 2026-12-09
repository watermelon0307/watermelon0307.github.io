# ncm_web：餘溫「一起聽／雲端音樂」的網易雲伺服器

這個資料夾有兩種跑法，程式是同一份：

| | 本機版 `server.py` | 雲端唯讀版 `cloud.py` |
|---|---|---|
| 跑在哪 | 自己的手機／電腦（`127.0.0.1:8787`） | 雲端平台或自己的主機（Docker） |
| 給誰用 | 只有你自己 | 打開餘溫網站的所有人（公開播放器） |
| 功能 | 掃碼登入、搜尋、播放、歌詞、遙控 | 掃碼登入（各自）、搜尋、播放地址、歌詞、發現頁（網友歌單附建立者頭像、精品歌單、排行榜、雷達歌單）、心動模式（要登入）、評論（附網友頭像） |
| 登入 | 你的網易雲帳號（存在本機） | 每個人掃自己的碼，登入只存在自己的瀏覽器（加密通行證）；伺服器不存 |

網站上的公開播放器連哪一台，寫在 `public-config.js` 的 `apiBase`（只能是 https 網址，不能放任何金鑰）。

## 部署雲端唯讀版

### A. Render（免費，一鍵）

1. 打開 <https://render.com/deploy?repo=https://github.com/watermelon0307/watermelon0307.github.io>，用 GitHub 登入。
2. 它會讀根目錄的 `render.yaml`，其中 **warmth-ncm-api** 就是這個服務。`MUSIC_U` 可以留空。
   （同一份藍圖裡的 warmth-music 是另一個「一起聽」播放器，不需要的話取消勾選或之後刪掉。）
3. 按 Apply，等建置完成，得到 `https://warmth-ncm-api-xxxx.onrender.com`。
4. 用瀏覽器打開 `…/api/health`，看到 `{"ok": true, "public": true}` 就是好了。
5. 把網址填進 `public-config.js` 的 `apiBase`，推上 main。

免費方案閒置 15 分鐘會休眠，下一次要等 30–60 秒才醒。

### B. 自己的主機（Docker）

```bash
cd ncm_web
docker compose up -d --build        # 聽在 127.0.0.1:8787
```

前面再放一層 HTTPS 反向代理（網站是 https，瀏覽器不會連 http 的 API）。Caddy 最省事：

```
music.你的網域 {
	reverse_proxy 127.0.0.1:8787
}
```

Nginx：

```nginx
location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

### C. Zeabur／Railway／Koyeb

新增服務 → 選這個 repo → Root Directory 填 `ncm_web`（用裡面的 `Dockerfile`）。平台給的 `PORT` 會自動對上。

### D. 家裡的 Windows 電腦（Tailscale Funnel）

雙擊 `windows/start-warmth-music.bat`：沒有 Python 會先裝、下載伺服器程式、用 Tailscale Funnel 開公開網址、啟動 `cloud.py`。
它設了 `NCM_HOST=127.0.0.1`，只讓本機的 tailscaled 連進來。

**固定版本（2026-12-09 起）**：啟動檔只下載 `REV` 那一個 commit 的 `server.py`、`cloud.py`，並比對 `SHA_SERVER`、`SHA_CLOUD`，對不上就不用。
以前每次啟動都抓 `main` 的最新版直接執行：任何能推上 `main` 的人都能在這台電腦上跑程式。

更新伺服器程式的步驟：

1. 把改好的 `server.py`／`cloud.py` 提交、推上 GitHub，記下那個 commit 的完整編號。
2. 算兩個檔案在那個 commit 的 SHA-256：

   ```bash
   git show <commit>:ncm_web/server.py | sha256sum
   git show <commit>:ncm_web/cloud.py | sha256sum
   ```

3. 把啟動檔裡的 `REV`、`SHA_SERVER`、`SHA_CLOUD` 換掉，提交。檔案要維持 CRLF 換行（Windows 的批次檔）。
4. 把新的啟動檔下載到家裡那台電腦，取代舊的，再雙擊一次。

## 環境變數

| 變數 | 說明 |
|---|---|
| `PORT` | 監聽埠，平台通常會給；預設 10000 |
| `NCM_ALLOW_ORIGINS` | 允許呼叫的網站，逗號分隔。預設 `https://watermelon0307.github.io` |
| `NCM_RATE_IP`／`NCM_RATE_ALL` | 每個 IP／整台每分鐘幾次，預設 240／3000 |
| `NCM_TRUST_HOPS` | 前面有幾層會在 `X-Forwarded-For` 加上來源位址的代理，預設 1（Tailscale Funnel、Render 都是一層；前面再多一層 Cloudflare 就填 2；0＝完全不看）。只有連線來自本機或內網時才看，而且只信代理加上的那一個：使用者自己帶的假位址繞不過每個 IP 的上限 |
| `NCM_TOKEN_KEY` | 加密通行證的密鑰。`render.yaml` 讓 Render 自動產生；沒設的話每次重啟換一把，大家要重新掃碼。換掉它＝所有人的登入作廢 |
| `MUSIC_U` | 可不填。網易雲登入 Cookie：填了之後**所有訪客都是用這個帳號**取播放地址，帳號有被風控、停權的風險。只填在平台的環境變數裡，不要寫進檔案、不要貼到聊天或截圖 |

## 會遇到的限制（實測）

- **伺服器在海外、又沒登入時，大部分主流歌拿不到播放地址**（搜尋、歌詞正常，播放會顯示「版權或地區限制」）。
  2026-12-03 從海外機房實測：搜「周杰倫」前三首都標示無版權、播放地址是空的。要能播，伺服器要在中國大陸的網路，或給一個帳號（`MUSIC_U`）。
- 這是非官方介面，隨時可能改動或被風控；僅供個人專案自用，不要商用，也不要用來繞過付費內容。

## 安全設計

- 各自登入：掃碼成功後，網易雲給的 Cookie 被 `NCM_TOKEN_KEY` 加密＋簽章成「通行證」，只回給掃碼的那個瀏覽器（存在 localStorage `warmth.ncm.auth`）。
  之後請求帶 `X-NCM-Auth`，伺服器當場解開、這次請求用完就丟；不寫檔、紀錄裡也遮掉登入流程的參數。瀏覽器拿不到原始 Cookie。
- 沒帶通行證時 `/api/status` 一律回「沒登入」，不會透露 `MUSIC_U` 環境變數的帳號。快取按帳號分開。
- 沒有遙控、目前播放接口（只在本機版）。
- 只回應白名單網站的跨來源請求；有每 IP 與整台的頻率上限（IP 只信自己的代理加上的那一個，見 `NCM_TRUST_HOPS`）；相同查詢短暫快取，少打上游。
- 不寫任何檔案；`MUSIC_U` 只在記憶體裡。
