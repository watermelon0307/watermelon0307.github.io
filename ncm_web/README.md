# ncm_web：餘溫「一起聽／雲端音樂」的網易雲伺服器

這個資料夾有兩種跑法，程式是同一份：

| | 本機版 `server.py` | 雲端唯讀版 `cloud.py` |
|---|---|---|
| 跑在哪 | 自己的手機／電腦（`127.0.0.1:8787`） | 雲端平台或自己的主機（Docker） |
| 給誰用 | 只有你自己 | 打開餘溫網站的所有人（公開播放器） |
| 功能 | 掃碼登入、搜尋、播放、歌詞、遙控 | 只有搜尋、播放地址、歌詞（唯讀） |
| 登入 | 你的網易雲帳號（存在本機） | 預設不登入；可用環境變數 `MUSIC_U` 給一個帳號 |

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

## 環境變數

| 變數 | 說明 |
|---|---|
| `PORT` | 監聽埠，平台通常會給；預設 10000 |
| `NCM_ALLOW_ORIGINS` | 允許呼叫的網站，逗號分隔。預設 `https://watermelon0307.github.io` |
| `NCM_RATE_IP`／`NCM_RATE_ALL` | 每個 IP／整台每分鐘幾次，預設 90／900 |
| `MUSIC_U` | 可不填。網易雲登入 Cookie：填了之後**所有訪客都是用這個帳號**取播放地址，帳號有被風控、停權的風險。只填在平台的環境變數裡，不要寫進檔案、不要貼到聊天或截圖 |

## 會遇到的限制（實測）

- **伺服器在海外、又沒登入時，大部分主流歌拿不到播放地址**（搜尋、歌詞正常，播放會顯示「版權或地區限制」）。
  2026-12-03 從海外機房實測：搜「周杰倫」前三首都標示無版權、播放地址是空的。要能播，伺服器要在中國大陸的網路，或給一個帳號（`MUSIC_U`）。
- 這是非官方介面，隨時可能改動或被風控；僅供個人專案自用，不要商用，也不要用來繞過付費內容。

## 安全設計

- 雲端版沒有登入、Cookie、遙控接口；`/api/status` 一律回「沒登入」，不會透露帳號資料。
- 只回應白名單網站的跨來源請求；有每 IP 與整台的頻率上限；相同查詢短暫快取，少打上游。
- 不寫任何檔案；`MUSIC_U` 只在記憶體裡。
