// 表單的樣子：五種版型、四種字體、八種畫出來的封面，全部從一個顏色推算出來。
// 封面是程式畫的 SVG（不用圖檔，傳出去的檔案才小）；活動簿的邀請卡也用同一套封面。
import { toLch, fromLch, mix, readable, inkOn, isHex, contrast } from '../../../core/color.mjs';

export const STYLES = [
  { id: 'cover', name: '封面', desc: '上面一張圖，下面安靜地填' },
  { id: 'letter', name: '信紙', desc: '像寫給對方的一封信' },
  { id: 'split', name: '對開', desc: '一邊封面，一邊填寫' },
  { id: 'big', name: '大字', desc: '一整面顏色，適合一題一頁' },
  { id: 'plain', name: '簡潔', desc: '白底細線，適合小考和訂單' }
];
export const FORM_COLORS = [['#FFD66B', '起司黃'], ['#E9AF63', '焦糖'], ['#E58F86', '珊瑚'], ['#F2B5BC', '草莓粉'], ['#B8B0DF', '芋泥紫'], ['#8FB8D6', '海鹽藍'], ['#A9C585', '抹茶'], ['#2F6B5B', '松綠'], ['#33507A', '靛藍'], ['#A8483C', '磚紅'], ['#3E3831', '墨']];
export const FORM_FONTS = [
  { id: 'sans', name: '黑體', stack: `'Inter', 'Noto Sans TC', -apple-system, BlinkMacSystemFont, 'PingFang TC', 'Microsoft JhengHei UI', 'Microsoft JhengHei', system-ui, sans-serif` },
  { id: 'serif', name: '明體', stack: `'Noto Serif TC', 'Songti TC', 'Noto Serif CJK TC', 'PMingLiU', Georgia, serif` },
  { id: 'round', name: '粉圓', load: 'round', stack: `'Nunito', 'Huninn', 'Hiragino Maru Gothic ProN', 'Yuanti TC', 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif` },
  { id: 'hand', name: '手寫', load: 'hand', stack: `'Iansui', 'Klee One', 'Kaiti TC', 'BiauKai', 'DFKai-SB', 'Noto Sans TC', cursive` }
];
export const COVERS = [['hills', '山丘'], ['morning', '日出'], ['leaf', '枝葉'], ['wash', '水彩'], ['check', '桌巾'], ['stripe', '遮雨棚'], ['party', '彩紙'], ['envelope', '信封'], ['plain', '素色']];
export const DEFAULT_LOOK = { style: 'cover', color: '#FFD66B', font: 'sans', tone: 'light', cover: 'hills', coverBlob: null };
export const fontOf = (id) => FORM_FONTS.find((f) => f.id === id) || FORM_FONTS[0];
const base = (look) => (isHex(look?.color) ? look.color : '#FFD66B');

/** 一個顏色 → 整份表單要用的顏色（CSS 變數）。每一種組合的字都看得清楚。 */
export function palette(look, dark) {
  const c = base(look), [L, C, H] = toLch(c), soft = Math.min(C, 0.03), big = look.style === 'big';
  if (dark) {
    const bg = big ? fromLch([0.29, Math.min(C, 0.07), H]) : fromLch([0.2, Math.min(C, 0.014), H]), paper = big ? bg : fromLch([0.24, Math.min(C, 0.016), H]), ink = '#f6f1e8', accent = L < 0.74 ? fromLch([0.79, Math.min(C, 0.12), H]) : c;
    return { bg: look.style === 'letter' ? bg : paper, paper, ink, ink2: mix(paper, ink, 0.72), line: mix(paper, ink, 0.26), line2: mix(paper, ink, 0.13), accent, 'accent-ink': inkOn(accent), soft: mix(paper, accent, 0.18), 'accent-line': mix(paper, accent, 0.78), tint: readable(accent, paper), bad: '#f0a79f' };
  }
  if (big) {
    const deep = L < 0.62, ink = deep ? '#ffffff' : fromLch([0.27, Math.min(C, 0.045), H]), lift = deep ? mix(c, '#ffffff', 0.09) : mix(c, '#ffffff', 0.58);
    return { bg: c, paper: c, ink, ink2: readable(mix(c, ink, 0.8), c, 4.6), line: mix(c, ink, 0.42), line2: mix(c, ink, 0.2), accent: ink, 'accent-ink': deep ? readable(c, '#ffffff') : '#ffffff', soft: lift, 'accent-line': ink, tint: ink, bad: deep ? '#ffe1dc' : readable('#a5352d', c) };
  }
  const paper = look.style === 'letter' ? '#fffdf8' : '#ffffff', ink = fromLch([0.29, soft, H]);
  return { bg: look.style === 'letter' ? fromLch([0.95, Math.min(C, 0.035), H]) : paper, paper, ink, ink2: fromLch([0.48, soft, H]), line: mix(paper, ink, 0.22), line2: mix(paper, ink, 0.11), accent: c, 'accent-ink': contrast('#ffffff', c) >= 4.5 ? '#ffffff' : inkOn(c), soft: fromLch([0.965, Math.min(C * 0.42, 0.06), H]), 'accent-line': fromLch([Math.min(L, 0.77), Math.max(Math.min(C, 0.15), C < 0.02 ? C : 0.07), H]), tint: readable(c, paper), bad: '#b0413a' };
}
export const varsOf = (look, dark) => ({ ...Object.fromEntries(Object.entries(palette(look, dark)).map(([k, v]) => ['--ff-' + k, v])), '--ff-font': fontOf(look.font).stack });

// ---------- 封面 ----------
const seeded = (n) => () => ((n = Math.imul(n ^ (n >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296;
const f = (n) => +n.toFixed(1);
function tones(c, dark) {
  const [L, C, H] = toLch(c), k = Math.min(C, 0.15), top = dark ? 0.36 : 0.955, low = dark ? 0.62 : Math.min(Math.max(L, 0.62), 0.86);
  const at = (t, chroma = 1, turn = 0) => fromLch([top + (low - top) * t, k * (0.3 + 0.7 * t) * chroma, (H + turn + 360) % 360]);
  return { sky: at(0.06, 0.9), t1: at(0.3), t2: at(0.55), t3: at(0.8), t4: at(1), warm: at(0.45, 1.1, C < 0.03 ? 0 : -28), cool: at(0.6, 0.62, C < 0.03 ? 0 : 46), ink: fromLch([dark ? 0.86 : 0.42, Math.min(C, 0.07), H]) };
}
const wave = (w, h, y, amp, shift) => { const n = 3, step = w / n; let d = `M0 ${f(h)}V${f(y + Math.sin(shift) * amp)}`; for (let i = 0; i < n; i++) { const a = y + Math.sin(shift + i * 2.1) * amp, b = y + Math.sin(shift + (i + 1) * 2.1) * amp; d += `C${f(i * step + step * 0.38)} ${f(a - amp * 0.7)} ${f(i * step + step * 0.62)} ${f(b + amp * 0.7)} ${f((i + 1) * step)} ${f(b)}`; } return d + `V${f(h)}Z`; };
const leaf = (x, y, len, turn, fill) => `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(turn)})" d="M0 0C${f(len * 0.28)} ${f(-len * 0.24)} ${f(len * 0.72)} ${f(-len * 0.22)} ${f(len)} 0C${f(len * 0.72)} ${f(len * 0.22)} ${f(len * 0.28)} ${f(len * 0.24)} 0 0Z" fill="${fill}"/>`;
function branch(x, y, size, turn, t, colors) {
  let out = `<g transform="translate(${f(x)} ${f(y)}) rotate(${turn})"><path d="M0 0C${f(size * 0.3)} ${f(-size * 0.1)} ${f(size * 0.7)} ${f(size * 0.06)} ${f(size)} ${f(-size * 0.04)}" fill="none" stroke="${t}" stroke-width="${f(Math.max(1.5, size * 0.012))}" stroke-linecap="round"/>`;
  for (let i = 0; i < 6; i++) { const px = size * (0.16 + i * 0.145), l = size * (0.26 - i * 0.022), y0 = Math.sin(i) * size * 0.01 - size * 0.02; out += leaf(px, y0, l, -52 + i * 3, colors[i % colors.length]) + leaf(px + size * 0.05, y0, l * 0.92, 50 - i * 3, colors[(i + 1) % colors.length]); }
  return out + leaf(size * 0.98, -size * 0.04, size * 0.17, -4, colors[0]) + '</g>';
}
const ART = {
  plain: (w, h, t) => `<rect width="${w}" height="${h}" fill="${t.t2}"/>`,
  hills: (w, h, t) => { const s = Math.min(w, h * 2.6); return `<rect width="${w}" height="${h}" fill="${t.sky}"/><circle cx="${f(w * 0.7)}" cy="${f(h * 0.4)}" r="${f(s * 0.075)}" fill="${t.warm}"/><path d="${wave(w, h, h * 0.56, h * 0.09, 0.4)}" fill="${t.t1}"/><path d="${wave(w, h, h * 0.69, h * 0.08, 2.2)}" fill="${t.t2}"/><path d="${wave(w, h, h * 0.83, h * 0.06, 4.4)}" fill="${t.t3}"/>`; },
  morning: (w, h, t) => { const r = Math.max(w * 0.62, h * 1.05), cy = h * 1.06; return `<rect width="${w}" height="${h}" fill="${t.sky}"/>${[[1, t.t1], [0.76, t.t2], [0.53, t.warm], [0.31, t.t4]].map(([k, c]) => `<circle cx="${f(w / 2)}" cy="${f(cy)}" r="${f(r * k)}" fill="${c}"/>`).join('')}`; },
  leaf: (w, h, t) => { const s = Math.min(w * 0.55, h * 0.95), c = [t.t3, t.t2, t.cool]; return `<rect width="${w}" height="${h}" fill="${t.sky}"/>${branch(-s * 0.06, h * 1.0, s, -38, t.t4, c)}${branch(w + s * 0.05, h * 0.02, s, 146, t.t4, c)}${branch(w * 0.78, h * 1.12, s * 0.7, -112, t.t4, [t.t2, t.t1])}${branch(w * 0.2, -h * 0.12, s * 0.66, 64, t.t4, [t.t2, t.t1])}`; },
  wash: (w, h, t) => { const b = Math.max(w, h) * 0.07; return `<defs><filter id="b" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${f(b)}"/></filter></defs><rect width="${w}" height="${h}" fill="${t.sky}"/><g filter="url(#b)"><ellipse cx="${f(w * 0.18)}" cy="${f(h * 0.25)}" rx="${f(w * 0.26)}" ry="${f(h * 0.42)}" fill="${t.t3}"/><ellipse cx="${f(w * 0.62)}" cy="${f(h * 0.85)}" rx="${f(w * 0.34)}" ry="${f(h * 0.4)}" fill="${t.warm}"/><ellipse cx="${f(w * 0.9)}" cy="${f(h * 0.2)}" rx="${f(w * 0.24)}" ry="${f(h * 0.4)}" fill="${t.cool}"/></g>`; },
  check: (w, h, t) => { const s = Math.max(28, Math.min(w, h) / 6.4); return `<defs><pattern id="g" width="${f(s)}" height="${f(s)}" patternUnits="userSpaceOnUse"><rect width="${f(s)}" height="${f(s)}" fill="${t.sky}"/><path d="M0 0H${f(s / 2)}V${f(s)}H0Z" fill="${t.t3}" opacity=".5"/><path d="M0 0H${f(s)}V${f(s / 2)}H0Z" fill="${t.t3}" opacity=".5"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#g)"/>`; },
  stripe: (w, h, t) => { const n = Math.max(6, Math.round(w / Math.max(44, h / 4))), s = w / n, drop = h * 0.66; let out = `<rect width="${w}" height="${h}" fill="${t.sky}"/>`; for (let i = 0; i < n; i++) out += `<path d="M${f(i * s)} 0H${f((i + 1) * s)}V${f(drop)}A${f(s / 2)} ${f(s / 2)} 0 0 1 ${f(i * s)} ${f(drop)}Z" fill="${i % 2 ? t.t1 : t.t3}"/>`; return out; },
  party: (w, h, t) => { const rnd = seeded(7), c = [t.t3, t.warm, t.cool, t.t4, t.t2], n = Math.round((w * h) / 9000) + 26, u = Math.min(w, h) / 34; let out = `<rect width="${w}" height="${h}" fill="${t.sky}"/>`; for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, k = i % 3, r = Math.round(rnd() * 180), fill = c[i % c.length]; out += k === 0 ? `<rect x="${f(-u)}" y="${f(-u * 0.32)}" width="${f(u * 2)}" height="${f(u * 0.64)}" rx="${f(u * 0.32)}" transform="translate(${f(x)} ${f(y)}) rotate(${r})" fill="${fill}"/>` : k === 1 ? `<path d="M${f(-u)} 0Q${f(-u * 0.4)} ${f(-u)} 0 0T${f(u)} 0" transform="translate(${f(x)} ${f(y)}) rotate(${r})" fill="none" stroke="${fill}" stroke-width="${f(u * 0.42)}" stroke-linecap="round"/>` : `<rect x="${f(-u * 0.5)}" y="${f(-u * 0.5)}" width="${f(u)}" height="${f(u)}" rx="${f(u * 0.2)}" transform="translate(${f(x)} ${f(y)}) rotate(${r})" fill="${fill}"/>`; } return out; },
  envelope: (w, h, t) => { const s = Math.min(w, h), k = s / 240, x = w - s * 0.36, y = s * 0.12; return `<rect width="${w}" height="${h}" fill="${t.t1}"/><path d="M0 0L${f(w / 2)} ${f(h * 0.62)}L${w} 0Z" fill="${t.sky}"/><path d="M0 0L${f(w / 2)} ${f(h * 0.62)}L${w} 0M0 ${h}L${f(w * 0.36)} ${f(h * 0.46)}M${w} ${h}L${f(w * 0.64)} ${f(h * 0.46)}" fill="none" stroke="${t.t3}" stroke-width="${f(2 * k + 1)}" stroke-linejoin="round" stroke-linecap="round"/><rect x="${f(x)}" y="${f(y)}" width="${f(s * 0.22)}" height="${f(s * 0.27)}" rx="${f(3 * k)}" fill="${t.sky}" stroke="${t.t4}" stroke-width="${f(3 * k)}" stroke-dasharray="${f(6 * k)} ${f(4 * k)}"/><path d="M${f(x + s * 0.045)} ${f(y + s * 0.17)}l${f(s * 0.045)} ${f(-s * 0.07)}l${f(s * 0.035)} ${f(s * 0.045)}l${f(s * 0.025)} ${f(-s * 0.03)}l${f(s * 0.03)} ${f(s * 0.055)}Z" fill="${t.t4}"/>`; }
};
/** 畫一張封面，回傳 SVG 文字；w、h 是比例，畫面會填滿 */
export function coverSVG(id, look, { w = 1200, h = 400, dark = false } = {}) { const draw = ART[id] || ART.plain; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice">${draw(w, h, tones(base(look), dark))}</svg>`; }
export const coverURL = (id, look, size) => `url("data:image/svg+xml,${encodeURIComponent(coverSVG(id, look, size))}")`;
