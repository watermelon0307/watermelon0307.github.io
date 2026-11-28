# WARMTH OS（/preview/ 新介面）

設計稿《餘溫 WARMTH — 可互動手機 UI》的 23 個畫面，原樣變成 App 裡的真畫面，底下接回原本的程式。

## 怎麼運作

- `../index.html`：原本的 App（React＋瀏覽器內的後端），只多載入 `../warmth-os.js`／`../warmth-os.css`。
- `../warmth-os.js`：外殼＝視窗管理。App 開好、登入完、走完開場後，把畫面一張張疊在 App 上面（每張是同源 iframe）：
  - 主畫面常駐；從圖示打開會從圖示放大、回主畫面縮回圖示；其他畫面之間滑入／滑出，新畫面載好才出現
  - 每張非主畫面都有底部 Home 條（點或上推）、左緣滑回；自己沒有返回鍵的畫面左上補「‹ 上一頁」
  - 頂層 history 跟著堆疊走（Safari 左滑、Android 返回鍵）；`index.html` 開頭的小腳本先蓋開機遮罩
  - 也負責網易雲雲端播放器面板（換畫面不會停）
  畫面要換頁時用一般 `<a href="Xxx.dc.html">` 或 `WOS.go('Xxx')`，bridge 會交給外殼；返回用 `WOS.back()`、回桌面 `WOS.home()`。
- `*.dc.html`：設計稿匯出的畫面（Claude Design 格式：`<x-dc>` 模板＋`text/x-dc` 邏輯），共用 `lib/` 的 React 18 與執行環境。
- `bridge.js`：每個畫面最先載入。把 390×844 的畫面等比縮放到任何手機；提供 `window.WOS`（呼叫 App 的 `/api`、即時事件、跳回舊介面）。
- `adapters.js`：把畫面接上真資料。目前接好的：
  - 主畫面：聊天未讀、信箱未讀、信箱小組件、電話（打給角色＝真通話）、Icon 工坊的圖示
  - 聊天：真角色、真對話紀錄、送出給 AI、即時回覆／正在輸入、已讀、表情包、通話
  - 信箱：真的慢信（讀、寫、燒）
  - 音樂：網易雲雲端播放器
  - 設定：Icon 工坊、網易雲、切回舊介面；AI 與語音／外部服務／清除資料 轉到舊介面的對應頁
- `icons.js`＋`IconStudio.html`：Icon 工坊（17 種畫法＋導入圖片）。設定存 `localStorage` 的 `warmth.icons`，圖片存 IndexedDB（`warmth-os`／`icons`）。
- `Anima.html`＋`anima.js`／`anima.css`／`anima-cards.js`：ANIMA 次元小窩（個人小窩主頁、自介卡工坊 8 種模板可存成 PNG、谷子展示櫃、同好手帳、OC 圖鑑、6 種主題、JSON 備份）。
  資料存 IndexedDB `anima`（`kv`／`img`），只在這台裝置；同好的私人筆記不會出現在任何分享圖片；從 WARMTH 匯入的角色標成 NPC。

其他畫面目前照設計稿的原型邏輯運作（資料存在 `localStorage` 的 `warmth.*`），之後逐頁接上 App 的資料。

## 改畫面

直接改 `Xxx.dc.html`：模板在 `<x-dc>` 裡，邏輯在 `<script type="text/x-dc">` 的 `class Component`。
接資料請寫在 `adapters.js`（`WOS.adapt('畫面名', function (inst, WOS) { ... })`），避免改動設計稿本身。
