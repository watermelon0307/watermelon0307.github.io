#!/usr/bin/env node
/* 產生 os/skin/dream-<主題>.css（六個檔，只載正在用的那個）：手機跟著開場主題時（設定 › 外觀），主畫面、設定、聊天列表、底部面板用的材質。
   顏色只換 kit.css 的變數，所以每一頁都成立；材質（邊光、紋理、分隔、選中、開關）寫在共用的幾條規則裡，各主題只給自己的圖樣。
   只在系統配色是「霧」「夜」（或跟隨系統）、又沒有套用介面工作室的整套主題時才會用到（bridge.js 的 data-dmat）：自己挑過顏色的人不會被蓋掉。
   會捲動、會重複的東西不用模糊與濾鏡；圖樣都是幾百位元組的 SVG。
   node tools/skin/dream-skin.mjs --write   （不加 --write 只檢查：檔案是不是最新、字和底夠不夠清楚） */
import { readFileSync, writeFileSync } from 'node:fs';
const OUT = (id) => new URL(`../../os/skin/dream-${id}.css`, import.meta.url);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = (h, o) => `rgba(${rgb(h).join(',')},${o})`;
const lum = (h) => rgb(h).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
const cr = (x, y) => { const [p, q] = [lum(x), lum(y)].sort((m, n) => n - m); return (p + .05) / (q + .05); };
const svg = (w, h, s, extra = '') => `url("data:image/svg+xml,${(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'${extra}>${s}</svg>`).replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
const P = (d, st, o = 1, w = 1, f = 'none') => `<path d='${d}' fill='${f}' stroke='${st}' stroke-width='${w}' stroke-opacity='${o}'${f === 'none' ? '' : ` fill-opacity='${o}'`} stroke-linecap='round' stroke-linejoin='round'/>`;

/* 每個主題：[白天, 夜裡]。b1／b0 頁面底（上、下）；s 卡片實色；i／i2／i3 字；ac 主色；bt／bi 按鈕底與字；l 線；mw 主畫面白天的霧 */
const NAME = { abyss: '深藍夢境：深海月光、銀邊水線', vapor: '蒸氣波：棋盤地、粉與青的邊光', christmas: '聖誕夜：冷杉、金線縫邊', valentine: '情人節：緞面、花邊與小愛心', gothic: '哥德：石、鐵與酒紅，雙線細框', amethyst: '紫晶：晶面切角、兩側不同的光' };
const T = {
  abyss: { r: 26,
    d: { b1: '#F1F7FD', b0: '#DCE8F6', s: '#FFFFFF', i: '#182B45', i2: '#4C607C', i3: '#6C809B', ac: '#2C68AC', bt: '#A8CCF3', bi: '#0C2B52', l: '#2F5F98', mw: ['#A9C6EA', '#C9DCF2', '#E3EDF8', '#F3F8FD'], k: '#6FA3DC' },
    n: { b1: '#11233F', b0: '#081428', s: '#152A4A', i: '#E3EDFA', i2: '#A8BCD8', i3: '#8499B8', ac: '#93C6FA', bt: '#9CC8F6', bi: '#0A2244', l: '#A9CBF2', k: '#A9D4FF' } },
  vapor: { r: 22,
    d: { b1: '#FCF3FA', b0: '#ECDFF3', s: '#FFFCFE', i: '#3A2349', i2: '#6B5279', i3: '#8B7299', ac: '#91468C', bt: '#EBBEE0', bi: '#48194A', l: '#A26BB4', mw: ['#D9BFE6', '#EBCFE4', '#F6E3EE', '#FDF6FA'], k: '#C77FC9' },
    n: { b1: '#32244A', b0: '#1F152F', s: '#392A54', i: '#F6E8F4', i2: '#CDB6D6', i3: '#A78FB6', ac: '#F3B4DA', bt: '#EFB6DA', bi: '#42184A', l: '#E3B8EE', k: '#F3A9DD' } },
  christmas: { r: 20,
    d: { b1: '#FCF8F0', b0: '#EFE6D6', s: '#FFFDF8', i: '#2A3529', i2: '#5D6656', i3: '#7D8272', ac: '#2C6748', bt: '#C5DCC6', bi: '#15402B', l: '#A98A4E', mw: ['#D6D9C4', '#E8E5D3', '#F4EFE2', '#FCF9F2'], k: '#A98A4E' },
    n: { b1: '#17291F', b0: '#0C1712', s: '#1D3428', i: '#F0EADB', i2: '#C1BBA4', i3: '#98957F', ac: '#E5C78D', bt: '#E2C588', bi: '#2E2208', l: '#DDBF85', k: '#E5C78D' } },
  valentine: { r: 24,
    d: { b1: '#FFF6F4', b0: '#F8E2E1', s: '#FFFDFC', i: '#46212C', i2: '#7A525B', i3: '#97707A', ac: '#AE3658', bt: '#F4BFCB', bi: '#54142A', l: '#C06F83', mw: ['#EDC3C8', '#F5D6D6', '#FBE8E5', '#FFF8F6'], k: '#D98CA0' },
    n: { b1: '#3A1C24', b0: '#220F14', s: '#45232C', i: '#FBEBE8', i2: '#D8B5B7', i3: '#B18E92', ac: '#F5AFC0', bt: '#F0AFBE', bi: '#4A1022', l: '#EFB4C0', k: '#F0A9B9' } },
  gothic: { r: 10,
    d: { b1: '#F4F1F0', b0: '#E1DBDB', s: '#FCFAF9', i: '#2A2023', i2: '#5F5256', i3: '#7F7276', ac: '#831B34', bt: '#DCC4C9', bi: '#430D1A', l: '#6E4A52', mw: ['#C9C1C2', '#DCD5D5', '#ECE7E6', '#F6F3F2'], k: '#8A5F68' },
    n: { b1: '#1E161A', b0: '#0E090B', s: '#271C21', i: '#EFE7E4', i2: '#BDB0B2', i3: '#938588', ac: '#E097A8', bt: '#D9A0AD', bi: '#360914', l: '#CDBDC0', k: '#C9B9BC' } },
  amethyst: { r: 18,
    d: { b1: '#F8F5FE', b0: '#E5DDF6', s: '#FEFDFF', i: '#2B2043', i2: '#5F5279', i3: '#7F729A', ac: '#6B42B4', bt: '#D2C0F6', bi: '#2E1762', l: '#7A58B8', mw: ['#C9B9EA', '#DCD0F2', '#ECE5F8', '#F9F6FE'], k: '#A283DC' },
    n: { b1: '#271C40', b0: '#140D24', s: '#2F224D', i: '#EFE9FB', i2: '#BDAFD8', i3: '#968AB4', ac: '#CDB4FF', bt: '#CBB2FA', bi: '#28125A', l: '#C6B0F4', k: '#CDB4FF' } }
};
/* 圖樣：top＝貼在卡片上緣（橫向重複）；tex＝卡片右下角的淡紋；sep＝列與列之間；bg＝整頁的底紋 */
const ART = {
  abyss: (c, n) => ({
    top: [svg(160, 7, P('M0 4q20-4 40 0t40 0 40 0 40 0', c.k, n ? .62 : .5, 1.2) + P('M0 6q20-3 40 0t40 0 40 0 40 0', c.k, n ? .22 : .2, .8)), '160px 7px repeat-x', 'left top'],
    tex: [svg(150, 110, [0, 1, 2, 3, 4].map((i) => `<ellipse cx='116' cy='92' rx='${22 + i * 21}' ry='${8 + i * 9}' fill='none' stroke='${c.k}' stroke-width='1' stroke-opacity='${(n ? .26 : .24) - i * .043}'/>`).join('')), '150px 110px no-repeat', 'right bottom'],
    sep: [`linear-gradient(90deg,${a(c.l, .34)},${a(c.l, .16)} 46%,transparent)`, 1] }),
  vapor: (c, n) => ({
    top: [`linear-gradient(90deg,${n ? '#FF9AD2' : '#F0A2D6'},${n ? '#B79CFF' : '#C2A6F2'} 48%,${n ? '#7FE3EC' : '#8ADBE6'})`, '100% 2px no-repeat', 'left top'],
    tex: [svg(168, 84, (() => { let s = ''; for (let r = 0; r < 5; r++) { const y0 = 20 + 64 * (r / 5) ** 1.6, y1 = 20 + 64 * ((r + 1) / 5) ** 1.6; for (let k = -6; k < 8; k++) if ((k + r) % 2 === 0) { const X = (u, y) => (112 + u * (7 + (y - 20) * .36)).toFixed(1); s += `<path d='M${X(k, y0)} ${y0.toFixed(1)}H${X(k + 1, y0)}L${X(k + 1, y1)} ${y1.toFixed(1)}H${X(k, y1)}z' fill='${c.k}' fill-opacity='${((n ? .05 : .045) + r * .022).toFixed(3)}'/>`; } } return s; })()), '168px 84px no-repeat', 'right bottom'],
    sep: [`linear-gradient(90deg,${a(n ? '#FF9AD2' : '#DB7FC0', .5)},${a(c.l, .26)} 40%,${a(n ? '#7FE3EC' : '#5DBCCB', .42)})`, 1] }),
  christmas: (c, n) => { const g = n ? '#5E9A76' : '#3F7D59', b = n ? '#E0606A' : '#B93240'; let s = P('M72 6C54 9 34 19 20 36', n ? '#8B6B46' : '#7A5A38', .9, 1.4); for (let i = 0; i < 13; i++) { const t = i / 12, x = 72 - 52 * t, y = 6 + 30 * t ** 1.5, L = 11 - t * 3.4; s += P(`M${x.toFixed(1)} ${y.toFixed(1)}l${(-L * .95).toFixed(1)} ${(-L * .25).toFixed(1)}M${x.toFixed(1)} ${y.toFixed(1)}l${(-L * .12).toFixed(1)} ${(L * .95).toFixed(1)}`, g, .92, 1.5); } s += [[58, 15], [63, 21], [54, 22]].map(([x, y]) => `<circle cx='${x}' cy='${y}' r='3.1' fill='${b}'/><circle cx='${x - 1}' cy='${y - 1.1}' r='.9' fill='#fff' fill-opacity='.7'/>`).join('');
    return { top: [svg(12, 8, P('M2 5.5h7', c.k, n ? .7 : .75, 1.3)), '12px 8px repeat-x', 'left 0 top 2px'], sprig: [svg(76, 44, s), '62px 36px no-repeat', 'right 0 top 0'],
      tex: [svg(18, 14, P('M1 3l4 5 4-5M9 3l4 5 4-5', c.k, n ? .075 : .10, 1.6)), '18px 14px', 'left top'],
      sep: [svg(12, 2, P('M2 1h6', c.k, n ? .55 : .6, 1.2)), 2] }; },
  valentine: (c, n) => { const h = 'M8 12.2C4.6 9.6 3 7.9 3 5.9A2.6 2.6 0 0 1 8 5a2.6 2.6 0 0 1 5 .9c0 2-1.6 3.7-5 6.3z';
    return { top: [svg(16, 10, `<path d='M0 0h16v2.4a8 6.6 0 0 1-16 0z' fill='${c.k}' fill-opacity='${n ? .30 : .26}'/><circle cx='8' cy='4' r='1.3' fill='${c.s}' fill-opacity='.95'/><path d='M0 2.4a8 6.6 0 0 0 16 0' fill='none' stroke='${c.k}' stroke-opacity='.55' stroke-width='.8'/>`), '16px 10px repeat-x', 'left top'],
      tex: [svg(120, 90, P('M120 20C86 26 78 52 44 60S8 84 0 90M120 42C96 46 88 66 62 72S34 86 28 90', c.k, n ? .17 : .20, 8)), '120px 90px no-repeat', 'right bottom'],
      sep: [svg(16, 3, `<circle cx='4' cy='1.5' r='1.1' fill='${c.k}' fill-opacity='${n ? .6 : .7}'/><circle cx='12' cy='1.5' r='1.1' fill='${c.k}' fill-opacity='${n ? .34 : .4}'/>`), 3], heart: svg(16, 16, `<path d='${h}' fill='${c.ac}'/>`) }; },
  gothic: (c, n) => ({
    tex: [svg(44, 60, P('M22 4c5 7 12 9 12 17s-7 9-12 16c-5-7-12-8-12-16S17 11 22 4zM22 13c2 4 5 5 5 9s-3 5-5 8c-2-3-5-4-5-8s3-5 5-9zM0 34c5 7 12 9 12 17M44 34c-5 7-12 9-12 17M22 37v19', c.k, n ? .085 : .11, 1)), '44px 60px', 'center top'],
    sep: [svg(300, 7, P('M0 3.5h140M160 3.5h140', c.l, n ? .30 : .32, 1) + `<path d='M150 .4l5 3.1-5 3.1-5-3.1z' fill='${c.ac}' fill-opacity='.8'/>`, " preserveAspectRatio='xMidYMid slice'"), 7] }),
  amethyst: (c, n) => { const k = c.k, f = (d, o) => `<path d='${d}' fill='${k}' fill-opacity='${o}'/>`, m = n ? 1 : .95;
    return { top: [`linear-gradient(90deg,transparent,${a(n ? '#EBDDFF' : '#FFFFFF', n ? .62 : 1)} 22%,${a(k, .55)} 60%,transparent)`, '100% 1.5px no-repeat', 'left top'],
      tex: [svg(150, 104, f('M150 0v104H52z', .10 * m) + f('M150 30l-54 74H52z', .09 * m) + f('M150 30v74H96z', .16 * m) + f('M150 66l-30 38h30z', .16 * m) + P('M150 0L52 104M150 30L96 104M150 66l-30 38', n ? '#F2E8FF' : '#FFFFFF', n ? .30 : .95, 1)), '150px 104px no-repeat', 'right bottom'],
      sep: [`linear-gradient(90deg,transparent,${a(c.l, .42)} 14%,${a(c.l, .16)} 60%,transparent)`, 1] }; }
};
const SW = { abyss: ['linear-gradient(180deg,#1F5698,#4E93DD)', 'linear-gradient(180deg,#3E7FC6,#8CC4FF)'], vapor: ['linear-gradient(90deg,#B45FAE,#7E6BC9)', 'linear-gradient(90deg,#F08CC8,#8F9CF2)'], christmas: ['linear-gradient(180deg,#8E2130,#BC3A47)', 'linear-gradient(180deg,#96293A,#CF5560)'], valentine: ['linear-gradient(180deg,#A93154,#D9708C)', 'linear-gradient(180deg,#B04364,#EC96AA)'], gothic: ['linear-gradient(180deg,#4E0E1E,#8A2140)', 'linear-gradient(180deg,#5C1426,#A8435C)'], amethyst: ['linear-gradient(115deg,#5B34A4 0 46%,#8159CC 46% 70%,#A583E6 70%)', 'linear-gradient(115deg,#7049BC 0 46%,#9A74E4 46% 70%,#C6A9FF 70%)'] };
const bad = [];
const vars = (id, c, n) => {
  const A = ART[id](c, n), chk = (w, f, b, min) => { const v = cr(f, b); if (v < min) bad.push(`${id} ${n ? '夜' : '日'} ${w} ${v.toFixed(2)} < ${min}`); };
  chk('內文', c.i, c.b0, 7); chk('內文在卡片', c.i, c.s, 7); chk('次要字', c.i2, c.b0, 4.5); chk('次要字在卡片', c.i2, c.s, 4.5); chk('提示', c.i3, c.b0, 3); chk('主色字', c.ac, c.s, 4.5); chk('主色字在底', c.ac, c.b0, 4.5); chk('按鈕', c.bi, c.bt, 7);
  const img = [A.top].filter(Boolean), sh = n ? '0,0,0' : rgb(c.i).join(',');
  const edge = { abyss: `inset 0 0 0 1px ${n ? a('#C6DFFB', .15) : 'rgba(255,255,255,.95)'},inset 0 1.5px 0 ${n ? a('#DDEBFB', .26) : '#fff'}`, vapor: `inset 1.5px 0 0 ${a(n ? '#FF9AD2' : '#F0A2D6', n ? .36 : .5)},inset -1.5px 0 0 ${a(n ? '#7FE3EC' : '#8ADBE6', n ? .32 : .55)}`, christmas: `inset 0 0 0 1px ${a(c.k, n ? .30 : .34)}`, valentine: `inset 0 0 0 1px ${a(c.k, n ? .24 : .30)},inset 0 -10px 18px -14px ${a(c.k, .5)}`, gothic: `inset 0 0 0 1px ${a(c.k, n ? .42 : .5)},inset 0 0 0 4px ${c.s},inset 0 0 0 5px ${a(c.k, n ? .20 : .26)}`, amethyst: `inset 1px 1px 0 ${n ? a('#EFE3FF', .30) : '#fff'},inset -1px -1px 0 ${a(c.k, n ? .34 : .42)}` }[id];
  const o = {
    '--wk-bg0': c.b0, '--wk-bg1': c.b1, '--wk-bg2': c.s, '--wk-bg': `radial-gradient(90% 46% at 82% 0%,${a(c.k, n ? .20 : .26)},transparent 72%),linear-gradient(180deg,${c.b1},${c.b0})`,
    '--wk-surface': a(c.s, n ? .80 : .84), '--wk-surface-solid': c.s, '--wk-surface-solid-2': n ? c.b1 : c.b1, '--wk-surface-2': a(c.l, n ? .10 : .09), '--wk-line': a(c.l, n ? .15 : .14), '--wk-line-2': a(c.l, n ? .24 : .22), '--wk-glass': a(n ? c.b1 : c.s, n ? .86 : .78),
    '--wk-ink': c.i, '--wk-ink-2': c.i2, '--wk-ink-3': c.i3, '--wk-acc': c.ac, '--wk-acc-2': c.ac, '--wk-acc-fill': c.ac, '--wk-acc-soft': a(n ? c.bt : c.ac, n ? .17 : .12), '--wk-acc-ink': c.bi, '--wk-btn': c.bt, '--wk-btn-ink': c.bi, '--wk-acc-grad': `linear-gradient(${c.bt},${c.bt})`,
    '--wk-well': n ? 'rgba(0,0,0,.26)' : a(c.l, .11), '--wk-r': T[id].r + 'px', '--wk-edge': edge, '--wk-shadow': n ? '0 12px 30px -20px rgba(0,0,0,.6)' : `0 1px 2px -1px rgba(${sh},.16),0 14px 30px -22px rgba(${sh},.42)`,
    '--wk-btn-shadow': `inset 0 -4px 8px ${a(c.bi, n ? .26 : .16)},inset 0 1.5px 0 rgba(255,255,255,${n ? .5 : .82}),0 8px 16px -10px rgba(${sh},.5)`,
    '--dm-img': img.map((x) => x[0]).join(',') || 'none', '--dm-pos': img.map((x) => x[2] + ' / ' + x[1].replace(/ (no-repeat|repeat-x)$/, '')).join(',') || '0 0', '--dm-tex': A.tex[0],
    '--dm-sep': A.sep[0], '--dm-seph': A.sep[1] + 'px', '--dm-sw': SW[id][n ? 1 : 0], '--dm-k': a(c.k, n ? .55 : .7), '--dm-r': T[id].r + 'px',
    '--hw-acc': c.ac, '--hw-line': a(c.l, .16), '--hglass': a(c.s, n ? .5 : .6), '--htile': a(c.s, n ? .58 : .74)
  };
  if (!n) { const m = c.mw; Object.assign(o, { '--mw-a': a(c.k, .34), '--mw-b': a(m[0], .5), '--mw-0': m[0], '--mw-1': m[1], '--mw-2': m[2], '--mw-3': m[3] }); }
  delete o['--dm-img']; delete o['--dm-pos']; delete o['--dm-tex'];
  o['--dm-bg'] = img.concat([A.tex]).map((x) => `${x[0]} ${x[2]}/${x[1]}`).join(','); if (A.sprig) o['--dm-sheet'] = `${A.sprig[0]} ${A.sprig[2]}/${A.sprig[1]},` + o['--dm-bg']; o['--dm-dock'] = (A.top ? [A.top] : [A.tex]).map((x) => `${x[0]} ${x[2]}/${x[1]}`).join(',');
  return { o, hw: n ? rgb(c.s).join(',') : rgb(c.s).join(','), hi: c.i, hs: c.i2 };
};
const HEAD = `/* 手機跟著開場主題時的材質。這個檔是 tools/skin/dream-skin.mjs 產生的，要改請改那裡再 --write。
   只有「跟著開場主題」開著、系統配色是霧或夜、沒有套用整套主題時，bridge.js 才會載入（<html data-dmat="主題">）。 */
`;
const files = {};
for (const id of Object.keys(T)) {
  let css = HEAD + `/* ${NAME[id]} */\n`;
  const all = `html.wk[data-dmat="${id}"]`, wx = ':is(:not([data-chat-style]),[data-chat-style="warmth"])';
  for (const n of [0, 1]) {
    const v = vars(id, n ? T[id].n : T[id].d, n), p = all + (n ? '.wk-night' : ':not(.wk-night)'), h = n ? ':not(.lt)' : '.lt';
    css += `${p}{${Object.entries(v.o).map(([k, x]) => `${k}:${x}`).join(';')}}\n`;
    // 平板：畫面兩旁還有空，右上角的光往中間收，到欄邊就淡完，不會被切一刀
    css += `${p.replace('html.wk', 'html.wk.wos-wide')}{--wk-bg:${v.o['--wk-bg'].replace('90% 46% at 82% 0%', '66% 46% at 50% 0%')}}\n`;
    css += `${p} .hroot${h}{--hw-rgb:${v.hw};--hw-ink:${v.hi};--hw-sub:${v.hs}${n ? '' : `;--hink:${v.hi};--hsub:${v.hs}`};--hw-edge:var(--wk-edge);--hw-acc:var(--wk-acc);--hw-line:var(--wk-line)}\n`;
    css += `${p} .hroot${h} .gw[aria-hidden="true"]{background:var(--dm-dock),rgba(${v.hw},${n ? .62 : .7})}\n`;
  }
  css += `/* 卡片、列表、底部面板 */
${all} #stroot :is(.gc,.sh-grid,.sh-beta){background:var(--dm-bg),var(--wk-surface);border-radius:var(--dm-r)!important;box-shadow:var(--wk-edge),var(--wk-shadow)}
${all}${wx} .cs-on :is(.cs-list,.cs-group){background:var(--dm-bg),var(--wk-surface);border-radius:var(--dm-r);box-shadow:var(--wk-edge),var(--wk-shadow)}
${all}${wx} .cs-on>.wx-sheet .card{background:var(--dm-sheet,var(--dm-bg)),var(--wk-surface-solid);border-radius:calc(var(--dm-r) + 6px);box-shadow:var(--wk-edge),var(--wk-float-shadow)}
/* 列與列之間 */
${all} .sh-cat+.sh-cat::before,${all}${wx} .cs-row+.cs-row::before{height:var(--dm-seph);background:var(--dm-sep)}
${all} #stroot .gc>.dv{height:var(--dm-seph)!important;background:var(--dm-sep)!important}
/* 開關：主題自己的顏色，圓鈕留 kit 的凸起 */
${all} #stroot button[role="switch"][aria-checked="true"]{background:var(--dm-sw)!important}
/* 選中：分頁列與篩選的膠囊多一圈細邊 */
${all}${wx} .cs-on :is(.cs-chips,.cs-nav,.cs-seg)>.wk-cap{box-shadow:inset 0 0 0 1px var(--dm-k),inset 0 1.5px 0 rgba(255,255,255,.5)}
${all}${wx} .cs-nav[data-kind="float"]{box-shadow:inset 0 0 0 1px var(--wk-line-2),inset 0 1px 0 var(--dm-k),var(--wk-float-shadow)}
/* 主畫面的圖示底 */
${all} .hroot .tile{box-shadow:inset 0 0 0 1px var(--wk-line-2),inset 0 1px 0 var(--dm-k),0 6px 14px -10px rgba(0,0,0,.4)}
@media (prefers-contrast:more){${all} #stroot :is(.gc,.sh-grid,.sh-beta){background:var(--wk-surface-solid)}}
`;
  files[id] = css;
}
if (bad.length) { console.error('字和底不夠清楚：\n' + bad.join('\n')); process.exit(1); }
const size = Object.values(files).map((x) => (x.length / 1024).toFixed(1)).join('／') + 'KB';
if (process.argv.includes('--write')) { for (const id in files) writeFileSync(OUT(id), files[id]); console.log('寫好六個 os/skin/dream-*.css：' + size); }
else { for (const id in files) if (readFileSync(OUT(id), 'utf8') !== files[id]) { console.error(`os/skin/dream-${id}.css 不是最新的，請跑 node tools/skin/dream-skin.mjs --write`); process.exit(1); } console.log('✓ 六個開場主題的材質是最新的，內文、次要字、按鈕都看得清楚（' + size + '）'); }
