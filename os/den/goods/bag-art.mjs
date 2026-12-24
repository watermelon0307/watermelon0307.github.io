// 六款痛包的畫法：平放在桌面上，從上面偏左打光。板子 1000 × 1250。
// back() 畫桌面、包身、內襯；中間放周邊；front() 畫透明窗、壓在上面的包邊和縫線。
import { box, oval, path, both, haze, tile, sunk, cloth, weave, stitch, metal, metalFill, mix, fade, lum, rng, INK } from './ink.mjs';

export const W = 1000, H = 1250;
/** 布料的顏色：都是染得出來的顏色，不是螢幕色 */
export const COLORS = [['生成', '#E6DECD'], ['月白', '#D8DEE6'], ['霧藍', '#8EA5BF'], ['深藍', '#35445F'], ['鼠尾草', '#A3B09B'], ['灰粉', '#D2AEB1'], ['丁香', '#AFA5C8'], ['焦糖', '#A87B55'], ['酒紅', '#753A46'], ['墨黑', '#2C3039']];
export const GROUNDS = [['mist', '霧白', '#E3E8EE'], ['linen', '亞麻', '#D9D0C1'], ['wood', '木桌', '#B99A78'], ['stone', '灰石', '#AEB4BC'], ['night', '夜藍', '#2B3444']];
export const LININGS = [['plain', '素面'], ['pin', '細條紋'], ['dot', '圓點'], ['check', '格紋'], ['quilt', '菱格'], ['velvet', '絨布']];
const rect = (x, y, w, h, r) => ({ x, y, w, h, r, d: `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z` });
export const BAGS = {
  tote: { name: '帆布托特', win: rect(208, 520, 584, 540, 44), tex: 'canvas' }, pack: { name: '後背包', win: rect(250, 404, 500, 462, 66), tex: 'nylon' }, hand: { name: '手提包', win: rect(236, 590, 528, 440, 34), tex: 'leather' },
  cross: { name: '斜背包', win: rect(186, 566, 628, 430, 58), tex: 'nylon' }, round: { name: '圓包', win: { ...rect(206, 418, 588, 588, 294), round: true }, tex: 'leather' }, school: { name: '學生書包', win: rect(190, 604, 620, 392, 24), tex: 'leather' }
};
export const bagOf = (k) => BAGS[k] || BAGS.tote;

export function ground(g, kind, w = W, h = H) {
  const c = (GROUNDS.find((x) => x[0] === kind) || GROUNDS[0])[2], all = new Path2D(); all.rect(0, 0, w, h); g.fillStyle = c; g.fillRect(0, 0, w, h);
  if (kind === 'wood') { weave(g, all, 'wood', .95, 2.1); g.fillStyle = fade(INK, .16); for (const y of [.31, .66]) { g.fillRect(0, h * y, w, 2.4); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, h * y + 2.4, w, 1.6); g.fillStyle = fade(INK, .16); } } else weave(g, all, kind === 'linen' ? 'canvas' : kind === 'stone' ? 'felt' : 'paper', kind === 'linen' ? .9 : .6, kind === 'linen' ? 2.2 : 1.8);
  const r = g.createRadialGradient(w * .3, h * .16, 0, w * .42, h * .4, Math.max(w, h) * .92); r.addColorStop(0, `rgba(255,255,255,${kind === 'night' ? .13 : .42})`); r.addColorStop(.5, 'rgba(255,255,255,0)'); r.addColorStop(1, fade(INK, .2)); g.fillStyle = r; g.fillRect(0, 0, w, h);
}
/** 帶子：一條有寬度的織帶或皮帶，沿著線走 */
function strap(g, d, w, c, { tex = 'nylon', shadow = 1, thread, soft = 0, scale = 1.3 } = {}) {
  const p = typeof d === 'string' ? path(d) : d; if (shadow) { haze(g, p, 30 * shadow, fade(INK, .3), { dy: 20 * shadow, dx: 6 * shadow, stroke: w * .9 }); haze(g, p, 7, fade(INK, .34), { dy: 4, stroke: w * .98 }); }
  g.save(); g.lineCap = 'butt'; g.lineJoin = 'round'; g.strokeStyle = mix(c, INK, .42); g.lineWidth = w; g.stroke(p); g.strokeStyle = c; g.lineWidth = w - 2.6; g.stroke(p); g.restore();
  { const t = g.createPattern(tile(tex), 'repeat'); t.setTransform(new DOMMatrix().scale(scale)); g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .8; g.lineWidth = w - 2; g.strokeStyle = t; g.stroke(p); g.restore(); }
  g.save(); g.lineWidth = w * .52; g.strokeStyle = soft ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.07)'; g.stroke(p); g.lineWidth = w * .16; g.strokeStyle = soft ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.05)'; g.stroke(p); g.restore(); if (thread) for (const o of [-1, 1]) rail(g, p, w, o, thread);
}
/** 帶子兩邊的車線：沿著中線往兩側平移 */
function rail(g, p, w, side, color) { const k = document.createElementNS('http://www.w3.org/2000/svg', 'path'); if (!p.__d) return; k.setAttribute('d', p.__d); const n = k.getTotalLength(), q = new Path2D(); for (let i = 0; i <= n; i += 9) { const a = k.getPointAtLength(i), b = k.getPointAtLength(Math.min(n, i + 1)), z = k.getPointAtLength(Math.max(0, i - 1)), dx = b.x - z.x, dy = b.y - z.y, l = Math.hypot(dx, dy) || 1, o = side * w * .34; q[i ? 'lineTo' : 'moveTo'](a.x - dy / l * o, a.y + dx / l * o); } stitch(g, q, color, { w: 2.2, len: 10, gap: 6 }); }
const line = (d) => { const p = path(d); p.__d = d; return p; };
const thread = (c) => (lum(c) > .32 ? mix(c, '#FFFFFF', .5) : mix(c, '#FFFFFF', .34));
/** 拉鍊：兩排齒、布邊、拉頭 */
function zip(g, d, c, { at = .5, kind = 'silver', w = 26 } = {}) {
  const p = line(d), k = document.createElementNS('http://www.w3.org/2000/svg', 'path'); k.setAttribute('d', d); const n = k.getTotalLength(); g.save(); g.lineCap = 'round'; haze(g, p, 6, fade(INK, .4), { stroke: w, dy: 1 }); g.strokeStyle = mix(c, INK, .4); g.lineWidth = w; g.stroke(p); g.strokeStyle = mix(c, INK, .16); g.lineWidth = w - 5; g.stroke(p); g.strokeStyle = fade(INK, .55); g.lineWidth = 9; g.stroke(p);
  for (let i = 4; i < n - 3; i += 6.4) { const a = k.getPointAtLength(i), b = k.getPointAtLength(i + 1), t = Math.atan2(b.y - a.y, b.x - a.x); g.save(); g.translate(a.x, a.y); g.rotate(t); g.fillStyle = kind === 'gold' ? '#C9A867' : '#AEB6C2'; g.fillRect(-1.9, -4.8, 3.8, 9.6); g.fillStyle = kind === 'gold' ? '#F4E4B8' : '#F0F3F7'; g.fillRect(-1.9, -4.8, 3.8, 2.8); g.restore(); }
  const a = k.getPointAtLength(n * at), b = k.getPointAtLength(n * at + 1), t = Math.atan2(b.y - a.y, b.x - a.x); g.translate(a.x, a.y); g.rotate(t); const head = box(-17, -12, 34, 24, 7); haze(g, head, 7, fade(INK, .5), { dy: 5 }); g.fillStyle = metalFill(g, -17, -12, 34, 24, kind); g.fill(head); g.strokeStyle = fade(INK, .34); g.lineWidth = 1; g.stroke(head); g.rotate(-t + .16); const tab = both(box(-7, 6, 14, 52, 7)); haze(g, tab, 9, fade(INK, .42), { dy: 6, dx: 2 }); g.fillStyle = metalFill(g, -7, 6, 14, 52, kind, true); g.fill(tab); g.strokeStyle = fade(INK, .3); g.stroke(tab); g.fillStyle = fade(INK, .45); g.fill(oval(0, 47, 3.6)); g.restore();
}
/** 縫在上面的一塊布：四邊車線、中間打叉 */
function patch(g, x, y, w, h, c, cross) { const p = box(x, y, w, h, 4); haze(g, p, 7, fade(INK, .34), { dy: 3 }); cloth(g, p, c, { tex: 'nylon', k: .7, scale: 1.2, y, h, soft: 6, deep: .22 }); const m = 9, q = new Path2D(); q.rect(x + m, y + m, w - m * 2, h - m * 2); if (cross) { q.moveTo(x + m, y + m); q.lineTo(x + w - m, y + h - m); q.moveTo(x + w - m, y + m); q.lineTo(x + m, y + h - m); } stitch(g, q, thread(c), { w: 2.4, len: 9, gap: 6 }); }
const ring = (g, x, y, r, w, kind) => { haze(g, oval(x, y, r), 8, fade(INK, .42), { stroke: w, dy: 5 }); metal(g, oval(x, y, r), w, kind); };
const dring = (g, x, y, s, a, kind) => { g.save(); g.translate(x, y); g.rotate(a); const p = path(`M${-s} ${-s * .5}H${s}V${s * .1}A${s} ${s * .9} 0 0 1 ${-s} ${s * .1}Z`); haze(g, p, 8, fade(INK, .4), { stroke: 8, dy: 5 }); metal(g, p, 8, kind); g.restore(); };
const rivet = (g, x, y, r, kind) => { haze(g, oval(x, y, r), 4, fade(INK, .5), { dy: 2.4 }); g.fillStyle = metalFill(g, x - r, y - r, r * 2, r * 2, kind); g.fill(oval(x, y, r)); g.strokeStyle = fade(INK, .36); g.lineWidth = .9; g.stroke(oval(x, y, r)); };
/** 一整塊包身：先把影子丟在桌上，再畫布 */
function hull(g, p, c, tex, y, h) { haze(g, p, 90, fade(INK, .34), { dy: 46, dx: 16 }); haze(g, p, 26, fade(INK, .34), { dy: 13, dx: 5 }); haze(g, p, 6, fade(INK, .4), { dy: 3 }); cloth(g, p, c, { tex, k: tex === 'leather' ? .85 : .8, scale: tex === 'leather' ? .92 : tex === 'canvas' ? 1.7 : 1.4, y, h, soft: 34, deep: .3 }); }
/** 布不會是完全平的：幾道很淡的起伏 */
function folds(g, p, list) { for (const [d, b, a] of list) { const q = path(d); haze(g, q, b, fade(INK, a), { stroke: b * .5, clip: p }); haze(g, q, b * .8, `rgba(255,255,255,${a * 1.5})`, { stroke: b * .34, dx: b * .7, dy: b * .3, clip: p }); } }

function lining(g, win, body) {
  const p = path(win.d), c = body.lc || '#EFEBE3', deep = lum(c) < .3, soft = deep ? mix(c, '#FFFFFF', .2) : mix(c, INK, .16); g.save(); g.fillStyle = c; g.fill(p); g.clip(p); const { x, y, w, h } = win, k = body.lp;
  if (k === 'pin') { g.fillStyle = soft; for (let i = x - 4; i < x + w; i += 22) g.fillRect(i, y, 4, h); } else if (k === 'dot') { g.fillStyle = soft; for (let j = 0, r = 0; j < h + 20; j += 25, r++) for (let i = r % 2 ? 14 : 0; i < w + 20; i += 28) g.fill(oval(x + i, y + j, 4.6)); }
  else if (k === 'check') { g.fillStyle = fade(soft, .55); for (let i = 0; i < w; i += 56) g.fillRect(x + i, y, 28, h); for (let j = 0; j < h; j += 56) g.fillRect(x, y + j, w, 28); }
  g.restore(); weave(g, p, k === 'velvet' ? 'felt' : 'nylon', k === 'velvet' ? .9 : .62, k === 'velvet' ? 2.2 : 1.2);
  if (k === 'velvet') for (const [d, a] of [[`M${x + w * .1} ${y + h * .8}Q${x + w * .35} ${y + h * .3} ${x + w * .7} ${y + h * .2}`, .28], [`M${x + w * .4} ${y + h}Q${x + w * .6} ${y + h * .6} ${x + w} ${y + h * .5}`, .2]]) haze(g, path(d), 60, `rgba(255,255,255,${a})`, { stroke: 40, clip: p });
  if (k === 'quilt') { g.save(); g.clip(p); for (let i = -h; i < w + h; i += 62) for (const s of [1, -1]) { const q = new Path2D(); q.moveTo(x + i, s > 0 ? y : y + h); q.lineTo(x + i + h, s > 0 ? y + h : y); haze(g, q, 7, fade(INK, .3), { stroke: 3, dy: -2 }); haze(g, q, 7, 'rgba(255,255,255,.5)', { stroke: 3, dy: 4 }); g.setLineDash([9, 5]); g.strokeStyle = deep ? 'rgba(255,255,255,.28)' : fade(INK, .22); g.lineWidth = 1.8; g.stroke(q); } g.restore(); }
  sunk(g, p, 34, fade(INK, .46), { dy: 20, dx: 6 }); sunk(g, p, 9, fade(INK, .4), { dy: 5 });
}
const DRAW = {
  tote(g, c) {
    const t = thread(c), body = path('M150 372Q148 356 164 356H836Q852 356 850 372L878 1118Q880 1172 826 1174Q500 1186 174 1174Q120 1172 122 1118Z'); strap(g, line('M318 372C316 40 684 40 682 372'), 58, mix(c, INK, .16), { shadow: 1, tex: 'canvas', scale: 1.5 });
    hull(g, body, c, 'canvas', 356, 820); folds(g, body, [['M176 560Q150 800 190 1110', 26, .16], ['M832 540Q858 800 812 1120', 26, .14], ['M240 1130Q500 1096 770 1136', 20, .13]]);
    haze(g, path('M150 446H850'), 7, fade(INK, .34), { stroke: 3, dy: 3, clip: body }); stitch(g, path('M160 436H842'), t); stitch(g, path('M157 384H845'), t); strap(g, line('M318 470C296 -10 704 -10 682 470'), 58, c, { shadow: 1.1, thread: t, tex: 'canvas', scale: 1.5 }); patch(g, 286, 398, 64, 86, c, true); patch(g, 650, 398, 64, 86, c, true);
    const tag = box(846, 700, 26, 56, 2); haze(g, tag, 5, fade(INK, .4), { dy: 2 }); g.fillStyle = '#F4F1EA'; g.fill(tag); g.fillStyle = fade(INK, .5); g.fillRect(853, 712, 11, 2.4); g.fillRect(853, 719, 11, 2.4);
  },
  pack(g, c) {
    const t = thread(c), body = path('M196 520C196 300 300 214 500 214S804 300 804 520L820 1080Q822 1180 722 1184Q500 1194 278 1184Q178 1180 180 1080Z'), d = mix(c, INK, .2); strap(g, line('M330 330C150 380 62 760 226 1120'), 72, d, { shadow: .8, thread: t }); strap(g, line('M670 330C850 380 938 760 774 1120'), 72, d, { shadow: .8, thread: t }); strap(g, line('M418 236C410 96 590 96 582 236'), 38, d, { shadow: .8, soft: 1 });
    hull(g, body, c, 'nylon', 214, 970); folds(g, body, [['M216 560Q196 800 214 1090', 24, .18], ['M786 560Q806 800 788 1090', 24, .16], ['M300 300Q500 246 700 300', 22, .1]]); zip(g, 'M214 690C196 380 290 286 500 286S804 380 786 690', c, { at: .3 });
    const pk = path('M232 930Q232 908 254 908H746Q768 908 768 930V1090Q768 1148 710 1148H290Q232 1148 232 1090Z'); haze(g, pk, 22, fade(INK, .4), { dy: 9, dx: 3 }); cloth(g, pk, c, { tex: 'nylon', k: .8, scale: 1.4, y: 900, h: 250, soft: 20, deep: .28 }); zip(g, 'M262 944H738', c, { at: .86, w: 24 }); stitch(g, path('M250 976V1086Q250 1130 294 1130H706Q750 1130 750 1086V976'), t);
    patch(g, 456, 1016, 88, 58, mix(c, INK, .12));
  },
  hand(g, c) {
    const t = thread(c), body = path('M204 486Q208 460 236 460H764Q792 460 796 486L856 1096Q862 1156 800 1158H200Q138 1156 144 1096Z'), d = mix(c, INK, .18), up = (x0, x1, top, o) => line(`M${x0} 500C${x0 - o} ${top} ${x1 + o} ${top} ${x1} 500`); strap(g, up(346, 654, 70, 10), 30, d, { shadow: 1.1, soft: 1 });
    hull(g, body, c, 'leather', 460, 700); folds(g, body, [['M196 620Q172 860 190 1090', 22, .14], ['M806 620Q830 860 812 1090', 22, .12]]); stitch(g, path('M222 494Q224 480 240 480H760Q776 480 778 494L836 1096Q840 1138 798 1140H202Q160 1138 164 1096Z'), t);
    for (const x of [330, 670]) { const tab = path(`M${x - 27} 470H${x + 27}V566Q${x + 27} 590 ${x} 596Q${x - 27} 590 ${x - 27} 566Z`); haze(g, tab, 8, fade(INK, .4), { dy: 4 }); cloth(g, tab, d, { tex: 'leather', k: .7, scale: .9, y: 470, h: 126, soft: 8, deep: .3 }); stitch(g, path(`M${x - 18} 500V562Q${x - 18} 582 ${x} 586Q${x + 18} 582 ${x + 18} 562V500`), t, { w: 2.4, len: 9, gap: 6 }); rivet(g, x, 556, 8, 'gold'); }
    strap(g, up(330, 670, 30, 26), 30, c, { shadow: 1.2, soft: 1 }); for (const x of [330, 670]) ring(g, x, 496, 21, 9, 'gold');
    for (const x of [230, 770]) rivet(g, x, 1118, 9, 'gold');
  },
  cross(g, c) {
    const t = thread(c), body = path('M106 560Q104 452 212 450Q500 440 788 450Q896 452 894 560L900 980Q902 1086 794 1090Q500 1100 206 1090Q98 1086 100 980Z'), d = mix(c, INK, .22); strap(g, line('M118 500C60 190 330 96 520 118S950 230 882 500'), 46, d, { shadow: 1.1, thread: t });
    { const p = box(666, 134, 74, 62, 8); g.save(); g.translate(703, 165); g.rotate(.42); g.translate(-703, -165); haze(g, p, 8, fade(INK, .5), { dy: 5 }); metal(g, box(670, 138, 66, 54, 8), 8); metal(g, path('M703 138V192'), 7); g.restore(); }
    hull(g, body, c, 'nylon', 446, 650); folds(g, body, [['M130 620Q112 800 132 1010', 22, .16], ['M868 620Q888 800 866 1010', 22, .14], ['M240 1050Q500 1024 770 1054', 20, .12]]); zip(g, 'M178 508H822', c, { at: .12, w: 28 }); dring(g, 124, 492, 27, -.3); dring(g, 876, 492, 27, .3); stitch(g, path('M130 700V986Q130 1060 206 1062H794Q870 1060 870 986V700'), t);
  },
  round(g, c) {
    const t = thread(c), body = oval(500, 712, 402, 402), d = mix(c, INK, .16); strap(g, line('M232 448C200 60 800 60 768 448'), 40, d, { shadow: 1.1, thread: t }); hull(g, body, c, 'leather', 310, 804);
    zip(g, 'M147 800A364 364 0 1 1 853 800', c, { at: .1, kind: 'gold', w: 30 }); stitch(g, oval(500, 712, 324), t); for (const [x, a] of [[232, -.7], [768, .7]]) { g.save(); g.translate(x, 446); g.rotate(a); const tab = box(-25, -10, 50, 84, 12); haze(g, tab, 9, fade(INK, .42), { dy: 4 }); cloth(g, tab, d, { tex: 'leather', k: .7, scale: .9, y: -10, h: 84, soft: 7, deep: .28 }); rivet(g, 0, 48, 8, 'gold'); g.restore(); dring(g, x, 438, 25, a, 'gold'); }
    patch(g, 452, 1040, 96, 40, d);
  },
  school(g, c) {
    const t = thread(c), body = path('M92 520Q92 476 136 476H864Q908 476 908 520V1080Q908 1132 856 1132H144Q92 1132 92 1080Z'), d = mix(c, INK, .24), up = (top, o) => line(`M300 560C${300 - o} ${top} ${700 + o} ${top} 700 560`); strap(g, up(110, 0), 40, d, { shadow: 1.1, soft: 1, thread: t });
    hull(g, body, c, 'leather', 476, 656); for (const s of ['M92 1040H908V1080Q908 1132 856 1132H144Q92 1132 92 1080Z']) { const p = path(s); haze(g, p, 7, fade(INK, .3), { dy: -3, clip: body }); cloth(g, p, d, { tex: 'leather', k: .85, scale: .92, y: 1040, h: 92, soft: 12, deep: .26 }); stitch(g, path('M104 1056H896'), t); for (const x of [150, 850]) rivet(g, x, 1098, 9, 'silver'); }
    zip(g, 'M150 528H850', c, { at: .9, w: 28 }); stitch(g, path('M110 566V1030'), t); stitch(g, path('M890 566V1030'), t); strap(g, up(40, 24), 40, d, { shadow: 1.2, soft: 1, thread: t });
    for (const x of [300, 700]) { const p = path(`M${x - 29} 486H${x + 29}V582L${x} 604L${x - 29} 582Z`); haze(g, p, 8, fade(INK, .42), { dy: 4 }); cloth(g, p, d, { tex: 'leather', k: .7, scale: .9, y: 486, h: 118, soft: 8, deep: .3 }); stitch(g, path(`M${x - 20} 496V577L${x} 592L${x + 20} 577V496Z`), t, { w: 2.4, len: 9, gap: 6 }); rivet(g, x, 556, 7, 'silver'); }
  }
};
/** r：桌面要畫多大（編輯時鋪滿整個畫面），不給就是整塊板子 */
export function back(g, body, r = { x: 0, y: 0, w: W, h: H }) { const b = bagOf(body.bag); g.save(); g.translate(r.x, r.y); ground(g, body.wall, r.w, r.h); g.restore(); g.save(); (DRAW[body.bag] || DRAW.tote)(g, body.color || COLORS[0][1]); g.restore(); lining(g, b.win, body); }
/** 透明窗：蓋在周邊上面 */
export function front(g, body) {
  const b = bagOf(body.bag), { x, y, w, h, d } = b.win, p = path(d), c = body.color || COLORS[0][1], r = rng(body.bag + 'pvc'); g.save(); g.clip(p); g.fillStyle = 'rgba(255,255,255,.045)'; g.fillRect(x, y, w, h); const s = g.createLinearGradient(x, y, x + w * .9, y + h); [[0, 'rgba(255,255,255,.3)'], [.13, 'rgba(255,255,255,.1)'], [.21, 'rgba(255,255,255,.16)'], [.215, 'rgba(255,255,255,.02)'], [.56, 'rgba(255,255,255,0)'], [.565, 'rgba(255,255,255,.09)'], [.64, 'rgba(255,255,255,.05)'], [.645, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,.05)']].forEach(([t, v]) => s.addColorStop(t, v)); g.fillStyle = s; g.fillRect(x, y, w, h);
  for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let i = 0; i < 3; i++) { const a = x + w * (u ? .985 - r() * .05 : .015 + r() * .05), q = y + h * (v ? .97 - r() * .07 : .03 + r() * .07), l = 40 + r() * 62, t = (i - 1) * .34 + .78 + r() * .16, m = path(`M${a} ${q}q${(u ? -1 : 1) * Math.cos(t) * l * .55} ${(v ? -1 : 1) * Math.sin(t) * l * .4} ${(u ? -1 : 1) * Math.cos(t) * l} ${(v ? -1 : 1) * Math.sin(t) * l}`); haze(g, m, 8, 'rgba(255,255,255,.42)', { stroke: 3 }); haze(g, m, 8, fade(INK, .1), { stroke: 3, dx: 5, dy: 3 }); } g.restore(); sunk(g, p, 9, 'rgba(255,255,255,.55)', { dy: 3, dx: 1 });
  // 包邊：一條滾邊壓住透明窗
  const e = mix(c, lum(c) > .5 ? INK : '#FFFFFF', lum(c) > .5 ? .1 : .07); haze(g, p, 12, fade(INK, .42), { stroke: 24, dy: 5, dx: 1 }); g.save(); g.lineJoin = 'round'; g.strokeStyle = mix(e, INK, .34); g.lineWidth = 27; g.stroke(p); g.strokeStyle = e; g.lineWidth = 24.6; g.stroke(p); g.restore(); haze(g, p, 5, 'rgba(255,255,255,.5)', { stroke: 6, dy: -6 }); haze(g, p, 5, fade(INK, .3), { stroke: 6, dy: 7 }); stitch(g, p, thread(e), { w: 2.8, len: 11, gap: 7 });
}
