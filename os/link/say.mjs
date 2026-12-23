// 字幕的純函式：時間點怎麼寫、怎麼讀、改過字之後怎麼對回去。
// 伺服器只收一段字（meta.caption，2000 字），所以有時間點的字幕一句一行，前面寫 [0:03]；沒有時間點就是一般的一段話。
const two = (n) => (n < 10 ? '0' : '') + n, LINE = /^\[(\d{1,3}):([0-5]\d)\](.*)$/;
export const MAX = 2000;
export const pack = (cues) => cues.map((c) => '[' + Math.floor(c.t / 60) + ':' + two(Math.floor(c.t % 60)) + ']' + c.text.replace(/\s+/g, ' ').trim()).join('\n');
/** 一段字幕 → [{ t, text }]；沒有時間點（或有一行不是）就是 null */
export function cues(caption) {
  const rows = String(caption || '').split('\n').filter((x) => x.trim()), out = []; if (rows.length < 2) return null;
  for (const r of rows) { const m = LINE.exec(r.trim()); if (!m) return null; const t = m[1] * 60 + +m[2]; if (out.length && t < out.at(-1).t) return null; out.push({ t, text: m[3].trim() }); }
  return out;
}
/** 給人看的字：不含時間點 */
export const words = (caption) => cues(caption)?.map((c) => c.text).join('\n') || String(caption || '').trim();
/** 改完之後再包起來：行數沒變就把時間對回去，變了就只留字（不亂猜時間） */
export function repack(text, was) {
  const rows = String(text || '').split('\n').map((x) => x.trim()).filter(Boolean), out = was && was.length > 1 && rows.length === was.length ? pack(rows.map((x, i) => ({ t: was[i].t, text: x }))) : rows.join('\n');
  return out.length <= MAX ? out : rows.join('\n').slice(0, MAX);
}
/** 播到第幾句 */
export const at = (list, sec) => { let i = -1; while (i + 1 < list.length && list[i + 1].t <= sec + .15) i++; return i; };
