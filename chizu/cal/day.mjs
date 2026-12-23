// 日期與時刻的整數運算，cal/ 全部模組共用。
// 日期一律先換成「1970-01-01 起第幾天」再算：不經過 Date，就不會被執行環境的時區影響，展開大量重複日程也快得多。

export const pad2 = (n) => (n < 10 ? '0' + n : '' + n);
const pad4 = (n) => (n > 999 ? '' + n : ('000' + n).slice(-4));

// 西曆年月日 → 日數（把二月排到年底，閏日就不用特別判斷）
export function toDay(y, m, d) {
  if (m <= 2) y--;
  const era = Math.floor(y / 400), yoe = y - era * 400;
  const doy = Math.floor((153 * (m > 2 ? m - 3 : m + 9) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}

export function fromDay(n) {
  n += 719468;
  const era = Math.floor(n / 146097), doe = n - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153), m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d: doy - Math.floor((153 * mp + 2) / 5) + 1 };
}

export const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInMonth = (y, m) => (m === 2 ? (isLeapYear(y) ? 29 : 28) : m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31);

// 'YYYY-MM-DD'（後面接時刻也可以，只看前 10 個字）→ 日數；不是真的日期回 NaN
export function dayNum(s) {
  if (typeof s !== 'string' || s.length < 10 || s.charCodeAt(4) !== 45 || s.charCodeAt(7) !== 45) return NaN;
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m) ? toDay(y, m, d) : NaN;
}

export function dayStr(n) {
  const { y, m, d } = fromDay(n);
  return pad4(y) + '-' + pad2(m) + '-' + pad2(d);
}

export const isDate = (s) => typeof s === 'string' && s.length === 10 && !Number.isNaN(dayNum(s));
export const addDays = (date, n) => dayStr(dayNum(date) + n);
export const diffDays = (a, b) => dayNum(b) - dayNum(a);

// 星期：1＝週一 … 7＝週日
export const weekdayOf = (n) => ((((n + 3) % 7) + 7) % 7) + 1;
export const weekday = (date) => weekdayOf(dayNum(date));

// 'HH:mm' → 當天第幾分鐘（'24:00' 表示當天結束）；不是時刻回 NaN
export function toMin(s) {
  const m = /^(\d{1,2}):(\d{2})/.exec(s ?? '');
  if (!m) return NaN;
  const v = +m[1] * 60 + +m[2];
  return +m[2] < 60 && v <= 1440 ? v : NaN;
}
export const fromMin = (n) => pad2(Math.floor(n / 60)) + ':' + pad2(Math.round(n % 60));

// 同步或匯入來的欄位可能不是清單、或夾著空的項目；讀之前先過這一關，一筆壞資料才不會讓整個畫面出不來
export const asList = (v) => (Array.isArray(v) ? v.filter((x) => x !== null && x !== undefined) : []);

export const WEEKDAY_NAMES = ['一', '二', '三', '四', '五', '六', '日'];
export const weekdayName = (w) => '週' + WEEKDAY_NAMES[w - 1];
