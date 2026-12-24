// 一段聲音或影片裡的時間：「1:20」「一分半」「1 分 20 秒」。影音工具和錄音筆都用這一份。
import { QTY, num } from '../../nl/number.mjs';

const AMOUNT = `(?:\\d+(?:\\.\\d+)?|${QTY})`;
export const LENGTH = `(?:\\d{1,2}:\\d{2}(?::\\d{2})?|${AMOUNT}\\s*(?:個)?\\s*(?:小時|分鐘?|秒鐘?)(?:半)?(?:\\s*${AMOUNT}\\s*秒鐘?)?)`;
/** 「1:20」「一分半」「1 分 20 秒」「10」→ 秒；看不懂回 null */
export function secondsIn(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (/^\d+(?:\.\d+)?$/.test(s)) return +s;
  if (/^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(s)) return s.split(':').reduce((n, x) => n * 60 + +x, 0);
  let all = 0,
    hit = false;
  for (const [, n, unit, half] of s.matchAll(new RegExp(`(${AMOUNT})\\s*個?\\s*(小時|分|秒)鐘?(半)?`, 'g'))) {
    const k = { 小時: 3600, 分: 60, 秒: 1 }[unit];
    all += (/^\d/.test(n) ? +n : num(n)) * k + (half ? k / 2 : 0);
    hit = true;
  }
  return hit ? all : null;
}
