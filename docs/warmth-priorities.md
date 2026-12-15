# 餘溫開發清單與驗收範圍

「使用指南與幫助 → 驗收 → 開發進度」可按以下順序自行勾選。畫面內的百分比只計算目前身分在這台裝置上的勾選。表中的批次對應[分階段驗收紀錄](warmth-refinement-2026-12-14.md)，連結指向相關程式或測試。每一列只涵蓋已列的範圍，尚未核實的依賴另列。

## P0 · 基礎穩定性

| 項目 | 已有證據 | 尚待確認 |
|---|---|---|
| 修復 API 與 Gateway 連線問題 | 第 15、32–35 批，[連線診斷及重試](../tools/check/diagnostics.e2e.mjs) | 正式服務的失聯、復原及各地區網路 |
| 修復登入、額度及重複扣款 | 第 1、18–23 批，[模型請求與帳務](../supabase/functions/llm/handler_test.ts) | 正式帳本、換證與實際退款入帳 |
| 完善資料保存與自動備份 | 第 1、9–10、153–155 批，[還原與回滾](../tools/cloud-save-test/restore.e2e.mjs) | 不同實機同時寫入雲端的衝突情境 |
| 清除無效按鈕及假功能 | 第 199、203 批，[入口索引](architecture-inventory.md)與[逐頁檢查](../tools/check/check.mjs) | 已開啟頁面仍需逐一驗證各項寫入權限和持久化 |
| 建立錯誤監控與測試機制 | 第 24–31、209 批，[診斷脫敏](../tools/check/diagnostics.test.mjs)及[回報流程](../tools/check/feedback.e2e.mjs) | 正式回報接收端與營運端處理 |

## P1 · 核心聊天體驗

| 項目 | 已有證據 | 尚待確認 |
|---|---|---|
| 重構 AI 角色提示詞引擎 | 第 49–56 批，[區塊、順序與衝突測試](../tools/check/facts.e2e.mjs) | 各模型實際請求與預覽的一致性 |
| 完善防 OOC 系統 | 第 44–48 批，[角色測試與比較](../tools/check/facts.e2e.mjs) | 真實模型長對話的一致性仍需人工評測 |
| 升級長期記憶 3.0 | 第 36–43、109、151 批，[群組記憶](../tools/check/group-memory.test.mjs) | 長時跨裝置更新與向量重建後的結果 |
| 完成世界書動態注入 | 第 2、77–78、89–90、107 批，[世界書觸發](../tools/perf-test/world.e2e.mjs) | 外部模型在真實上下文限制下實際採用的內容 |
| 優化聊天介面及串流輸出 | 第 70–75、87–88、147–148 批，[聊天整合](../tools/vec-test/vecmem.e2e.mjs) | 手機實體鍵盤、切網和串流中斷續接 |
| 完善語音通話與訊息操作 | 第 3、86、108、110–114 批，[通話介面](../tools/check/character-theme.e2e.mjs) | 實機麥克風、音訊裝置切換和遠端語音服務 |

## P2 · 產品體驗

| 項目 | 已有證據 | 尚待確認 |
|---|---|---|
| 統一設計規範 | 第 203、210 批，[共用元件](../tools/check/shared-ui.e2e.mjs) | 尚未共用的舊元件見[盤點](warmth-audit-2026-12-15.md) |
| 完善九套主題 | 第 82–86 批，[角色主題測試](../tools/check/character-theme.e2e.mjs) | 角色主題與全域主題分開驗收，九套全域主題尚缺完整矩陣 |
| 升級 Theme Studio | 第 4–5、155、210 批，[工坊草稿](../tools/check/studio-draft.e2e.mjs) | 跨裝置主題包及各平台字型 |
| 優化 WARMTH OS | 第 91–105、241 批，[視窗、焦點與帳號隔離](../tools/perf-test/windows.e2e.mjs) | 原生桌面與觸控實機 |
| 完善角色創建器與搜尋引擎 | 第 57–69、234–236、242–243 批，[匯入中斷](../tools/check/card-recovery.e2e.mjs)與[公開圖鑑](../tools/check/catalog.e2e.mjs) | [待建角色、缺圖與未核實來源](character-progress.md)，舊版匯入相容性 |

## P3 · 大型生態

| 項目 | 已有證據 | 尚待確認 |
|---|---|---|
| 重構 ANGEL.NET 社交引擎 | 第 6–14、122 批，[社交測試](../tools/moments-test/) | 多個真實帳號的跨端可見性、封鎖與推送 |
| 建立新霓市持續型世界 | 第 1 批盤點及[現有模組測試](../tools/neon-test/) | 長期離線結算仍待驗證。依使用者指示跳過第 65–68 節 |
| 完善娛樂與跑團系統 | 第 81 批驗證聊天入口，[現有跑團測試](../tools/trpg-test/run.js) | 尚缺完整多人重連與主持人權限驗收 |
| 整合跨模組事件及通知 | 第 133–136、198 批，[事件](../tools/perf-test/events.e2e.mjs)和[共用設定](../tools/check/preferences.e2e.mjs) | 裝置通知授權、背景推送及跨端去重 |
| 完善模型路由 | 第 15–19、46–47 批，[官方模型服務](../supabase/functions/llm/index.ts) | 各供應商實際路由、費率及失效回退 |
