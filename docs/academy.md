# 語伴學院

App 買斷商品（sku `academy-full`），頁面 `os/Academy.html`。

## 目前真的有的內容

| 語言 | 單字 | 題目 | 文法點 | 來源 |
|---|---|---|---|---|
| 日文 | 300 | 799 | 由文法題整理 | `warmth_japanese_v0.1`（使用者上傳） |
| 韓文 | 576 | 1,298 | 58 | `warmth_korean_bank_v1`（使用者上傳） |
| 國文 | 320 | 1,060 | 32 | 成語、唐詩宋詞與文言文。另保留 12 張舊卡、5 首唐詩 |
| 英、法、德、西、義、葡、俄、泰、越、印尼 | 依已開放章節 | 依已開放章節 | 依已開放章節 | `os/academy-index.js` |
| 廣東話 | 12 張試讀卡 | 自動出意思選擇題 | – | 完整教材待專業審校 |

目前 13 種語言可開啟模擬考，共 3,968 個單字、12,602 題，含由教材產生的選字及填空題。可用章節、出題、斷線時的試讀存檔與校對工具詳見[學院驗收紀錄](universe/academy.md)。

企劃書裡的 60 種語言、課程數和資料庫規模是**目標**，不是已完成的教材，商店和頁面都不寫這些數字。
教材是首批草稿，還沒有經過母語教師逐題審校；較少見的語言、方言、古典語言要有可靠來源和專業審核後才開放。

## 更新題庫

```
python3 -I tools/academy/convert.py ja <上傳的 json> os/academy/ja.json
python3 -I tools/academy/convert.py ko <上傳的 json> os/academy/ko.json
```

轉換時會檢查答案索引、重複選項、重複 id。題庫放在 `os/academy/*.json`，用到哪種語言才下載，不寫進前端 JS。

## 價格

目前是內測價 ¥58（29,000 虹幣），首發 ¥68，正式 ¥88。改價要同時改三處：

1. `os/academy-data.js` 的 `PRICE.stage`
2. `os/store.js` FALLBACK（shop 的 app tier 和 items 的 `academy-full`）
3. `supabase/functions/llm/index.ts` 的 `ITEMS`／`SHOP`（伺服器才是價格依據，要重新部署）

## 免費與付費

- 免費：每種語言的入門章和第一個等級、單字圖鑑、錯題本、翻牌和配對遊戲、程度測驗、學習報告。
- 買斷：其餘章節、泡泡／拼字／聽力遊戲、AI 私人老師、寫作批改（AI 每次照聊天一樣用使用者自己的 AI 額度）。
- 進度存在裝置 `localStorage` 的 `warmth.academy.v1`，每種語言分開；複習間隔 1／3／7／14／30／60 天。
- AI 老師可以套用使用者自己的角色當老師，但只教語言、不談戀愛。
