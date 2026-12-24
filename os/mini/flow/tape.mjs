// 音樂盒的紙帶：一條規則一條線，線上打洞的地方就是會動的時候。黃銅的梳子是現在；左邊是已經過去的，右邊是接下來幾天。
// 要等事情發生的規則沒有洞，線上印著它在等什麼。洞底是深的，下緣有一道紙的厚度。
import { h, svg } from '../../social/kit.mjs';
import { weekShort } from '../../social/time.mjs';
import { short } from './words.mjs';

const DAY = 864e5, TOP = 27;   // 日期那一格的高度
const day0 = (t, n = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
/** 紀錄的記號，紙帶和清單用同一套：打過的洞、貼起來的洞、紅筆畫掉、鉛筆圈起來（試跑） */
export function stamp(state, r = 4.4) {
  if (state === 'skip') return [svg('circle.hole', { r }), svg('rect.patch', { x: -r * 1.55, y: -r * 1.2, width: r * 3.1, height: r * 2.4 })];
  if (state === 'fail' || state === 'stop') return [svg('path.cross', { d: `M${-r} ${-r}L${r} ${r}M${r} ${-r}L${-r} ${r}` })];
  return [svg('circle', { r, class: state === 'try' ? 'ring' : 'hole' })];
}
export const mark = (state) => svg('svg.flow-mark', { viewBox: '-9 -9 18 18', 'data-so': '', 'aria-hidden': 'true' }, stamp(state, 5));

/** w 寬度；left 內容欄從哪裡開始（平板上紙帶比內容寬）；list 規則（Rules.all）；runs 紀錄；times(r, from, until) 接下來的時刻 */
export function tape(w, list, { left = 0, min = 6, now, runs = [], times = () => [], words, plucked } = {}) {
  const COMB = left + 32, NOW = COMB + 20, n = Math.max(list.length, min), L = Math.max(13, Math.min(20, 200 / n)), H = TOP + n * L + 10, dw = w > 560 ? 70 : (w - NOW) / 6.4, days = (w - NOW) / dw, r = Math.min(4.6, L * .3);
  const X = (t) => NOW + (t - now) / DAY * dw, Y = (i) => TOP + L * (i + .5), until = now + days * DAY;
  const at = new Map(list.map((x, i) => [x.id, i])), holes = [], old = [], print = [], notes = [];
  list.forEach((x, i) => {
    times(x, now, until).forEach((t) => holes.push([X(t), Y(i)]));
    const say = !x.live ? '停著' : x.over ? '做完了' : x.on.t === 'time' || x.on.t === 'date' ? '' : '等' + short(x, words)[0], room = Math.floor((w - NOW - 22) / 11.4);
    if (say && L >= 13) notes.push([i, [...say].length > room ? [...say].slice(0, room - 1).join('') + '…' : say, !x.live]);
  });
  for (const k of runs) { const i = at.get(k.parent), x = X(k.made); if (i == null || x < 5 || x > COMB - 6) continue; if (k.state === 'ok') holes.push([x, Y(i)]); else old.push([x, Y(i), k.state]); }
  for (let t = day0(now - NOW / dw * DAY, 1); t < until; t = day0(t, 1)) {
    const x = X(t), mid = X(t + DAY / 2); print.push(svg('path.bar', { d: `M${x} 0V${H}` })); if (mid < w) print.push(svg('path.noon', { d: `M${mid} ${TOP}V${H - 10}` }));
    if (x > NOW + 4 && x < w - 30) print.push(svg('text', { x: x + 6, y: 18 }, svg('tspan.d', String(new Date(t).getDate())), svg('tspan.w', { dx: 4 }, weekShort(t))));
  }
  if (X(day0(now, 1)) - NOW > 46) print.push(svg('text', { x: NOW + 12, y: 18 }, svg('tspan.w', '今天')));
  return svg('svg.flow-tape', { viewBox: `0 0 ${w} ${H + 14}`, width: w, height: H + 14, 'data-so': '', 'aria-hidden': 'true' },
    svg('g', { transform: 'translate(0 7)' },
      svg('path.under', { d: `M0 2H${w}V${H + 2}H0Z` }), svg('path.paper', { d: `M0 0H${w}V${H}H0Z` }), svg('path.rail', { d: `M0 ${TOP - 3.5}H${w}M0 ${TOP}H${w}M0 ${H - 7}H${w}` }),
      Array.from({ length: n }, (_, i) => svg('path.lane', { class: list[i] && !list[i].live && 'off', d: `M0 ${Y(i)}H${w}` })), print, svg('path.edge', { d: `M0 .4H${w}M0 ${H - .4}H${w}` }),
      holes.map(([x, y]) => svg('g.punch', { transform: `translate(${x} ${y})` }, svg('circle.deep', { r }), svg('path.lip', { d: `M${-r * .87} ${r * .5}A${r} ${r} 0 0 0 ${r * .87} ${r * .5}` }))), old.map(([x, y, k]) => svg('g', { transform: `translate(${x} ${y})` }, stamp(k, r))),
      notes.map(([i, say, off]) => svg('g.note', { class: off && 'off' }, off && svg('rect.patch', { x: NOW + 12, y: Y(i) - L * .42, width: 38, height: L * .84 }), !off && svg('rect.wipe', { x: NOW + 14, y: Y(i) - 7, width: [...say].length * 11.2 + 8, height: 14 }), svg('text', { x: NOW + 18, y: Y(i) + 4 }, say))),
      svg('g.comb', svg('path.shade', { d: `M${COMB + 1} -4H${COMB + 23}V${H + 9}H${COMB + 1}Z` }), Array.from({ length: n }, (_, i) => svg('path.tooth', { key: i, class: list[i] && list[i].id === plucked && 'pluck', d: `M${COMB + 15} ${Y(i) - L * .27}L${NOW + 6} ${Y(i) - 1}V${Y(i) + 1}L${COMB + 15} ${Y(i) + L * .27}Z` })),
        svg('path.brass', { d: `M${COMB} -7H${COMB + 18}V${H + 7}H${COMB}Z` }), svg('path.gleam', { d: `M${COMB + 2.2} -6V${H + 6}` }), [-1, 1].map((k) => svg('g.screw', { transform: `translate(${COMB + 9} ${k < 0 ? 8 : H - 1})` }, svg('circle', { r: 3.6 }), svg('path', { d: 'M-2.4 1.6L2.4 -1.6' }))),
        list.map((x, i) => svg('text.no', { x: COMB + 9, y: Y(i) + 4, class: !x.live && 'off' }, String(i + 1))))));
}
/** 自動化在用的時候，梳子會撥一下：給剛剛做過的那條 */
export const fresh = (runs, now) => runs.find((k) => k.state === 'ok' && now - k.made < 4000)?.parent || null;
/** 整條紙帶。給了 tap 就是一個按鈕 */
export const strip = (w, left, list, o, tap, label) => h((tap ? 'button' : 'div') + '.flow-strip', { key: 'tape', style: { width: w + 'px', marginLeft: -left + 'px' }, onclick: tap, 'aria-label': label }, tape(w, list, { ...o, left }));
