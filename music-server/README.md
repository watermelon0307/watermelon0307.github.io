# 網易雲「一起聽」雲端播放器（WARMTH 用）

把 [Anko3o/music-mcp-netease](https://github.com/Anko3o/music-mcp-netease) 的播放器與點歌 MCP 部署到雲端，
WARMTH OS 的「音樂」頁就能直接打開它：搜歌、你的網易雲歌單／每日推薦／紅心、歌詞、MV，
還能把正在聽的歌傳給 TA（TA 會用自己的個性回你）。Claude 也能透過 MCP 幫你點歌。

> 播放器與 MCP 程式來自上游（CC BY-NC-SA 4.0，基於 [eryu](https://github.com/sebastianevan200-stack/eryu) © Evelyn & River，有改動），**禁止商用**。
> 這個資料夾只有部署設定：建置時從上游抓固定版本（`Dockerfile` 裡的 `REF`），不複製上游程式碼。

## 一鍵部署到 Render（免費方案）

1. 打開 <https://render.com/deploy?repo=https://github.com/watermelon0307/watermelon0307.github.io>，用 GitHub 登入。
2. Render 會讀取根目錄的 `render.yaml`，建立 `warmth-music` 服務，請你填兩個值：
   - **MUSIC_SECRET**：自己設一組鑰匙，16 字以上，只用英文字母、數字、`-`、`_`。這是播放器的密碼，也是 MCP 網址的一部分，**不要給別人**。
   - **MUSIC_U**：網易雲登入憑證。電腦瀏覽器登入 [music.163.com](https://music.163.com) → F12 → Application／應用程式 → Cookies → `https://music.163.com` → 複製 `MUSIC_U` 的值。
     不想填也可以留空，之後在播放器設定裡用網易雲 App 掃碼登入（免費方案重啟後要重掃）。
3. 按 **Apply**，等建置完成（第一次約 3–6 分鐘）。網址長這樣：`https://warmth-music-xxxx.onrender.com`。
4. 回到 WARMTH OS → 音樂 → 「連接播放器」，貼上網址和 MUSIC_SECRET。

`MUSIC_U` 等於你的網易雲帳號登入狀態：拿到的人可以操作你的帳號。只填在 Render 後台（環境變數），不要貼到聊天、issue 或截圖裡；改網易雲密碼或在別處強制下線後要換新的。

### 免費方案的限制

- 閒置 15 分鐘會休眠，下次打開要等 30–60 秒醒來。
- 沒有永久磁碟：重啟或重新部署後，**播放器裡**的本地歌單、批注、播放紀錄會清空（網易雲帳號裡的歌單、紅心不受影響）。要保留可改用付費方案並加掛 Disk（掛在 `/app/server/data`）。
- 伺服器在新加坡；網易雲有些歌在海外受版權限制、可能放不了，屬於正常現象。

## 其他平台（Zeabur、Railway、Koyeb、自己的 VPS）

都用這個資料夾的 `Dockerfile`：

- **Zeabur／Railway**：新增服務 → 選這個 GitHub repo → 根目錄（Root Directory）設成 `music-server` → 設定上面兩個環境變數。平台會給 `PORT`，容器會自動對上。
- **自己的主機**：

  ```bash
  cd music-server
  docker build -t warmth-music .
  docker run -d --name warmth-music -p 8080:10000 \
    -e MUSIC_SECRET='換成你的鑰匙' -e MUSIC_U='你的 Cookie' \
    -e MUSIC_PUBLIC_BASE='https://你的網域' \
    -v warmth-music-data:/app/server/data warmth-music
  ```

  前面再放一層 HTTPS 反代（Caddy、Nginx、Cloudflare Tunnel 都可以）。

## 接上 Claude（點歌 MCP）

MCP 網址是：`https://你的網址/mcp-<你的 MUSIC_SECRET>/mcp`

claude.ai → Settings → Connectors → Add custom connector，Remote MCP server URL 填上面那串（OAuth 留空）。
之後就可以說「幫我搜ヨルシカ的夜行，插進我的播放隊列」之類的話。十二把工具的說明見上游 README。

## 安全設計

- 播放器所有 `/music/*` 接口都要鑰匙（`?token=` 或 `X-Auth-Token`），只有 `/health` 和歌曲卡圖片 `/music/card` 不用。
- 對外只開 Caddy 一個埠；上游的「反代免 token 通道」（`X-Music-Gateway`）只給容器內的 MCP 用：外面送進來的同名標頭一律被丟掉，暗號每次啟動隨機產生。
- `embed_patch.py` 讓 `MUSIC_EMBED_ORIGINS` 白名單裡的網站（預設只有 `https://watermelon0307.github.io`）可以把播放器嵌成面板並互傳播放狀態；其他網站收不到也送不進訊息。
  也加上 WARMTH 靈動島用的遙控（暫停／播放、上一首、下一首，只收白名單網站的指令）；要用這個功能，雲端服務需要重新部署一次。
- 憑證只在容器啟動時寫進容器內的檔案（權限 600），不會進映像檔，也不會出現在日誌裡。

## 環境變數

| 變數 | 必填 | 說明 |
|---|---|---|
| `MUSIC_SECRET` | ✓ | 播放器鑰匙＋MCP 網址的一部分 |
| `MUSIC_U` |  | 網易雲 Cookie；不填就用播放器裡的掃碼登入 |
| `MUSIC_EMBED_ORIGINS` |  | 允許嵌入的網站，逗號分隔，預設 `https://watermelon0307.github.io` |
| `MUSIC_PUBLIC_BASE` |  | 對外網址（Render 會自動提供，不用填） |
| `MCP_SIGN_AS` |  | 批注、收歌的署名，預設 `ai` |
| `MUSIC_TZ_OFFSET` |  | 時區（小時），預設 `8` |
