// 六種風格：連紙、字、排列、貼法都不同。顏色在這裡算好，畫面、遠看的色塊、匯出用同一份才會一致（純函式）。
import { mix, inkOn, isHex } from '../../core/color.mjs';

// 七種紙色。和收件箱、筆記做出來的便利貼用同一組色碼
export const PAPERS = [['#FFD66B', '黃'], ['#F2B5BC', '粉'], ['#B8B0DF', '紫'], ['#B5CC95', '綠'], ['#A9CBE0', '藍'], ['#D9B48F', '棕'], ['#CFCBC4', '灰']];
export const paperName = (hex) => PAPERS.find(([h]) => h.toLowerCase() === String(hex || '').toLowerCase())?.[1] || '自訂';

// w h 新紙的大小　tilt 隨手貼上去會歪幾度　pad 上右下左　min max 字級　air 自動整理時的間距　font 字體變數　fix 怎麼貼上牆
export const LOOKS = [
  { id: 'cream', name: '奶油手帳', w: 200, h: 200, tilt: 1.6, pad: [20, 18, 16, 18], min: 14, max: 30, lh: 1.42, font: 'hand', weight: 400, air: 26, fix: 'glue' },
  { id: 'glass', name: '磨砂玻璃', w: 232, h: 168, tilt: 0, pad: [20, 20, 18, 20], min: 13, max: 21, lh: 1.5, font: 'ui', weight: 500, air: 20, fix: 'float' },
  { id: 'swiss', name: '瑞士極簡', w: 216, h: 216, tilt: 0, pad: [20, 16, 14, 16], min: 13, max: 34, lh: 1.22, font: 'swiss', weight: 700, air: 8, fix: 'flat' },
  { id: 'polaroid', name: '拍立得', w: 204, h: 246, tilt: 2.8, pad: [12, 12, 12, 12], min: 13, max: 24, lh: 1.4, font: 'hand', weight: 400, air: 34, fix: 'tape' },
  { id: 'vintage', name: '復古紙張', w: 256, h: 164, tilt: 1.1, pad: [26, 18, 14, 34], min: 13, max: 19, lh: 1.6, font: 'serif', weight: 400, air: 30, fix: 'pin' },
  { id: 'liquid', name: '液態玻璃', w: 220, h: 176, tilt: 0, pad: [22, 22, 18, 22], min: 13, max: 23, lh: 1.44, font: 'round', weight: 400, air: 28, fix: 'float' }
];
const BY_ID = new Map(LOOKS.map((l) => [l.id, l]));
export const lookOf = (id) => BY_ID.get(id) || LOOKS[0];
/** 單張可以換風格；沒有換過就跟著牆 */
export const lookFor = (sticky, wall) => lookOf(BY_ID.has(sticky?.look) ? sticky.look : wall?.look);

const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; };
const dim = (hex) => mix(hex, '#17130f', 0.16);           // 晚上的紙還是紙，只是燈光暗一點
/** 一張紙的顏色：paper 紙　solid 不透明時的樣子（遠看、匯出）　ink 字　mark 色標　line 細邊 */
const tones = new Map();     // 遠看時一格要問一千次，同樣的紙算一次就好
export function toneOf(lookId, color, night = false) { const k = `${lookId}|${color}|${night ? 1 : 0}`; let t = tones.get(k); if (!t) { if (tones.size > 600) tones.clear(); tones.set(k, t = toneFor(lookId, color, night)); } return t; }
function toneFor(lookId, color, night) {
  const c = (isHex(color) ? color : PAPERS[0][0]).toLowerCase();
  switch (lookOf(lookId).id) {
    case 'glass': { const base = night ? mix(c, '#2c2b31', 0.8) : mix(c, '#ffffff', 0.72); return { paper: rgba(base, night ? 0.9 : 0.86), solid: base, ink: night ? '#f1eee8' : '#2b2824', mark: c, line: night ? 'rgba(255, 255, 255, .13)' : 'rgba(255, 255, 255, .9)' }; }
    case 'swiss': return { paper: night ? '#1d1d1f' : '#ffffff', solid: night ? '#1d1d1f' : '#ffffff', ink: night ? '#f4f4f2' : '#141414', mark: c, line: night ? '#333336' : '#dededb' };
    case 'polaroid': { const p = night ? dim('#fdfcf9') : '#fdfcf9', photo = night ? dim(mix(c, '#ffffff', 0.5)) : mix(c, '#ffffff', 0.5); return { paper: p, solid: p, photo, ink: '#38322b', mark: c, line: 'rgba(60, 50, 40, .1)' }; }
    case 'vintage': { const p = mix(mix('#f3e6c9', c, 0.16), '#f0dfba', 0.3), v = night ? dim(p) : p; return { paper: v, solid: v, ink: '#46341f', mark: mix(c, '#8a5f33', 0.35), line: 'rgba(120, 84, 40, .24)' }; }
    case 'liquid': { const base = night ? mix(c, '#20263a', 0.66) : mix(c, '#ffffff', 0.56); return { paper: rgba(base, night ? 0.6 : 0.62), solid: base, ink: night ? '#f4f6fb' : '#25272e', mark: c, line: night ? 'rgba(255, 255, 255, .3)' : 'rgba(255, 255, 255, .95)' }; }
    default: { const p = mix(c, '#fffaf0', 0.36), v = night ? dim(p) : p; return { paper: v, solid: v, ink: inkOn(v, '#3f3428', '#ffffff'), mark: c, line: 'rgba(90, 66, 20, .08)' }; }
  }
}

// 同一張紙每次算出來都歪一樣的角度：由 id 決定，不會重新整理就換一個
export function tiltFor(id, lookId) {
  const t = lookOf(lookId).tilt; if (!t) return 0;
  let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return Math.round((((h % 200) / 100) - 1) * t * 10) / 10;
}
/** 整面換風格：沒有自己拉過大小的紙換成新風格的大小（中心不動），隨手貼的歪斜也重來；自己轉過、拉過的不動 */
export function redress(sticky, from, to) {
  const a = lookOf(from), b = lookOf(to), out = {};
  if (Math.abs((sticky.w || 0) - a.w) < 1 && Math.abs((sticky.h || 0) - a.h) < 1) Object.assign(out, { x: sticky.x + (a.w - b.w) / 2, y: sticky.y + (a.h - b.h) / 2, w: b.w, h: b.h });
  if (Math.abs(sticky.r || 0) <= 3) out.r = tiltFor(sticky.id, to);
  return out;
}
