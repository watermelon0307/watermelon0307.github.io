// 排程：找衝突、找空檔、看每天多滿。實際的程式：找空檔在 gaps.mjs，安排新的事（suggest、backward）在 plan.mjs，調整已經排好的（rearrange…）在 adjust.mjs，都從這裡匯出。
//
// 共用選項（都可省略，但 from 和 now 至少要有一個）：
//   tz           用哪個時區看「一天」，預設第一筆日程的時區
//   now          ISO；給了就不會排在這之前　　lead 至少幾分鐘後才開始（預設 0；自動安排時 10）
//   from, to     日期（整天，to 含當天）或 ISO 時刻；沒給 from 從 now 開始，沒給 to 看 days 天（預設 7）
//   workHours    { start:'09:00', end:'18:00', weekdays:[1,2,3,4,5] }，或好幾段的陣列，或 { 1:{ start, end }, 7:null }
//   protect      [{ label:'午餐', start:'12:00', end:'13:00', weekdays? }]，絕對不佔用；可以跨午夜
//   buffer       和前後行程至少隔幾分鐘　　step 開始時刻對齊幾分鐘（預設 15）
//   minFreeRatio 每天至少留白的比例（預設 0.2），自動安排不會超過
//   tentative    'busy'（預設，暫定的也算有事）| 'free'（可以蓋過暫定的）
//   allDay       'auto'（預設，跨兩天以上又標忙碌的才算整天沒空）| 'block' | 'ignore'
//   exclude      要當作不存在的日程 id 或 key（例如正在搬的那一筆）
export { conflicts, conflictsWith, freeGaps, freeSlots, capacity, capacityText } from './gaps.mjs';
export { suggest, repeatSlots, backward } from './plan.mjs';
export { rearrange, dependency, travelBuffer, movePatch } from './adjust.mjs';
export { DEFAULTS as SCHEDULE_DEFAULTS, SUGGESTED_PROTECT } from './busy.mjs';
export { isMovable } from './judge.mjs';
