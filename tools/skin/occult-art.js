// 怪奇霓虹套裝的兩張原創背景（程式生成，不含任何現成作品的圖）：
//   os/art/occult/wall-home.svg  主畫面：仰角的城市、飛碟、黃綠光束、網點、膠片顆粒、色差錯位
//   os/art/occult/chat-bands.svg 聊天：四道斜切色帶（黃、萊姆、螢光綠、粉），每道一個抽象圖形
// 用法：node tools/skin/occult-art.js os/art/occult
'use strict';
const fs = require('fs'), path = require('path');
const out = process.argv[2] || 'os/art/occult';
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const f = (n) => Math.round(n * 10) / 10;
const INK = '#0B0B14';
function grain(w, h, n, cols) {
  let s = '';
  for (let i = 0; i < n; i++) { const c = cols[i % cols.length]; s += `<rect x="${f(rnd() * w)}" y="${f(rnd() * h)}" width="1.1" height="1.1" fill="${c[0]}" opacity="${c[1]}"/>`; }
  return `<g>${s}</g>`;
}
function spark(x, y, r, c, sw = 2.2) {
  const k = r * 0.22;
  return `<path d="M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z" fill="${c}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
}

// ---------- 主畫面 ----------
function home() {
  const W = 390, H = 844, cx = 195;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}" preserveAspectRatio="xMidYMid slice">`;
  s += `<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A0F9E"/><stop offset=".45" stop-color="#2030FF"/><stop offset=".8" stop-color="#3A22D8"/><stop offset="1" stop-color="#2A0F8C"/></linearGradient>
<radialGradient id="halo" cx=".5" cy=".24" r=".5"><stop offset="0" stop-color="#7DF9FF" stop-opacity=".55"/><stop offset=".5" stop-color="#3E6BFF" stop-opacity=".2"/><stop offset="1" stop-color="#2030FF" stop-opacity="0"/></radialGradient>
<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBFF8A" stop-opacity=".98"/><stop offset=".55" stop-color="#D9FF3D" stop-opacity=".82"/><stop offset="1" stop-color="#B6FF2E" stop-opacity=".12"/></linearGradient>
<linearGradient id="core" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".95"/><stop offset="1" stop-color="#FFFDB0" stop-opacity="0"/></linearGradient>
<pattern id="dots" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(18)"><circle cx="3.5" cy="3.5" r="1.25" fill="${INK}" opacity=".28"/></pattern>
<pattern id="dotsL" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(18)"><circle cx="4" cy="4" r="1.6" fill="#FFFFFF" opacity=".22"/></pattern>
<pattern id="dotsG" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-22)"><circle cx="3" cy="3" r="1.5" fill="#064D2A" opacity=".42"/></pattern>
<linearGradient id="fadeD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>
<mask id="mD"><rect width="${W}" height="${H}" fill="url(#fadeD)"/></mask>
</defs>`;
  s += `<rect width="${W}" height="${H}" fill="url(#sky)"/><rect width="${W}" height="${H}" fill="url(#halo)"/>`;
  // 從飛碟放射出去的速度線
  let rays = '';
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rnd() * 0.05, r0 = 150 + rnd() * 40, r1 = 900, w = 0.012 + rnd() * 0.02;
    const p = (r, aa) => `${f(cx + Math.cos(aa) * r)} ${f(190 + Math.sin(aa) * r)}`;
    rays += `<path d="M${p(r0, a)}L${p(r1, a - w)}L${p(r1, a + w)}Z" fill="#FFFFFF" opacity="${f(0.04 + rnd() * 0.08)}"/>`;
  }
  s += `<g>${rays}</g><rect width="${W}" height="${H}" fill="url(#dots)"/>`;
  // 建築：仰角，越高越往中間收
  function bld(x0, x1, top, lean, base, shade, side) {
    const y0 = H + 10, tx0 = x0 + lean, tx1 = x1 + lean, sw = side * 22;
    const face = `M${x0} ${y0}L${tx0} ${top}L${tx1} ${top}L${x1} ${y0}Z`;
    let g = `<path d="${face}" fill="${base}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/><path d="${face}" fill="url(#dotsG)"/>`;
    const sx0 = side > 0 ? x1 : x0, stx = side > 0 ? tx1 : tx0;
    g += `<path d="M${sx0} ${y0}L${stx} ${top}L${stx + sw * 0.55} ${top + 14}L${sx0 + sw} ${y0}Z" fill="${shade}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>`;
    const rows = Math.floor((y0 - top - 30) / 26), cols = Math.max(2, Math.floor((x1 - x0) / 17));
    for (let r = 0; r < rows; r++) {
      const y = top + r * 26 + 22, t = (y - top) / (y0 - top);
      const lx0 = tx0 + (x0 - tx0) * t, lx1 = tx1 + (x1 - tx1) * t, cw = (lx1 - lx0) / cols;
      for (let c = 0; c < cols; c++) {
        const lit = rnd() < 0.18, x = lx0 + c * cw + cw * 0.22;
        g += `<rect x="${f(x)}" y="${f(y)}" width="${f(cw * 0.52)}" height="11" fill="${lit ? '#FFF27A' : INK}" opacity="${lit ? 1 : 0.82}"/>`;
      }
    }
    return g;
  }
  s += bld(-40, 40, 300, 58, '#35F27A', '#0F9A4B', 1);
  s += bld(350, 430, 290, -58, '#35F27A', '#0F9A4B', -1);
  // 光束（在後排大樓前、前排大樓後）
  const beam = `M${cx - 46} 222L${cx - 168} ${H - 60}L${cx + 168} ${H - 60}L${cx + 46} 222Z`;
  s += `<path d="${beam}" fill="url(#beam)"/><path d="${beam}" fill="url(#dotsL)" opacity=".9"/>`;
  s += `<path d="M${cx - 18} 222L${cx - 70} ${H - 120}L${cx + 70} ${H - 120}L${cx + 18} 222Z" fill="url(#core)" opacity=".75"/>`;
  s += bld(30, 96, 430, 40, '#C6FF3D', '#5FA51A', 1);
  s += bld(294, 360, 420, -40, '#C6FF3D', '#5FA51A', -1);
  // 光束裡飄起來的東西：紙飛機、一隻靴子、星星
  s += `<g transform="translate(150 470) rotate(-18)"><path d="M0 0L46 -14L14 10Z" fill="#FFFFFF" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M14 10L18 22L24 4" fill="#E6E6F2" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/></g>`;
  s += `<g transform="translate(222 560) rotate(24)"><path d="M0 0h20v14h14a6 6 0 0 1 6 6v6H0Z" fill="#FF2E9A" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M0 26h40" stroke="${INK}" stroke-width="5"/><path d="M6 6h8M6 12h8" stroke="#FFFFFF" stroke-width="2"/></g>`;
  s += spark(196, 380, 10, '#FFFFFF') + spark(170, 640, 7, '#FF9CC6');
  // 地面
  const ground = `M-10 ${H - 92}Q${cx} ${H - 150} ${W + 10} ${H - 92}V${H + 10}H-10Z`;
  s += `<path d="${ground}" fill="#3B1EA8" stroke="${INK}" stroke-width="3.2"/><path d="${ground}" fill="url(#dots)"/>`;
  s += `<ellipse cx="${cx}" cy="${H - 96}" rx="150" ry="20" fill="#F4FF6A" opacity=".55"/>`;
  s += `<path d="M30 ${H - 40}l70 -26l10 20l-64 22Z" fill="#FF2E9A" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M300 ${H - 48}l64 18l-8 22l-62 -16Z" fill="#8A3CFF" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`;
  // 飛碟：先畫青、洋紅兩層錯位的外框，再畫本體
  function ufo(dx, dy, ink, body) {
    let g = `<g transform="translate(${dx} ${dy})">`;
    if (body) {
      g += `<ellipse cx="${cx}" cy="214" rx="58" ry="14" fill="#FFF56A" stroke="${INK}" stroke-width="3.2"/>`;
      g += `<path d="M${cx - 132} 190Q${cx} 120 ${cx + 132} 190Q${cx} 236 ${cx - 132} 190Z" fill="#17183A" stroke="${INK}" stroke-width="4"/>`;
      g += `<path d="M${cx - 132} 190Q${cx} 168 ${cx + 132} 190" fill="none" stroke="#FF2E9A" stroke-width="5"/>`;
      g += `<path d="M${cx - 110} 196Q${cx} 222 ${cx + 110} 196" fill="none" stroke="#2CE6FF" stroke-width="3" stroke-dasharray="10 8"/>`;
      g += `<path d="M${cx - 52} 160Q${cx - 46} 104 ${cx} 102Q${cx + 46} 104 ${cx + 52} 160Z" fill="#8A3CFF" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
      g += `<path d="M${cx - 30} 140Q${cx - 26} 116 ${cx - 6} 114" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity=".85"/>`;
      for (let i = 0; i < 7; i++) g += `<circle cx="${cx - 96 + i * 32}" cy="${188 - Math.abs(i - 3) * 2}" r="6" fill="${['#FFE45C', '#C6FF3D', '#FF2E9A'][i % 3]}" stroke="${INK}" stroke-width="2.4"/>`;
    } else {
      g += `<path d="M${cx - 132} 190Q${cx} 120 ${cx + 132} 190Q${cx} 236 ${cx - 132} 190Z" fill="none" stroke="${ink}" stroke-width="3"/><path d="M${cx - 52} 160Q${cx - 46} 104 ${cx} 102Q${cx + 46} 104 ${cx + 52} 160" fill="none" stroke="${ink}" stroke-width="3"/>`;
    }
    return g + '</g>';
  }
  s += ufo(-6, -2, '#2CE6FF', false) + ufo(6, 3, '#FF2E9A', false) + ufo(0, 0, '', true);
  [[40, 90, 9, '#FFE45C'], [340, 70, 12, '#FFFFFF'], [318, 300, 7, '#C6FF3D'], [64, 250, 6, '#FFFFFF'], [362, 520, 8, '#FF9CC6'], [24, 560, 6, '#FFE45C']].forEach((p) => { s += spark(p[0], p[1], p[2], p[3]); });
  s += `<rect width="${W}" height="${H}" fill="url(#dots)" mask="url(#mD)" opacity=".8"/>`;
  s += grain(W, H, 1500, [['#FFFFFF', 0.22], [INK, 0.25], ['#FF2E9A', 0.18], ['#2CE6FF', 0.18]]);
  // 漫畫分格的斜切黑邊
  s += `<path d="M${W - 120} -4L${W + 4} -4L${W + 4} 70Z" fill="${INK}"/><path d="M${W - 112} -4L${W + 4} 62" stroke="#FFE45C" stroke-width="3"/>`;
  s += `<path d="M-4 ${H - 30}L130 ${H + 4}L-4 ${H + 4}Z" fill="${INK}"/>`;
  return s + '</svg>';
}

// ---------- 聊天背景 ----------
function chat() {
  const W = 390, H = 844, N = 4, cut = 34, gut = 9;
  const bands = [['#FFD43B', '#B9860A', '#FF2E9A'], ['#D7FF6A', '#7FA41C', '#8A3CFF'], ['#7CFF3A', '#2E9A10', '#2CE6FF'], ['#FF9CC6', '#C2457B', '#2030FF']];
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}" preserveAspectRatio="xMidYMid slice"><defs>`;
  bands.forEach((b, i) => { s += `<pattern id="d${i}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(${i % 2 ? -24 : 20})"><circle cx="3.5" cy="3.5" r="1.45" fill="${b[1]}" opacity=".5"/></pattern>`; });
  for (let i = 0; i < N; i++) {
    const bh = H / N, y0 = i * bh + (i ? gut / 2 : -20), y1 = (i + 1) * bh - (i < N - 1 ? gut / 2 : -20);
    s += `<clipPath id="c${i}"><path d="M-10 ${y0 + cut}L${W + 10} ${y0}L${W + 10} ${y1}L-10 ${y1 + cut}Z"/></clipPath>`;
  }
  s += `</defs><rect width="${W}" height="${H}" fill="${INK}"/>`;
  const bh = H / N;
  for (let i = 0; i < N; i++) {
    const y0 = i * bh + (i ? gut / 2 : -20), y1 = (i + 1) * bh - (i < N - 1 ? gut / 2 : -20), b = bands[i];
    const d = `M-10 ${y0 + cut}L${W + 10} ${y0}L${W + 10} ${y1}L-10 ${y1 + cut}Z`, my = (y0 + y1) / 2 + cut / 2;
    s += `<path d="${d}" fill="${b[0]}"/><g clip-path="url(#c${i})"><rect y="${f(y0 - 10)}" width="${W}" height="${f(bh + 60)}" fill="url(#d${i})"/>`;
    if (i === 0) {   // 雷達同心圓＋一道白色弧線
      for (let k = 5; k >= 1; k--) s += `<circle cx="300" cy="${f(my)}" r="${k * 26}" fill="${k % 2 ? b[2] : b[0]}" stroke="${INK}" stroke-width="3"/>`;
      s += `<circle cx="300" cy="${f(my)}" r="12" fill="${INK}"/><circle cx="296" cy="${f(my - 4)}" r="4" fill="#FFFFFF"/>`;
      const arc = `M20 ${f(my + 40)}Q90 ${f(my - 60)} 170 ${f(my + 10)}`;
      s += `<path d="${arc}" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="${arc}" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>`;
    } else if (i === 1) {   // 甩動的流線
      for (let k = 0; k < 5; k++) {
        const yy = my - 70 + k * 30, p = `M-10 ${f(yy + 20)}C80 ${f(yy - 30)} 160 ${f(yy + 50)} ${W + 10} ${f(yy - 10)}`;
        s += `<path d="${p}" fill="none" stroke="${INK}" stroke-width="${k === 2 ? 22 : 10}" stroke-linecap="round"/><path d="${p}" fill="none" stroke="${k === 2 ? b[2] : '#FFFFFF'}" stroke-width="${k === 2 ? 15 : 4}" stroke-linecap="round"/>`;
      }
    } else if (i === 2) {   // 爆炸星＋閃電
      let pts = '';
      for (let k = 0; k < 22; k++) { const a = (k / 22) * Math.PI * 2, r = k % 2 ? 46 : 92; pts += `${f(96 + Math.cos(a) * r)} ${f(my + Math.sin(a) * r * 0.8)} `; }
      s += `<polygon points="${pts.trim()}" fill="${b[2]}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
      s += `<path d="M262 ${f(my - 80)}L230 ${f(my + 4)}L262 ${f(my)}L236 ${f(my + 86)}L320 ${f(my - 18)}L286 ${f(my - 10)}L316 ${f(my - 80)}Z" fill="#FF2E9A" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
    } else {   // 鋸齒＋漩渦
      let z = `M-10 ${f(my + 30)}`;
      for (let k = 0; k < 14; k++) z += `L${f(k * 30 + 5)} ${f(my + (k % 2 ? -26 : 30))}`;
      s += `<path d="${z}" fill="none" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/><path d="${z}" fill="none" stroke="${b[2]}" stroke-width="6" stroke-linejoin="round"/>`;
      let sp = '';
      for (let k = 0; k < 120; k++) { const a = k * 0.16, r = 4 + k * 0.62; sp += (k ? 'L' : 'M') + f(310 + Math.cos(a) * r) + ' ' + f(my - 40 + Math.sin(a) * r); }
      s += `<path d="${sp}" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="${sp}" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>`;
    }
    s += `<path d="${d}" fill="none" stroke="#2CE6FF" stroke-width="3" transform="translate(-3 -2)" opacity=".8"/><path d="${d}" fill="none" stroke="#FF2E9A" stroke-width="3" transform="translate(3 2)" opacity=".8"/>`;
    s += `</g><path d="${d}" fill="none" stroke="${INK}" stroke-width="4"/>`;
  }
  s += grain(W, H, 1300, [['#FFFFFF', 0.25], [INK, 0.22]]);
  return s + '</svg>';
}

fs.mkdirSync(out, { recursive: true });
seed = 7; fs.writeFileSync(path.join(out, 'wall-home.svg'), home());
seed = 11; fs.writeFileSync(path.join(out, 'chat-bands.svg'), chat());
console.log('ok');
