// 隨身聽、卡帶、卡帶盒：全部是畫出來的，顏色在 music.css（.music-tp.k0–k7）。
// 第一台隨身聽有兩個耳機孔，和一顆橘色的鈕：按下去音樂變小聲，兩個人可以說話。這裡就照那台的意思。
import { h, svg } from '../../social/kit.mjs';

/** 每首歌固定是哪一款帶子（同一首在佇列、機器裡、歌單上長得一樣） */
export const skin = (seed) => { let n = 0; for (const c of String(seed || '')) n = (n * 33 + c.charCodeAt(0)) >>> 0; return 'k' + (n % 8); };
const HUB = 17, FULL = 76;
/** 捲在輪子上的帶子有多厚：長度跟面積成正比，不是跟半徑 */
export const pack = (p) => { const q = Math.max(0, Math.min(1, p || 0)), a = HUB * HUB, b = FULL * FULL; return [Math.sqrt(a + (b - a) * (1 - q)), Math.sqrt(a + (b - a) * q)]; };

const wheel = () => svg('svg', { viewBox: '-15 -15 30 30', 'aria-hidden': 'true' }, svg('circle.ring', { r: 13 }), svg('circle.hole', { r: 8.6 }), [0, 60, 120, 180, 240, 300].map((d) => svg('rect.tooth', { x: -1.5, y: -9.6, width: 3, height: 4.6, rx: .7, transform: `rotate(${d})` })));
const screw = (x, y, d) => svg('g.screw', { transform: `translate(${x} ${y}) rotate(${d})` }, svg('circle', { r: 3.2 }), svg('path', { d: 'M-2 0H2' }));

/** 一卷帶子。o：{ k 款式, title, artist, by 誰放的, side 'A'|'B', p 進度 0–1, reel(el) 兩個輪子做好的時候 } */
export function cassette(o) {
  const [l, r] = pack(o.p), id = 'tp' + (o.uid || 'x');
  return h('div.music-tp', { key: o.key, class: o.k, 'aria-hidden': o.quiet ? 'true' : null },
    svg('svg.music-tp-art', { viewBox: '0 0 300 190', 'aria-hidden': 'true' },
      svg('defs', svg('clipPath', { id: id + 'w' }, svg('rect', { x: 118, y: 81, width: 64, height: 28, rx: 3 })), svg('clipPath', { id: id + 'l' }, svg('rect', { x: 14, y: 11, width: 272, height: 126, rx: 7 }))),
      svg('rect.shell', { width: 300, height: 190, rx: 9 }), svg('path.edge', { d: 'M9 1.2H291' }), svg('path.rim', { d: 'M9 188.8H291' }),
      [[9, 9, 20], [291, 9, -35], [9, 181, 70], [291, 181, 10], [150, 146, 45]].map((s) => screw(...s)),
      svg('path.foot', { d: 'M66 190L73 152H227L234 190Z' }), svg('circle.hole', { cx: 102, cy: 173, r: 5 }), svg('circle.hole', { cx: 198, cy: 173, r: 5 }), svg('rect.hole', { x: 126, y: 170, width: 7, height: 7, rx: 1 }), svg('rect.hole', { x: 167, y: 170, width: 7, height: 7, rx: 1 }),
      svg('g', { 'clip-path': `url(#${id}l)` }, svg('rect.paper', { x: 14, y: 11, width: 272, height: 126 }), svg('rect.b1', { x: 14, y: 72, width: 272, height: 11 }), svg('rect.b2', { x: 14, y: 86, width: 272, height: 17 }), svg('rect.b3', { x: 14, y: 106, width: 272, height: 31 })),
      svg('path.rule', { d: 'M46 41.5H272M46 62.5H272' }), svg('rect.side', { x: 22, y: 19, width: 17, height: 21, rx: 2 }),
      svg('rect.plate', { x: 66, y: 72, width: 168, height: 46, rx: 23 }),
      svg('circle.well', { cx: 92, cy: 95, r: 16.5 }), svg('circle.well', { cx: 208, cy: 95, r: 16.5 }),
      svg('rect.pane', { x: 118, y: 81, width: 64, height: 28, rx: 3 }),
      svg('g', { 'clip-path': `url(#${id}w)` }, svg('circle.tape.l', { cx: 92, cy: 95, r: l.toFixed(1) }), svg('circle.tape.r', { cx: 208, cy: 95, r: r.toFixed(1) }), svg('path.gauge', { d: 'M126 81v5M134 81v5M142 81v5M150 81v8M158 81v5M166 81v5M174 81v5' }), svg('path.shine', { d: 'M121 109L136 81H146L131 109Z' }))),
    h('i.music-tp-reel.l', { ref: o.reel && ((el) => o.reel(el, 0)), keep: true }, wheel()), h('i.music-tp-reel.r', { ref: o.reel && ((el) => o.reel(el, 1)), keep: true }, wheel()),
    h('b.music-tp-side', o.side || 'A'), h('b.music-tp-title', { 'data-no-hans': '' }, o.title), h('span.music-tp-artist', { 'data-no-hans': '' }, o.artist), o.by && h('span.music-tp-by', o.by));
}

/** 耳機線：從每個人垂到機器上緣的插孔。list：[{ x 頭像中心, tone, state }]，w 寬、top 頭像底、jack(i) 插孔位置 */
export function cords(list, w, top, bottom, jack) {
  return svg('svg.music-wm-cords', { viewBox: `0 0 ${w} ${bottom}`, 'aria-hidden': 'true', preserveAspectRatio: 'none' }, list.map((p, i) => {
    if (p.state === 'out') {   // 還沒插上：線垂下來，插頭躺在機器上
      const s = p.x < w / 2 ? -1 : 1, y = bottom - 6, a = p.x + s * 30, d = `M${p.x} ${top - 3}C${p.x - s * 4} ${top + 24} ${p.x - s * 6} ${y} ${a} ${y}`, at = (n, len) => (s > 0 ? a + n : a - n - len);
      return svg('g', { key: p.id, class: [p.tone, 'out'] }, svg('path.back', { d }), svg('path.wire', { d }), svg('rect.plug', { x: at(0, 18), y: y - 4.5, width: 18, height: 9, rx: 2.4 }), svg('rect.neck', { x: at(18, 5), y: y - 3.2, width: 5, height: 6.4, rx: 1 }), svg('rect.tip', { x: at(23, 11), y: y - 2.2, width: 11, height: 4.4, rx: 2 }));
    }
    const j = jack(i), end = bottom + 10, sag = Math.min(26, 8 + Math.abs(p.x - j) * .16), d = `M${p.x} ${top - 3}C${p.x} ${top + (end - top) * .62 + sag * .2} ${j} ${end - 38 - sag} ${j} ${end - 21}`;
    return svg('g', { key: p.id, class: [p.tone, p.state] }, svg('path.back', { d }), svg('path.wire', { d }), svg('rect.plug', { x: j - 4.5, y: end - 22, width: 9, height: 17, rx: 2.4 }), svg('rect.neck', { x: j - 3.2, y: end - 5, width: 6.4, height: 5, rx: 1 }));
  }));
}

/** 卡帶盒的書背：佇列、放過的、一卷帶子裡的歌都用它 */
export const spine = (o) => h('div.music-sp', { key: o.key, class: [o.k, o.on && 'on', o.off && 'off', o.class] },
  o.lead, h('button.music-sp-face', { onclick: o.onclick, 'aria-label': o.label || o.title }, h('i.music-sp-cap', { 'aria-hidden': 'true' }, h('i'), h('i')), h('span.music-sp-x', h('b', { 'data-no-hans': '' }, o.title), h('small', { 'data-no-hans': '' }, o.sub)), o.mark, o.time && h('time', o.time)), o.end);
