// 筆的樣子。每支都是從正上方看、筆尖朝上，插在筆袋裡露出來的那一截；沾到的顏色是 --c。
// 顏色都是內容美術：木頭、金屬、橡皮在每種色調下都一樣。
import { svg } from '../../social/kit.mjs';

const P = (d, fill, o) => svg('path', { d, fill, ...o }), R = (x, y, w, h, fill, o) => svg('rect', { x, y, width: w, height: h, fill, ...o });
const INK = 'var(--c)', DARK = 'rgba(20,24,34,.16)', LITE = 'rgba(255,255,255,.26)';
const side = (x, w, y) => [R(x, y, w * .26, 140 - y, LITE), R(x + w * .72, y, w * .28, 140 - y, DARK)];   // 圓柱：左邊亮、右邊暗
const ART = {
  pencil: () => [R(14, 40, 16, 100, '#5E7C73'), R(14, 40, 4.6, 100, LITE), R(25.4, 40, 4.6, 100, DARK), P('M22 6 30 43q-2.3 4-4.6 0-3.4 5-6.8 0-2.3 4-4.6 0Z', '#E7CFA8'), P('M22 6 30 43q-2.3 4-4.6 0Z', 'rgba(120,80,40,.18)'), P('M22 6l3.1 14.4q-3.1 1.8-6.2 0Z', INK)],
  pen: () => [P('M14 58q0-13 5-21v-9h6v9q5 8 5 21v82H14Z', '#EDEBE5'), P('M25.6 38q4.4 8 4.4 20v82h-4.6V58q0-12-1.6-20Z', DARK), R(19.6, 17, 4.8, 12, '#98A1AB'), R(22.6, 17, 1.8, 12, DARK), R(21.1, 6, 1.8, 12, INK, { rx: .9 }), R(14, 66, 16, 5, INK)],
  brush: () => [R(15, 40, 14, 100, '#33363F'), ...side(15, 14, 40), P('M22 2c3 11 6.4 18 5.6 31H16.4C15.6 20 19 13 22 2Z', '#6B5B52'), P('M22 2c2.6 9.6 5.6 16 5.7 25-3.8 3.2-7.6-2-11.4.6C16.6 18 19.4 11.600 22 2Z', INK), R(15.6, 32, 12.8, 9, '#C6AE78'), R(15.6, 35, 12.8, 1.2, 'rgba(60,40,10,.3)'), R(24.8, 32, 3.6, 9, DARK), P('M19 74h6v14h-6Z', '#B9493A')],
  marker: () => [P('M10 40h24v100H10Z', '#DCDDDD'), ...side(10, 24, 40), P('M15.500 11 28 5v21H15.500Z', INK), P('M24.500 6.700 28 5v21h-3.500Z', DARK), P('M13 25h18l3 15H10Z', '#F1EFEA'), P('M27 25h4l3 15h-5.500Z', DARK), R(10, 62, 24, 17, INK), R(27.300, 62, 6.700, 17, DARK)],
  wash: () => [P('M17.500 62h9l1.500 30-1 48H17l-1-48Z', '#7B4744'), P('M24.500 62h2l1.500 30-1 48h-3.500l1-48Z', DARK), P('M22 1c1.800 9 7.600 15 7.400 26-.1 6-3 10.500-7.400 10.500S14.700 33 14.600 27C14.400 16 20.200 10 22 1Z', '#9A6A48'), P('M22 1c1.800 9 7.300 14.600 7.400 24-4 5-9.800-1.500-14.800 1.400C14.600 16 20.200 10 22 1Z', INK), P('M16 36h12l-1.400 27h-9.200Z', '#BCC4CB'), P('M24.500 36H28l-1.400 27h-2.600Z', DARK), R(16.200, 44, 11.600, 1.300, 'rgba(40,50,60,.28)'), R(16.500, 48, 11, 1.300, 'rgba(40,50,60,.28)')],
  crayon: () => [P('M16.500 27 19 10.500q3-5 6 0L27.500 27Z', INK), R(14, 26, 16, 114, INK), P('M14 38h16v102H14Z', 'color-mix(in srgb, var(--c) 42%, #F4EEE2)'), P('M14 46q4-3.500 8 0t8 0v3.500q-4 3.500-8 0t-8 0ZM14 92q4-3.500 8 0t8 0v3.500q-4 3.500-8 0t-8 0Z', INK), R(14, 26, 4, 114, LITE), R(26, 26, 4, 114, DARK)],
  coal: () => [P('M15 20 20 8l7 2 4 14-1 116H14Z', '#46444A'), P('M20 8l7 2-3 9-6-1Z', INK), P('M24 19l7 5-1 116h-6Z', DARK), P('M18 18l3.500.6.5 121H16.500Z', 'rgba(255,255,255,.09)')],
  mist: () => [P('M11 42q0-15 11-15t11 15v98H11Z', '#C3CAD1'), R(18, 10, 8, 12, '#F0EEE8', { rx: 2 }), R(16, 20, 12, 8, '#8D97A1', { rx: 1.5 }), svg('circle', { cx: 22, cy: 14.500, r: 1.700, fill: INK }), P('M11 58h22v34H11Z', INK), P('M11 42q0-13 9-15-4 4-4 14v99h-5Z', LITE), P('M33 42q0-13-9-15 3.500 4 3.500 14v99H33Z', DARK)],
  eraser: () => [P('M10 17q0-5 5-5h11q8 1 8 9v26H10Z', '#F4F1EA'), P('M27 12.200q7 1.600 7 8.800v26h-5.500V21q0-6-1.500-8.800Z', DARK), P('M12 13q3-2 7-.8-4 .6-6 4Z', 'rgba(90,96,110,.35)'), R(9, 44, 26, 96, '#7088A5'), R(9, 56, 26, 13, '#F4F1EA'), R(9, 69, 26, 11, '#3F4C62'), R(9, 44, 4.500, 96, LITE), R(29, 44, 6, 96, DARK)],
  fill: () => [P('M8 28h28l-2 112H10Z', '#E9E6DF'), P('M29 28h7l-2 112h-6.500Z', DARK), svg('ellipse', { cx: 22, cy: 28, rx: 14, ry: 5.500, fill: '#FAF8F3' }), svg('ellipse', { cx: 22, cy: 28.600, rx: 11.800, ry: 4, fill: INK }), P('M11 29.500q2 4 2.500 16 .2 5 2.500 5t2.500-5q0-6 2-13.500Z', INK), svg('path', { d: 'M8.600 27.500Q9 9 22 9t13.400 18.500', fill: 'none', stroke: '#9AA3AC', 'stroke-width': 1.800 })],
  drop: () => [P('M20.700 5h2.600l1.700 15v42h-6V20Z', 'rgba(214,228,238,.92)'), P('M20.200 26h3.600L24 62h-4Z', INK), P('M23.300 5l1.700 15v42h-1.600V20Z', DARK), P('M17 60h10v8H17Z', '#A9B2BA'), P('M15 70q0-4 7-4t7 4v70H15Z', '#7A4A47'), P('M25 66.700q4 .9 4 3.300v70h-4Z', DARK), P('M15 70q0-3 4-3.700V140h-4Z', LITE)]
};
/** 一支筆；放在有 --c 的地方就會沾到顏色 */
export const tool = (id) => svg('svg', { viewBox: '0 0 44 140', 'data-so': '', 'aria-hidden': 'true', key: id }, (ART[id] || ART.pencil)());

/** 調色盤：名字和十二個顏色 */
export const PALETTES = [
  ['base', '基本', '墨2B2F36 鉛灰8A9099 白FFFFFF 朱紅CF4F3A 橘E0924A 芥黃E8C258 葉綠7A9E5A 松綠3C8580 天藍4C8DBF 靛藍2F4478 藤紫7F6CA8 桃粉DF94A4 可可8A6146'],
  ['stone', '礦物', '墨2A2A2C 群青2B4C8C 石青4A7FA8 松石3E7D6B 白綠9CC2A8 朱砂C8452E 赭石9C5B3C 土黃C99A4B 雌黃E6B843 藤紫8C7FB3 雲母C9C5BC 胡粉F5EFE3'],
  ['rain', '雨天', '柏油2E3A46 烏雲51677A 水窪7F99A8 薄霧B3C4CB 霧白DCE3E2 青苔8FA39A 雨衣D8B24A 傘B5564A 磚牆A0705C 木窗8B7558 燈光E9CF9C 夜路1F2833'],
  ['market', '花市', '玫瑰C9445A 康乃馨E7798A 芍藥F3B6B4 香檳F6DCC8 鬱金香E88C3A 向日葵F2C14E 尤加利9DB5A0 葉7FA65A 深葉3F6F4E 薰衣草B7A3CF 鳶尾6E5AA0 牛皮紙C6A27A'],
  ['sea', '海邊', '深海1F4E70 海2F7FA0 淺灘62B0BF 浪花CDE7E4 沙F0E2C6 濕沙D2B083 珊瑚E0816A 夕照D9603F 救生圈F2B04A 礁石5F6F73 漂流木9A8672 夜海1D2B3E'],
  ['kitchen', '廚房', '番茄BF3F2E 胡蘿蔔E9883A 奶油F6DFA0 起司E9B949 橄欖8A9A4A 菠菜4E6638 茄子5B3A5E 甜菜A23B5C 麵包C99360 咖啡5A3B2A 鍋子4B4F55 米飯FBF6EA'],
  ['skin', '人像', '瓷FBE6D6 杏F4CFB2 蜜E6B18C 麥CE9069 茶A86D49 可可7A4A33 深褐52332A 腮紅E7968A 唇C4625E 眉6B4B3E 髮2C2524 高光FFF8F0'],
  ['chalk', '粉筆', '白F7F3E8 粉紅F4BFC0 奶黃F8E0A2 薄荷BFE3CB 粉藍B9DCE8 紫藤C9C6EE 丁香E3C6E8 蜜桃F5B59A 芽綠A9D08E 湖水8CC6C4 天空8FB4E3 珊瑚EE8F80']
].map(([id, name, list]) => ({ id, name, colors: list.split(' ').map((x) => ({ name: x.slice(0, -6), c: '#' + x.slice(-6) })) }));
export const nameOfColor = (c) => { for (const p of PALETTES) for (const x of p.colors) if (x.c === c) return x.name; return '顏色 ' + c; };
/** 深色還是淺色（決定上面的勾要用白的還是黑的） */
export const isDark = (c) => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 150; };
export const hsv = (c) => { const n = parseInt(c.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, m = Math.max(r, g, b), d = m - Math.min(r, g, b); let h = !d ? 0 : m === r ? ((g - b) / d) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; return [h, m ? d / m : 0, m]; };
export const hex = (h, s, v) => { const f = (n) => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0'); }; return ('#' + f(5) + f(3) + f(1)).toUpperCase(); };
