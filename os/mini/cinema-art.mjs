// 票根：半透明的票、打孔的邊、照編號畫的幾筆夜景。撕下來的那一截放時間。
import { h, svg, name, time } from '../social/kit.mjs';
import { marks } from './store.mjs';
/** 這台裝置自己打開的檔案（不上傳）：場次編號 → File */
export const mine = new Map();
export const score = (x) => { const r = marks(x, 'rate').filter((m) => m.v?.n); return r.length ? { n: r.length, avg: Math.round(r.reduce((s, m) => s + m.v.n, 0) / r.length * 10) / 10 } : null; };
const rand = (s) => { let a = 7; for (const c of String(s)) a = Math.imul(a ^ c.codePointAt(0), 16777619); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const n = (x) => x.toFixed(1);
/** 橫幅的線稿：海邊、城市、山路、車窗。320×96 */
const SCENES = [
  (r) => { let d = 'M0 66h320'; for (let k = 0; k < 9; k++) { const x = 14 + r() * 280, y = 72 + r() * 18; d += `M${n(x)} ${n(y)}q6-3 12 0t12 0`; } const x = 60 + r() * 180; return [d, `M${n(x)} 66l10-22 8 6 8-6 10 22M${n(x + 18)} 50V28M${n(x + 18)} 30l12 6-12 5`, `M${n(250 - r() * 40)} 22a11 11 0 1 0 9 14 9 9 0 0 1-9-14z`]; },
  (r) => { let d = 'M0 90h320', x = 6, w = ''; while (x < 306) { const a = 16 + r() * 22, y = 34 + r() * 36; d += `M${n(x)} 90V${n(y)}h${n(a)}V90`; for (let k = y + 8; k < 82; k += 11) if (r() > .45) w += `M${n(x + 5)} ${n(k)}h3M${n(x + a - 9)} ${n(k)}h3`; x += a + 4 + r() * 8; } return [d, w, `M${n(40 + r() * 200)} 16v8m-4-4h8`]; },
  (r) => { const a = 40 + r() * 60; return [`M0 88C40 60 ${n(a)} 30 ${n(a + 40)} 34S200 86 230 62s50-26 90-10`, 'M112 96c18-18 58-18 66-34s-22-14-14-26', `M${n(230 + r() * 50)} 40v-14m-5 6h10m-8-5h6M${n(24 + r() * 30)} 22v7m-3.500-3.500h7M${n(180 + r() * 30)} 14v5m-2.500-2.500h5`]; },
  (r) => { let d = 'M10 58V22q0-8 8-8h284q8 0 8 8v36M160 14v44'; let w = ''; for (let k = 0; k < 13; k++) { const x = 24 + r() * 270, y = 22 + r() * 40; w += `M${n(x)} ${n(y)}l-3 9`; } return [d, w, `M10 52c40-14 70-4 100-8s60-16 100-6 60 6 100 2`]; }
];
export const scene = (seed) => { const r = rand(seed), a = SCENES[Math.floor(r() * SCENES.length)](r); return svg('svg.ci-scene', { viewBox: '0 0 320 96', preserveAspectRatio: 'xMidYMid slice', 'data-so': '', 'aria-hidden': 'true' }, a.map((d, i) => svg('path', { d, opacity: [.75, .55, .9][i] }))); };
export const toneOf = (seed) => 't' + Math.floor(rand('t' + seed)() * 7);
export const SRC = { file: '上傳的檔案', own: '各自打開檔案', yt: 'YouTube', bili: 'bilibili' };
/** 票。o：{ big, onclick, foot 右邊那截下面的字, end 節點 } */
export function ticket(x, o = {}) {
  const when = x.due || x.made, body = [h('span.ar', scene(x.id)), h('span.m', h('b', name(x.title)), h('small', o.sub || SRC[x.data.src])), h('span.st', h('i', time.dayGap(when) === 0 ? '今天' : time.date(when).replace(/ /g, '')), h('b', time.clock(when)), o.end || null)];
  return o.onclick ? h('button.ci-tk', { key: x.id, class: [toneOf(x.id), o.torn && 'torn', o.big && 'big'], onclick: o.onclick }, body) : h('div.ci-tk', { key: 'tk' + x.id, class: [toneOf(x.id), o.torn && 'torn', o.big && 'big'] }, body);
}
