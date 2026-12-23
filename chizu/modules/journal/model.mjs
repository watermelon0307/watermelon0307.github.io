// 一頁裡「照資料算出來」的東西：印在紙上的日期字、月曆、表格、可以點的小格子、形狀、月亮。
// 每個 model 都回傳 { svg, texts, cells }：svg 是線和圖案，texts 是字（DOM 畫、匯出時照位置再畫一次），cells 是點得到的格子。
import { f, clamp, rrect, svg, mix, rng, seedOf, uid } from './draw.mjs';
import { stickerSVG } from './stickers.mjs';
import { styleOf } from './styles.mjs';
import { LEVELS } from '../mood/data.mjs';
import { toDate, today, WEEK, weekNumber, startOfWeek, addDays, diffDays, endOfMonth } from '../../core/time.mjs';
import { toLunar, lunarDayName, lunarMonthName, solarTerm } from '../../cal/lunar.mjs';

export const SKIES = [['sun', '晴'], ['partly', '多雲時晴'], ['cloud', '陰'], ['rain', '雨'], ['thunder', '雷雨'], ['snow', '雪'], ['wind', '風大'], ['fog', '有霧']];
export const skyName = (id) => SKIES.find((s) => s[0] === id)?.[1] || '';
export const moodName = (v) => (v ? LEVELS[v - 1]?.name || '' : '');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], p2 = (n) => String(n).padStart(2, '0');
/** 屬性裡的字串一律先過這裡：頁面可能來自匯入或別人的模板，不能讓引號跑出去 */
export const safe = (s) => String(s ?? '').replace(/[<>"&]/g, '');
const termName = (d) => { const t = solarTerm(d); return typeof t === 'string' ? t : t?.name || ''; };
/** 這一天落在哪個節氣裡 */
export function termOf(date) { for (let i = 0; i < 17; i++) { const n = termName(addDays(date, -i)); if (n) return n; } return ''; }
const lunar = (d) => { try { return toLunar(d); } catch { return null; } };

/** 從那一頁的日期換到別的日子：w3 這一週的第 3 天、m3 今年三月、+1 明天、+1m 下個月（月份都從 1 號算） */
export function shiftDate(date, to) {
  if (!to) return date; if (to[0] === 'w') return addDays(startOfWeek(date), +to.slice(1) - 1); if (to[0] === 'm') return `${date.slice(0, 5)}${p2(+to.slice(1))}-01`;
  if (!to.endsWith('m')) return addDays(date, +to); const n = date.slice(0, 4) * 12 + +date.slice(5, 7) - 1 + parseInt(to, 10); return `${Math.floor(n / 12)}-${p2((n % 12) + 1)}-01`;
}
/** {D} {MM} {MMMM} {週} {w3:D} {+1:D} {m3:MMM} {+1m:M} → 真的日期字 */
export function autoText(tpl, page) {
  return String(tpl).replace(/\{(?:(w[1-7]|m\d\d?|[+-]\d+m?):)?([^{}]+)\}/g, (_, shift, k) => {
    const date = shiftDate(page.date || today(), shift), d = toDate(date), m = d.getMonth(), w = d.getDay(), one = { D: d.getDate(), DD: p2(d.getDate()), M: m + 1, MM: p2(m + 1), MMM: MONTHS[m].slice(0, 3), MMMM: MONTHS[m], MMMU: MONTHS[m].slice(0, 3).toUpperCase(), MMMMU: MONTHS[m].toUpperCase(), Y: d.getFullYear(), YY: p2(d.getFullYear() % 100), ddd: DAYS[w].slice(0, 3), dddd: DAYS[w], dddU: DAYS[w].slice(0, 3).toUpperCase(), ddddU: DAYS[w].toUpperCase(), 週: '週' + WEEK[w], 日: WEEK[w] };
    if (k in one) return one[k];
    if (k === 'W') return weekNumber(date); if (k === 'doy') return diffDays(date.slice(0, 5) + '01-01', date) + 1; if (k === 'days') return +endOfMonth(date).slice(8);
    if (k === 'lunar' || k === 'lday') { const l = lunar(date); return l ? (k === 'lday' ? lunarDayName(l.day) : lunarMonthName(l.month, l.leap) + lunarDayName(l.day)) : ''; }
    if (k === 'term') return termOf(date); if (k === 'mood') return moodName(page.mood); if (k === 'sky') return skyName(page.weather?.sky); if (k === 'temp') return page.weather?.temp || page.weather?.temp === 0 ? page.weather.temp + '°' : ''; if (k === 'place') return page.place || '';
    return '';
  }).replace(/[・\s,]+$/, '');
}

// ---------- 月亮 ----------
/** 那天的月亮：農曆幾號就缺多少 */
export function moonSVG(date, w, lit = '#F6E3A8', dark = '#D9D2EA') {
  const l = lunar(date || today()), p = (((l?.day || 15) - 1) / 29.53) % 1, R = w / 2 - 1, k = Math.cos(2 * Math.PI * p), up = p < 0.5, r = f(Math.max(0.01, Math.abs(k) * R));
  const d = `M0 ${-R}A${R} ${R} 0 0 ${up ? 1 : 0} 0 ${R}A${r} ${R} 0 0 ${(k > 0) === up ? 0 : 1} 0 ${-R}Z`;
  return svg(w, w, `<g transform="translate(${w / 2} ${w / 2})"><circle r="${R}" fill="${safe(dark)}"/><path d="${d}" fill="${safe(lit)}"/><g fill="${mix('#B98F3A', '#FFFFFF', 0.2)}" opacity=".18"><circle cx="${f(-R * 0.3)}" cy="${f(-R * 0.28)}" r="${f(R * 0.2)}"/><circle cx="${f(R * 0.34)}" cy="${f(R * 0.1)}" r="${f(R * 0.27)}"/><circle cx="${f(-R * 0.1)}" cy="${f(R * 0.5)}" r="${f(R * 0.14)}"/></g></g>`);
}

// ---------- 形狀 ----------
export function shapeSVG(el) {
  const c = el.fill ? safe(el.fill) : 'none', s = el.stroke ? ` stroke="${safe(el.stroke)}" stroke-width="${+el.sw || 1}" stroke-linecap="${el.dash ? 'butt' : 'round'}" stroke-linejoin="round"${el.dash ? ` stroke-dasharray="${safe(el.dash)}"` : ''}` : '', w = el.w, h = el.h, q = (+el.sw || 0) / 2;
  if (el.k === 'hline') return svg(w, h, `<path d="M0 ${f(h / 2)}H${f(w)}"${s}/>`); if (el.k === 'vline') return svg(w, h, `<path d="M${f(w / 2)} 0V${f(h)}"${s}/>`);
  if (el.k === 'orb') { const id = uid(), R = Math.min(w, h) / 2; return svg(w, h, `<linearGradient id="${id}" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${safe(el.fill2 || el.fill)}"/></linearGradient><circle cx="${f(w / 2)}" cy="${f(h / 2)}" r="${f(R)}" fill="url(#${id})"/><path d="M${f(w / 2 - R * 0.72)} ${f(h / 2 - R * 0.26)}A${f(R * 0.77)} ${f(R * 0.77)} 0 0 1 ${f(w / 2 - R * 0.1)} ${f(h / 2 - R * 0.76)}" stroke="#fff" stroke-width="${f(R * 0.05)}" stroke-linecap="round" opacity=".6"/>`); }
  if (el.k === 'rect') return svg(w, h, `<path d="${rrect(q, q, w - 2 * q, h - 2 * q, el.rx || 0.01)}" fill="${c}"${s}/>`); if (el.k === 'oval') return svg(w, h, `<ellipse cx="${f(w / 2)}" cy="${f(h / 2)}" rx="${f(w / 2 - q)}" ry="${f(h / 2 - q)}" fill="${c}"${s}/>`);
  return svg(w, h, `<path d="${safe(el.d_)}" fill="${c}"${s}${el.even ? ' fill-rule="evenodd"' : ''}/>`, { vb: `0 0 ${+el.vw || w} ${+el.vh || h}` });
}

// ---------- 清單的記號 ----------
const LEAF = 'M2 12C2 5 7 2 13 2C13 9 9 13 3.500 12.500M3 12.500L8.500 7', HEART = 'M7.500 13C2.500 9.500 1 6.500 2 4C3.200 1.500 6.300 1.800 7.500 4.200C8.700 1.800 11.800 1.500 13 4C14 6.500 12.500 9.500 7.500 13Z', STAR = 'M7.500 1.200L9.300 5.500L13.900 5.900L10.400 8.900L11.500 13.500L7.500 11L3.500 13.500L4.600 8.900L1.100 5.900L5.700 5.500Z', LINE = (d, c, w = 1.1) => `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export function markSVG(kind, on, color, main) { const c = safe(color), m = safe(main), tick = LINE('M3.400 7.800L6.500 10.800L12.500 3.200', c, 1.6), body = { box: `<rect x="1.500" y="1.500" width="12" height="12" rx="2" stroke="${c}" stroke-width="1"${on ? ` fill="${m}" fill-opacity=".35"` : ''}/>`, round: `<circle cx="7.500" cy="7.500" r="6" stroke="${c}" stroke-width="1"${on ? ` fill="${m}" fill-opacity=".4"` : ''}/>`, dot: `<circle cx="7.500" cy="7.500" r="${on ? 3.4 : 2.2}" fill="${on ? m : c}"/>`, dash: LINE('M3 7.500H12', c, 1.3), leaf: `<path d="${LEAF}" stroke="${c}" stroke-width="1.100" stroke-linecap="round" fill="${m}" fill-opacity="${on ? 0.75 : 0.18}"/>`, heart: `<path d="${HEART}" stroke="${c}" stroke-width="1" fill="${m}" fill-opacity="${on ? 0.85 : 0.12}"/>`, star: `<path d="${STAR}" stroke="${c}" stroke-width="1" stroke-linejoin="round" fill="${m}" fill-opacity="${on ? 0.9 : 0.15}"/>` }[kind] || ''; return svg(15, 15, body + (on && ['box', 'round'].includes(kind) ? tick : '')); }
export const LIST_MARKS = [['box', '方格'], ['round', '圓圈'], ['dot', '圓點'], ['dash', '短線'], ['num', '數字'], ['leaf', '葉子'], ['heart', '愛心'], ['star', '星星']];

// ---------- 可以點的小格子 ----------
const STAR5 = 'M12 2.500L14.900 9L22 9.700L16.600 14.400L18.200 21.400L12 17.700L5.800 21.400L7.400 14.400L2 9.700L9.100 9Z', HEART5 = 'M12 21C4 15.500 1.500 10.500 3 6.500C4.700 2.500 9.800 3 12 7C14.200 3 19.300 2.500 21 6.500C22.500 10.500 20 15.500 12 21Z', CUP = 'M4 3H20L17.800 21H6.200Z', DROP = 'M12 2.500C17 8.500 19.500 12 19.500 15A7.500 7.500 0 0 1 4.500 15C4.500 12 7 8.500 12 2.500Z', LEAF5 = 'M4 20C3 9 10 3 21 3C21 14 15 21 4 20Z', ROUND5 = 'M12 2.500a9.500 9.500 0 1 0 .01 0Z';
const at = (x, y, k, body) => `<g transform="translate(${f(x)} ${f(y)}) scale(${f(k)})">${body}</g>`, nest = (s, x, y, o) => s.replace('<svg', `<svg x="${f(x)}" y="${f(y)}"${o < 1 ? ` opacity="${o}"` : ''}`);
const icon = { stars: STAR5, hearts: HEART5, cups: CUP, drops: DROP, leaves: LEAF5, rounds: ROUND5 };
/** 一格一格點的東西。v：數量，或 '0101…'（每格開關） */
export function trackModel(el, page) {
  const st = styleOf(page.style), c = safe(el.color || st.soft), m = safe(el.main || st.main), { w, h } = el, cells = [], texts = []; let s = '';
  if (el.k === 'faces') { const g = w / 5, z = Math.min(g - 4, h); for (let i = 1; i <= 5; i++) { const x = g * (i - 0.5), on = page.mood === i; if (on) s += `<circle cx="${f(x)}" cy="${f(h / 2)}" r="${f(z / 2 + 2)}" fill="${m}" opacity=".5"/>`; s += nest(stickerSVG('mood.m' + i, z, on ? safe(el.ink || st.ink) : c), x - z / 2, h / 2 - z / 2, on ? 1 : 0.62); cells.push({ k: i, x: g * (i - 1), y: 0, w: g, h, label: '心情：' + moodName(i), on }); } }
  else if (el.k === 'sky') { const n = el.n || 5, g = w / n, z = Math.min(g - 1, h * 1.12); SKIES.slice(0, n).forEach(([id, name], i) => { const x = g * (i + 0.5), on = page.weather?.sky === id; s += nest(stickerSVG('sky.' + id, z), x - z / 2, h / 2 - z / 2, on ? 1 : 0.3); cells.push({ k: id, x: g * i, y: 0, w: g, h, label: '天氣：' + name, on }); }); }
  else if (icon[el.k]) { const n = el.n || 5, g = w / n, z = Math.min(g * 0.86, h), k = z / 24; for (let i = 0; i < n; i++) { const on = i < (+el.v || 0); s += at(g * (i + 0.5) - z / 2, h / 2 - z / 2, k, `<path d="${icon[el.k]}" fill="${m}" fill-opacity="${on ? 1 : 0.08}" stroke="${on ? mix(m[0] === '#' && m.length === 7 ? m : '#888888', '#3A2A20', 0.3) : c}" stroke-width="${f(1 / k)}" stroke-linejoin="round"/>${el.k === 'cups' && on ? '<path d="M5.200 9H18.800" stroke="#fff" stroke-width="1.200" opacity=".7"/>' : ''}`); cells.push({ k: i, x: g * i, y: 0, w: g, h, label: `${i + 1}`, on }); } }
  else if (el.k === 'bar') { const v = clamp(+el.v || 0, 0, 100); s = `<path d="${rrect(0.5, h / 2 - 4.5, w - 1, 9, 4.5)}" stroke="${c}" stroke-width=".8" fill="#fff" fill-opacity="${el.dim ?? 0.5}"/>${v ? `<path d="${rrect(2, h / 2 - 3, Math.max(6, (w - 4) * v / 100), 6, 3)}" fill="${m}"/>` : ''}`; for (let i = 0; i <= 10; i++) cells.push({ k: i * 10, x: (w * i) / 11, y: 0, w: w / 11, h, label: i * 10 + '%', on: v === i * 10 }); }
  else if (el.k === 'count') { const left = el.to ? diffDays(page.date || today(), el.to) : null; texts.push({ k: 'n', s: left === null ? '選一天' : String(Math.abs(left)), x: 0, y: h * 0.3, w, h: h * 0.4, size: left === null ? 22 : Math.min(h * 0.42, (w * 0.86) / String(Math.abs(left)).length / 0.62), lh: h * 0.4, font: st.num, color: el.ink || st.ink, align: 'center' }, { k: 't', s: left === null ? '' : left > 0 ? '天以後' : left ? '天以前' : '就是今天', x: 0, y: h * 0.72, w, h: 18, size: 12, lh: 18, font: st.small, color: c, align: 'center' }); cells.push({ k: 'to', x: 0, y: 0, w, h, label: '選日子' }); }
  else if (el.k === 'days') {  // 一天一列、一項一欄：左半 1～16 日，右半 17 日以後
    const day = page.date || today(), days = +endOfMonth(day).slice(8), first = (toDate(day.slice(0, 8) + '01').getDay() + 6) % 7, cols = el.cols || 5, head = 18, lead = 40, half = w / 2 - 9, gw = (half - lead) / cols, gh = (h - head) / 16, z = Math.min(gw, gh) - 6, v = String(el.v || '');
    for (const side of [0, 1]) for (let i = 0; i < cols; i++) texts.push({ k: `h${side}${i}`, s: String(i + 1), x: side * (half + 18) + lead + i * gw, y: 0, w: gw, h: 14, size: 10, lh: 14, font: st.small, color: c, align: 'center' });
    for (let d = 1; d <= days; d++) {
      const x0 = d > 16 ? half + 18 : 0, y = head + ((d - 1) % 16) * gh, wd = (first + d - 1) % 7; s += `<path d="M${f(x0)} ${f(y + gh)}h${f(half)}" stroke="${safe(el.line || st.line)}" stroke-width=".7"/>`;
      texts.push({ k: 'd' + d, s: String(d), x: x0, y: y + gh / 2 - 8, w: 18, h: 16, size: 12, lh: 16, font: st.num, color: safe(el.ink || st.ink), align: 'right' }, { k: 'e' + d, s: WEEK[(wd + 1) % 7], x: x0 + 22, y: y + gh / 2 - 7, w: 14, h: 14, size: 9, lh: 14, font: st.pen === 'hand' ? 'light' : st.pen, color: wd > 4 ? m : c });
      for (let i = 0; i < cols; i++) { const k = (d - 1) * cols + i, on = v[k] === '1'; s += `<circle cx="${f(x0 + lead + gw * (i + 0.5))}" cy="${f(y + gh / 2)}" r="${f(z / 2)}" fill="${m}" fill-opacity="${on ? 0.95 : 0}" stroke="${on ? m : c}" stroke-width=".8" stroke-opacity="${on ? 1 : 0.55}"/>`; cells.push({ k, x: x0 + lead + gw * i, y, w: gw, h: gh, label: `${d} 日第 ${i + 1} 項`, on }); }
    }
  } else if (el.k === 'cols') {  // 一欄一欄往上疊的長條，點哪一格就疊到那裡
    const n = el.cols || 7, rows = el.rows || 8, gw = w / n, gh = h / rows, v = String(el.v || '');
    for (let i = 0; i < n; i++) for (let j = 1; j <= rows; j++) { const x = i * gw, y = h - j * gh, on = j <= (+v[i] || 0); s += `<path d="${rrect(x + gw * 0.16, y + 1.5, gw * 0.68, gh - 3, el.rx ?? 3)}" fill="${m}" fill-opacity="${on ? 0.95 : 0.12}"/>`; cells.push({ k: i * 10 + j, x, y, w: gw, h: gh, label: `第 ${i + 1} 欄 ${j} 格`, on }); }
  } else {  // grid：rows × cols；month＝那個月的日子；hours＝一天 24 小時
    const month = el.k === 'month', days = month ? +endOfMonth(page.date || today()).slice(8) : 0, first = month ? (toDate((page.date || today()).slice(0, 8) + '01').getDay() + 6) % 7 : 0, cols = month ? 7 : el.cols || 7, rows = month ? Math.ceil((first + days) / 7) : el.rows || 1, gw = w / cols, gh = h / rows, z = Math.min(gw, gh) - (el.gap ?? 3), v = String(el.v || ''), n = month ? days : cols * rows;
    for (let i = 0; i < n; i++) {
      const p = i + first, x = (p % cols) * gw, y = Math.floor(p / cols) * gh, on = v[i] === '1', cx = x + gw / 2, cy = y + gh / 2;
      if (el.k === 'hours') s += `<path d="M${f(x + 0.4)} 3h${f(gw - 0.8)}v${f(h - 6)}h${f(-gw + 0.8)}Z" fill="${m}" fill-opacity="${on ? 0.95 : 0.12}"/>`;
      else if (el.shape && icon[el.shape]) s += at(cx - z / 2, cy - z / 2, z / 24, `<path d="${icon[el.shape]}" fill="${m}" fill-opacity="${on ? 1 : 0.06}" stroke="${c}" stroke-opacity="${on ? 0.5 : 0.75}" stroke-width="${f(24 / z)}" stroke-linejoin="round"/>`);
      else if (el.shape === 'block') s += `<path d="${rrect(x + 1, y + 3, gw - 2, gh - 6, el.rx ?? 3)}" fill="${m}" fill-opacity="${on ? 0.92 : 0.12}"/>`;
      else if (el.shape === 'square') s += `<path d="${rrect(cx - z / 2, cy - z / 2, z, z, 1.5)}" fill="${m}" fill-opacity="${on ? 0.95 : 0.1}"/>`;
      else s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(z / 2)}" fill="${m}" fill-opacity="${on ? 0.95 : 0}" stroke="${on ? m : c}" stroke-width=".8" stroke-opacity="${on ? 1 : 0.7}"/>`;
      if (month && el.num !== false) texts.push({ k: 'd' + i, s: String(i + 1), x, y: cy - 6, w: gw, h: 12, size: Math.min(8.5, z * 0.52), lh: 12, font: st.small, color: on ? '#FFFFFF' : c, align: 'center' });
      if (el.count) texts.push({ k: 'd' + i, s: String((i + 1) * (+el.count || 1)), x, y: cy - 7, w: gw, h: 14, size: Math.min(10, z * 0.46), lh: 14, font: st.small, color: on && el.shape !== 'block' ? '#FFFFFF' : c, align: 'center' });
      cells.push({ k: i, x, y, w: gw, h: gh, label: month ? `${i + 1} 日` : el.k === 'hours' ? `${i} 點` : `第 ${Math.floor(i / cols) + 1} 列第 ${(i % cols) + 1} 格`, on });
    }
  }
  return { svg: svg(w, h, s), texts, cells };
}
/** 點了一格以後，資料要變成什麼（回傳要改的欄位；心情、天氣寫在頁面上，用 page 帶回去） */
export function tapTrack(el, k) {
  if (el.k === 'faces') return { page: { mood: k } }; if (el.k === 'sky') return { page: { sky: k } }; if (el.k === 'count') return { ask: 'date' }; if (el.k === 'bar') return { v: k };
  if (icon[el.k]) return { v: +el.v === k + 1 ? k : k + 1 };
  if (el.k === 'cols') { const n = el.cols || 7, i = Math.floor(k / 10), v = [...String(el.v || '').padEnd(n, '0')], j = String(k % 10); v[i] = v[i] === j ? String(+j - 1) : j; return { v: v.join('') }; }
  const v = [...String(el.v || '').padEnd(k + 1, '0')]; v[k] = v[k] === '1' ? '0' : '1'; return { v: v.join('') };
}

// ---------- 月曆 ----------
const HEAD = ['一', '二', '三', '四', '五', '六', '日'], EDAY = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** 這個月曆是哪一個月：el.m 固定的月份；el.at 從那一頁的日期算（m3 今年三月、+1m 下個月） */
export const calMonth = (el, page) => el.m || shiftDate(page.date || today(), el.at).slice(0, 7);
export function calModel(el, page) {
  const st = styleOf(page.style), month = calMonth(el, page), first = (toDate(month + '-01').getDay() + 6) % 7, days = +endOfMonth(month + '-01').slice(8), { w, h } = el, notes = el.notes || {}, c = safe(el.color || st.ink), soft = safe(el.soft || st.soft), line = safe(el.line || st.line), m = safe(el.main || st.main), look = el.look || 'lines';
  let s = ''; const texts = [], cells = [], T = (k, str, x, y, tw, size, o) => texts.push({ k, s: String(str), x, y, w: tw, h: Math.round(size * 1.35), size, lh: Math.round(size * 1.35), font: st.num, color: c, ...o });
  if (look === 'strip') { const rows = 16, gh = h / rows, gw = w / 2 - 8; for (let d = 1; d <= days; d++) { const col = d > 16 ? 1 : 0, x = col * (gw + 16), y = ((d - 1) % 16) * gh, wd = (first + d - 1) % 7; if (wd > 4) s += `<path d="M${f(x)} ${f(y)}h${f(gw)}v${f(gh)}h${f(-gw)}Z" fill="${safe(st.tint)}" opacity="${el.dim ?? 0.8}"/>`; s += `<path d="M${f(x)} ${f(y + gh)}h${f(gw)}" stroke="${line}" stroke-width=".7"/>`; T('d' + d, p2(d), x + 2, y + (gh - 14) / 2, 20, 11); T('e' + d, EDAY[wd], x + 24, y + (gh - 11) / 2 + 0.5, 12, 8, { color: soft }); note(d, x + 40, y + 1, gw - 40, gh - 2, { size: 11, lh: gh - 4 }); cells.push({ k: d, x, y, w: gw, h: gh, label: `${d} 日` }); } return done(); }
  // 只有日期的小月曆：放在年度頁，每個月都固定六列，十二個月才會對齊
  if (look === 'mini') { const gw = w / 7, gh = h / 6, size = Math.min(gh * 0.76, gw * 0.62); for (let d = 1; d <= days; d++) { const p = first + d - 1, wd = p % 7; T('d' + d, d, wd * gw, Math.floor(p / 7) * gh + (gh - Math.round(size * 1.35)) / 2, gw, size, { align: 'center', font: st.small, color: wd === 6 && el.red ? safe(el.red) : wd > 4 ? soft : c }); } return done(); }
  const press = look === 'press', head = look === 'dots' ? 22 : press ? 24 : 20, rows = el.rows || Math.ceil((first + days) / 7), gw = w / 7, gh = (h - head) / rows;
  HEAD.forEach((t, i) => T('h' + i, t, i * gw, press ? 5 : 2, gw, press ? 11 : 9.5, { font: st.small === 'type' ? 'serif' : st.pen === 'hand' ? 'light' : st.pen, align: look === 'lines' ? 'left' : 'center', color: press ? '#FFFDF6' : soft }));
  if (press) s += `<path d="M0 0H${f(w)}V${head}H0Z" fill="${c}"/><path d="M.5 .5H${f(w - 0.5)}V${f(h - 0.5)}H.5Z" stroke="${c}" stroke-width="1.200"/>` + Array.from({ length: 6 }, (_, i) => `<path d="M${f((i + 1) * gw)} ${head}V${f(h)}" stroke="${c}" stroke-width=".5"/>`).join('');
  for (let r = 0; r < rows; r++) if (look === 'lines' || (press && r)) s += `<path d="M0 ${f(head + r * gh)}H${f(w)}" stroke="${look === 'lines' ? line : c}" stroke-width="${look === 'lines' ? 0.8 : 0.5}"/>`;
  for (let d = 1; d <= days; d++) {
    const p = first + d - 1, wd = p % 7, x = wd * gw, y = head + Math.floor(p / 7) * gh, has = notes[d], rest = wd > 4; cells.push({ k: d, x, y, w: gw, h: gh, label: `${d} 日${has ? '：' + has : ''}`, on: !!has });
    if (look === 'bubble') { const R = Math.min(gw, gh) * 0.36; s += `<circle cx="${f(x + gw / 2)}" cy="${f(y + R + 3)}" r="${f(R)}" fill="${has ? m : rest ? safe(st.tint) : '#FFFFFF'}" fill-opacity="${has ? 0.55 : el.dim ?? 0.85}" stroke="${line}" stroke-width=".8"/>`; T('d' + d, d, x, y + R + 3 - 9, gw, 13, { align: 'center' }); note(d, x + 1, y + R * 2 + 5, gw - 2, gh - R * 2 - 6, { size: 7.5, lh: 9.5, align: 'center' }); }
    else if (look === 'dots') { const low = gh < 43 ? 1 : 0; T('d' + d, d, x, y + 3 - 2 * low, gw, 16 - 2 * low, { align: 'center', color: rest ? soft : c }); if (has) s += at(x + gw / 2 - 5 + low, y + 24 - 6 * low, 0.44 - 0.08 * low, `<path d="${LEAF5}" fill="${m}"/>`); note(d, x + 1, y + 34 - 7 * low, gw - 2, gh - 35 + 7 * low, { size: 7.5, lh: 9.5, align: 'center' }); }
    else if (look === 'grid') { s += `<path d="${rrect(x + 1.5, y + 1.5, gw - 3, gh - 3, 5)}" fill="${(d + wd) % 2 ? '#FFFFFF' : safe(st.tint)}" fill-opacity="${el.dim ?? 0.85}"/>`; if (has) s += at(x + gw - 15, y + 5, 0.42, `<path d="${HEART5}" fill="${m}"/>`); T('d' + d, d, x + 6, y + 3, gw - 8, 15); note(d, x + 5, y + 22, gw - 9, gh - 25, { size: 8, lh: 10 }); }
    else if (look === 'glass') { s += `<path d="${rrect(x + 1.5, y + 1.5, gw - 3, gh - 3, 8)}" fill="${has ? m : '#FFFFFF'}" fill-opacity="${has ? 0.3 : el.dim ?? (rest ? 0.3 : 0.52)}" stroke="${el.dim ? line : '#FFFFFF'}" stroke-width="1"/>`; T('d' + d, d, x + 1.5, y + 5, gw - 3, 15, { align: 'center', color: rest ? soft : c }); note(d, x + 4, y + 26, gw - 8, gh - 30, { size: 8, lh: 10, align: 'center' }); }
    else if (press) { const l = lunar(`${month}-${p2(d)}`), t = termName(`${month}-${p2(d)}`); T('d' + d, d, x, y + 3, gw, Math.min(22, gh * 0.42), { align: 'center', color: wd === 6 ? safe(el.red || '#A63C2C') : c }); if (has) note(d, x + 2, y + gh * 0.55, gw - 4, gh * 0.43, { size: 7.5, lh: 9.5, align: 'center' }); else T('l' + d, t || (l?.day === 1 ? lunarMonthName(l.month, l.leap) : l ? lunarDayName(l.day) : ''), x, y + gh - 15, gw, 7.5, { align: 'center', font: 'serif', color: t ? '#A63C2C' : soft }); }
    else { T('d' + d, d, x, y + 5, gw, 13, { color: wd === 6 && el.red ? safe(el.red) : rest ? soft : c }); note(d, x, y + 24, gw - 5, gh - 27, { size: 8, lh: 10.5 }); }
  }
  function note(d, x, y, nw, nh, o) { if (notes[d]) texts.push({ k: 'n' + d, s: notes[d], x, y, w: nw, h: nh, font: st.pen, color: c, fit: 1, ...o }); }
  function done() { return { svg: svg(w, h, s), texts, cells }; }
  return done();
}

// ---------- 表格 ----------
/** 一格裡寫的錢：'NT$1,200'、'１２０ 元' 都算得出來 */
export const amount = (s) => { const m = /-?\d[\d,]*(?:\.\d+)?/.exec(String(s ?? '').normalize('NFKC')); return m ? +m[0].replace(/,/g, '') : null; };
/** look：line 橫線、soft 圓角色塊、hours 時間欄。cells 的 key 是 '列,欄'。sum＝哪一欄要在最下面加起來 */
export function tableModel(el, page) {
  const st = styleOf(page.style), { w, h } = el, look = el.look || 'line', data = el.cells || {}, c = safe(el.color || st.ink), soft = safe(st.soft), line = safe(el.line || st.line), texts = [], cells = []; let s = '';
  if (look === 'hours') { const a = el.from ?? 7, n = (el.to ?? 22) - a + 1, gh = h / n; for (let i = 0; i < n; i++) { const y = i * gh; s += `<path d="M30 ${f(y + 0.5)}H${f(w)}" stroke="${line}" stroke-width=".7"/><path d="M30 ${f(y + gh / 2)}h5" stroke="${line}" stroke-width=".7"/>`; texts.push({ k: 'h' + i, s: p2(a + i), x: 0, y: y - 6, w: 24, h: 13, size: 9.5, lh: 13, font: st.num, color: soft, align: 'right' }); const v = data[`${a + i},0`]; if (v) { s += `<path d="${rrect(33, y + 2, w - 33, gh - 3, 2.5)}" fill="${safe(st.tint)}"/><path d="M33 ${f(y + 2)}h2.500v${f(gh - 3)}h-2.500Z" fill="${safe(st.main)}"/>`; texts.push({ k: 'c' + i, s: v, x: 40, y: y + 2, w: w - 42, h: gh - 3, size: 11, lh: gh - 3, font: st.pen, color: c, fit: 1 }); } cells.push({ k: `${a + i},0`, x: 30, y, w: w - 30, h: gh, label: `${a + i} 點${v ? '：' + v : ''}`, text: v || '', box: [40, y + 2, w - 42, gh - 3], size: 11 }); } s += `<path d="M30 ${f(h - 0.5)}H${f(w)}" stroke="${line}" stroke-width=".7"/>`; return { svg: svg(w, h, s), texts, cells }; }
  const cols = el.cols || [0.5, 0.5], rows = el.rows || 6, head = el.head ? 22 : 0, foot = el.sum == null ? 0 : 26, sum = cols.reduce((a, b) => a + b, 0), xs = [0]; cols.forEach((k) => xs.push(xs.at(-1) + (k / sum) * w)); const gh = (h - head - foot) / rows, g = look === 'soft' ? 3 : 0, end = h - foot;
  (el.head || []).forEach((t, i) => t && texts.push({ k: 'h' + i, s: autoText(t, page), x: xs[i] + (look === 'soft' ? 0 : 4), y: 3, w: xs[i + 1] - xs[i] - (look === 'soft' ? 0 : 8), h: 16, size: 10, lh: 16, font: st.small === 'type' ? 'serif' : st.pen === 'hand' ? 'light' : st.pen, color: soft, align: look === 'soft' ? 'center' : el.sum === i ? 'right' : 'left' }));
  if (look === 'line') { for (let r = 0; r <= rows; r++) s += `<path d="M0 ${f(head + r * gh)}H${f(w)}" stroke="${r ? line : c}" stroke-width="${r ? 0.7 : 1}" stroke-opacity="${r ? 1 : 0.6}"/>`; if (el.v !== false) xs.slice(1, -1).forEach((x) => (s += `<path d="M${f(x)} ${el.head ? 4 : 0}V${f(end)}" stroke="${line}" stroke-width=".6"/>`)); }
  if (foot) { const list = Array.from({ length: rows }, (_, r) => amount(data[`${r},${el.sum}`])).filter((n) => n !== null), all = Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100; if (look === 'line') s += `<path d="M0 ${f(end)}H${f(w)}" stroke="${c}" stroke-width="1.200"/>`; texts.push({ k: 'st', s: '合計', x: 4, y: end + 4, w: 60, h: 20, size: 11.5, lh: 20, font: st.small === 'type' ? 'serif' : st.pen === 'hand' ? 'light' : st.pen, color: soft }, { k: 'sn', s: list.length ? all.toLocaleString('en-US') : '', x: xs[el.sum] - 40, y: end + 3, w: xs[el.sum + 1] - xs[el.sum] + 36, h: 22, size: 16, lh: 22, font: st.num, color: c, align: 'right' }); }
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols.length; i++) { const k = `${r},${i}`, side = el.side && !i, x = xs[i] + g / 2, y = head + r * gh + g / 2, cw = xs[i + 1] - xs[i] - g, ch = gh - g, v = side ? autoText(el.side[r] ?? '', page) : data[k] || ''; if (look === 'soft' && !side) s += `<path d="${rrect(x, y, cw, ch, 6)}" fill="${v ? safe(st.main) : '#FFFFFF'}" fill-opacity="${v ? 0.34 : el.dim ?? 0.72}" stroke="${line}" stroke-width=".6"/>`; if (v !== '') texts.push({ k, s: String(v), x: x + (el.lh ? 2 : 4), y: y + 1, w: cw - (el.lh ? 4 : 7), h: ch - 2, size: side ? el.ss || 9.5 : el.size || 12, lh: look === 'soft' ? 14 : Math.min(el.lh || 18, ch - 2), font: side ? st.small : st.pen, color: side ? soft : c, align: look === 'soft' ? 'center' : el.sum === i ? 'right' : 'left', fit: 1, mid: 1 }); if (!side) cells.push({ k, x, y, w: cw, h: ch, align: look === 'soft' ? 'center' : el.sum === i ? 'right' : 'left', label: `${el.head?.[i] || ''} 第 ${r + 1} 列${v ? '：' + v : ''}`, text: v, box: el.lh ? [x + 2, y + 1, cw - 4, ch - 2] : [x + 4, y + 1, cw - 7, ch - 2], size: el.size || 12, lh: el.lh }); }
  return { svg: svg(w, h, s), texts, cells };
}
// 花圈、枝葉這種要很多片葉子的線稿
export function leavesAlong(pts, size, { seed = 3, gap = 9, spread = 0.9 } = {}) { const r = rng(seedOf(seed)), out = []; pts.forEach(([x, y, a], i) => { if (i % gap) return; for (const s of [-1, 1]) { const t = a + s * (spread + r() * 0.3), L = size * (0.8 + r() * 0.4), X = x + Math.cos(t) * L, Y = y + Math.sin(t) * L, nx = -Math.sin(t) * L * 0.26, ny = Math.cos(t) * L * 0.26; out.push(`M${f(x)} ${f(y)}C${f(x + (X - x) * 0.3 + nx)} ${f(y + (Y - y) * 0.3 + ny)} ${f(x + (X - x) * 0.7 + nx)} ${f(y + (Y - y) * 0.7 + ny)} ${f(X)} ${f(Y)}C${f(x + (X - x) * 0.7 - nx)} ${f(y + (Y - y) * 0.7 - ny)} ${f(x + (X - x) * 0.3 - nx)} ${f(y + (Y - y) * 0.3 - ny)} ${f(x)} ${f(y)}Z`); } }); return out.join(''); }
