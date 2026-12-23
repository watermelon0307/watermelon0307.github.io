// 搜尋列直接給答案：打色碼、時間戳、cron、一段 JSON 就看得到結果，按下去才打開工具。
import { toHex, rgbOf, toHsl, nameOf } from '../../core/color.mjs';
import { checkCron } from '../../calc/cron.mjs';
import { fmtDate, timeOf, localTz, nowISO } from '../../core/time.mjs';
import { readTime, agoText } from './logic/time.mjs';
import { openTool, copy } from './parts.mjs';

const color = (q) => {
  if (!/^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([^)]+\))$/i.test(q)) return null; const hex = toHex(q); if (!hex) return null; const rgb = rgbOf(hex).map((v) => Math.round(v * 255)), [h, s, l] = toHsl(hex).map(Math.round);
  return [{ id: 'color', icon: 'palette', title: `${hex.toUpperCase()}・${nameOf(hex)}`, sub: `rgb(${rgb.join(', ')})　hsl(${h}, ${s}%, ${l}%)`, run: () => openTool('color', { hex }) }, { id: 'color-rgb', icon: 'copy', title: `複製 rgb(${rgb.join(', ')})`, run: () => copy(`rgb(${rgb.join(', ')})`) }];
};
const stamp = (q) => { if (!/^\d{10}(\d{3})?$/.test(q)) return null; const t = readTime(q, localTz()); if (!t || t.ms < 9e11 || t.ms > 4.2e12) return null; const iso = new Date(t.ms).toISOString(); return [{ id: 'stamp', icon: 'clock', title: `${fmtDate(iso, { year: true })} ${timeOf(iso)}`, sub: `時間戳・${agoText(t.ms, Date.parse(nowISO()))}`, run: () => openTool('time', { text: q }) }]; };
const cron = (q) => { if (!/^[\d*/,\-?LW#]+(\s+[\w*/,\-?#]+){4}$/i.test(q)) return null; const r = checkCron(q, { from: nowISO(), tz: localTz(), count: 1 }); return r.ok ? [{ id: 'cron', icon: 'calendar-clock', title: r.description, sub: r.next[0] ? `下一次 ${fmtDate(r.next[0])} ${timeOf(r.next[0])}` : '這個日子不會出現', run: () => openTool('cron', { form: { kind: 'custom', cron: q } }) }] : null; };
const json = (q) => { if (!/^[[{][\s\S]{3,}[\]}]$/.test(q)) return null; let ok = true; try { JSON.parse(q); } catch { ok = false; } return [{ id: 'json', icon: 'braces', title: ok ? '整理這段 JSON' : '這段 JSON 有錯，看看錯在哪', run: () => openTool('json', { text: q }) }]; };
export const findDirect = (q) => { const s = q.trim(); return color(s) || stamp(s) || cron(s) || json(s) || []; };
