// 自由排版的封面：look.layout 一個物件一個零件，座標是 360×480 的格子，x y 是中心點。排的人與看的人用同一支，長得一定一樣。
//   共同：t 種類、i 編號、x y w（h 沒給就照內容）、r 角度、o 透明、fl 左右翻、lk 鎖定、see 誰看得到（伺服器會先拿掉）
//   文字（f 欄位 k｜txt 文字 tx）：z 字級、fw 粗細、fo 字型、c 顏色、b 底色、al 對齊、lh 行高、ls 字距 em、vr 直排、it 斜體
//   tags works｜face img box（sh 形狀、bw bc 框）｜line stk radar qr music talk person pet l2d bdg
// 收哪些鍵、上下限跟伺服器 warmth_link__pc_layout 同一張表：改這裡要一起改 20270503。
// 顏色固定（自由排版不跟著白天晚上換），所以整張一律用白天的紙色。
import { h, svg, css, icon } from '../social/kit.mjs';
import { FIELDS, ZODIAC, birthText } from './fields.mjs';
import { fit, widthOf } from './render.mjs';
import { pxText, pxPix } from './pxkit.mjs';
import { starChart, place } from './radar-art.mjs';
import { stickerArt } from './stickers.mjs';
await css(import.meta.url, './free.css');

export const FONTS = { sans: ['黑體', 'var(--wk-sans, sans-serif)'], serif: ['明體', 'var(--wk-serif, serif)'], latin: ['細襯線', 'var(--wk-latin, var(--wk-serif, serif))'], black: ['粗襯線', '"Playfair Display", var(--wk-serif, serif)'], mono: ['等寬', 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'], px: ['像素', 'monospace'] };
export const SHAPES = { rect: '方形', soft: '小圓角', round: '大圓角', circle: '圓形', arch: '拱門', hex: '六角' };
export const MOST = 40;
const HEX = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i;
export const tint = (v, d = '') => (typeof v === 'string' && HEX.test(v) ? v : d);
const n = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);

/** 可以單獨放出來的文字欄位 */
export const isWord = (k) => !!FIELDS[k] && (['text', 'pick', 'long', 'zodiac', 'birthday'].includes(FIELDS[k].in) || k === 'motto');
export const isMany = (k) => ['many', 'items'].includes(FIELDS[k]?.in) && k !== 'motto';
export function wordOf(p, k) { if (k === 'name') return p.name; if (k === 'motto') return p.list('motto')[0]?.t || ''; const v = p.v(k); if (!v) return ''; return k === 'birthday' ? birthText(v) : k === 'zodiac' ? ZODIAC[v] || '' : k === 'at' ? (/^[@＠]/.test(v) ? v : '@' + v) : typeof v === 'string' ? v : ''; }

function wordStyle(x, z) { return { fontSize: z + 'px', fontWeight: String(n(x.fw, 300, 900, 500)), fontFamily: (FONTS[x.fo] || FONTS.sans)[1], color: tint(x.c) || null, backgroundColor: tint(x.b) || null, textAlign: ['left', 'center', 'right'].includes(x.al) ? x.al : 'left', lineHeight: String(n(x.lh, .8, 3, 1.4)), letterSpacing: n(x.ls, -.1, 1, 0) + 'em', fontStyle: x.it ? 'italic' : null }; }
function words(x, t, k) {
  const w = n(x.w, 4, 720, 120), z0 = n(x.z, 7, 160, 16), z = k === 'name' && !x.vr ? Math.min(z0, fit(t, w * 1.98, 160, 7)) : z0;   // 名字比排的時候長：最多兩行，再長就縮小
  if (x.fo === 'px') { const u = z >= 30 ? 2 : 1; return h('div.fr-text.px', { data: { k: k || null }, class: x.al, style: { backgroundColor: tint(x.b) || null } }, pxText(t, { size: Math.max(10, Math.round(z / u)), unit: u, color: tint(x.c, '#26272c').slice(0, 7), wide: Math.floor(w / u), lines: 9, weight: n(x.fw, 300, 900, 500) })); }
  return h('p.fr-text', { class: [x.vr && 'vr', x.b && 'on'], data: { k: k || null }, 'data-no-hans': ['name', 'roman', 'at'].includes(k) ? '' : null, style: wordStyle(x, z) }, t);
}
const framed = (x) => { const w = n(x.bw, 0, 16, 0); return { cls: ['fr-sh', 's-' + (SHAPES[x.sh] ? x.sh : 'rect')], style: w ? { '--bw': w + 'px', '--bc': tint(x.bc, '#ffffff') } : null }; };
/** 有框的圖：六角與拱門的框也要跟著形狀，所以是外面一層底色、裡面一層圖 */
const shaped = (x, inner, extra) => { const f = framed(x); return h('div', { class: f.cls, style: f.style, ...extra }, h('div.in', inner)); };

let PET = null, petWait = null;
function pet(x, p, st) {
  if (!PET) { petWait ||= import('../mini/pet-draw.mjs').then((m) => { PET = m; }); p.hold(petWait.then(() => st.draw())); return null; }
  const S = PET.SPECIES[x.sp] ? x.sp : 'cat', spec = { sp: S, coat: n(x.ct, 0, PET.SPECIES[S].coats.length - 1, 0), stage: n(x.sg, 0, 2, 2) }, pix = PET.petBust(spec, ['open', 'happy', 'sleep'].includes(x.m) ? x.m : 'open'); return big(pxPix(pix, 1, '', 'pet' + JSON.stringify([spec, x.m])));
}
let PIXEL = null, pixelWait = null;
function person(x, p, st) { const v = p.v('pix'); if (!v || typeof v !== 'object') return null; if (!PIXEL) { pixelWait ||= import('./pixel.mjs').then((m) => { PIXEL = m; }); p.hold(pixelWait.then(() => st.draw())); return null; } const ps = x.ps === 'bust' ? 'bust' : 'stand'; return h('div.fr-px', { data: { k: 'pix' } }, big(pxPix(PIXEL.pixelPix(v, ps), 1, '', 'per' + ps + JSON.stringify({ ...v, sg: 0 })))); }
const big = (el) => { el.style.width = '100%'; el.style.height = 'auto'; return el; };
let BADGE = null, badgeWait = null;
function badge(x, p, st) { if (!BADGE) { badgeWait ||= import('./badges.mjs').then((m) => { BADGE = m; }, () => { BADGE = {}; }); p.hold(badgeWait.then(() => st.draw())); return null; } return BADGE.badgeArt?.(x.k) || null; }

function radar(x, p, c) {
  const k = x.k === 'stats' ? 'stats' : 'bars', l = p.list(k).slice(0, 8); if (l.length < 3) return null; const z = n(x.z, 7, 30, 12), w = n(x.w, 60, 480, 240), r = 104, b = r + 12, M = 52, u = w / 2 / (b + M);
  return h('div.fr-rd', { data: { k }, style: { color: tint(x.c) || null, height: w + 'px' } }, h('div.ch', { style: { inset: M * u + 'px' } }, starChart(l, { r, seed: c.id })), l.map((y, i) => { const [a, d] = place(i, l.length, (r + 18) * u), side = Math.abs(a) < 12 ? 0 : Math.sign(a), room = side ? Math.max(24, w / 2 - Math.abs(a)) : w * .6; return h('p', { key: i, style: { fontSize: z + 'px', width: room + 'px', left: w / 2 + a - (side < 0 ? room : side ? 0 : room / 2) + 'px', top: w / 2 + d + 'px', textAlign: side < 0 ? 'right' : side ? 'left' : 'center', transform: 'translateY(' + (side ? -50 : d < 0 ? -100 : 0) + '%)' } }, y.t); }));
}
const WAVE = 'M0 6' + 'q5 -6 10 0t10 0'.repeat(20);
function line(x) { const lw = n(x.lw, .5, 16, 1.5), c = tint(x.c, 'currentColor'); if (x.st === 'wave') return svg('svg.fr-wave', { viewBox: '0 0 ' + Math.max(20, Math.round(n(x.w, 4, 720, 120))) + ' 12', 'data-so': '', preserveAspectRatio: 'xMinYMid slice', 'aria-hidden': 'true' }, svg('path', { d: WAVE, stroke: c, 'stroke-width': lw })); const s = { solid: 'solid', dash: 'dashed', dot: 'dotted', double: 'double' }[x.st] || 'solid'; return h('i.fr-line', { style: { borderTop: (s === 'double' ? Math.max(3, lw) : lw) + 'px ' + s + ' ' + c } }); }

/** 一個零件的內容；沒有內容回 null。edit：在排版畫面裡，空的也要留一個看得到的位置 */
function inside(x, c, p, st, X) {
  switch (x.t) {
    case 'f': { const t = isWord(x.k) ? wordOf(p, x.k) : ''; return t ? words(x, t, x.k) : null; }
    case 'txt': return x.tx ? words(x, x.tx) : null;
    case 'tags': { if (!isMany(x.k)) return null; const t = p.tags(x.k, { max: n(x.n, 1, 12, 6), pop: true, g: x.k }); return t && h('div.fr-tags', { class: ['st' + n(x.st, 0, 3, 0), 'al-' + (x.al || 'left')], style: { ...wordStyle({ ...x, b: null, lh: x.lh || 1.5 }, n(x.z, 7, 60, 13)), '--fb': tint(x.b) || null } }, t); }
    case 'works': { const l = p.list(x.k).slice(0, n(x.n, 1, 6, 3)); return l.length ? h('ol.fr-works', { data: { k: x.k }, style: wordStyle({ ...x, lh: x.lh || 1.9 }, n(x.z, 7, 60, 14)) }, l.map((y, i) => h('li', { key: i }, h('i', i + 1), y.t))) : null; }
    case 'face': { const f = p.portrait({ frame: !x.bw }); if (!f) return shaped(x, h('span.fr-mono', { 'aria-hidden': 'true', 'data-no-hans': '' }, [...p.name][0])); return c.look?.frame && !x.bw ? h('div.fr-raw', f) : shaped(x, f); }
    case 'img': return x.img ? shaped(x, p.shot(x.img, { key: 'm' + x.img })) : null;
    case 'box': { const f = framed(x), a = tint(x.c, x.bw ? '#00000000' : '#ffffff'), b = tint(x.c2); return h('div', { class: f.cls, style: f.style }, h('div.in', { style: { background: b ? 'linear-gradient(' + n(x.ga, 0, 360, 180) + 'deg, ' + a + ', ' + b + ')' : a } })); }
    case 'line': return line(x);
    case 'stk': { const s = stickerArt(x.k, { cls: 'fr-stk' }); return s && h('span.fr-st', { style: { color: tint(x.c, '#4A5D86') } }, s); }
    case 'radar': return radar(x, p, c);
    case 'qr': return X && c.code ? X.qrPlate(c.code, n(x.w, 4, 720, 110)) : null;
    case 'music': return c.look?.music?.snd && X ? X.musicDisc(st, c.look.music, p.live, tint(x.c, '#ffffff')) : null;
    case 'talk': { const b = p.block('talk'); return b && h('div.fr-talk', { style: { color: tint(x.c) || null, backgroundColor: tint(x.b) || null } }, b); }
    case 'person': return person(x, p, st);
    case 'pet': return pet(x, p, st);
    case 'l2d': return X?.figure(st, p.live);
    case 'bdg': return badge(x, p, st);
    default: return null;
  }
}
const EMPTY = { talk: ['語音自介', 'mic'], music: ['音樂', 'music'], qr: ['二維碼', 'qr'], person: ['像素人', 'user'], radar: ['興趣屬性', 'compass'], bdg: ['徽章', 'award'] };
export const boxStyle = (x) => ({ left: n(x.x, -120, 480, 180) + 'px', top: n(x.y, -120, 600, 240) + 'px', width: n(x.w, 4, 720, 120) + 'px', height: x.h ? n(x.h, 1, 900, 80) + 'px' : null, opacity: x.t !== 'qr' && x.o != null ? String(n(x.o, .05, 1, 1)) : null, transform: 'translate(-50%, -50%) rotate(' + n(x.r, -180, 180, 0) + 'deg)' + (x.fl ? ' scaleX(-1)' : '') });
export function part(x, i, c, p, st, X) {
  const body = inside(x, c, p, st, X), empty = !body && st.o.arrange && (EMPTY[x.t] || [FIELDS[x.k]?.t || '內容', 'pencil']); if (!body && !empty) return null;
  return h('div.fr-p', { key: 'p' + (x.i || i), class: 't-' + String(x.t).replace(/[^a-z0-9]/g, ''), data: { p: x.i || String(i) }, style: boxStyle(x) }, body || h('span.fr-no', icon(empty[1], 18), empty[0]));
}
/** 底：沒設定＝這個版型的紙與花邊 */
function back(c, p, T) {
  const b = c.look.back; if (!b?.k) return [p.bg && h('div.fr-bg', { key: 'bg', style: { '--dim': p.dim } }, p.shot(p.bg, { key: 'b' + p.bg })), T.base?.(c, p)];
  if (b.k === 'color') return h('div.fr-bg', { key: 'bc', style: { background: tint(b.a, '#ffffff') } }); if (b.k === 'grad') return h('div.fr-bg', { key: 'bc', style: { background: 'linear-gradient(' + n(b.g, 0, 360, 180) + 'deg, ' + tint(b.a, '#ffffff') + ', ' + tint(b.b, '#dfe6f2') + ')' } });
  if (b.k === 'img' && b.img) return h('div.fr-bg', { key: 'bg', style: { '--dim': n(b.dim, 0, 90, 0) / 100 } }, p.shot(b.img, { key: 'b' + b.img })); return null;
}
export function freeCover(c, p, T, st, X) {
  const l = c.look.layout.filter((x) => x && typeof x === 'object').slice(0, MOST), order = [...l.filter((x) => x.t !== 'qr'), ...l.filter((x) => x.t === 'qr')];   // 二維碼永遠在最上面，不會被蓋到掃不出來
  const pops = [...new Set(l.filter((x) => x.t === 'tags' && isMany(x.k)).map((x) => x.k))];
  return [back(c, p, T), ...order.map((x, i) => part(x, i, c, p, st, X)), ...pops.map((k) => p.pop(k))];
}
export { widthOf };
