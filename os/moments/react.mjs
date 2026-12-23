// 六種回應：在朋友的動態旁邊留下一樣小東西。自己畫的剪紙，不是表情符號。
//   thing('tea', 22) → 圖　　tray(stage, 按鈕, 現在留的, (kind 或 null) => …)
import { h, svg, paint } from '../social/kit.mjs';

/** 種類 → [按下去的意思, 互動消息裡的說法] */
export const THINGS = { flower: ['喜歡', '一朵花'], star: ['厲害', '一顆星'], tea: ['辛苦了', '一杯茶'], umbrella: ['陪你', '一把傘'], rice: ['噴飯', '一碗飯'], cake: ['恭喜', '一塊蛋糕'] };

const STAR = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 6.3 : 12.4, a = Math.PI * (i / 5 - .5); return [16 + r * Math.cos(a), 16.6 + r * Math.sin(a)].map((x) => Math.round(x * 100) / 100); });
const FACET = STAR.map((p, i) => (i % 2 ? '' : 'M16 16.6L' + p + 'L' + STAR[(i + 1) % 10] + 'Z')).join('');
const PETAL = 'M16 16.4c-4.3-2.3-6-5.9-4.7-9.2.8-2.1 2.6-3.6 4.7-3.6s3.9 1.5 4.7 3.6c1.3 3.3-.4 6.9-4.7 9.2z';
const fill = (d, color, o) => ['path', { d, fill: color, ...o }], dot = (cx, cy, r, color) => ['circle', { cx, cy, r, fill: color }];
const line = (d, color, w) => ['path', { d, fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }];
const grain = (x, y, turn, color) => ['ellipse', { cx: x, cy: y, rx: 1.7, ry: .95, fill: color, transform: `rotate(${turn} ${x} ${y})` }];
/* lint-ok 內容美術：剪紙的顏色。都是中間調，放在六種色調上都看得清楚 */
const ART = {
  flower: [...[0, 144, 288, 72, 216].map((a, i) => fill(PETAL, i < 3 ? '#D3919A' : '#E2AEB3', { transform: `rotate(${a} 16 16.4)` })), dot(16, 16.4, 3, '#E9CD87'), dot(16.8, 15.8, 1.15, '#C39B4F')],
  star: [fill('M' + STAR.join('L') + 'Z', '#DFBC6B', { stroke: '#DFBC6B', 'stroke-width': 2.6, 'stroke-linejoin': 'round' }), fill(FACET, '#C69C48')],
  tea: [line('M22 14.5h2.2a3.7 3.7 0 0 1 0 7.4H21', '#6F9A8B', 2), fill('M5.5 12.5h17.6c0 8.4-2.6 13.7-8.8 13.7S5.5 20.9 5.5 12.5z', '#8DB5A6'), fill('M14.3 26.2c6.2 0 8.8-5.3 8.8-13.7h-4.4c0 7-1.3 12.3-4.4 13.7z', '#6F9A8B'), ['ellipse', { cx: 14.3, cy: 12.5, rx: 8.8, ry: 2.5, fill: '#B58A63' }], line('M12 8.3c-1.5-1.7 1.5-2.7 0-4.7M16.8 8.3c-1.5-1.7 1.5-2.7 0-4.7', '#A9B3B0', 1.3), line('M8.5 28.4h11.6', '#6F9A8B', 1.6)],
  umbrella: [line('M16 5v18.9a2.8 2.8 0 0 0 5.6 0', '#94775E', 1.6), line('M16 2.8v2', '#94775E', 1.5), fill('M3 17.3C3 9.9 8.8 4.6 16 4.6s13 5.3 13 12.7c-1.3-1.7-3-2.3-4.7-2.3s-3.1.7-4.1 2.2c-.9-1.5-2.5-2.2-4.2-2.2s-3.3.7-4.2 2.2c-1-1.5-2.4-2.2-4.1-2.2s-3.4.6-4.7 2.3z', '#9DB4D3'), fill('M16 4.6c-2.9 2.3-4.5 6.7-4.2 12.6.9-1.5 2.5-2.2 4.2-2.2s3.3.7 4.2 2.2c.3-5.9-1.3-10.3-4.2-12.6z', '#7A96BE')],
  rice: [fill('M6 16.5c.3-5 4.7-8.3 10-8.3s9.7 3.3 10 8.3z', '#EADFC7'), ...[[11.4, 12.6, -28], [16, 10.6, 12], [20.6, 12.8, 30], [15.2, 14.2, -8]].map((g) => grain(...g, '#CDBB95')), fill('M3.8 16.2h24.4c0 6-4.3 10.9-9.2 10.9h-6c-4.9 0-9.2-4.9-9.2-10.9z', '#8391B8'), fill('M4.5 19.6h23c.4-1.1.7-2.2.7-3.4H3.8c0 1.2.3 2.3.7 3.4z', '#66759F'), fill('M12.3 27.1h7.4v1.6h-7.4z', '#66759F'), grain(8.2, 6, 40, '#D9C79F'), grain(15.3, 3.7, -14, '#D9C79F'), grain(23.6, 5.3, -42, '#D9C79F')],
  cake: [fill('M3.7 15.3L20.5 9.2c4.9.2 7.8 2.5 7.8 6.1z', '#F1DFC5'), fill('M3.7 15.3h24.6v11.5H3.7z', '#DFBB8F'), fill('M3.7 15.3h24.6v3H3.7z', '#F6EAD8'), fill('M3.7 21.5h24.6v1.9H3.7z', '#D08F94'), dot(19.3, 8.2, 3.3, '#C0666C'), dot(18.3, 7.2, .8, '#DE9A9D'), line('M19.3 5.2c.2-1.3.900-2.1 2-2.6', '#83996F', 1.2)]
};
/* lint-ok 內容美術 到這裡 */
/** 一樣東西的圖。旁邊沒有字的時候給 label，讀屏才知道是什麼 */
export const thing = (kind, size = 22, label) => svg('svg.mo-o', { key: kind, viewBox: '0 0 32 32', width: size, height: size, 'data-so': '', ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }) }, (ART[kind] || ART.flower).map(([tag, at]) => svg(tag, at)));

/** 還沒留下東西的時候：同一朵花，只畫線。五片花瓣是五個圓，取外面那一圈 */
const RIM = [0, 1, 2, 3, 4].map((i) => { const at = (k) => { const a = Math.PI * (2 * k / 5 - .3); return [12 + 5.35 * Math.cos(a), 12 + 5.35 * Math.sin(a)].map((x) => x.toFixed(2)).join(' '); }; return (i ? '' : 'M' + at(0)) + 'A4.15 4.15 0 1 1 ' + at(i + 1); }).join('') + 'z';
export const bud = () => svg('svg.so-i', { key: 'bud', viewBox: '0 0 24 24', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: RIM }), svg('circle', { cx: 12, cy: 12, r: 2.1 }));

/** 六樣東西的小盤子，貼著按鈕跳出來。再按一次已經留下的那一樣＝拿回來 */
export function tray(stage, anchor, mine, choose) {
  const l = stage.menu(anchor, [{ label: '' }]), box = l.el; box.classList.add('mo-tray'); box.setAttribute('aria-label', '留下一樣東西');
  paint(box, Object.keys(THINGS).map((k) => h('button', { key: k, role: 'menuitemradio', 'aria-checked': k === mine, 'aria-label': THINGS[k][0] + (k === mine ? '，再按一次拿回來' : ''), onclick: () => { l.close(); choose(k === mine ? null : k); } }, thing(k, 34), h('small', THINGS[k][0]))));
  // 選單自己的位置是照原本的大小算的：換成盤子以後重新放，盡量在按鈕上面、不超出左右
  const R = stage.root.getBoundingClientRect(), k = R.width / stage.root.offsetWidth || 1, a = anchor.getBoundingClientRect(), w = box.offsetWidth, hh = box.offsetHeight, up = (a.top - R.top) / k - hh - 8;
  box.style.left = Math.max(12, Math.min(stage.root.offsetWidth - w - 12, (a.right - R.left) / k - w + 8)) + 'px'; box.style.top = (up > 60 ? up : (a.bottom - R.top) / k + 8) + 'px'; box.style.transformOrigin = '88% ' + (up > 60 ? '100%' : '0');
  (box.querySelector('[aria-checked="true"]') || box.firstElementChild).focus({ preventScroll: true });
  return l;
}
