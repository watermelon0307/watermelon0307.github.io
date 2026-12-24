// 流程之間、分頁之間的消息。
// 事件：emit('task.done', { task… })，觸發器、「等某件事發生」都從這裡聽。
// 分頁：執行中的狀態播給其他分頁看；按了同意、暫停、取消，由真正在跑的那一頁處理。
const ears = new Set();
export const emit = (type, data = {}, meta = {}) => { for (const f of [...ears]) { try { f({ type, data, ...meta }); } catch (e) { console.error(e); } } };
export const listen = (fn) => { ears.add(fn); return () => ears.delete(fn); };

const line = typeof BroadcastChannel === 'function' && typeof window !== 'undefined' ? new BroadcastChannel('chizu-flow') : null, takers = new Set();
if (line) line.onmessage = ({ data }) => takers.forEach((f) => f(data));
export const tell = (m) => { try { line?.postMessage(m); } catch { /* 有不能複製的東西就不播 */ } };
export const hear = (fn) => { takers.add(fn); return () => takers.delete(fn); };
