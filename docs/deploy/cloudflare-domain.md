# 用自己的網域（Cloudflare）開餘溫網站

讓 `https://warmth.你的網域.com` 打開跟 `watermelon0307.github.io` 一樣的網站。網站本體仍然放在 GitHub Pages；Cloudflare 只負責網域、HTTPS 與全球快取。**海外使用者用這個**；中國大陸用 [china-mirror.md](china-mirror.md)。

費用：網域約 US$10／年（在 Cloudflare 買是成本價）；Cloudflare 免費方案就夠。時間約 30 分鐘＋DNS 生效（通常幾分鐘，最久 24 小時）。

## 步驟

1. **註冊 Cloudflare**：<https://dash.cloudflare.com/sign-up>。
2. **買網域或加入現有網域**：
   - 新買：左側 **Domain Registration › Register Domains** 搜尋、付款。
   - 已有網域：**Add a domain** → 選 Free 方案 → 照畫面把網域註冊商那邊的「Name servers」改成 Cloudflare 給的兩個。
3. **加 DNS 記錄**：網域 → **DNS › Records › Add record**
   - 類型 `CNAME`、名稱 `warmth`（或 `www`）、目標 `watermelon0307.github.io`、Proxy status 先設 **DNS only（灰色雲）**。
4. **GitHub 設定自訂網域**：倉庫 → **Settings › Pages › Custom domain** 填 `warmth.你的網域.com` → Save。
   GitHub 會在倉庫根目錄建立一個 `CNAME` 檔（這是正常的）。等「DNS check successful」，再勾 **Enforce HTTPS**。
   > 注意：設了自訂網域後，`watermelon0307.github.io` 會自動轉址到新網域。App 裡的隱私權政策連結、`yowen-auth-config.js` 的登入回跳網址、Supabase 後台 **Authentication › URL Configuration** 的 Site URL 與 Redirect URLs、各 Edge Function 的 `WARMTH_ORIGINS`、Stripe 的回跳網址都要加上新網域，**登入才不會壞**。這幾項改之前先請工程確認。
5. **打開 Cloudflare 代理（選用）**：GitHub 的 HTTPS 憑證發好後，回 Cloudflare 把那筆 CNAME 改成 **Proxied（橘色雲）**，並到 **SSL/TLS › Overview** 選 **Full (strict)**。
6. **快取規則**：**Caching › Cache Rules › Create rule**：
   - 名稱「HTML 不快取」：當 URI Path 以 `.html` 結尾、或等於 `/`、或是 `/sw.js`、`/manifest.webmanifest` → **Bypass cache**。
   - 其他檔案用預設即可（GitHub Pages 自己送 10 分鐘的快取標頭）。
7. **確認**：手機打開新網域，能進主畫面、能登入、能裝成 App（加到主畫面）。

## 不需要放進 GitHub Secrets

這份只在 Cloudflare 與 GitHub 網頁上設定，沒有要給 Actions 的金鑰。
