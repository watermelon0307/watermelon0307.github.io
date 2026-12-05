// 衣櫃更衣間的背景（os/closet/*.svg）：白天／夜晚的房間（落地窗＋城市）、左邊的掛衣架、右邊的橄欖樹盆栽。
// 用法：node os/closet/gen-scene.mjs   （寫到同一個資料夾）
// 全部是程式畫的向量圖（固定亂數種子，每次產生的結果一樣），不用外部圖片；改顏色、位置改這裡再重跑。
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = process.argv[2] || dirname(fileURLToPath(import.meta.url));

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const r1 = (n) => Math.round(n * 10) / 10;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const shade = (h, k) => '#' + hex(h).map((v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0')).join('');

// ---------- 房間：1600×1000，窗台在 y=600 ----------
const W = 1600, H = 1000, SILL = 600, TOP = 46, WL = 70, WR = 1410;   // 窗洞
const MULL = [70, 352, 626, 974, 1248, 1410];                         // 直向窗框（中間兩根夾住人物）

// 一排樓：回傳每棟的外框（d）、受光面（左）與背光面（右）
function skyline(seed, base, minH, maxH, minW, maxW, x0, x1, gap) {
  const R = rng(seed), out = [];
  let x = x0;
  while (x < x1) {
    const w = minW + R() * (maxW - minW), h = minH + Math.pow(R(), 1.5) * (maxH - minH);
    const top = base - h, kind = R();
    let d = 'M' + r1(x) + ' ' + base + 'V' + r1(top);
    if (kind < 0.16 && w > 26) { const s = w * 0.2, t2 = top - Math.min(40, h * 0.12); d += 'H' + r1(x + s) + 'V' + r1(t2) + 'H' + r1(x + w - s) + 'V' + r1(top) + 'H' + r1(x + w); }
    else if (kind < 0.28) { const m = x + w * (0.3 + R() * 0.4); d += 'H' + r1(m - 1.2) + 'V' + r1(top - 14 - R() * 34) + 'H' + r1(m + 1.2) + 'V' + r1(top) + 'H' + r1(x + w); }
    else if (kind < 0.34) d += 'L' + r1(x + w) + ' ' + r1(top + w * 0.3);
    else d += 'H' + r1(x + w);
    d += 'V' + base + 'Z';
    out.push({ d, x, w, top, h, base, side: 'M' + r1(x + w * 0.62) + ' ' + base + 'V' + r1(top + (kind >= 0.28 && kind < 0.34 ? w * 0.22 : 0)) + 'H' + r1(x + w) + 'V' + base + 'Z', lit: R() });
    x += w + (gap ? R() * gap : 0) - (R() < 0.35 ? R() * 5 : 0);
  }
  return out;
}

function room(night) {
  const C = night ? {
    wall: ['#24272F', '#1B1D23'], ceil: '#18191E', sky: ['#080D1D', '#141B34', '#262A47', '#4B3B55'], glow: '#D39478',
    layers: ['#2B3150', '#222944', '#1A2038', '#141A2D'], river: ['#2A2A45', '#151931'], haze: '#3A3150',
    frame: '#0B0C10', floor: ['#2A2B31', '#1C1D22', '#131418'], refl: '#E9C28E', pillar: ['#2A2B31', '#1E1F24'], win: '#FFD69C', win2: '#A9C8FF'
  } : {
    wall: ['#E7E4DF', '#DAD6D0'], ceil: '#EEECE8', sky: ['#AFC0D0', '#C9D5E0', '#DFE6EB', '#EDF0F1'], glow: '#FFFFFF',
    layers: ['#CBD4DD', '#B5C1CC', '#9EABB8', '#8693A1'], river: ['#D5DDE3', '#BFCAD3'], haze: '#E8ECEF',
    frame: '#2A2D32', floor: ['#DADAD8', '#CBCBC9', '#BBBBB9'], refl: '#FFFFFF', pillar: ['#DAD5CE', '#CCC6BE'], win: '#FFFFFF', win2: '#E6EEF5'
  };
  const P = [];
  P.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMax slice">');
  P.push('<defs>');
  P.push('<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.sky[0] + '"/><stop offset=".45" stop-color="' + C.sky[1] + '"/><stop offset=".8" stop-color="' + C.sky[2] + '"/><stop offset="1" stop-color="' + C.sky[3] + '"/></linearGradient>');
  P.push('<radialGradient id="sun" cx=".64" cy=".72" r=".6"><stop offset="0" stop-color="' + C.glow + '" stop-opacity="' + (night ? '.3' : '.7') + '"/><stop offset="1" stop-color="' + C.glow + '" stop-opacity="0"/></radialGradient>');
  P.push('<linearGradient id="hz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.haze + '" stop-opacity="0"/><stop offset="1" stop-color="' + C.haze + '" stop-opacity="' + (night ? '.5' : '.85') + '"/></linearGradient>');
  P.push('<linearGradient id="riv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.river[0] + '"/><stop offset="1" stop-color="' + C.river[1] + '"/></linearGradient>');
  P.push('<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.wall[0] + '"/><stop offset="1" stop-color="' + C.wall[1] + '"/></linearGradient>');
  P.push('<linearGradient id="pil" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + C.pillar[1] + '"/><stop offset=".2" stop-color="' + C.pillar[0] + '"/><stop offset="1" stop-color="' + C.pillar[1] + '"/></linearGradient>');
  P.push('<linearGradient id="flr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.floor[0] + '"/><stop offset=".5" stop-color="' + C.floor[1] + '"/><stop offset="1" stop-color="' + C.floor[2] + '"/></linearGradient>');
  P.push('<linearGradient id="rf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.refl + '" stop-opacity="' + (night ? '.12' : '.5') + '"/><stop offset=".6" stop-color="' + C.refl + '" stop-opacity="' + (night ? '.03' : '.12') + '"/><stop offset="1" stop-color="' + C.refl + '" stop-opacity="0"/></linearGradient>');
  P.push('<linearGradient id="rd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="' + (night ? '.28' : '.09') + '"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>');
  P.push('<radialGradient id="pool" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="' + (night ? C.refl : '#FFFFFF') + '" stop-opacity="' + (night ? '.07' : '.28') + '"/><stop offset="1" stop-color="' + (night ? C.refl : '#FFFFFF') + '" stop-opacity="0"/></radialGradient>');
  // 樓的窗格：白天是淡淡的樓層線與直框（玻璃帷幕），晚上是一格一格點亮的窗（三種排法輪流用，不會一眼看出重複）
  if (!night) {
    P.push('<pattern id="w0" width="9" height="7" patternUnits="userSpaceOnUse"><rect width="9" height="1" fill="#FFFFFF" opacity=".32"/><rect width="1" height="7" fill="#FFFFFF" opacity=".12"/></pattern>');
    P.push('<pattern id="w1" width="6" height="9" patternUnits="userSpaceOnUse"><rect width="6" height="1.2" fill="#FFFFFF" opacity=".26"/></pattern>');
    P.push('<pattern id="w2" width="12" height="6" patternUnits="userSpaceOnUse"><rect width="5" height="6" fill="#FFFFFF" opacity=".1"/><rect width="12" height=".8" fill="#FFFFFF" opacity=".3"/></pattern>');
  } else {
    [0, 1, 2].forEach((k) => {
      const R = rng(97 + k * 31), cw = [7, 6, 9][k], ch = [9, 8, 10][k], nx = 6, ny = 8;
      let cells = '';
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        if (R() < [0.34, 0.26, 0.4][k]) cells += '<rect x="' + (x * cw + 1.5) + '" y="' + (y * ch + 2) + '" width="' + (cw - 3.4) + '" height="' + (ch - 4.6) + '" fill="' + (R() < 0.82 ? C.win : C.win2) + '" opacity="' + (0.35 + R() * 0.6).toFixed(2) + '"/>';
      }
      P.push('<pattern id="w' + k + '" width="' + nx * cw + '" height="' + ny * ch + '" patternUnits="userSpaceOnUse">' + cells + '</pattern>');
    });
  }
  P.push('<clipPath id="win"><rect x="' + WL + '" y="' + TOP + '" width="' + (WR - WL) + '" height="' + (SILL - TOP) + '"/></clipPath>');
  P.push('</defs>');
  // 牆與天花板
  P.push('<rect width="' + W + '" height="' + SILL + '" fill="url(#wall)"/>');
  P.push('<rect width="' + W + '" height="' + TOP + '" fill="' + C.ceil + '"/>');
  P.push('<rect y="' + (TOP - 2) + '" width="' + W + '" height="2" fill="#000" opacity="' + (night ? '.3' : '.06') + '"/>');
  // 窗外：天空 → 四層樓（越遠越淡）→ 河 → 前景的低樓
  P.push('<g clip-path="url(#win)">');
  P.push('<rect x="' + WL + '" y="' + TOP + '" width="' + (WR - WL) + '" height="' + (SILL - TOP) + '" fill="url(#sky)"/>');
  P.push('<rect x="' + WL + '" y="' + TOP + '" width="' + (WR - WL) + '" height="' + (SILL - TOP) + '" fill="url(#sun)"/>');
  const L = [
    skyline(11, 452, 30, 120, 16, 40, WL - 20, WR + 20, 6),
    skyline(23, 462, 60, 250, 20, 46, WL - 20, WR + 20, 10),
    skyline(37, 470, 40, 170, 26, 64, WL - 30, WR + 30, 4)
  ];
  L.forEach((row, i) => {
    const col = C.layers[i];
    P.push('<path d="' + row.map((b) => b.d).join('') + '" fill="' + col + '"/>');
    P.push('<path d="' + row.map((b) => b.side).join('') + '" fill="' + shade(col, night ? 0.82 : 0.93) + '"/>');
    if (i > 0) [0, 1, 2].forEach((k) => { const sel = row.filter((b) => b.h > 50 && Math.floor(b.lit * 3) === k); if (sel.length) P.push('<path d="' + sel.map((b) => b.d).join('') + '" fill="url(#w' + k + ')" opacity="' + (night ? (i === 1 ? '.75' : '1') : (i === 1 ? '.6' : '.85')) + '"/>'); });
    P.push('<rect x="' + WL + '" y="' + (row[0].base - 90) + '" width="' + (WR - WL) + '" height="90" fill="url(#hz)" opacity="' + (0.75 - i * 0.15) + '"/>');
  });
  // 河：遠方的水面＋幾道反光
  P.push('<rect x="' + WL + '" y="470" width="' + (WR - WL) + '" height="46" fill="url(#riv)"/>');
  const RR = rng(5);
  let glints = '';
  for (let i = 0; i < 34; i++) glints += 'M' + r1(WL + RR() * (WR - WL)) + ' ' + r1(476 + RR() * 36) + 'h' + r1(6 + RR() * 26);
  P.push('<path d="' + glints + '" stroke="' + (night ? C.win : '#FFFFFF') + '" stroke-width="1.3" opacity="' + (night ? '.3' : '.6') + '" stroke-linecap="round"/>');
  // 前景：河這一岸的樓，一直排到窗台（兩側高、中間低，人物後面留給遠景）
  const front = skyline(41, SILL, 30, 70, 34, 90, WL - 40, WR + 40, 2).map((b) => { const c = Math.abs(b.x + b.w / 2 - 800); return b; });
  const fl = skyline(43, SILL, 60, 150, 40, 100, WL - 40, 560, 4), fr = skyline(47, SILL, 60, 160, 40, 100, 1040, WR + 40, 4);
  [front, fl.concat(fr)].forEach((row, i) => {
    const col = i ? C.layers[3] : shade(C.layers[3], night ? 1.15 : 1.08);
    P.push('<path d="' + row.map((b) => b.d).join('') + '" fill="' + col + '"/>');
    P.push('<path d="' + row.map((b) => b.side).join('') + '" fill="' + shade(col, night ? 0.8 : 0.92) + '"/>');
    [0, 1, 2].forEach((k) => { const sel = row.filter((b) => Math.floor(b.lit * 3) === k); if (sel.length) P.push('<path d="' + sel.map((b) => b.d).join('') + '" fill="url(#w' + k + ')"/>'); });
  });
  P.push('<rect x="' + WL + '" y="' + (SILL - 60) + '" width="' + (WR - WL) + '" height="60" fill="url(#hz)" opacity=".35"/>');
  P.push('</g>');
  // 窗框：直框、上框、窗台
  let frm = '';
  MULL.forEach((x, i) => { const w = i === 0 || i === MULL.length - 1 ? 16 : 11; frm += '<rect x="' + (x - w / 2) + '" y="' + (TOP - 4) + '" width="' + w + '" height="' + (SILL - TOP + 8) + '"/>'; });
  frm += '<rect x="' + (WL - 8) + '" y="' + (TOP - 6) + '" width="' + (WR - WL + 16) + '" height="10"/>';
  frm += '<rect x="' + (WL - 8) + '" y="' + (SILL - 6) + '" width="' + (WR - WL + 16) + '" height="9"/>';
  P.push('<g fill="' + C.frame + '">' + frm + '</g>');
  P.push('<g fill="#FFFFFF" opacity="' + (night ? '.05' : '.16') + '">' + MULL.map((x) => '<rect x="' + (x - 4.5) + '" y="' + TOP + '" width="1.6" height="' + (SILL - TOP) + '"/>').join('') + '</g>');
  // 右邊的水泥柱、左邊一小段牆
  P.push('<rect x="' + (WR + 8) + '" y="0" width="' + (W - WR - 8) + '" height="' + SILL + '" fill="url(#pil)"/>');
  P.push('<rect x="' + (WR + 8) + '" y="0" width="4" height="' + SILL + '" fill="#000" opacity="' + (night ? '.3' : '.1') + '"/>');
  // 地板（拋光水泥）：窗的亮影往下淡掉、窗框的暗影、地上的一片光
  P.push('<rect y="' + SILL + '" width="' + W + '" height="' + (H - SILL) + '" fill="url(#flr)"/>');
  let refl = '', dark = '';
  for (let i = 0; i < MULL.length - 1; i++) {
    const a = MULL[i] + 9, b = MULL[i + 1] - 9, k = 0.22;
    refl += 'M' + a + ' ' + (SILL + 4) + 'H' + b + 'L' + r1(b + (b - 800) * k) + ' ' + (SILL + 300) + 'H' + r1(a + (a - 800) * k) + 'Z';
  }
  MULL.forEach((x) => { const w = 6, k = 0.22; dark += 'M' + (x - w) + ' ' + (SILL + 4) + 'H' + (x + w) + 'L' + r1(x + w * 1.6 + (x - 800) * k) + ' ' + (SILL + 300) + 'H' + r1(x - w * 1.6 + (x - 800) * k) + 'Z'; });
  P.push('<path d="' + refl + '" fill="url(#rf)"/>');
  P.push('<path d="' + dark + '" fill="url(#rd)"/>');
  P.push('<ellipse cx="820" cy="820" rx="560" ry="120" fill="url(#pool)"/>');
  P.push('<rect y="' + (SILL + 3) + '" width="' + W + '" height="3" fill="#000" opacity="' + (night ? '.35' : '.08') + '"/>');
  P.push('</svg>');
  return P.join('');
}

// ---------- 掛衣架（左邊；420×900，底部貼地） ----------
function rack(night) {
  const C = night
    ? { metal: '#0D0E12', hi: '#3A3C44', shadow: '.5', g: [['#45433F', '#2E2C2A'], ['#5E5850', '#45403A'], ['#1A1B1F', '#0F1013'], ['#545861', '#3A3E46'], ['#3A3F4A', '#2A2E37']] }
    : { metal: '#2A2C30', hi: '#8A8D94', shadow: '.16', g: [['#ECE6DB', '#D6CDBE'], ['#C8B293', '#AD967A'], ['#2A2B2F', '#17181B'], ['#F6F4F0', '#E0DDD7'], ['#9AA3AE', '#7F8895']] };
  const P = [];
  P.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 900">');
  P.push('<defs>' + C.g.map((g, i) => '<linearGradient id="g' + i + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + g[1] + '"/><stop offset=".38" stop-color="' + g[0] + '"/><stop offset=".7" stop-color="' + g[0] + '"/><stop offset="1" stop-color="' + g[1] + '"/></linearGradient>').join('') + '</defs>');
  P.push('<ellipse cx="210" cy="884" rx="210" ry="14" fill="#000" opacity="' + C.shadow + '"/>');
  P.push('<g fill="' + C.metal + '"><rect x="26" y="96" width="6" height="784"/><rect x="388" y="96" width="6" height="784"/><rect x="18" y="90" width="384" height="8" rx="4"/><rect x="4" y="874" width="50" height="7" rx="3.5"/><rect x="366" y="874" width="50" height="7" rx="3.5"/></g>');
  P.push('<rect x="22" y="91" width="376" height="2" fill="' + C.hi + '" opacity=".55"/>');
  // 衣服（由後往前）：每件是 肩線＋垂下的袖子＋衣身，衣架勾在橫桿上
  const hook = (x) => '<path d="M' + x + ' 104c0-8 8-9 8-17s-8-9-9-2" fill="none" stroke="' + C.metal + '" stroke-width="2.4" stroke-linecap="round"/>';
  const garment = (x, len, w, gi, o) => {
    const t = 112, L = x - w / 2, R = x + w / 2, sl = o.sleeve || len * 0.62, hem = t + len;
    let s = '<path d="M' + (x - 13) + ' ' + t + 'C' + (L + 10) + ' ' + (t + 3) + ' ' + (L - 2) + ' ' + (t + 12) + ' ' + (L - 6) + ' ' + (t + 30)
      + 'L' + (L - 12) + ' ' + (t + sl) + 'L' + (L + 4) + ' ' + (t + sl + 4) + 'L' + (L + 6) + ' ' + (t + 60)
      + 'L' + (L + (o.flare || 0) * -1) + ' ' + hem + 'L' + (R + (o.flare || 0)) + ' ' + hem + 'L' + (R - 6) + ' ' + (t + 60)
      + 'L' + (R - 4) + ' ' + (t + sl + 4) + 'L' + (R + 12) + ' ' + (t + sl) + 'L' + (R + 6) + ' ' + (t + 30)
      + 'C' + (R + 2) + ' ' + (t + 12) + ' ' + (R - 10) + ' ' + (t + 3) + ' ' + (x + 13) + ' ' + t + 'Z" fill="url(#g' + gi + ')"/>';
    s += '<path d="M' + (L + 6) + ' ' + (t + 62) + 'L' + (L + 6) + ' ' + (t + sl) + 'M' + (R - 6) + ' ' + (t + 62) + 'L' + (R - 6) + ' ' + (t + sl) + '" stroke="#000" stroke-opacity=".14" stroke-width="2"/>';
    if (o.lapel) s += '<path d="M' + (x - 13) + ' ' + t + 'L' + (x - 2) + ' ' + (t + o.lapel) + 'L' + (x + 13) + ' ' + t + 'M' + (x - 2) + ' ' + (t + o.lapel) + 'V' + hem + '" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="2"/>';
    if (o.knit) { let k = ''; for (let y = t + 20; y < hem - 6; y += 9) k += 'M' + (L + 8) + ' ' + y + 'H' + (R - 8); s += '<path d="' + k + '" stroke="#000" stroke-opacity=".05" stroke-width="1.4"/>'; }
    if (o.belt) s += '<rect x="' + (L + 4) + '" y="' + (t + len * 0.45) + '" width="' + (w - 8) + '" height="7" fill="#000" opacity=".12"/>';
    s += '<path d="M' + (x - 30) + ' ' + (t + 6) + 'L' + x + ' ' + (t - 6) + 'L' + (x + 30) + ' ' + (t + 6) + '" fill="none" stroke="' + C.metal + '" stroke-width="2.6" stroke-linecap="round"/>';
    return hook(x) + s;
  };
  P.push(garment(112, 560, 112, 1, { lapel: 70, belt: 1, flare: 8 }));
  P.push(garment(200, 330, 96, 4, { knit: 1, sleeve: 220 }));
  P.push(garment(282, 360, 104, 2, { lapel: 90 }));
  P.push(garment(360, 300, 92, 3, { lapel: 30, sleeve: 200 }));
  P.push('</svg>');
  return P.join('');
}

// ---------- 橄欖樹盆栽（右邊；480×1000，底部貼地） ----------
function tree(night) {
  const C = night ? { pot: ['#3C3C41', '#26262B'], soil: '#111113', trunk: '#1F1C19', l: ['#2C382E', '#38473A', '#222B24', '#4E5D4C'], shadow: '.5', back: '#1E2620' }
    : { pot: ['#F3F1ED', '#D7D3CC'], soil: '#4A4038', trunk: '#5D5245', l: ['#7C8E75', '#92A388', '#66785F', '#B9C6AE'], shadow: '.15', back: '#A5B39A' };
  const R = rng(1234);
  const P = [];
  P.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 1000">');
  P.push('<defs><linearGradient id="pot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + C.pot[1] + '"/><stop offset=".42" stop-color="' + C.pot[0] + '"/><stop offset="1" stop-color="' + C.pot[1] + '"/></linearGradient></defs>');
  P.push('<ellipse cx="240" cy="986" rx="160" ry="12" fill="#000" opacity="' + C.shadow + '"/>');
  const tips = [[132, 420, 86], [348, 330, 92], [150, 236, 96], [316, 190, 92], [232, 120, 84], [236, 290, 104], [196, 360, 70], [292, 270, 72]];
  // 樹冠裡面淡淡的一層，讓葉子之間不會透太多
  P.push('<g fill="' + C.back + '" opacity="' + (night ? '.7' : '.35') + '">' + tips.map((t) => '<ellipse cx="' + t[0] + '" cy="' + t[1] + '" rx="' + r1(t[2] * 0.62) + '" ry="' + r1(t[2] * 0.48) + '"/>').join('') + '</g>');
  const br = ['M240 770C236 690 250 610 238 530C228 460 242 390 234 300C232 240 236 180 232 120', 'M238 560C206 520 176 470 132 420', 'M237 480C276 440 312 380 348 330', 'M235 400C210 340 186 290 150 236', 'M234 330C258 280 284 236 316 190', 'M236 420C256 380 270 320 292 270'];
  P.push('<g fill="none" stroke="' + C.trunk + '" stroke-linecap="round">' + br.map((d, i) => '<path d="' + d + '" stroke-width="' + (i === 0 ? 9 : 4.6) + '"/>').join('') + '</g>');
  // 葉子：細長的橄欖葉（兩段二次曲線），每片的方向大致朝外
  const groups = [[], [], [], []];
  tips.forEach((t) => {
    const n = Math.round(t[2] * 0.95);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, rr = Math.pow(R(), 0.55) * t[2];
      const x = t[0] + Math.cos(a) * rr, y = t[1] + Math.sin(a) * rr * 0.78;
      const ang = a + (R() - 0.5) * 1.3 + 0.4, len = 22 + R() * 16, wd = 3.4 + R() * 1.8;
      const ca = Math.cos(ang), sa = Math.sin(ang), ex = x + ca * len, ey = y + sa * len, mx = (x + ex) / 2, my = (y + ey) / 2;
      const q = Math.round, d = 'M' + q(x) + ' ' + q(y) + 'Q' + q(mx - sa * wd) + ' ' + q(my + ca * wd) + ' ' + q(ex) + ' ' + q(ey) + 'Q' + q(mx + sa * wd) + ' ' + q(my - ca * wd) + ' ' + q(x) + ' ' + q(y);
      groups[R() < 0.14 ? 3 : Math.floor(R() * 3)].push(d);
    }
  });
  groups.forEach((g, i) => P.push('<path fill="' + C.l[i] + '" d="' + g.join('') + '"/>'));
  P.push('<path d="M148 760H332L318 984H162Z" fill="url(#pot)"/>');
  P.push('<rect x="144" y="752" width="192" height="16" rx="3" fill="' + C.pot[0] + '"/>');
  P.push('<rect x="144" y="764" width="192" height="3" fill="#000" opacity=".06"/>');
  P.push('<ellipse cx="240" cy="760" rx="88" ry="5" fill="' + C.soil + '"/>');
  P.push('</svg>');
  return P.join('');
}

const files = { 'room-day.svg': room(false), 'room-night.svg': room(true), 'rack-day.svg': rack(false), 'rack-night.svg': rack(true), 'tree-day.svg': tree(false), 'tree-night.svg': tree(true) };
for (const [n, s] of Object.entries(files)) { writeFileSync(join(OUT, n), s + '\n'); console.log(n, s.length); }
