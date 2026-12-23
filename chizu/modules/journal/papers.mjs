// 紙。每一張＝底色＋紙的質地（tex，小塊重複）＋暈染（wash，整張）＋印在上面的線（art）。
// 線條一律用向量畫，放多大都清楚；要靠濾鏡算的質地與暈染先畫成圖再用，翻頁才不會卡。
import { W, H, f, rng, svg, dataURL, curve } from './draw.mjs';

const hl = (y, c, w = 0.6, a = 0, b = W) => `<path d="M${a} ${f(y)}H${b}" stroke="${c}" stroke-width="${w}"/>`, vl = (x, c, w = 0.6, a = 0, b = H) => `<path d="M${f(x)} ${a}V${b}" stroke="${c}" stroke-width="${w}"/>`;
const range = (a, b, s) => Array.from({ length: Math.max(0, Math.floor((b - a) / s + 1.0001)) }, (_, i) => a + i * s);
const ruled = (c, { gap = 28, top = 60, a = 0, b = W, bottom = H - 20, w = 0.6 } = {}) => range(top, bottom, gap).map((y) => hl(y, c, w, a, b)).join('');
const grid = (c, s = 16, w = 0.5) => `<path d="${range(s, W - 1, s).map((x) => `M${x} 0V${H}`).join('')}${range(s, H - 1, s).map((y) => `M0 ${y}H${W}`).join('')}" stroke="${c}" stroke-width="${w}"/>`;
const tile = (w, h, body, id = 'p', tf = '') => `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${tf ? ` patternTransform="${tf}"` : ''}>${body}</pattern>`, fill = (id = 'p') => `<rect width="${W}" height="${H}" fill="url(#${id})"/>`;
const dots = (c, s = 16, r = 0.85) => tile(s, s, `<circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="${c}"/>`) + fill();
const frame = (m, c, w = 0.7) => `<rect x="${m}" y="${m}" width="${W - m * 2}" height="${H - m * 2}" stroke="${c}" stroke-width="${w}"/>`;
const vignette = (c, k = 0.24) => `<radialGradient id="v" cx=".5" cy=".48" r=".78"><stop offset=".55" stop-color="${c}" stop-opacity="0"/><stop offset="1" stop-color="${c}" stop-opacity="${k}"/></radialGradient>${fill('v')}`;
const grad = (stops, x2 = 0, y2 = 1) => `<linearGradient id="g" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>${fill('g')}`;

// 霧光：幾團很柔的光疊在一起。用放射漸層，不用模糊濾鏡，印出來一樣滑順
const glow = (spots) => spots.map(([x, y, r, c, o], i) => `<radialGradient id="m${i}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset=".45" stop-color="${c}" stop-opacity="${f(o * 0.62)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>${fill('m' + i)}`).join('');
const cross = (c, s = 40, a = 3) => tile(s, s, `<path d="M${s / 2 - a} ${s / 2}h${2 * a}M${s / 2} ${s / 2 - a}v${2 * a}" stroke="${c}" stroke-width=".8"/>`) + fill();
const modules = (c) => `<path d="${range(28, 292, 88).flatMap((x) => range(28, 448, 84).map((y) => `M${x} ${y}h80v76h-80Z`)).join('')}" stroke="${c}" stroke-width=".6"/>`;

// 暈染：幾團顏色，用雜訊把邊緣推開，像水彩乾掉的樣子
const wash = (spots, { seed = 4, push = 110, soft = 5, edge = 0.5 } = {}) => svg(W, H, `<filter id="w" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".011 .014" numOctaves="4" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${push}" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="${soft}"/></filter>${spots.map(([x, y, rx, ry, c, o]) => `<g filter="url(#w)" opacity="${o}"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" stroke="${c}" stroke-width="5" opacity="${edge}"/></g>`).join('')}`);

function contour(c, seed) { const r = rng(seed); let out = ''; for (const [cx, cy, n] of [[300, 120, 7], [90, 400, 8], [330, 470, 5]]) { const wob = Array.from({ length: 14 }, () => 0.8 + r() * 0.42); for (let k = 1; k <= n; k++) out += `<path d="${curve([...wob, wob[0], wob[1]].map((w, i) => { const a = (i / 14) * Math.PI * 2, R = 15 * k * (1 + (w - 1) * (0.5 + k / 9)); return [cx + Math.cos(a) * R * 1.25, cy + Math.sin(a) * R]; }))}" stroke="${c}" stroke-width=".7"/>`; } return out; }
function stars(c, seed, n = 60, top = H) { const r = rng(seed); let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${f(r() * W)}" cy="${f(r() * top)}" r="${f(0.4 + r() * r() * 1.3)}" fill="${c}" opacity="${f(0.35 + r() * 0.6)}"/>`; return s; }
function figure(c, pts, links) { return `<path d="${links.map(([a, b]) => `M${pts[a][0]} ${pts[a][1]}L${pts[b][0]} ${pts[b][1]}`).join('')}" stroke="${c}" stroke-width=".6" stroke-dasharray="1 3" stroke-linecap="round"/>${pts.map(([x, y, r = 1.5]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('')}`; }
const sprig = (x, y, k, r, c) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})" stroke="${c}" stroke-width=".9" stroke-linecap="round"><path d="M0 0C20-26 44-40 78-46"/>${[[14, -17, -70], [26, -28, 10], [38, -34, -82], [52, -40, 14], [64, -43, -74]].map(([a, b, t]) => `<path d="M0 0C6-9 18-9 24 0C18 6 7 6 0 0M4-.4H19" transform="translate(${a} ${b}) rotate(${t}) scale(.86)"/>`).join('')}</g>`;
const staves = (c) => range(74, 480, 74).map((y) => range(0, 28, 7).map((d) => hl(y + d, c, 0.7, 30, 370)).join('') + vl(30, c, 0.7, y, y + 28) + vl(370, c, 0.7, y, y + 28)).join('');
const news = (c) => { const r = rng(9); let s = `<path d="M24 34H376M24 37H376M24 92H376" stroke="${c}" stroke-width=".9"/>`; for (const x of [24, 146, 268]) for (let y = 108; y < 536; y += 7) if (r() > 0.05) s += `<path d="M${x} ${y}h${f(r() > 0.9 ? 40 + r() * 40 : 104 + r() * 4)}" stroke="${c}" stroke-width="2.200" opacity=".34"/>`; return s + vl(137, c, 0.5, 104, 536) + vl(259, c, 0.5, 104, 536); };
const airmail = () => { let s = ''; const seg = 16, cs = ['#C75B52', 'none', '#4C7196', 'none'], put = (x, y, w, h, i) => { const c = cs[i % 4]; if (c !== 'none') s += `<path d="M${x} ${y}h${w}v${h}h${-w}Z" fill="${c}" opacity=".78"/>`; }; for (let i = 0; i < W / seg; i++) { put(i * seg, 0, seg, 8, i); put(i * seg, H - 8, seg, 8, i + 2); } for (let i = 0; i < H / seg; i++) { put(0, i * seg, 8, seg, i); put(W - 8, i * seg, 8, seg, i + 2); } return s; };
const marble = (c) => { const r = rng(21); let s = ''; for (let k = 0; k < 7; k++) { let x = -20, y = r() * H * 1.1 - 40; const pts = []; while (x < W + 30) { pts.push([x, y]); x += 26 + r() * 30; y += (r() - 0.34) * 44; } s += `<path d="${curve(pts)}" stroke="${c}" stroke-width="${f(0.5 + r() * 2.2)}" opacity="${f(0.16 + r() * 0.24)}"/>`; } return s; };
const isometric = (c) => { let d = ''; for (let i = -40; i < 60; i++) d += `M${i * 20} 0l${H * Math.tan(Math.PI / 3)} ${H}M${i * 20 + W} 0l${-H * Math.tan(Math.PI / 3)} ${H}`; return `<path d="${range(20, W - 1, 17.32).map((x) => `M${f(x)} 0V${H}`).join('')}" stroke="${c}" stroke-width=".4"/><g transform="translate(0 0)"><path d="${range(-14, 60, 1).map((i) => `M0 ${i * 20}L${W} ${f(i * 20 + W * 0.57735)}M0 ${i * 20}L${W} ${f(i * 20 - W * 0.57735)}`).join('')}" stroke="${c}" stroke-width=".4"/></g>`; };
const manuscript = (c) => { const s = 22, x0 = 37, y0 = 38; let o = ''; for (let i = 0; i < 11; i++) { const x = x0 + i * 30; o += `<path d="M${x} ${y0}v${s * 22}M${x + s} ${y0}v${s * 22}${range(0, 22, 1).map((k) => `M${x} ${y0 + k * s}h${s}`).join('')}" stroke="${c}" stroke-width=".6"/>`; } return o + `<rect x="${x0 - 7}" y="${y0 - 7}" width="${11 * 30 + 6}" height="${22 * s + 14}" stroke="${c}" stroke-width="1.200"/>`; };
const penman = (c, red) => range(56, 500, 52).map((y) => hl(y, c, 0.5, 24, 376) + hl(y + 10, red, 0.5, 24, 376) + hl(y + 20, red, 0.5, 24, 376) + hl(y + 30, c, 0.5, 24, 376)).join('');
const letterV = (c) => `<rect x="30" y="44" width="340" height="472" stroke="${c}" stroke-width="1"/><rect x="26" y="40" width="348" height="480" stroke="${c}" stroke-width=".5"/>${range(58, 360, 28).map((x) => vl(x, c, 0.5, 44, 516)).join('')}`;

export const PAPERS = [
  { id: 'ivory', name: '米白', group: '素紙', base: '#FFFDF7', tex: 'fine' },
  { id: 'white', name: '純白', group: '素紙', base: '#FFFFFF' },
  { id: 'milk-pink', name: '粉白', group: '素紙', base: '#FFF8F6', tex: 'fine' },
  { id: 'fog', name: '霧灰', group: '素紙', base: '#F1F1EE', tex: 'fine' },
  { id: 'ruled', name: '橫線', group: '格線', base: '#FFFDF8', tex: 'fine', gap: 28, top: 60, art: () => ruled('#CBD3DA') },
  { id: 'ruled-warm', name: '暖色橫線', group: '格線', base: '#FFFCF4', tex: 'fine', gap: 28, top: 60, art: () => ruled('#E3D5BE') },
  { id: 'grid', name: '方格', group: '格線', base: '#FFFEFB', tex: 'fine', gap: 16, art: () => grid('#E2DFD8') },
  { id: 'grid-sea', name: '淺藍細格', group: '格線', base: '#FBFEFF', tex: 'fine', gap: 16, art: () => grid('#DCEBF2', 16, 0.55) },
  { id: 'dots', name: '點陣', group: '格線', base: '#FFFDF9', tex: 'fine', gap: 16, art: () => dots('#CFC8BC') },
  { id: 'dots-taro', name: '紫色點陣', group: '格線', base: '#FCFBFF', tex: 'fine', gap: 16, art: () => dots('#CBC3E3') },
  { id: 'seyes', name: '法式格', group: '格線', base: '#FFFFFC', tex: 'fine', gap: 32, top: 64, art: () => range(16, H - 1, 8).map((y, i) => hl(y, i % 4 === 2 ? '#B9B6DA' : '#DEE6F0', i % 4 === 2 ? 0.7 : 0.45)).join('') + range(72, W - 1, 32).map((x) => vl(x, '#D3CFE6', 0.5)).join('') + vl(56, '#E3A0A6', 0.8) },
  { id: 'iso', name: '三角格', group: '格線', base: '#FDFEFD', tex: 'fine', art: () => isometric('#DDE4DF') },
  { id: 'cross', name: '十字格', group: '格線', base: '#FFFFFF', gap: 40, art: () => cross('#C4C4BF') },
  { id: 'module', name: '模矩格', group: '格線', base: '#FFFFFF', gap: 84, top: 28, art: () => modules('#DADAD5') },
  { id: 'music', name: '樂譜', group: '格線', base: '#FFFCF3', tex: 'fine', art: () => staves('#B7A993') },
  { id: 'penman', name: '四線格', group: '格線', base: '#FFFFFD', tex: 'fine', gap: 52, art: () => penman('#B9CBD8', '#EFC3C3') },
  { id: 'manuscript', name: '稿紙', group: '格線', base: '#FFFDF6', tex: 'fine', art: () => manuscript('#D9A08E') },
  { id: 'cornell', name: '康乃爾', group: '格線', base: '#FFFEFB', tex: 'fine', gap: 26, top: 90, art: () => ruled('#E1E0EC', { gap: 26, top: 90, a: 116, b: 380, bottom: 430 }) + hl(64, '#A9A2C8', 0.9, 20, 380) + vl(110, '#A9A2C8', 0.9, 64, 450) + hl(450, '#A9A2C8', 0.9, 20, 380) },
  { id: 'recycled', name: '再生紙', group: '質地', base: '#F8F6EC', tex: 'fleck' },
  { id: 'kraft', name: '牛皮紙', group: '質地', base: '#D9BE97', tex: 'kraft', ink: '#3E2E20' },
  { id: 'cotton', name: '和紙', group: '質地', base: '#FBF9F2', tex: 'fiber' },
  { id: 'coldpress', name: '水彩紙', group: '質地', base: '#FCFBF8', tex: 'bump' },
  { id: 'crumple', name: '皺紙', group: '質地', base: '#F8F4EC', tex: 'fine', wash: () => svg(W, H, lit('.0046 .0058', 2, 23, 9, 0.62, 'turbulence', W, H)) },
  { id: 'linen', name: '麻布紋', group: '質地', base: '#F7F3E9', tex: 'weave' },
  { id: 'tracing', name: '描圖紙', group: '質地', base: '#F1F4F4', tex: 'fine', wash: () => mist(1, 1, 1, 1.6, -0.5, 6), art: () => `<rect x="10" y="10" width="380" height="540" fill="#fff" opacity=".34"/><rect x="10" y="10" width="380" height="540" stroke="#D5DDDE" stroke-width=".5"/>` },
  { id: 'old', name: '舊書頁', group: '質地', base: '#F6EBD5', tex: 'fiber', art: () => vignette('#A9763C', 0.26) },
  { id: 'parchment', name: '羊皮紙', group: '質地', base: '#F1E2C3', tex: 'fiber', wash: () => mist(0.55, 0.36, 0.14, 0.62, -0.27, 31, '.006 .008'), art: () => vignette('#8F5F2A', 0.34) },
  { id: 'news', name: '報紙', group: '質地', base: '#ECE8DE', tex: 'fine', art: () => news('#8C877C') },
  { id: 'wash-taro', name: '芋泥暈', group: '暈染', base: '#FDFCFF', tex: 'fine', wash: () => wash([[330, 60, 150, 90, '#C9BDEB', 0.5], [60, 30, 130, 60, '#F0C9DD', 0.36], [350, 520, 130, 70, '#BFD3F0', 0.42]], { seed: 8 }) },
  { id: 'wash-sea', name: '海水暈', group: '暈染', base: '#FCFEFF', tex: 'fine', wash: () => wash([[90, 40, 190, 70, '#A9D2E4', 0.55], [330, 20, 150, 60, '#C5E3E6', 0.5], [260, 550, 200, 50, '#BBDDEB', 0.5]], { seed: 13 }) },
  { id: 'wash-matcha', name: '抹茶暈', group: '暈染', base: '#FEFEFA', tex: 'fine', wash: () => wash([[50, 500, 170, 90, '#C4D3A2', 0.52], [350, 550, 130, 60, '#DCE2B4', 0.5], [370, 40, 90, 60, '#D8E3C1', 0.5]], { seed: 3 }) },
  { id: 'wash-berry', name: '莓果暈', group: '暈染', base: '#FFFDFC', tex: 'fine', wash: () => wash([[70, 50, 150, 70, '#F6C3C6', 0.55], [350, 480, 120, 110, '#F9D9C6', 0.5], [330, 30, 90, 50, '#F6CFDD', 0.45]], { seed: 17 }) },
  { id: 'dawn', name: '晨霧', group: '暈染', base: '#FFFDFA', tex: 'fine', art: () => grad([[0, '#F9DFD0', 0.75], [0.38, '#FBF2E6', 0.5], [0.75, '#E9F0F4', 0.55], [1, '#D3E2EC', 0.8]]) },
  { id: 'mist', name: '霧光', group: '霧光', base: '#F5F4FF', tex: 'fine', art: () => glow([[340, 70, 260, '#FFC6DE', 0.72], [40, 40, 250, '#C9D4FF', 0.85], [60, 420, 280, '#D9C9FF', 0.72], [370, 520, 270, '#BFE3FF', 0.8]]) },
  { id: 'mist-peach', name: '霧桃', group: '霧光', base: '#FFF8F4', tex: 'fine', art: () => glow([[70, 60, 270, '#FFD2BF', 0.75], [360, 180, 250, '#FFDDEB', 0.8], [60, 500, 260, '#FFEBC4', 0.8], [360, 520, 240, '#E3D4FF', 0.6]]) },
  { id: 'mist-mint', name: '霧青', group: '霧光', base: '#F3FBFA', tex: 'fine', art: () => glow([[330, 60, 270, '#BDEBDF', 0.75], [40, 180, 250, '#CFE6FF', 0.8], [350, 430, 260, '#E1DBFF', 0.65], [70, 540, 250, '#D4F2D8', 0.75]]) },
  { id: 'mist-night', name: '霧夜', group: '霧光', base: '#23284A', tex: 'fine', ink: '#F1F0FF', dark: true, art: () => glow([[330, 70, 260, '#7B6BC9', 0.6], [30, 230, 260, '#3E6CA6', 0.55], [340, 430, 260, '#9A5E9E', 0.42], [90, 560, 240, '#4A56A8', 0.6]]) },
  { id: 'gingham', name: '粉格布', group: '花樣', base: '#FFFAF9', tex: 'fine', art: () => tile(28, 28, '<path d="M0 0h14v28H0Z" fill="#F0AEB5" opacity=".26"/><path d="M0 0h28v14H0Z" fill="#F0AEB5" opacity=".26"/>') + fill() },
  { id: 'check-butter', name: '奶油格布', group: '花樣', base: '#FFFDF6', tex: 'fine', art: () => tile(32, 32, '<path d="M0 0h10v32H0Z" fill="#F1D48C" opacity=".32"/><path d="M0 0h32v10H0Z" fill="#F1D48C" opacity=".32"/><path d="M20.500 0V32M0 20.500H32" stroke="#D9B765" stroke-width=".6" opacity=".5"/>') + fill() },
  { id: 'pinstripe', name: '細條紋', group: '花樣', base: '#FDFEFF', tex: 'fine', art: () => tile(12, 12, '<path d="M6 0V12" stroke="#C6DAE6" stroke-width=".8"/>') + fill() },
  { id: 'tiny-dots', name: '碎點', group: '花樣', base: '#FFFDF8', tex: 'fine', art: () => tile(36, 36, '<g fill="#E8B9A6" opacity=".55"><circle cx="8" cy="9" r="1.500"/><circle cx="26" cy="27" r="1.500"/></g><circle cx="26" cy="9" r="1" fill="#A9B98C" opacity=".6"/><circle cx="8" cy="27" r="1" fill="#A9B98C" opacity=".6"/>') + fill() },
  { id: 'marble', name: '大理石', group: '花樣', base: '#FCFCFB', tex: 'fine', art: () => marble('#8E95A0') },
  { id: 'topo', name: '等高線', group: '花樣', base: '#FBFBF5', tex: 'fine', art: () => contour('#CBD3B7', 5) },
  { id: 'letter', name: '信紙', group: '信件', base: '#FFFCF5', tex: 'fine', gap: 30, top: 104, art: () => frame(16, '#D9BFA0', 0.8) + frame(20, '#D9BFA0', 0.4) + ruled('#E6D8C3', { gap: 30, top: 104, a: 44, b: 356, bottom: 500 }) },
  { id: 'letter-v', name: '直書信箋', group: '信件', base: '#FFFBF1', tex: 'fiber', gap: 28, art: () => letterV('#C98476') },
  { id: 'airmail', name: '航空信', group: '信件', base: '#FFFEFA', tex: 'fine', art: airmail },
  { id: 'postcard', name: '明信片', group: '信件', base: '#FBF6EA', tex: 'bump', art: () => vl(200, '#B8A58A', 0.8, 60, 500) + range(300, 420, 34).map((y) => hl(y, '#B8A58A', 0.7, 220, 372)).join('') + `<rect x="306" y="60" width="66" height="80" stroke="#B8A58A" stroke-width=".9" stroke-dasharray="3 3"/>` },
  { id: 'botanical', name: '植物信箋', group: '信件', base: '#FDFDF7', tex: 'fine', art: () => sprig(318, 556, 1.5, -76, '#B7C49B') + sprig(400, 470, 1.15, -128, '#C7D1B0') + sprig(80, 2, 1.3, 104, '#C7D1B0') },
  { id: 'night', name: '夜空', group: '深色', base: '#2A2F4A', tex: 'fine', ink: '#EFEBFA', dark: true, art: () => `${grad([[0, '#1F2440'], [0.6, '#343A5E'], [1, '#5A5684']])}${stars('#FFF3D6', 12, 90)}` },
  { id: 'starmap', name: '星圖', group: '深色', base: '#24324A', tex: 'fine', ink: '#EAF0F7', dark: true, art: () => `<g stroke="#8FA8C6" stroke-width=".5" opacity=".4"><circle cx="200" cy="250" r="170"/><circle cx="200" cy="250" r="118"/><circle cx="200" cy="250" r="62"/><path d="M200 80V420M30 250H370M80 130L320 370M320 130L80 370"/></g>${figure('#F4E3B4', [[120, 150], [156, 168], [190, 160], [224, 186, 2.2], [262, 176], [280, 210], [236, 226]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]])}${figure('#F4E3B4', [[110, 330], [140, 300, 2], [176, 318], [206, 350], [170, 366, 1.8]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]])}${stars('#FFFFFF', 31, 50)}` },
  { id: 'blackcard', name: '黑卡紙', group: '深色', base: '#2C2A28', tex: 'fiber', ink: '#F4ECDD', dark: true },
  { id: 'blueprint', name: '藍圖', group: '深色', base: '#2F5D86', tex: 'fine', ink: '#F0F6FB', dark: true, gap: 16, art: () => grid('#6C94B8', 16, 0.4) + `<path d="${range(80, W - 1, 80).map((x) => `M${x} 0V${H}`).join('')}${range(80, H - 1, 80).map((y) => `M0 ${y}H${W}`).join('')}" stroke="#8FB0CC" stroke-width=".7"/>` }
];
export const PAPER_GROUPS = [...new Set(PAPERS.map((p) => p.group))];
const byId = new Map(PAPERS.map((p) => [p.id, p]));
export const paperOf = (id) => byId.get(id) || PAPERS[0];
const arts = new Map();
/** 印在紙上的線：一張透明的 SVG，網址會留著重複用 */
export function artURL(id) { const p = paperOf(id); if (!p.art) return null; if (!arts.has(p.id)) arts.set(p.id, dataURL(svg(W, H, p.art()))); return arts.get(p.id); }
export const artSVG = (id) => { const p = paperOf(id); return p.art ? svg(W, H, p.art()) : null; };

// ── 質地：200×200 的小塊，接起來沒有縫 ──
const NOISE = (freq, oct, seed, m) => `<filter id="n" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${oct}" seed="${seed}" stitchTiles="stitch"/><feColorMatrix values="${m}"/></filter><rect width="200" height="200" filter="url(#n)"/>`;
const ink = (r, g, b, k, o) => `0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${k} 0 0 0 ${o}`;
// 打一道斜光，凹凸才看得出來：亮的地方不上色，暗的地方疊一層淡淡的咖啡色
const lit = (freq, oct, seed, scale, k, type = 'fractalNoise', w = 200, h = 200) => `<filter id="n" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="${type}" baseFrequency="${freq}" numOctaves="${oct}" seed="${seed}"${w === 200 ? ' stitchTiles="stitch"' : ''}/><feDiffuseLighting surfaceScale="${scale}" lighting-color="#fff"><feDistantLight azimuth="228" elevation="60"/></feDiffuseLighting><feColorMatrix values="0 0 0 0 .34 0 0 0 0 .27 0 0 0 0 .19 ${-k} 0 0 0 ${f(k * 0.87)}"/></filter><rect width="${w}" height="${h}" filter="url(#n)"/>`;
const mist = (r, g, b, k, o, seed, freq = '.006 .008') => svg(W, H, NOISE(freq, 4, seed, ink(r, g, b, k, o)).replace('width="200" height="200"', `width="${W}" height="${H}"`).replace(' stitchTiles="stitch"', ''));
const TEX = {
  fine: () => NOISE('.85', 2, 3, ink(0.42, 0.34, 0.24, 0.26, -0.112)),
  fleck: () => NOISE('.3', 2, 11, ink(0.45, 0.36, 0.22, 5, -3.6)) + NOISE('.8', 2, 5, ink(0.4, 0.36, 0.22, 0.3, -0.125)).replace(/id="n"/, 'id="m"').replace('#n', '#m'),
  kraft: () => NOISE('.05 .34', 3, 7, ink(0.4, 0.25, 0.1, 0.8, -0.36)) + NOISE('.7', 2, 2, ink(0.3, 0.18, 0.06, 0.6, -0.25)).replace(/id="n"/, 'id="m"').replace('#n', '#m'),
  fiber: () => { const r = rng(77); let s = NOISE('.7', 2, 9, ink(0.45, 0.34, 0.2, 0.26, -0.11)); for (let i = 0; i < 26; i++) { const x = r() * 200, y = r() * 200, a = r() * 6.3, L = 8 + r() * 20; s += `<path d="M${f(x)} ${f(y)}q${f(Math.cos(a) * L * 0.5 + r() * 5)} ${f(Math.sin(a) * L * 0.5 + r() * 5)} ${f(Math.cos(a) * L)} ${f(Math.sin(a) * L)}" stroke="#8A6A42" stroke-width="${f(0.3 + r() * 0.3)}" opacity="${f(0.1 + r() * 0.14)}"/>`; } return s; },
  bump: () => lit('.16', 3, 6, 0.9, 0.55),
  weave: () => { let d = ''; for (let i = 0; i < 200; i += 2.5) d += `M0 ${i}H200M${i} 0V200`; return `<path d="${d}" stroke="#7A6A4C" stroke-width=".7" opacity=".1"/>` + NOISE('.02 .7', 2, 4, ink(0.4, 0.32, 0.2, 0.4, -0.18)); },
  // 蓋章用：不均勻的墨
  worn: () => NOISE('.55', 3, 19, '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 6 0 0 0 -3.500')
};
export const textureSVG = (k) => (TEX[k] ? svg(200, 200, TEX[k]()) : null);

// ── 先畫成圖 ──
const made = new Map();
const toImage = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('圖畫不出來')); im.src = src; });
export { toImage };
async function bake(source, w, h, k) { const im = await toImage(dataURL(source)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height); const url = await new Promise((ok) => c.toBlob((b) => ok(b ? URL.createObjectURL(b) : null))); return { canvas: c, url }; }
const cached = (key, make) => { if (!made.has(key)) made.set(key, make().catch((e) => { made.delete(key); throw e; })); return made.get(key); };
/** 質地 → { canvas（400×400 像素，代表 200×200）, url } */
export const texture = (k) => (TEX[k] ? cached('t:' + k, () => bake(textureSVG(k), 200, 200, 2)) : Promise.resolve(null));
/** 暈染 → { canvas, url }，整張紙大小 */
export const washOf = (id) => { const p = paperOf(id); return p.wash ? cached('w:' + p.id, () => bake(p.wash(), W, H, 1.5)) : Promise.resolve(null); };
