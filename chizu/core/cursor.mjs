// 自訂游標：用畫布畫成圖片（SVG 游標有的瀏覽器不收）。顏色取現在主題的主色與字色。
const DRAW = {
  // 圓角箭頭
  arrow: (g) => { g.beginPath(); g.moveTo(4, 3.4); g.lineTo(4, 20.6); g.lineTo(8.6, 16.4); g.lineTo(11.6, 23); g.lineTo(15, 21.5); g.lineTo(12.1, 15); g.lineTo(18.2, 14.6); g.closePath(); },
  // 貓掌：掌心加四個小肉球
  paw: (g) => { const o = (x, y, a, b, r) => { g.moveTo(x + a * Math.cos(r), y + a * Math.sin(r)); g.ellipse(x, y, a, b, r, 0, 7); }; g.beginPath(); g.moveTo(12, 12.2); g.bezierCurveTo(16.4, 12.2, 19.4, 16.2, 18.4, 19.2); g.bezierCurveTo(17.6, 21.8, 14.6, 20.8, 12, 20.8); g.bezierCurveTo(9.4, 20.8, 6.4, 21.8, 5.6, 19.2); g.bezierCurveTo(4.6, 16.2, 7.6, 12.2, 12, 12.2); g.closePath(); o(5, 11.4, 2, 2.7, -0.4); o(9.4, 6.9, 2.1, 2.9, -0.12); o(14.6, 6.9, 2.1, 2.9, 0.12); o(19, 11.4, 2, 2.7, 0.4); }
};
const KIND = { cream: { arrow: 'arrow', link: 'arrow', at: [4, 3] }, paw: { arrow: 'arrow', link: 'paw', at: [4, 3], linkAt: [12, 5] } };
export const CURSORS = [['system', '系統的'], ['cream', '圓角箭頭'], ['paw', '箭頭與貓掌']];
function image(shape, fill, line, k) { const c = Object.assign(document.createElement('canvas'), { width: 26 * k, height: 26 * k }), g = c.getContext('2d'); g.scale(k, k); g.lineJoin = 'round'; g.lineWidth = 3.4; g.strokeStyle = '#ffffff'; DRAW[shape](g); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = line; g.fillStyle = fill; g.fill(); g.stroke(); return c.toDataURL(); }
const sets = () => { const t = 'image-set("a.png" 1x) 1 1, auto'; return CSS.supports('cursor', t); };
export function drawCursor(kind) {
  const cs = getComputedStyle(document.documentElement), probe = document.createElement('i'), read = (v) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; }; probe.hidden = true; document.body.append(probe);
  const fill = read('--accent'), line = read('--pop'), K = KIND[kind] || KIND.cream; probe.remove(); void cs;
  const one = (shape, [x, y], end) => (sets() ? `image-set(url("${image(shape, fill, line, 1)}") 1x, url("${image(shape, fill, line, 2)}") 2x) ${x} ${y}, ${end}` : `url("${image(shape, fill, line, 1)}") ${x} ${y}, ${end}`);
  return { arrow: one(K.arrow, K.at, 'auto'), link: one(K.link, K.linkAt || K.at, 'pointer') };
}
