// 畫版型用的短工具。每個函式做一個元素；座標都在 400×560 的紙上。
//   d:1    印在紙上的（鎖著，換版型時會換掉）
//   role   給人填的地方：換版型時，字和照片照 role 搬過去
import { f } from '../draw.mjs';
import { shortId } from '../../../core/id.mjs';
import { styleOf } from '../styles.mjs';
import { stickerRatio } from '../stickers.mjs';
import { stampOf } from '../stamps.mjs';
import { labelOf } from '../labels.mjs';

/** 元素的編號會跟著頁面存起來，不能用每次開機都從頭算的號碼 */
export const elId = () => 'e' + shortId(8);
export function kit(styleId, pen) {
  const st = styleOf(styleId), P = pen || st.pen, mk = (t, x, y, w, h, o) => ({ id: elId(), t, x: f(x), y: f(y), w: f(w), h: f(h), ...o });
  const k = {
    st,
    /** 印好的字：{D} {MMMM} 這些會換成那一頁的日期 */
    T: (auto, x, y, w, size, o = {}) => { const lh = o.lh || Math.round(size * 1.3); return mk('text', x, y, w, o.h || lh, { d: 1, auto, font: st.num, size, color: st.ink, ...o, lh }); },
    /** 小標：比較淡、比較小 */
    L: (auto, x, y, w, o = {}) => k.T(auto, x, y, w, o.size || 10.5, { font: st.pen === 'hand' ? 'light' : st.pen, color: st.soft, ls: 1, ...o }),
    /** 給人寫字的地方 */
    E: (role, x, y, w, h, o = {}) => { const b = o.bg && labelOf(o.bg); return mk('text', x, y, w, h, { role, text: '', font: P, size: 15, lh: 28, color: st.ink, ...(o.lines && { lc: st.line }), ...(o.mark && { main: st.main }), ...(b && { px: b.pad[0], py: b.pad[1] }), ...o }); },
    /** 小格子：字多了會自己縮小 */
    F: (role, x, y, w, h, o = {}) => k.E(role, x, y, w, h, { size: 13, lh: 20, fit: 1, ...o }),
    /** 照片位置 */
    P: (x, y, w, h, frame = 'none', r = 0, o = {}) => mk('photo', x, y, w, h, { role: 'photo', frame, ...(r && { r }), ...o }),
    H: (x, y, w, o = {}) => mk('shape', x, y - 1, w, 2, { d: 1, k: 'hline', stroke: st.line, sw: 0.8, ...o }),
    V: (x, y, h, o = {}) => mk('shape', x - 1, y, 2, h, { d: 1, k: 'vline', stroke: st.line, sw: 0.8, ...o }),
    R: (x, y, w, h, o = {}) => mk('shape', x, y, w, h, { d: 1, k: 'rect', ...o }), C: (cx, cy, r, o = {}) => mk('shape', cx - r, cy - r, r * 2, r * 2, { d: 1, k: 'oval', ...o }),
    /** 畫在整頁座標上的線稿 */
    Q: (d_, o = {}) => mk('shape', 0, 0, 400, 560, { d: 1, k: 'path', d_, stroke: st.line, sw: 1, vw: 400, vh: 560, ...o }),
    S: (s, x, y, w, r = 0, o = {}) => mk('sticker', x, y, w, w * stickerRatio(s), { d: 1, s, ...(r && { r }), ...o }), A: (s, x, y, w, h, r = 0, o = {}) => mk('tape', x, y, w, h, { d: 1, s, ...(r && { r }), ...o }),
    M: (s, x, y, w, o = {}) => { const m = stampOf(s); return mk('stamp', x, y, w, (w * m.h) / m.w, { d: 1, s, color: st.deep, ...o }); },
    K: (look, x, y, w, h, o = {}) => mk('cal', x, y, w, h, { role: 'cal', look, notes: {}, ...o }), G: (look, x, y, w, h, o = {}) => mk('table', x, y, w, h, { role: 'table', look, cells: {}, ...o }),
    N: (kind, x, y, w, h, o = {}) => mk('track', x, y, w, h, { role: 'track', k: kind, ...o }), moon: (x, y, w, o = {}) => mk('moon', x, y, w, w, { d: 1, ...o }),
    /** 漸層的圓；霧面的板子（自己帶白邊，後面的顏色會透過來） */
    orb: (cx, cy, r, a, b, o = {}) => k.C(cx, cy, r, { k: 'orb', fill: a, fill2: b, ...o }), pane: (x, y, w, h, o = {}) => k.tag('glass', x, y, w, h, { fill: '#FFFFFF', ...o }),
    tag: (bg, x, y, w, h, o = {}) => mk('text', x, y, w, h, { d: 1, bg, fill: st.tint, auto: '', font: st.small, size: 12, lh: h, color: st.ink, align: 'center', ...o }),
    seven: (fn) => [1, 2, 3, 4, 5, 6, 7].flatMap(fn)
  };
  return k;
}
/** 做什麼用的。頁幅（管幾天）另外算，是 span */
export const USES = [['day', '日記'], ['week', '週計畫'], ['month', '月計畫'], ['year', '年計畫'], ['review', '回顧'], ['collage', '拼貼'], ['list', '清單'], ['read', '讀書看劇'], ['study', '學習'], ['work', '工作'], ['trip', '出門'], ['food', '吃喝'], ['body', '身體與習慣'], ['money', '花錢'], ['keep', '紀念'], ['note', '其他']];
export const SPANS = [['day', '一天'], ['week', '一週'], ['month', '一個月'], ['year', '一年'], ['free', '不分日期']];
/** 四角的閃光、小星星 */
export const spark = (x, y, r) => `M${x} ${f(y - r)}Q${f(x + r * 0.16)} ${f(y - r * 0.16)} ${f(x + r)} ${y}Q${f(x + r * 0.16)} ${f(y + r * 0.16)} ${x} ${f(y + r)}Q${f(x - r * 0.16)} ${f(y + r * 0.16)} ${f(x - r)} ${y}Q${f(x - r * 0.16)} ${f(y - r * 0.16)} ${x} ${f(y - r)}Z`;
