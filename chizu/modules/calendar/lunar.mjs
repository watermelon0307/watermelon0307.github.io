// 日期旁邊的小字：節日優先，再來節氣，再來農曆初幾
import { settings } from '../../core/settings.mjs';
import { lunarText, festivals, solarTerm, toLunar } from '../../cal/lunar.mjs';
import { active } from '../../core/lang.mjs';
const memo = new Map();
function read(d) { let r = memo.get(d); if (r) return r; const f = festivals(d)[0], s = f ? '' : solarTerm(d), l = f || s ? null : toLunar(d); r = { t: f || s || (l ? (l.day === 1 ? l.monthName : l.dayName) : ''), fest: !!f }; if (memo.size > 2000) memo.clear(); memo.set(d, r); return r; }
export const lunarOf = (d) => (settings.get('cal.lunar', !active) ? read(d).t : '');
export const isFest = (d) => read(d).fest;
export { lunarText, festivals, solarTerm };
