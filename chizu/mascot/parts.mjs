// 芝芝的零件。頭畫在 48×48 的格子裡，身體畫在 120×120；都是純 SVG，沒有副作用。
// 帽子是一塊乾淨的三角起司，不畫洞（使用者定的）。
import { html } from '../core/lib.mjs';

export const L = 'var(--mz-line)', F = 'var(--mz-fur)', P = 'var(--mz-pink)', W = 'var(--mz-white)';
const line = { stroke: L, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
export const body = { ...line, 'stroke-width': 3.1 };
export const thin = { fill: 'none', stroke: L, 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

// ---------- 眼睛、嘴巴：表情 ----------
const open = (x, y = 28.6, rx = 1.95, ry = 2.45) => html`<g class="mz-eye"><ellipse cx=${x} cy=${y} rx=${rx} ry=${ry} fill=${L} /><circle cx=${x + 0.7} cy=${y - 0.9} r="0.72" fill="#fff" /></g>`;
const arc = (x, up = true) => html`<path d=${up ? `M${x - 2.4} 29.6Q${x} 26.2 ${x + 2.4} 29.6` : `M${x - 2.4} 28.1Q${x} 31.2 ${x + 2.4} 28.1`} ...${thin} stroke-width="1.9" />`;
const LX = 17.3, RX = 30.7;
const mouth = html`<path d="M20.4 33.6C20.9 35.9 23.7 35.9 24 33.8C24.3 35.9 27.1 35.9 27.6 33.6" ...${thin} stroke-width="1.35" />`;
const nose = html`<path d="M23 31.6h2c.5 0 .7.5.4.8l-1 .8a.6.6 0 0 1-.8 0l-1-.8c-.3-.3-.1-.8.4-.8Z" fill="var(--mz-nose)" />`;
export const EXPR = {
  idle: () => [open(LX), open(RX), mouth],
  happy: () => [arc(LX), arc(RX), html`<path d="M21.3 33.1C21.8 36.6 26.2 36.6 26.7 33.1Z" fill="var(--mz-nose)" stroke=${L} stroke-width="1.4" stroke-linejoin="round" />`],
  work: () => [html`<g class="mz-look">${open(LX, 29.4, 1.8, 2)}${open(RX, 29.4, 1.8, 2)}</g>`, html`<path d="M14.8 25.6l4 .6M33.2 25.6l-4 .6" ...${thin} stroke-width="1.3" />`, html`<path d="M22.4 34.2h3.2" ...${thin} stroke-width="1.5" />`],
  listen: () => [open(LX, 28.4, 2.05, 2.6), open(RX, 28.4, 2.05, 2.6), html`<ellipse cx="24" cy="34.4" rx="1.3" ry="1" fill=${L} />`],
  think: () => [open(LX + 0.9, 27.4), open(RX + 0.9, 27.4), html`<path d="M22 34.5q2 -1 4 -.2" ...${thin} stroke-width="1.5" />`],
  sleep: () => [arc(LX, false), arc(RX, false), html`<path d="M22.6 34q1.4 1 2.8 0" ...${thin} stroke-width="1.4" />`],
  wow: () => [open(LX, 28.4, 2.4, 2.9), open(RX, 28.4, 2.4, 2.9), html`<ellipse cx="24" cy="35" rx="1.5" ry="1.9" fill=${L} />`],
  sad: () => [open(LX, 29.2), open(RX, 29.2), html`<path d="M14.6 25.8l3.6 -1.5M33.4 25.8l-3.6 -1.5" ...${thin} stroke-width="1.4" />`, html`<path d="M22 35.2q2 -1.7 4 0" ...${thin} stroke-width="1.5" />`],
  oops: () => [html`<path d="M15.2 26.8l3.6 1.9l-3.6 1.9M32.8 26.8l-3.6 1.9l3.6 1.9" ...${thin} stroke-width="1.8" />`, html`<path d="M21.6 34.6q1.2 -1.2 2.4 0t2.4 0" ...${thin} stroke-width="1.4" />`],
  love: () => [arc(LX), arc(RX), mouth, html`<path class="mz-heart" d="M41 11.6c-1.5-2.3-4.8-.8-3.9 1.7.5 1.4 2.3 2.6 3.9 3.7 1.6-1.1 3.4-2.3 3.9-3.7.9-2.5-2.4-4-3.9-1.7Z" fill="var(--mz-nose)" />`],
  wink: () => [open(LX), arc(RX), mouth]
};

// ---------- 頭 ----------
const EAR_L = 'M9.6 23.4C8.4 19.4 8.2 14.6 9 11.4C9.4 9.8 11 9.4 12.3 10.4C14.6 12.1 17 14.4 18.8 16.6Z';
const EAR_R = 'M38.4 23.4C39.6 19.4 39.8 14.6 39 11.4C38.6 9.8 37 9.4 35.7 10.4C33.4 12.1 31 14.4 29.2 16.6Z';
export const HEAD = 'M24 15.2C33.9 15.2 42 21 42 29.6C42 38.2 34.4 42.6 24 42.6C13.6 42.6 6 38.2 6 29.6C6 21 14.1 15.2 24 15.2Z';
export function Head({ mood = 'idle', wear = {}, mark }) {
  const face = (EXPR[mood] || EXPR.idle)();
  return html`<g class="mz-head">
    <g class="mz-ear l"><path d=${EAR_L} fill=${F} ...${line} /><path d="M11.5 19.4C11.1 17 11.1 14.9 11.4 13.2C12.9 14.4 14.3 15.7 15.4 17Z" fill=${P} /></g>
    <g class="mz-ear r"><path d=${EAR_R} fill=${F} ...${line} /><path d="M36.5 19.4C36.9 17 36.9 14.9 36.6 13.2C35.1 14.4 33.7 15.7 32.6 17Z" fill=${P} /></g>
    <path d=${HEAD} fill=${F} ...${line} />
    ${mark === 'patch' && html`<path d="M28.4 16.1C35.6 17.4 41 22.4 41.4 28.6C37.4 28.2 30.4 24.4 28.4 16.1Z" fill="var(--mz-mark)" />`}
    ${mark === 'tabby' && html`<path d="M21.2 16.4v3.4M24 16.2v4.4M26.8 16.4v3.4" fill="none" stroke="var(--mz-mark)" stroke-width="1.9" stroke-linecap="round" />`}
    <ellipse cx="12.4" cy="33.2" rx="2.9" ry="1.75" fill=${P} opacity=".85" /><ellipse cx="35.6" cy="33.2" rx="2.9" ry="1.75" fill=${P} opacity=".85" />
    ${nose}${face}
    ${wear.eyes && GLASSES[wear.eyes]?.()}
    ${wear.hat !== 'none' && (HATS[wear.hat] || HATS.cheese).draw()}
  </g>`;
}

// ---------- 穿戴 ----------
export const HATS = {
  cheese: { name: '三角起司', draw: () => html`<g class="mz-hat"><path d="M22.1 4.2C23 2.8 25 2.8 25.9 4.2L32.8 14.6C33.8 16.2 32.7 17.7 31.1 17.5C26.6 16.9 21.4 16.9 16.9 17.5C15.3 17.7 14.2 16.2 15.2 14.6Z" fill="var(--mz-cheese)" ...${line} /><path d="M17.4 14.7C21.6 13.9 26.4 13.9 30.6 14.7" fill="none" stroke="var(--mz-rind)" stroke-width="1.8" stroke-linecap="round" /></g>` },
  beret: { name: '貝雷帽', draw: () => html`<g class="mz-hat"><path d="M12.6 15.4C10.6 9.8 17.4 6.2 25 7.2C32.4 8.2 36.4 11.8 34.6 15.6C28 13.6 19 13.6 12.6 15.4Z" fill="var(--strawberry)" ...${line} /><path d="M24.6 7.2L25.6 4.4" ...${thin} stroke-width="2" /></g>` },
  nightcap: { name: '睡帽', draw: () => html`<g class="mz-hat"><path d="M14.4 15.8C15 9 21 4.4 28 5.2C34.6 6 38.6 10.4 40.4 16.2C36.4 14.6 34.4 12.4 33.2 11.4C34 13 34 14.6 33.6 16C27.4 14.4 20.6 14.4 14.4 15.8Z" fill="var(--taro)" ...${line} /><circle cx="40.6" cy="18" r="2.5" fill=${W} ...${line} stroke-width="1.6" /><path d="M14.2 16.4C20.4 14.8 27.6 14.8 33.8 16.4" fill="none" stroke=${W} stroke-width="3" stroke-linecap="round" /></g>` },
  straw: { name: '草帽', draw: () => html`<g class="mz-hat"><path d="M16 14.4C16 7.4 19.4 5 24 5C28.6 5 32 7.4 32 14.4Z" fill="#f2d79a" ...${line} /><path d="M8.8 16.6C13 13 35 13 39.2 16.6C36 18.6 12 18.6 8.8 16.6Z" fill="#f2d79a" ...${line} /><path d="M16.2 12.6C21 11.8 27 11.8 31.8 12.6" fill="none" stroke="var(--strawberry)" stroke-width="2.4" /></g>` },
  crown: { name: '小王冠', draw: () => html`<g class="mz-hat"><path d="M16 16.4L14.8 7.6L20 11.4L24 5.2L28 11.4L33.2 7.6L32 16.4C27 15.4 21 15.4 16 16.4Z" fill="var(--mz-cheese)" ...${line} /></g>` },
  flower: { name: '小花', draw: () => html`<g class="mz-hat">${[0, 72, 144, 216, 288].map((a) => html`<ellipse key=${a} cx="33.6" cy="10.6" rx="2.2" ry="2.9" transform=${`rotate(${a} 33.6 14)`} fill=${W} ...${line} stroke-width="1.4" />`)}<circle cx="33.6" cy="14" r="2" fill="var(--mz-cheese)" /></g>` },
  beanie: { name: '毛帽', draw: () => html`<g class="mz-hat"><circle cx="24" cy="4.6" r="2.7" fill=${W} ...${line} stroke-width="1.6" /><path d="M13.6 16C13.6 9.6 18 6.6 24 6.6C30 6.6 34.4 9.6 34.4 16Z" fill="var(--sea)" ...${line} /><path d="M12.4 16.4C19.6 14.6 28.4 14.6 35.6 16.4" fill="none" stroke=${L} stroke-width="5.6" stroke-linecap="round" /><path d="M12.4 16.4C19.6 14.6 28.4 14.6 35.6 16.4" fill="none" stroke=${W} stroke-width="2.6" stroke-linecap="round" /></g>` },
  phones: { name: '耳機', draw: () => html`<g class="mz-hat"><path d="M7.4 27C6 16 14 9.4 24 9.4C34 9.4 42 16 40.6 27" fill="none" stroke=${L} stroke-width="4.4" stroke-linecap="round" /><path d="M7.4 27C6 16 14 9.4 24 9.4C34 9.4 42 16 40.6 27" fill="none" stroke="var(--taro)" stroke-width="1.5" stroke-linecap="round" /><rect x="4" y="24" width="5.4" height="9.4" rx="2.6" fill="var(--taro)" ...${line} stroke-width="1.7" /><rect x="38.6" y="24" width="5.4" height="9.4" rx="2.6" fill="var(--taro)" ...${line} stroke-width="1.7" /></g>` },
  none: { name: '不戴', draw: () => null }
};
export const GLASSES = {
  round: () => html`<g fill="none" stroke=${L} stroke-width="1.5"><circle cx=${LX} cy="28.6" r="4.6" /><circle cx=${RX} cy="28.6" r="4.6" /><path d="M21.9 28.2Q24 27 26.1 28.2" /></g>`,
  square: () => html`<g fill="none" stroke=${L} stroke-width="1.6" stroke-linejoin="round"><rect x="12.4" y="25" width="9.6" height="7.4" rx="2" /><rect x="26" y="25" width="9.6" height="7.4" rx="2" /><path d="M22 28h4" /></g>`
};
export const EYEWEAR = { none: '不戴', round: '圓框眼鏡', square: '方框眼鏡' };
// 脖子上的（畫在 120 的格子裡，頭的下緣 y＝70）
export const NECKS = {
  none: { name: '不戴', draw: () => null },
  scarf: { name: '圍巾', draw: () => html`<g><path d="M41 69C50 76 70 76 79 69" fill="none" stroke=${L} stroke-width="11" stroke-linecap="round" /><path d="M71 73L75 88" fill="none" stroke=${L} stroke-width="11" stroke-linecap="round" /><path d="M71 73L75 88" fill="none" stroke="var(--strawberry)" stroke-width="7.4" stroke-linecap="round" /><path d="M41 69C50 76 70 76 79 69" fill="none" stroke="var(--strawberry)" stroke-width="7.4" stroke-linecap="round" /></g>` },
  bow: { name: '蝴蝶結', draw: () => html`<g ...${body} fill="var(--sea)"><path d="M60 75L49 69.5C47.6 69 46.6 70 46.8 71.4L47.8 79.6C48 81 49.4 81.4 50.6 80.6Z" /><path d="M60 75L71 69.5C72.4 69 73.4 70 73.2 71.4L72.2 79.6C72 81 70.6 81.4 69.4 80.6Z" /><rect x="56.8" y="71.6" width="6.4" height="7" rx="2.4" /></g>` },
  bell: { name: '鈴鐺', draw: () => html`<g><path d="M43 69C52 74.4 68 74.4 77 69" fill="none" stroke="var(--red)" stroke-width="4" stroke-linecap="round" /><circle cx="60" cy="77" r="4.8" fill="var(--mz-cheese)" ...${body} /><path d="M56.4 77.4h7.2M60 77.6v2.2" ...${thin} stroke-width="1.4" /></g>` },
  tie: { name: '領帶', draw: () => html`<g ...${body} fill="var(--taro)"><path d="M57 71h6l1.6 4.4L60 77.6l-4.6-2.2Z" /><path d="M57.4 77L60 78.2L62.6 77L65 91L60 95.6L55 91Z" /></g>` }
};

// ---------- 身體 ----------
// 手腳與尾巴是「粗線」：先畫一條深色的，再疊一條毛色的
export const limb = (d, w = 9, cls) => html`<g class=${cls}><path d=${d} fill="none" stroke=${L} stroke-width=${w + 6.2} stroke-linecap="round" stroke-linejoin="round" /><path d=${d} fill="none" stroke=${F} stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" /></g>`;
export const paw = (x, y) => html`<g><ellipse cx=${x} cy=${y} rx="8" ry="5" fill=${F} ...${body} /><path d=${`M${x - 2.4} ${y + 1.2}v2M${x + 2.4} ${y + 1.2}v2`} ...${thin} stroke-width="2.1" /></g>`;
const TORSO = 'M41 66C35 80 32.6 96 35.6 105C36.8 109 40.6 111 45.4 111H74.6C79.4 111 83.2 109 84.4 105C87.4 96 85 80 79 66Z';
export const torso = html`<path d=${TORSO} fill=${F} ...${body} /><path d="M50 78C47 90 47.4 102 51 108H69C72.6 102 73 90 70 78C64 82 56 82 50 78Z" fill="var(--mz-belly)" />`;
export const tail = html`${limb('M82 104C96 107 105 97 99 85', 7.5, 'mz-tail')}`;
export const head = (p, x = 21.6, y = -1.4, s = 1.6, rot = 0) => html`<g transform=${`translate(${x} ${y}) scale(${s})${rot ? ` rotate(${rot} 24 40)` : ''}`}><${Head} ...${p} /></g>`;
export const neck = (p) => (NECKS[p.wear?.neck] || NECKS.none).draw();
export const POSE = {
  sit: { name: '坐著', draw: (p) => html`${tail}${torso}${paw(51.5, 108)}${paw(68.5, 108)}${neck(p)}${head(p)}` },
  wave: { name: '揮手', draw: (p) => html`${tail}${limb('M78 84C89 80 96 71 97 60', 8.5, 'mz-wave')}${torso}${paw(51.5, 108)}${paw(68.5, 108)}${neck(p)}${head(p)}` },
  walk: { name: '走路', draw: (p) => html`${tail}${torso}<g class="mz-step a">${paw(49, 109)}</g><g class="mz-step b">${paw(71, 109)}</g>${neck(p)}${head(p)}` },
  cheer: { name: '開心', draw: (p) => html`${tail}${limb('M42 86C30 81 23 72 22.4 60', 8.5, 'mz-up l')}${limb('M78 86C90 81 97 72 97.6 60', 8.5, 'mz-up r')}${torso}${paw(51.5, 108)}${paw(68.5, 108)}${neck(p)}${head(p)}` },
  sleep: { name: '睡覺', draw: (p) => html`<g class="mz-breath"><path d="M23 103C20 84 38 73 62 73C90 73 105 86 103 104C102.4 109 99 111 93 111H32C26 111 23.6 108.4 23 103Z" fill=${F} ...${body} /></g>${limb('M99 105C90 112 74 110 66 106', 7)}${head({ ...p, mood: p.mood === 'idle' ? 'sleep' : p.mood }, 3, 40.4, 1.5, -6)}<g class="mz-z" fill="none" stroke=${L} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M80 48h7l-7 8h7" /><path d="M93 32h9l-9 10h9" /></g>` },
  write: { name: '寫字', draw: (p) => html`${tail}${torso}${neck(p)}${head(p)}<path d="M30 97.4L88 94.4C89.6 94.4 90.6 95.4 90.7 96.8L91.6 109.4C91.7 111 90.6 112 89 112H33.4C31.8 112 30.6 111 30.4 109.6L28.6 99.6C28.4 98.4 29 97.4 30 97.4Z" fill=${W} ...${body} /><path d="M38 102.4L64 101M38.8 106.6L56 105.8" ...${thin} stroke="var(--mz-rind)" stroke-width="1.8" />${limb('M41 86C38 92 41 96 47 97', 8)}<g class="mz-pen"><path d="M70 101L79.4 80.4" fill="none" stroke=${L} stroke-width="6.4" stroke-linecap="round" /><path d="M71 98.8L79.4 80.4" fill="none" stroke="var(--mz-cheese)" stroke-width="3" stroke-linecap="round" />${limb('M82 85C82 90 79 93.6 75.4 94.6', 8)}</g>` },
  read: { name: '看書', draw: (p) => html`${tail}${torso}${neck(p)}${head(p)}${limb('M40 86C35 91 34 96 37 101', 8)}${limb('M80 86C85 91 86 96 83 101', 8)}<path d="M60 95.4C52 90.6 41 90.4 34 93V109.6C41 107 52 107.4 60 112C68 107.4 79 107 86 109.6V93C79 90.4 68 90.6 60 95.4Z" fill="var(--sea)" ...${body} /><path d="M60 95.4V112" ...${thin} stroke-width="1.8" />` },
  carry: { name: '搬東西', draw: (p) => html`${tail}${torso}${paw(51.5, 109)}${paw(68.5, 109)}${neck(p)}${head(p)}<rect x="41" y="81" width="38" height="24" rx="3.4" fill="#e8c594" ...${body} /><path d="M60 81v24M41 89h38" ...${thin} stroke-width="1.7" />${limb('M37 84C34 91 37 97 43 98', 8)}${limb('M83 84C86 91 83 97 77 98', 8)}` },
  peek: { name: '探頭', draw: (p) => html`<g class="mz-peek">${head(p, 21.6, 34)}${paw(42, 108)}${paw(78, 108)}</g>` }
};
export const COATS = {
  cream: { name: '奶油', vars: null }, milk: { name: '牛奶', vars: { '--mz-fur': '#ffffff', '--mz-belly': '#fdf6ec' } },
  tabby: { name: '虎斑', mark: 'tabby', vars: { '--mz-fur': '#f7dcae', '--mz-belly': '#fdf0d8', '--mz-mark': '#d9a25c' } },
  patch: { name: '小花', mark: 'patch', vars: { '--mz-fur': '#fffaf1', '--mz-belly': '#ffffff', '--mz-mark': '#e6ad6a' } },
  ash: { name: '灰灰', vars: { '--mz-fur': '#dcdad8', '--mz-belly': '#f2f0ee' } }, cocoa: { name: '可可', vars: { '--mz-fur': '#c9a88a', '--mz-belly': '#e6cfb8' } }
};
