# 排程與執行收據的本機整合測試

在暫存目錄建立全新的 PostgreSQL、Auth、PostgREST 和 Edge 服務，全部綁定 `127.0.0.1`。請用一般使用者身分，在專案根目錄執行。測試沒有遠端模式。它不讀取既有資料庫連線、登入權杖或 Supabase 專案設定。

## 環境

- Python 3.11 以上與 `aiohttp`、Node.js 22。
- PostgreSQL 17。`initdb` 與 `postgres` 在 `FLOW_PG_BIN` 指定的目錄。安裝可供這一版載入的 `pg_net`、`pgcrypto` 和 `uuid-ossp`。`FLOW_PSQL` 指向相容的 psql。
- `FLOW_AUTH` 指向 Supabase Auth 可執行檔，`FLOW_POSTGREST` 指向 PostgREST，`FLOW_DENO` 指向 Deno 2。程式會傳入短效的本機設定。無須啟動現有服務或設定 pg_cron。
- 若需要瀏覽器，安裝 Playwright 與相應的瀏覽器。另可用 `PLAYWRIGHT_MODULE` 指向 Playwright 的 ESM 入口，`CHROMIUM_PATH` 指向系統 Chromium，`PLAYWRIGHT_BROWSERS_PATH` 指向已安裝的瀏覽器目錄。

以下路徑請換成實際安裝位置。

```sh
export FLOW_PG_BIN=/usr/lib/postgresql/17/bin
export FLOW_PSQL=/usr/bin/psql
export FLOW_AUTH=/opt/local/bin/auth
export FLOW_POSTGREST=/opt/local/bin/postgrest
export FLOW_DENO=/opt/local/bin/deno

node --test tools/check/{flow-metrics,flow-compare}.test.mjs
python3 -B -u tools/flow-lab/delivery.py
FLOW_MINUTES=12 FLOW_LAB_BROWSER=both FLOW_LAB_COMPARE=1 FLOW_LAB_HANDOFF=1 python3 -B -u tools/flow-lab/delivery.py
```

## 覆蓋範圍

預設 `FLOW_MINUTES=0`。兩個本機帳號各送出只處理時間的圖形，重送同一項提交並核對任務編號。取消其中一項，驗證跨帳號讀取遭拒、另外兩項各完成一次，重送過的派送票據都遭拒絕。

`FLOW_MINUTES` 可選 12 到 720。前景程序每分鐘呼叫一次 `warmth_flow_tick()`。送出 15 項，取消 1 項，在第四個分鐘故意讓一次派送得到 HTTP 503，要求逾時後成功補派。總計應為 14 次成功、14 次拒絕重複派送、1 次傳輸重試。核對每份收據的順序、次數、回傳結果與寫回時間。測試結束或收到中斷訊號時關閉服務，清理暫存目錄。執行長測前請預留時間與暫存空間。

SQL 來自 `supabase/sql/flow.sql`。測試移除安裝 pg_cron 與登記排程兩個指令，將唯一派送網址改為本次的本機閘道。保留 pg_net 在交易提交後傳送 HTTP 的行為、實際等待時間與原始 Edge 程式。若 SQL 中的目的地或排程語法改變，測試會停止。此結果涵蓋本機傳輸與復原，無法推論正式排程的觸發率、網路品質或任務延遲。

## 從瀏覽器核對

- `FLOW_LAB_BROWSER=chromium`、`webkit` 或 `both`。瀏覽器只讀取本機檔案，將雲端清單與收據請求送至這次啟動的服務。測試核對帳號、最慢一次的各段時間、切換身分後的清除。Chromium 另核對下載檔不含工作內容、時間戳記、編號與憑證。
- `FLOW_LAB_WIDTH` 預設 390，可選 320、390、768 或 1280。`FLOW_LAB_SHOTS` 可指定專用目錄，Chromium 會保存六張合成測試資料的截圖，同名截圖會更新。
- 同時指定 `FLOW_LAB_COMPARE=1`，用同一批收據挑選多筆任務。預設短測核對有完成或已取消的任務。12 分鐘以上可比對含重試的回合。測試以實際收據重算次數，核對停止、斷線、延遲回應、退出帳號及只下載合計，另存截圖時使用測試帳號的任務。請用獨立目錄以免覆寫先前的圖片。
- 同時指定 `FLOW_LAB_HANDOFF=1`，以另外兩個本機帳號跑 `tools/check/flow-handoff.e2e.mjs`，涵蓋多裝置接手、回覆遺失、暫停收回、重載與換帳號。接手耗時不應被列入雲端寫回。測試只異動這個暫存資料庫。
