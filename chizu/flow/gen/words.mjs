// 讀句子用的小工具。比對一律用折過的文字（繁簡、全形半形、大小寫看成一樣，長度不變），名稱與網址再照位置回原文拿。
import { fold, rx } from '../../nl/fold.mjs';
import { chineseNumber } from '../../nl/index.mjs';

export { fold };
export const G = rx('gd'), R = rx('');
export const NUM = '(?:\\d{1,4}(?:\\.\\d+)?|半|[零〇一二兩三四五六七八九十百]{1,5})';
export const num = (s) => { const v = chineseNumber(String(s ?? '').trim()); return Number.isFinite(v) ? v : null; };

/** 一段可以邊讀邊劃掉的文字：劃掉的地方換成空白，位置才不會跑掉。 */
export function sheet(text) {
  const raw = String(text ?? '').trim();
  return { raw, s: fold(raw) };
}
const blank = (s, from, to) => s.slice(0, from) + ' '.repeat(to - from) + s.slice(to);
export const strike = (sh, from, to) => { sh.s = blank(sh.s, from, to); };
/** 找第一個符合的；回傳 { at, end, m, raw(n) }，raw(1) 是第一個括號在原文裡的字。 */
export function find(sh, re, from = 0) {
  re.lastIndex = from; const m = re.exec(sh.s); re.lastIndex = 0;
  return m ? hit(sh, m) : null;
}
export function findAll(sh, re) { re.lastIndex = 0; const list = [...sh.s.matchAll(re)]; re.lastIndex = 0; return list.map((m) => hit(sh, m)); }
const hit = (sh, m) => ({ at: m.index, end: m.index + m[0].length, m, raw: (n = 0) => { const span = m.indices?.[n]; return span ? sh.raw.slice(...span).trim() : ''; } });
/** 還沒被劃掉的字，照原文（折過的字可能變成簡體，不能拿給人看） */
export const leftover = (sh) => [...sh.s].length === sh.s.length ? [...sh.s].map((c, i) => (c === ' ' ? ' ' : sh.raw[i])).join('') : sh.s;
/** 找到就順便劃掉。 */
export function take(sh, re) { const h = find(sh, re); if (h) strike(sh, h.at, h.end); return h; }
export function takeAll(sh, re) { const list = findAll(sh, re); for (const h of list) strike(sh, h.at, h.end); return list; }

/** 「三天」「兩小時」「半小時」→ 分鐘 */
const UNIT = { 分: 1, 分鐘: 1, 分钟: 1, 小時: 60, 小时: 60, 鐘頭: 60, 钟头: 60, 刻鐘: 15, 刻钟: 15, 天: 1440, 日: 1440, 週: 10080, 周: 10080, 禮拜: 10080, 礼拜: 10080, 星期: 10080 };
export function minutes(n, unit) { const v = num(n), u = UNIT[String(unit || '').replace(/^[個个]/, '')]; return v === null || !u ? null : Math.round(v * u); }
export const LENGTH = `(${NUM})\\s*(個?(?:小時|鐘頭|禮拜|星期)|分鐘?|刻鐘|天|日|週)`;
export const spanText = (min) => (min % 10080 === 0 ? `${min / 10080} 週` : min % 1440 === 0 ? `${min / 1440} 天` : min % 60 === 0 ? `${min / 60} 小時` : `${min} 分鐘`);

/** 引號裡的名稱：「工作日誌」『…』《…》"…" */
export const NAME = '[「『《"]([^」』》"]{1,40})[」』》"]';
const NOT_URL = '\\s,，。、；！？「」『』（）()<>"';
export const URL = `(https?:\\/\\/[^${NOT_URL}]+)(?![^${NOT_URL}])`;                    // 後面要剛好斷開，不然會只認到半個網址
export const MAIL = '([a-z0-9][\\w.+-]*@[a-z0-9-]+(?:\\.[a-z0-9-]+)+)';
export const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/^[\s，。、；：,.;:！!？?]+|[\s，。、；：,;:！!？?]+$/g, '').trim();
