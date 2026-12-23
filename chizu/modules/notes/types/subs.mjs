// 字幕檔（SRT、VTT、純文字帶時間）↔ [{ t 秒, text }]。
const CLOCK = /(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?/, sec = (m) => (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +m[4].padEnd(3, '0') / 1000 : 0);
const clean = (s) => s.replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim();
export function readSubs(text) {
  const src = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), out = [];
  if (/-->/.test(src)) for (const part of src.split(/\n{2,}/)) { const l = part.split('\n'), i = l.findIndex((x) => x.includes('-->')); if (i < 0) continue; const m = CLOCK.exec(l[i]), body = clean(l.slice(i + 1).join(' ')); if (m && body && body !== out.at(-1)?.text) out.push({ t: Math.round(sec(m) * 100) / 100, text: body }); }
  else for (const l of src.split('\n')) { const m = /^\s*[[(]?((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?)[\])]?\s*[-–:：]?\s*(.*)$/.exec(l); if (m) out.push({ t: sec(CLOCK.exec(m[1])), text: clean(m[2]) }); else if (l.trim() && out.length) out.at(-1).text = (out.at(-1).text + ' ' + clean(l)).trim(); }
  return out.filter((x) => x.text).sort((a, b) => a.t - b.t);
}
const stamp = (t) => { const ms = Math.round(t * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
export const writeSrt = (lines, dur) => lines.map((l, i) => `${i + 1}\n${stamp(l.t)} --> ${stamp(lines[i + 1]?.t ?? Math.max(dur || 0, l.t + 3))}\n${[l.text, l.tr].filter(Boolean).join('\n')}\n`).join('\n');
/** 現在播到第幾句（二分搜尋，長影片也不卡） */
export function lineAt(lines, t) { let a = 0, b = lines.length - 1, hit = -1; while (a <= b) { const m = (a + b) >> 1; if (lines[m].t <= t + .2) { hit = m; a = m + 1; } else b = m - 1; } return hit; }
