// 索引放在這裡建和查，畫面不會卡。資料庫由主執行緒讀寫（餘溫裡每個帳號的資料庫是在主執行緒分開的）。
import { createEngine } from './engine.mjs';
const engine = createEngine();
addEventListener('message', ({ data: { n, act, args } }) => {
  try { postMessage({ n, ok: engine[act](...args) }); } catch (e) { postMessage({ n, err: String(e?.message || e) }); }
});
postMessage({ n: 0 });
