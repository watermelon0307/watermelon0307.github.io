// 替身：還沒有立繪的角色先用一個平塗的人形站著，劇情試玩、關係圖、分鏡才看得出誰是誰。
// 純函式，回傳 SVG 字串：figureSvg({ hair, hairColor, eye, skin, wear, color, shirt, extra }, { mood, crop:'full'|'bust'|'face' })
import { mix, isHex } from '../../core/color.mjs';

export const HAIRS = [['short', '短髮'], ['bob', '齊肩'], ['long', '長髮'], ['pony', '馬尾'], ['bun', '包頭'], ['curl', '捲髮']];
export const WEARS = [['coat', '大衣'], ['uniform', '制服'], ['robe', '長袍'], ['hood', '連帽衣']];
export const EXTRAS = [['', '沒有'], ['glasses', '眼鏡'], ['scarf', '圍巾'], ['cap', '帽子'], ['bag', '背包']];
export const MOODS = [['calm', '平常'], ['smile', '微笑'], ['laugh', '大笑'], ['angry', '生氣'], ['sad', '難過'], ['shock', '驚訝'], ['shy', '害羞']];
export const SKINS = ['#f8e1d0', '#f0cdb2', '#d9a883', '#a9775a', '#7a5340'];
export const BASE = { hair: 'short', hairColor: '#4a4038', eye: '#4b5a66', skin: SKINS[0], wear: 'coat', color: '#8d9aa8', shirt: '#f3efe6', extra: '' };
const VIEW = { full: '40 28 240 548', bust: '70 26 180 225', face: '92 52 136 153' };
const hex = (v, d) => (isHex(v) ? v : d), dark = (c, t = 0.14) => mix(c, '#2a2320', t), light = (c, t = 0.2) => mix(c, '#ffffff', t);

function backHair(h, c) {
  const d = dark(c, 0.2);
  return {
    short: `<path fill="${d}" d="M106 128C98 58 222 58 214 128l-4 34c-8 10-92 10-100 0z"/>`, bob: `<path fill="${d}" d="M103 122C98 54 222 54 217 122l5 62c-6 14-24 14-30 6h-64c-6 8-24 8-30-6z"/>`,
    long: `<path fill="${d}" d="M102 120C96 52 224 52 218 120l18 206c-6 16-26 18-36 8h-80c-10 10-30 8-36-8z"/>`, pony: `<path fill="${d}" d="M106 128C98 58 222 58 214 128l-4 30c-8 10-92 10-100 0z"/><path fill="${c}" d="M200 82c48-4 72 48 60 118-3 24-10 42-18 46-8 0-6-12-6-24 2-52-6-86-40-106z"/>`,
    bun: `<circle cx="160" cy="58" r="25" fill="${c}"/><path fill="${d}" d="M106 128C98 60 222 60 214 128l-4 26c-8 8-92 8-100 0z"/>`, curl: `<g fill="${d}"><circle cx="108" cy="118" r="24"/><circle cx="104" cy="152" r="21"/><circle cx="212" cy="118" r="24"/><circle cx="216" cy="152" r="21"/><circle cx="116" cy="180" r="18"/><circle cx="204" cy="180" r="18"/><circle cx="160" cy="84" r="44"/></g>`
  }[h] || '';
}
function frontHair(h, c) {
  const top = `<path fill="${c}" d="M108 126C102 66 218 66 212 126c-4-14-10-24-20-34-14 16-40 22-62 22-10 0-18 4-22 12z"/>`, bangs = `<path fill="${c}" d="M107 128C100 64 220 64 213 128c-2-8-4-12-8-16-30 6-60 6-90 0-4 4-6 8-8 16z"/>`;
  const side = `<path fill="${c}" d="M107 134C98 62 222 62 213 134c-4-20-14-34-32-44-24 10-52 20-62 26-6 4-10 10-12 18z"/>`, shine = `<path d="M138 92c13-5 31-5 44 0" fill="none" stroke="${light(c, 0.35)}" stroke-width="4" stroke-linecap="round" opacity=".45"/>`;
  return ({ short: top, bob: bangs, long: side + `<path fill="${c}" d="M107 130c-6 26-6 58-2 84 6 0 10-30 11-60zM213 130c6 26 6 58 2 84-6 0-10-30-11-60z"/>`, pony: side, bun: bangs + `<path fill="${c}" d="M108 126c-4 16-4 32 0 44 6-4 8-24 8-40zM212 126c4 16 4 32 0 44-6-4-8-24-8-40z"/>`, curl: `<g fill="${c}"><circle cx="126" cy="92" r="19"/><circle cx="152" cy="82" r="21"/><circle cx="180" cy="84" r="20"/><circle cx="202" cy="100" r="16"/><circle cx="112" cy="110" r="14"/></g>` }[h] || top) + (h === 'curl' ? '' : shine);
}
function face(mood, eye) {
  const line = '#3d322c', e = (x, rx = 5.4, ry = 7.6) => `<ellipse cx="${x}" cy="138" rx="${rx}" ry="${ry}" fill="${eye}"/><ellipse cx="${x}" cy="140" rx="${rx * 0.55}" ry="${ry * 0.6}" fill="${dark(eye, 0.5)}"/><circle cx="${x + 1.8}" cy="134.6" r="1.8" fill="#fff"/>`, open = e(139) + e(181);
  const lid = `<path d="M131 132q8-6 16 0M173 132q8-6 16 0" stroke="${line}" stroke-width="2.6"/>`, shut = `<path d="M131 140q8-9 16 0M173 140q8-9 16 0" stroke="${line}" stroke-width="3"/>`, brow = (d) => `<path d="${d}" stroke="${line}" stroke-width="2.6" opacity=".75"/>`, mouth = (d, w = 2.6) => `<path d="${d}" stroke="${line}" stroke-width="${w}"/>`, blush = (o) => `<g fill="#e88f86" opacity="${o}" stroke="none"><ellipse cx="128" cy="154" rx="8" ry="4.4"/><ellipse cx="192" cy="154" rx="8" ry="4.4"/></g>`;
  const flat = 'M131 121q8-4 16-1M173 120q8-3 16 1';
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${{
    calm: open + lid + brow(flat) + mouth('M153 164q7 3 14 0'), smile: open + lid + brow('M131 119q8-5 16-1M173 118q8-4 16 1') + mouth('M150 161q10 10 20 0') + blush(0.32),
    laugh: shut + brow('M131 118q8-5 16-1M173 117q8-4 16 1') + `<path d="M148 158h24c0 12-6 18-12 18s-12-6-12-18z" fill="#a5463f"/><path d="M153 170q7-4 14 0-3 6-7 6t-7-6z" fill="#e88f86"/>` + blush(0.4),
    angry: open + `<path d="M130 130l17 4M190 130l-17 4" stroke="${line}" stroke-width="3"/>` + brow('M130 116l17 8M190 116l-17 8') + mouth('M152 167q8-6 16 0'), sad: open + lid + brow('M131 124q8-7 15-9M189 124q-8-7-15-9') + mouth('M152 168q8-6 16 0') + `<path d="M189 148c4 7 5 10 1 12-5 1-6-4-1-12z" fill="#9cc8e6"/>`,
    shock: `<g><circle cx="139" cy="138" r="9.5" fill="#fff" stroke="${line}" stroke-width="2"/><circle cx="181" cy="138" r="9.5" fill="#fff" stroke="${line}" stroke-width="2"/><circle cx="139" cy="138" r="3.6" fill="${eye}"/><circle cx="181" cy="138" r="3.6" fill="${eye}"/></g>` + brow('M130 113q9-7 17-3M173 110q8-4 17 3') + `<ellipse cx="160" cy="167" rx="6" ry="8" fill="#a5463f"/>`,
    shy: `<g transform="translate(-3 1)">${open}</g>` + lid + brow('M131 121q8-6 15-6M189 121q-8-6-15-6') + mouth('M154 165q4-3 7 0t6 0') + blush(0.6)
  }[mood] || open}</g>`;
}
function body({ wear, color: c, shirt, skin }) {
  const d = dark(c), deep = dark(c, 0.32), arm = (x) => `<path fill="${c}" d="M${160 - x * 60} 224c-${x > 0 ? '' : '-'}12 14-${x > 0 ? '' : '-'}20 70-${x > 0 ? '' : '-'}22 126 0 12 ${x * 16} 14 ${x * 19} 3l${x * 21}-82z"/>`;
  const hands = `<circle cx="84" cy="360" r="10" fill="${skin}"/><circle cx="236" cy="360" r="10" fill="${skin}"/>`, arms = `<path fill="${d}" d="M100 226c-14 16-22 74-25 124 0 13 17 15 20 3l24-88zM220 226c14 16 22 74 25 124 0 13-17 15-20 3l-24-88z"/>` + hands;
  const shoes = `<path fill="${deep}" d="M124 546h32v14c0 6-40 6-44 0 0-6 4-11 12-14zM164 546h32c8 3 12 8 12 14-4 6-44 6-44 0z"/>`, pants = `<path fill="${dark(shirt, 0.62)}" d="M108 340h104l-8 210h-36l-8-150-8 150h-36z"/>`, collar = `<path fill="${shirt}" d="M136 200l24 20 24-20 4 4-28 62-28-62z"/>`;
  return {
    coat: `<path fill="${dark(shirt, 0.6)}" d="M126 440h30v110h-30zM164 440h30v110h-30z"/>${shoes}${arms}<path fill="${c}" d="M132 202c-22 4-34 16-37 36L78 462c28 12 136 12 164 0l-17-224c-3-20-15-32-37-36l-28 18z"/><path fill="${d}" d="M158 262h4v206h-4z"/>${collar}<path fill="${light(c, 0.12)}" d="M132 202l28 62-14 10-24-66zM188 202l-28 62 14 10 24-66z"/><g fill="${deep}"><circle cx="170" cy="300" r="3.4"/><circle cx="170" cy="340" r="3.4"/><circle cx="170" cy="380" r="3.4"/></g>`,
    uniform: `<path fill="${skin}" d="M126 420h26v80h-26zM168 420h26v80h-26z"/><path fill="${shirt}" d="M125 486h28v64h-28zM167 486h28v64h-28z"/>${shoes}${arms}<path fill="${dark(c, 0.3)}" d="M106 336h108l22 100c-24 12-128 12-152 0z"/><path d="M130 344l-12 96M150 344l-4 100M170 344l4 100M190 344l12 96" stroke="${deep}" stroke-width="2" opacity=".5"/><path fill="${c}" d="M132 202c-20 4-31 16-33 36l4 108c20 6 94 6 114 0l4-108c-2-20-13-32-33-36l-28 18z"/>${collar}<path fill="#b8483f" d="M154 226h12l6 44-12 14-12-14z"/>`,
    robe: `${shoes}<path fill="${c}" d="M132 202c-22 4-34 16-37 36L64 548c30 14 162 14 192 0l-31-310c-3-20-15-32-37-36l-28 18z"/><path fill="${d}" d="M160 220l-10 340h20zM100 226c-22 30-36 90-38 134 8 12 30 14 38 2l22-84zM220 226c22 30 36 90 38 134-8 12-30 14-38 2l-22-84z"/>${hands}${collar}<path fill="${shirt}" d="M99 300c30 10 92 10 122 0l1 18c-30 10-94 10-124 0z"/>`,
    hood: `${pants}${shoes}<path fill="${d}" d="M116 204c0-24 88-24 88 0 0 24-20 36-44 36s-44-12-44-36z"/>${arms}<path fill="${c}" d="M130 206c-20 4-32 14-34 34l2 124c20 8 104 8 124 0l2-124c-2-20-14-30-34-34-6 14-18 22-30 22s-24-8-30-22z"/><path fill="${d}" d="M122 312h76l10 38h-96z"/><path d="M148 230v32M172 230v32" stroke="${shirt}" stroke-width="3" stroke-linecap="round"/>`
  }[wear] || '';
}
const EXTRA = {
  glasses: (f) => `<g fill="none" stroke="${dark(f.color, 0.5)}" stroke-width="2.6"><circle cx="139" cy="139" r="14"/><circle cx="181" cy="139" r="14"/><path d="M153 138q7-4 14 0"/></g>`,
  scarf: (f) => `<path fill="${mix(f.color, '#c9553f', 0.72)}" d="M122 196c12 16 64 16 76 0 8 6 8 22 0 28-20 12-56 12-76 0-8-6-8-22 0-28z"/><path fill="${mix(f.color, '#a93f2e', 0.78)}" d="M178 222l26-4 10 92c-8 5-20 5-26 0z"/>`,
  cap: (f) => `<path fill="${dark(f.color, 0.1)}" d="M106 104C104 50 216 50 214 104c-30-10-78-10-108 0z"/><path fill="${dark(f.color, 0.36)}" d="M104 106c34-12 78-12 112 0 6 8-4 10-14 8-28-6-56-6-84 0-10 2-20 0-14-8z"/>`,
  bag: (f) => `<path d="M120 208l84 126" stroke="${mix(f.color, '#7a5230', 0.7)}" stroke-width="9"/><path fill="${mix(f.color, '#8f6238', 0.72)}" d="M184 326h56c6 0 9 4 9 9v46c0 6-4 9-9 9h-56c-5 0-9-3-9-9v-46c0-5 4-9 9-9z"/><path fill="${mix(f.color, '#6d4826', 0.72)}" d="M175 334h74v18c-20 10-54 10-74 0z"/>`
};
export function figureSvg(raw = {}, { mood = 'calm', crop = 'full' } = {}) {
  const f = { ...BASE, ...raw }, skin = hex(f.skin, BASE.skin), hair = hex(f.hairColor, BASE.hairColor), o = { ...f, skin, color: hex(f.color, BASE.color), shirt: hex(f.shirt, BASE.shirt) }, worn = EXTRA[f.extra]?.(o) || '', low = f.extra === 'bag' || f.extra === 'scarf';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW[crop] || VIEW.full}">${backHair(f.hair, hair)}${body(o)}<path fill="${dark(skin, 0.12)}" d="M145 172h30v32c-8 14-22 14-30 0z"/>${low ? worn : ''}<ellipse cx="112" cy="140" rx="7" ry="11" fill="${dark(skin, 0.06)}"/><ellipse cx="208" cy="140" rx="7" ry="11" fill="${dark(skin, 0.06)}"/><path fill="${skin}" d="M113 122c0-52 94-52 94 0 0 38-22 68-47 68s-47-30-47-68z"/>${face(mood, hex(f.eye, BASE.eye))}${frontHair(f.hair, hair)}${low ? '' : worn}</svg>`;
}
export const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
