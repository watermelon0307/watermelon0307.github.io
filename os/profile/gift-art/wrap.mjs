// 包裝：六種紙、五種緞帶。紙和緞帶分開畫，拆的時候緞帶先掉、紙再打開。
// 包裹是 160×140 的紙：正面 y 16–108，前面的側面 y 108–122，緞帶打結在 (58, 56)。
import { lin, clip, d, s, e, r, g, o, many, dice, specks, grain } from './pen.mjs';

const posy = (x, y, k, a, c) => g(`translate(${x} ${y}) rotate(${a}) scale(${k})`, many(5, (i) => e(0, -2.5, 1.5, 2.2, c, `transform="rotate(${i * 72})"`)), '<circle r="1.15" fill="#D9A24B"/>');
const sprig = (x, y, a) => g(`translate(${x} ${y}) rotate(${a})`, s('M0 0C1-3 0-6 1-9', '#5F7355', .8), e(-1.9, -4, 2, 1, '#6F8463', 'transform="rotate(32 -1.9 -4)"'), e(2.3, -6.5, 2, 1, '#6F8463', 'transform="rotate(-38 2.3 -6.5)"'));
const note = (x, y, up = 1, fill = 1) => e(x, y, 1.9, 1.4, fill ? '#4B4136' : 'none', `stroke="#4B4136" stroke-width=".7" transform="rotate(-20 ${x} ${y})"`) + s(up > 0 ? `M${x + 1.7} ${y - .4}v-8` : `M${x - 1.7} ${y + .4}v8`, '#4B4136', .7);
const spark = (x, y, k, c = '#E8CC8A') => d(`M${x} ${y - k}l${k * .24} ${k * .76} ${k * .76} ${k * .24} ${-k * .76} ${k * .24} ${-k * .24} ${k * .76} ${-k * .24} ${-k * .76} ${-k * .76} ${-k * .24} ${k * .76} ${-k * .24}Z`, c);
/** 紙：名字、底色、花樣的大小和內容、裡面那一面的顏色、壓在上面的字用什麼顏色 */
export const PAPERS = {
  kraft: { name: '牛皮紙', base: '#C8A378', size: [48, 48], draw: () => s(many(12, (i) => `M0 ${2 + i * 4}h48`), '#B48D5F', .5, o(.5)) + s(specks(26, 5, 24, 24, 24, 24), '#8E683D', .9, o(.5)) + s('M6 9l4 1.5M30 5l3-1M41 22l-2 3M14 31l4-.5M25 41l3 1.5M4 43l2-2', '#8E683D', .5, o(.55)) + s(specks(16, 9, 24, 24, 24, 24), '#F0D6B0', .9, o(.55)) },
  grid: { name: '方格', base: '#F1EBDD', size: [24, 24], draw: () => r(0, 0, 12, 24, 0, '#8FA6BC', o(.32)) + r(0, 0, 24, 12, 0, '#8FA6BC', o(.32)) + s('M18 0v24M0 18h24', '#B5654F', .7, o(.6)) + s('M6 0v24M0 6h24', '#5E7894', .5, o(.4)) },
  bloom: { name: '小花', base: '#E7DFCB', size: [44, 44], draw: () => sprig(9, 17, 14) + sprig(31, 39, -20) + sprig(37, 13, 40) + sprig(15, 41, -46) + posy(10, 7, 1.1, 8, '#B5654F') + posy(31, 28, 1.15, 40, '#7E8FB4') + posy(32, 6, .8, 20, '#A97C94') + posy(12, 30, .8, 60, '#C98B5E') + s('M22 18h.01M42 24h.01M22 40h.01M2 22h.01M22 3h.01', '#8C7A5A', 1.3, o(.8)) },
  stripe: { name: '條紋', base: '#F4ECDD', size: [18, 18], draw: () => r(0, 0, 7, 18, 0, '#C27B66') + r(9.5, 0, 1, 18, 0, '#C27B66', o(.7)) + r(14.5, 0, 1, 18, 0, '#C27B66', o(.7)) },
  night: { name: '夜空', base: '#2F4163', size: [56, 56], draw: () => s(specks(30, 7, 28, 28, 28, 28), '#C9D6EA', .8, o(.75)) + s('M10 40l9-7 8 5 4-9 9 3', '#8FA6C8', .5, o(.8)) + s('M10 40h.01M19 33h.01M27 38h.01M31 29h.01M40 32h.01', '#F3E2B0', 1.9) + spark(13, 12, 3.4) + spark(45, 46, 2.6) + spark(33, 10, 2) + '<circle cx="44" cy="15" r="4" fill="#E8CC8A"/><circle cx="46" cy="14" r="3.6" fill="#2F4163"/>' },
  score: { name: '樂譜', base: '#F2E9D6', size: [80, 56], draw: () => s(many(10, (i) => `M0 ${8 + (i % 5) * 2.6 + (i > 4 ? 28 : 0)}h80`), '#A8977C', .45) + s('M40 8v10.4M79.7 36v10.4', '#A8977C', .6) + note(8, 14.5) + note(16, 13) + s('M9.7 6.1 17.7 4.6', '#4B4136', 1.5) + note(26, 17) + note(33, 10.5, -1) + note(48, 11.8, -1) + note(57, 15.8) + note(64, 14.4) + note(71, 13) + s('M58.7 7.4 72.7 4.6', '#4B4136', 1.5) + note(10, 41, 1, 0) + note(24, 38.5, -1) + note(31, 39.8, -1) + s('M22.3 46.9 29.3 48.2', '#4B4136', 1.5) + note(42, 44) + note(52, 42.6) + note(60, 38.5, -1) + note(70, 41, 1, 0) + s('M8 21c6 2.5 12 2.5 18 .5M42 50c6 2.5 12 2.5 18 .5', '#4B4136', .6, o(.7)) },
};
/** 緞帶：亮、中、暗 */
export const RIBBONS = { twine: { name: '麻繩', c: ['#E3C99B', '#B8955F', '#7C5F36'] }, cream: { name: '米白', c: ['#FFFAEE', '#EADCC0', '#A8936A'] }, brick: { name: '磚紅', c: ['#D67660', '#B0492F', '#6E2718'] }, moss: { name: '墨綠', c: ['#8BA07A', '#5C7350', '#334429'] }, navy: { name: '深藍', c: ['#5F78A8', '#334877', '#1A274A'] } };

const wrapSVG = (w, h, defs, ...kids) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${kids.flat(9).filter(Boolean).join('')}</svg>`;
const paper = (id) => PAPERS[id] || PAPERS.kraft;
/** 一塊可以接起來鋪的紙（色票、打開以後兩邊露出來的那一條） */
export const tile = (id) => { const p = paper(id), [w, h] = p.size; return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${r(0, 0, w, h, 0, p.base)}${p.draw()}</svg>`; };

const FACE = 'M14.6 18.2C14.4 16.7 15.3 15.9 16.8 15.9 58 15.2 102 15.3 143.2 15.9c1.5 0 2.4.8 2.3 2.3l-.6 90.3H15.2Z', SIDE = 'M15.2 108.5h129.7l-.7 11.3c-.1 1.6-1 2.4-2.6 2.4H18.5c-1.6 0-2.5-.8-2.6-2.4Z';
/** 包好的那一包（沒有緞帶） */
export const parcel = (id) => { const p = paper(id), dark = id === 'night'; return wrapSVG(160, 140,
  `<pattern id="p" width="${p.size[0]}" height="${p.size[1]}" patternUnits="userSpaceOnUse" patternTransform="translate(16 17)">${r(0, 0, p.size[0], p.size[1], 0, p.base)}${p.draw()}</pattern><pattern id="q" width="${p.size[0]}" height="${p.size[1]}" patternUnits="userSpaceOnUse" patternTransform="translate(5 3) rotate(-34)">${r(0, 0, p.size[0], p.size[1], 0, p.base)}${p.draw()}</pattern>`
  + lin('l', [[0, '#fff', dark ? .16 : .3], [.45, '#fff', 0], [1, '#1A1208', dark ? .3 : .2]], [0, 0, 1, 1]) + lin('b', [[0, '#1A1208', .3], [.3, '#1A1208', .2], [1, '#1A1208', .4]], [0, 0, 0, 1]) + clip('k', d(FACE, '#000')) + clip('w', d(SIDE, '#000')) + `<radialGradient id="gnd"><stop offset="0" stop-color="#0B1322" stop-opacity=".36"/><stop offset=".6" stop-color="#0B1322" stop-opacity=".18"/><stop offset="1" stop-color="#0B1322" stop-opacity="0"/></radialGradient>`,
  e(83, 122, 74, 8, 'url(#gnd)'), d(SIDE, 'url(#p)'), d(SIDE, 'url(#b)'), g('clip-path="url(#w)"', s('M15 109.3h130', '#fff', .7, o(.35)), s(grain(60, 4, 15, 108, 130, 14, 1.4), '#1A1208', .9, o(.3))),
  d(FACE, 'url(#p)'),
  // 斜包的那一摺：右上角蓋過來的紙，花樣換了方向
  g('clip-path="url(#k)"', d('M92 14c14 32 32 66 55 96h2V14Z', '#1A1208', o(.14)), d('M95.5 14c14 31.5 31.5 64 53.5 93V14Z', 'url(#q)'), s('M95.5 14c14 31.5 31.5 64 53.5 93', '#1A1208', .6, o(.35)), s('M96.7 14c14 31.5 31 63 52.3 91', '#fff', .7, o(dark ? .28 : .55)),
    s('M24 16c-1 9 1 18 0 28M38 108c1-7-1-12 0-19M80 16c1 5 0 9 1 13M128 108c-1-5 1-9 0-14', '#1A1208', .8, o(.1)), s('M25 16c-1 9 1 18 0 28M39 108c1-7-1-12 0-19M81 16c1 5 0 9 1 13', '#fff', .7, o(dark ? .1 : .3)), s(grain(130, 8, 15, 16, 130, 92, 2.6), '#1A1208', .9, o(.24))),
  d(FACE, 'url(#l)'), s('M16.5 16.9C58 16.1 102 16.2 143.5 16.9', '#fff', .9, o(dark ? .35 : .7)), s(FACE, '#1A1208', .5, o(.18))); };

const KNOT = [58, 56];
const bow = ([a, b, c]) => g(`translate(${KNOT[0]} ${KNOT[1]})`,
  g('translate(2 3)', d('M0 0C-8-15-28-22-34-12c-4 9 14 15 34 12ZM0 0C10-16 30-20 35-9c3 9-16 13-35 9ZM-2 2c-5 9-11 16-19 23l9-1 3 8C-3 23 1 13 2 3ZM2 2c5 9 13 16 23 21l-9 2-1 8C6 25 1 14-1 3Z', '#1A1208', o(.2))),
  d('M-2 1c-5 9-11 16-19 23l9.5-1 2.5 8.5C-3 23 1 13 2 2Z', b), d('M-2 1c-4 10-8 18-13 22.7l3.5-.7 2.5 8.5C-3 23 1 13 2 2Z', c, o(.36)), d('M1 1c5 10 13 17 24 21.5l-9.5 2L14.5 33C6 25 1 14-1 3Z', a), d('M1 1c4 11 9 19 15 24.5L14.5 33C6 25 1 14-1 3Z', c, o(.3)),
  d('M0 0C-8-15-28-22-34-12c-4 9 14 15 34 12Z', b), d('M0-.5C-9-9-22-13.5-29-9.5c-2.5 5 12 9.5 29 9Z', c), d('M0 0C-8-15-28-22-34-12c-.6 1.5-.6 2.9 0 4.2C-29-16-12-13 0 0Z', a), s('M-31-14.5C-24-19-10-13-2-3', '#fff', .8, o(.4)),
  d('M0 0C10-16 30-20 35-9c3 9-16 13-35 9Z', b), d('M0-.5C11-10 24-12.5 30-7.5c1.5 5-13 9-30 7.5Z', c), d('M0 0C10-16 30-20 35-9c.5 1.4.4 2.7-.2 4C30-13 12-12 0 0Z', a), s('M4-6C12-15 27-17 33-10.5', '#fff', .8, o(.4)),
  d('M-5.5-5.5C-2-7 3-7 6-5.3c1.2 3.5 1.2 7.5 0 10.8-3.5 1.4-8 1.4-11.5 0-1-3.5-1-7.5 0-11Z', b), d('M-4.5-4.8C-2-5.9 1-6 3-5.4c-1 3.5-1 7 .2 10.6-2.5.4-5.2.2-7.7-.6-.8-3-.8-6.5 0-9.4Z', a), s('M-1.5-5c-.6 3-.4 6.5.4 9.5M2-5c-.4 3-.2 6.5.6 9.5', c, .6, o(.5)));
const band = ([a, b, c], id) => [d('M53.5 15.6h11.6v107H53.5Z', '#1A1208', o(.2)), d('M14.5 52.8h131v9H14.9Z', '#1A1208', o(.2)), d(`M14.5 51.5c44-.5 87-.5 131 0l-.1 8.6c-44 .5-87 .5-130.8 0Z`, `url(#${id}h)`), s('M14.6 53.2h130.8M14.7 58.4h130.6', c, .45, o(.55)), d('M53 15.5h10v106.8H53Z', `url(#${id}v)`), s('M54.5 15.6v106.7M61.5 15.6v106.7', c, .45, o(.55)), d('M53 108.5h10v13.8H53Z', c, o(.35)), s('M53 108.7h10', a, .8, o(.8)), s(grain(26, 5, 14, 51, 131, 9, 1.2) + grain(24, 6, 53, 16, 10, 106, 1.2), c, .8, o(.4)), d('M53 15.5h0', b)];
const cord = (path, [a, b, c], w = 1.7) => s(path, c, w + .9) + s(path, b, w) + s(path, a, w, `stroke-dasharray="1.1 1.7" ${o(.9)}`);
/** 綁在上面的那一條 */
export const ribbon = (id) => { const c = (RIBBONS[id] || RIBBONS.twine).c; if (id === 'twine' || !RIBBONS[id]) return wrapSVG(160, 140, '',
    s('M14.5 56.8h131M59.5 16v106.5M61.7 16v106.5M14.5 59h131', '#1A1208', 1.6, o(.18)), cord('M14.5 55.4h131', c), cord('M14.5 57.8h131', c), cord('M57 15.6V122', c), cord('M59.4 15.6V122', c), r(55.4, 108.8, 5.6, 13.4, 0, '#1A1208', o(.16)),
    g('translate(2 2.6)', s('M58 56C48 38 28 34 26 45s18 13 32 11C68 40 88 36 91 46s-17 13-33 10M57 57c-3 10-8 17-15 23M59 57c4 9 9 16 17 21', '#1A1208', 2.4, o(.2))),
    cord('M57 57c-3 10-8 17-15 23', c), cord('M59 57c4 9 9 16 17 21', c), cord('M58 56C48 38 28 34 26 45s18 13 32 11', c), cord('M58 56C68 40 88 36 91 46s-17 13-33 10', c), s('M41 79.5l-2.5 3M42.5 80.5l-1.2 3.5M76 78l3 1.6M75.5 79l2 2.8', c[1], .8), e(58, 56.5, 3.7, 3.2, c[2]), e(57.7, 56, 3.2, 2.7, c[1]), s('M56 55c1.5-.8 2.8-.8 4 0M55.8 57.2c1.5.8 3 .8 4.2 0', c[0], .8));
  return wrapSVG(160, 140, lin('zh', [[0, c[0]], [.5, c[1]], [1, c[2]]], [0, 0, 0, 1.4]) + lin('zv', [[0, c[0]], [.45, c[1]], [1, c[2]]], [0, 0, 1.4, 0]), band(c, 'z'), bow(c)); };
/** 木板的紋路（半透明，底下是什麼木頭由樣式決定） */
export const board = () => { const z = dice(12); return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="36" viewBox="0 0 320 36">${many(15, (i) => { const y = 1.5 + i * 2.4, a = z() * 1.6 - .8, b = z() * 1.6 - .8; return s(`M0 ${y.toFixed(1)}C80 ${(y + a).toFixed(1)} 110 ${(y + b).toFixed(1)} 160 ${(y + b).toFixed(1)}S260 ${(y + a).toFixed(1)} 320 ${y.toFixed(1)}`, '#4A2E12', (.4 + z() * .7).toFixed(2), o((.1 + z() * .16).toFixed(2))); })}${s('M62 14c7-3 15-3 22 0-7 3-15 3-22 0ZM66 14c5-1.5 10-1.5 14 0', '#4A2E12', .5, o(.22))}${s('M228 25c5-2 11-2 16 0-5 2-11 2-16 0Z', '#4A2E12', .5, o(.2))}</svg>`; };
/** 打開的紙：拆開以後留下的摺痕，還有兩邊翻過來的紙壓在上面的影子。跟著紙的大小拉長（線的粗細不變）；深色的紙另外一張 */
export const crease = (night) => {
  const dk = night ? '#000' : '#6E5430', lt = night ? '#FFF0D6' : '#FFF', a = night ? .34 : .2, b = night ? .1 : .95, line = (path, w, op, c) => `<path d="${path}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${op}" vector-effect="non-scaling-stroke"/>`;
  const fold = (id, x0, y0, x1, y1, dx, dy) => line(`M${x0} ${y0}L${x1} ${y1}`, 1, 1, `url(#${id}d)`) + line(`M${x0 + dx} ${y0 + dy}L${x1 + dx} ${y1 + dy}`, 1, 1, `url(#${id}l)`);
  const fade = (id, c, op, x2, y2) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${c}" stop-opacity="${op}"/><stop offset=".55" stop-color="${c}" stop-opacity="${(op * .7).toFixed(2)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>`;
  const under = (pts, op) => `<path d="M${pts}Z" fill="${dk}" fill-opacity="${op}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100" preserveAspectRatio="none"><defs>${fade('vd', dk, a, 0, 60)}${fade('vl', lt, b, 0, 60)}<linearGradient id="hd"><stop offset="0" stop-color="${dk}" stop-opacity="${a}"/><stop offset="1" stop-color="${dk}" stop-opacity="${(a * .6).toFixed(2)}"/></linearGradient><linearGradient id="hl"><stop offset="0" stop-color="${lt}" stop-opacity="${b}"/><stop offset="1" stop-color="${lt}" stop-opacity="${(b * .7).toFixed(2)}"/></linearGradient><linearGradient id="sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${lt}" stop-opacity="${night ? .05 : .6}"/><stop offset=".5" stop-color="${lt}" stop-opacity="0"/><stop offset="1" stop-color="${dk}" stop-opacity="${night ? .16 : .07}"/></linearGradient></defs>
<path d="M0 0H100V100H0Z" fill="url(#sh)"/><path d="M0 0H23.6L24.4 11.7L0 12.6Z" fill="${lt}" fill-opacity="${night ? .035 : .5}"/><path d="M77.4 0H100V10.3L76.7 11.2Z" fill="${dk}" fill-opacity="${night ? .09 : .035}"/>
${fold('v', 23.6, 0, 24.9, 60, .4, 0)}${fold('v', 77.4, 0, 76, 60, .4, 0)}${fold('h', 0, 12.6, 100, 10.3, 0, .5)}
${line('M24.2 11.7L31 17.6M76.5 11.2L70.6 15.3M24.2 11.7L18 21M76.7 11.2L83.5 18.8', 1, night ? .16 : .1, dk)}
${under('9.6 0H12.6L6 100H3.2', night ? .1 : .05)}${under('9.6 0H11.6L5 100H3.2', night ? .12 : .06)}${under('9.6 0H10.6L4 100H3.2', night ? .16 : .09)}${under('96.6 0H95.9L88.9 100H90', night ? .16 : .08)}</svg>`;
};
