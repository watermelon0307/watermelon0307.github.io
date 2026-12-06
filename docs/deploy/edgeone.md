# 網站同時放到騰訊雲 EdgeOne Pages（給中國大陸使用者更快）

GitHub Pages 照舊（main 推上去就更新），EdgeOne Pages 連同一個 GitHub 倉庫，也是 main 一推就自動更新。兩個網址都能用。

## 1. 建立 Pages 專案（你來做）
1. 到 EdgeOne Pages 控制台，用 GitHub 登入／授權，選倉庫 `watermelon0307/watermelon0307.github.io`、分支 `main`。
2. 構建設定：框架選「其他／靜態」，**構建命令留空**，**輸出目錄填 `./`**（整個倉庫就是網站，不用打包）。
3. 加速區域：沒有 ICP 備案時選不含中國大陸的區域（以控制台當下的選項與說明為準）。
4. 部署完會拿到一個網址；有自己的網域就在「自訂網域」加上，照畫面加 CNAME。

## 2. 讓新網址能登入、聊天（你來做，在 Supabase）
- Edge Functions → Secrets：`WARMTH_ORIGINS` 填 `https://watermelon0307.github.io,https://新網址`（逗號分隔、不要結尾斜線）。
  所有後端函式（llm、account、inbox、push、mcp、relay、bili、b23、ocr、studio、moss-live）都會讀這一筆。
- Authentication → URL Configuration → Redirect URLs：加上 `https://新網址/**`。
- 網易雲音樂伺服器（家裡電腦的 `ncm_web`）：環境變數 `NCM_ALLOW_ORIGINS` 加上新網址，重開伺服器。

## 3. 試
用新網址打開 → 登入 → 聊一句 → 開音樂。都正常就可以把新網址給大陸使用者。
