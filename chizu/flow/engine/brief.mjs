// 執行紀錄要存的樣子：能複製進 IndexedDB、不含機密、不會太大。完整的結果另外放（見 state.mjs），這裡只留給人看的摘要。
import { secrets } from '../../core/secrets.mjs';

const TEXT = 4000, ITEMS = 20, DEPTH = 6, TOTAL = 24000;
/** 只留資料：函式、訊號、DOM、循環參照都拿掉；日期變成文字，檔案留名稱與大小。 */
export function plain(v, depth = 0, seen = new Set()) {
  if (v === null || v === undefined) return v ?? null; const t = typeof v;
  if (t === 'string' || t === 'boolean') return v; if (t === 'number') return Number.isFinite(v) ? v : null; if (t === 'bigint') return String(v); if (t !== 'object') return undefined;
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString(); if (v instanceof Error) return { message: v.message };
  if (typeof Blob !== 'undefined' && v instanceof Blob) return { name: v.name || '', mime: v.type, size: v.size };
  if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return { size: v.byteLength };
  if (depth > 12 || seen.has(v)) return null; seen.add(v);
  try {
    if (v instanceof Map) return plain(Object.fromEntries(v), depth, seen); if (v instanceof Set) return plain([...v], depth, seen);
    if (Array.isArray(v)) return v.map((x) => plain(x, depth + 1, seen) ?? null);
    const out = {}; for (const [k, x] of Object.entries(v)) { const p = plain(x, depth + 1, seen); if (p !== undefined) out[k] = p; } return out;
  } finally { seen.delete(v); }
}
function cut(v, depth, room) {
  if (typeof v === 'string') { const max = Math.min(TEXT, room.left); const s = v.length > max ? v.slice(0, Math.max(80, max)) + `…（共 ${v.length.toLocaleString('en-US')} 字）` : v; room.left -= Math.min(s.length, room.left); return s; }
  if (v === null || typeof v !== 'object') { room.left -= Math.min(8, room.left); return v; }
  if (depth > DEPTH || room.left < 40) return Array.isArray(v) ? `（${v.length} 筆）` : '（內容太大，沒有存進紀錄）';
  if (Array.isArray(v)) { const out = v.slice(0, ITEMS).map((x) => cut(x, depth + 1, room)); if (v.length > ITEMS) out.push(`…還有 ${v.length - ITEMS} 筆`); return out; }
  const out = {}; for (const [k, x] of Object.entries(v)) { room.left -= Math.min(k.length + 4, room.left); out[k] = cut(x, depth + 1, room); } return out;
}
/** 給紀錄用的摘要：遮掉機密、長的截短。 */
export const brief = (v) => cut(secrets.redact(plain(v)), 0, { left: TOTAL });
export const sizeOf = (v) => { try { return JSON.stringify(v)?.length || 0; } catch { return Infinity; } };
