// 每種東西有自己的形狀：星球是圓的、信是信紙、配對是星圖。
// 這裡只放純畫面元件。沒有網路、沒有儲存，也不讀取任何人的資料。
import { el, div, span, button, icon } from '../ui.mjs';
import { landscape, portrait } from './ui.mjs';

const NS = 'http://www.w3.org/2000/svg';
export function drawing(cls, box, nodes) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', box);
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of nodes) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.append(node);
  }
  return svg;
}
// 環的樣子由星球識別碼決定，同一顆星球在每一頁都長得一樣。
const rings = ['ring', 'moon', 'twin', 'bare'];
const ringOf = (id) => {
  let sum = 0;
  for (const c of id) sum = (sum * 7 + c.charCodeAt(0)) % 997;
  return rings[sum % rings.length];
};
export function globe(p, size = '') {
  const ball = landscape(p);
  if (!ball.classList.contains('st-scene')) return ball;
  const g = span('st-globe ' + size, span('st-hoop far'), ball, span('st-hoop near'), span('st-pebble'));
  g.dataset.ring = ringOf(p.parent || p.id);
  g.style.setProperty('--hue', p.hue);
  g.setAttribute('aria-hidden', 'true');
  return g;
}
// 頁首的插畫。標題列直接放在畫上，手機滿版，桌面是一張有圓角的畫。
export function place(kind, art, ...copy) {
  const box = div('st-place', art && span('st-place-art', art), ...copy);
  box.dataset.scene = kind;
  return box;
}

const synodic = 29.530588853;
const phaseNames = ['新月', '眉月', '上弦月', '盈凸月', '滿月', '虧凸月', '下弦月', '殘月'];
export function moonOf(date = new Date()) {
  const days = (date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  const age = ((days % synodic) + synodic) % synodic;
  return { turn: age / synodic, name: phaseNames[Math.round((age / synodic) * 8) % 8] };
}
export function moon(date = new Date()) {
  const { turn, name } = moonOf(date);
  const r = 44;
  const bulge = Math.cos(turn * 2 * Math.PI) * r;
  const waxing = turn < 0.5;
  // 外弧是月緣，內弧是明暗交界。
  const lit =
    'M0 ' +
    -r +
    'A' +
    r +
    ' ' +
    r +
    ' 0 0 ' +
    (waxing ? 1 : 0) +
    ' 0 ' +
    r +
    'A' +
    Math.abs(bulge).toFixed(2) +
    ' ' +
    r +
    ' 0 0 ' +
    (bulge > 0 === waxing ? 0 : 1) +
    ' 0 ' +
    -r +
    'Z';
  const figure = drawing('st-moonface', '-50 -50 100 100', [
    ['circle', { class: 'dark', r }],
    ['path', { class: 'lit', d: lit }],
    ['circle', { class: 'sea', cx: -13, cy: -14, r: 9 }],
    ['circle', { class: 'sea', cx: 9, cy: -20, r: 5 }],
    ['circle', { class: 'sea', cx: 15, cy: 6, r: 11 }],
    ['circle', { class: 'sea', cx: -10, cy: 18, r: 6 }],
    ['circle', { class: 'rim', r }],
  ]);
  return { figure, name };
}

// 配對星圖：四種主要方式在內圈，話題在外圈。位置是固定的，不代表真人的方位或距離。
const inner = [
  [33, 31],
  [67, 31],
  [33, 63.5],
  [67, 63.5],
];
const outer = [
  [50, 11],
  [82.5, 25],
  [90.6, 56],
  [68.5, 83],
  [31.5, 83],
  [9.4, 56],
  [17.5, 25],
];
const spark = 'M0-5Q.8-.8 5 0 .8.8 0 5-.8.8-5 0-.8-.8 0-5Z';
export function chart(me, primary, topics) {
  const lines = [];
  for (const r of [54, 104, 158]) lines.push(['circle', { class: 'orbit', cx: 180, cy: 196, r }]);
  lines.push(['circle', { class: 'edge', cx: 180, cy: 196, r: 174 }]);
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36,
      from = i % 6 ? 170 : 165;
    lines.push([
      'path',
      {
        class: i % 6 ? 'tick' : 'tick long',
        d:
          'M' +
          (180 + from * Math.cos(a)).toFixed(1) +
          ' ' +
          (196 + from * Math.sin(a)).toFixed(1) +
          'L' +
          (180 + 174 * Math.cos(a)).toFixed(1) +
          ' ' +
          (196 + 174 * Math.sin(a)).toFixed(1),
      },
    ]);
  }
  const at = ([x, y]) => [x * 3.6, y * 4];
  const around = topics.map((_, i) => at(outer[i]).join(' '));
  lines.push(['path', { class: 'link', d: 'M' + around.join('L') + 'Z' }]);
  for (const [x, y] of [
    [112, 66],
    [252, 62],
    [327, 162],
    [296, 290],
    [180, 322],
    [62, 292],
    [36, 160],
  ])
    lines.push(['path', { class: 'spark', d: spark, transform: 'translate(' + x + ' ' + y + ')' }]);
  const put = (node, [x, y]) => {
    node.style.left = x + '%';
    node.style.top = y + '%';
    return node;
  };
  return div(
    'st-chart',
    drawing('st-chart-lines', '0 0 360 400', lines),
    span('st-chart-me', portrait(me.symbol, me.cover)),
    ...primary.map((item, i) =>
      put(button('st-body-main', item.name, item.start, item.art, el('b', '', item.name)), inner[i]),
    ),
    ...topics.map((item, i) =>
      put(
        button('st-body-topic', item.name, item.start, span('dot', icon(item.icon, 17)), span('', item.name)),
        outer[i],
      ),
    ),
  );
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// 信被放回夜空，或被收進口袋。動畫被取消時也要能繼續。
export async function sendOff(node, kept) {
  if (still() || !node.animate) return;
  const end = kept
    ? { transform: 'translateY(26px) scale(.93)', opacity: 0 }
    : { transform: 'translate(34%, -190px) rotate(13deg) scale(.42)', opacity: 0 };
  await node
    .animate([{ transform: 'none', opacity: 1 }, end], {
      duration: kept ? 240 : 420,
      easing: 'cubic-bezier(.5,.05,.7,.35)',
      fill: 'forwards',
    })
    .finished.catch(() => {});
}
