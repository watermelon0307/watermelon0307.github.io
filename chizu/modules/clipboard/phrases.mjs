// 常用片語：貼出去的時候把 {日期}、{姓名} 這些換成當下的內容。純函式。
const pad = (n) => String(n).padStart(2, '0'), WEEK = '日一二三四五六', day = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const slash = (d) => `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
/** 自己會填的變數；游標和剪貼簿另外處理 */
export const VARS = [
  { id: '日期', hint: '2026/12/23', make: ({ now }) => slash(now) }, { id: '今天', hint: '12月23日', make: ({ now }) => `${now.getMonth() + 1}月${now.getDate()}日` }, { id: '明天', hint: '12月24日', make: ({ now }) => { const d = day(now, 1); return `${d.getMonth() + 1}月${d.getDate()}日`; } },
  { id: '星期', hint: '星期三', make: ({ now }) => '星期' + WEEK[now.getDay()] }, { id: '時間', hint: '14:05', make: ({ now }) => `${pad(now.getHours())}:${pad(now.getMinutes())}` }, { id: '姓名', hint: '你的名字', make: ({ name }) => name || '' }, { id: '剪貼簿', hint: '剛複製的', make: ({ clip }) => clip || '' }, { id: '游標', hint: '貼完停在這裡' }
];
const KNOWN = new Map(VARS.map((v) => [v.id, v])), HOLE = /\{([^{}\n]{1,16})\}/g;
/** 片語裡要問使用者的欄位（不認得的名稱）；姓名沒設定過也要問 */
export const asks = (text, { name = '' } = {}) => [...new Set([...text.matchAll(HOLE)].map((m) => m[1].trim()))].filter((k) => !KNOWN.has(k) || (k === '姓名' && !name));
export const uses = (text, id) => [...text.matchAll(HOLE)].some((m) => m[1].trim() === id);
/** 填好 → { text, cursor }，cursor 是游標該停在第幾個字，沒寫就是 -1 */
export function fillIn(text, { now = new Date(), name = '', clip = '', values = {} } = {}) {
  let out = '', cursor = -1, at = 0; for (const m of text.matchAll(HOLE)) { out += text.slice(at, m.index); at = m.index + m[0].length; const k = m[1].trim(); if (k === '游標') { if (cursor < 0) cursor = out.length; continue; } out += values[k] ?? KNOWN.get(k)?.make({ now, name, clip }) ?? ''; }
  return { text: out + text.slice(at), cursor };
}
