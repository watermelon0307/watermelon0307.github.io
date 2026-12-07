# Supabase 官方自架檔案（原封不動的副本）

這個資料夾是 Supabase 官方自架版（Docker）的檔案，**除了下面「改名／去掉示範金鑰」那一行，其他一個字都沒有改**，放在這裡是為了：

- 版本釘死：伺服器裝的永遠是這一版，不會因為官方更新而突然壞掉。
- 在中國下載 GitHub 不穩：安裝時不用再另外去抓官方倉庫。

| 項目 | 內容 |
| --- | --- |
| 來源 | https://github.com/supabase/supabase 的 `docker/` 資料夾 |
| 版本 | 標籤 `self-hosted/v0.8.6`（commit `d65dacdb74d173f73839c98c09d74ddcc88a6502`） |
| 授權 | Apache License 2.0（著作權屬於 Supabase, Inc.） |
| 改名／去掉示範金鑰 | 官方的 `.env.example` 存成 `env.example`；裡面官方公開的示範金鑰（`ANON_KEY`、`SERVICE_ROLE_KEY`、`SECRET_KEY_BASE`、`S3_PROTOCOL_ACCESS_KEY_ID/SECRET`）換成 `generated-on-server-by-install-sh`，讓倉庫裡不出現任何金鑰。這些值安裝時一律在伺服器上重新產生 |

餘溫自己的調整都不在這裡，而是在上一層：

- `../compose.warmth.yml`：疊在官方設定上面（函式、寄信、網站、音樂伺服器…）
- `../install.sh`：把這裡的檔案複製到 `/opt/warmth/stack`，產生 `.env`

## 要升級 Supabase 版本時

1. 到官方倉庫找新的 `self-hosted/v…` 標籤，把 `docker/` 底下同名的檔案整份換掉（`.env.example` 存成 `env.example`）。
2. 更新上面表格的版本與 commit。
3. 在測試機上完整跑一次安裝和 `sudo warmth status`，確認沒問題再推到 main。
