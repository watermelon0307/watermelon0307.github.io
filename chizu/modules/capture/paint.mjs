// 把標註畫出來：編輯畫面和存檔都用這一份，看到什麼就存成什麼。
import { inkOn } from '../../core/color.mjs';
import { newCanvas, canvasBlob } from '../../ocr/image.mjs';
import { unitOf, strokeOf, fontOf, badgeOf, blockOf, lengthOf, shift } from './marks.mjs';

const FACE = "'Inter', 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif",
  fontFor = (px, w = 600) => `${w} ${px}px ${FACE}`;
let pad;
const meter = () => (pad ||= newCanvas(8, 8).getContext('2d'));
/** 文字量好大小（點選和對齊要用） */
export function fitText(m, u) {
  const px = fontOf(m, u),
    g = meter(),
    lines = String(m.text).split('\n');
  g.font = fontFor(px);
  return {
    ...m,
    w: Math.max(px, ...lines.map((l) => g.measureText(l).width)) + (m.bg ? px * 0.9 : 0),
    h: lines.length * px * 1.34 + (m.bg ? px * 0.5 : 0),
  };
}
/** 字體是用到才下載的，畫之前先等它 */
export const fontsFor = (marks, u) =>
  Promise.all(
    marks
      .filter((m) => m.t === 'text' || m.t === 'step' || m.t === 'size')
      .map((m) => document.fonts?.load(fontFor(fontOf(m, u)), m.text || '0123456789px').catch(() => {})),
  );

// ---------- 馬賽克 ----------
// 每一格只留平均色，再混一點看不出來的亂數：單純的平均色有機會被反推回原本的字
const tiles = new WeakMap(),
  noise = (i) => ((Math.imul(i + 7, 2654435761) >>> 16) % 17) - 8;
export function blocksOf(src, m, u) {
  if (tiles.has(m)) return tiles.get(m);
  const k = blockOf(m, u),
    x = Math.max(0, Math.floor(m.x)),
    y = Math.max(0, Math.floor(m.y)),
    w = Math.min(src.width - x, Math.ceil(m.w)),
    h = Math.min(src.height - y, Math.ceil(m.h));
  if (w < 1 || h < 1) return null;
  const c = Math.max(1, Math.ceil(w / k)),
    r = Math.max(1, Math.ceil(h / k)),
    t = newCanvas(c, r),
    g = t.getContext('2d'),
    d = src.getContext('2d').getImageData(x, y, w, h).data,
    out = g.createImageData(c, r);
  for (let j = 0; j < r; j++)
    for (let i = 0; i < c; i++) {
      let R = 0,
        G = 0,
        B = 0,
        n = 0;
      for (let q = j * k; q < Math.min(h, (j + 1) * k); q += 2)
        for (let p = i * k; p < Math.min(w, (i + 1) * k); p += 2) {
          const o = (q * w + p) * 4;
          R += d[o];
          G += d[o + 1];
          B += d[o + 2];
          n++;
        }
      const o = (j * c + i) * 4,
        s = noise(j * c + i + x);
      out.data[o] = R / n + s;
      out.data[o + 1] = G / n + s;
      out.data[o + 2] = B / n + s;
      out.data[o + 3] = 255;
    }
  g.putImageData(out, 0, 0);
  const tile = { t, x, y, w: c * k, h: r * k, cw: w, ch: h };
  tiles.set(m, tile);
  return tile;
}
function mosaic(g, m, src, u) {
  if (m.how === 'solid') {
    g.fillStyle = m.color;
    g.fillRect(m.x, m.y, m.w, m.h);
    return;
  }
  const b = blocksOf(src, m, u);
  if (!b) return;
  g.save();
  g.beginPath();
  g.rect(b.x, b.y, b.cw, b.ch);
  g.clip();
  g.imageSmoothingEnabled = false;
  g.drawImage(b.t, b.x, b.y, b.w, b.h);
  g.restore();
}

// ---------- 其他形狀 ----------
const rim = (c) => (inkOn(c) === '#ffffff' ? 'rgba(255,255,255,.92)' : 'rgba(47,40,34,.55)');
function head(g, m, w) {
  const a = Math.atan2(m.y2 - m.y, m.x2 - m.x),
    len = Math.hypot(m.x2 - m.x, m.y2 - m.y),
    s = Math.min(w * 4.6, len * 0.6),
    bx = m.x2 - Math.cos(a) * s * 0.72,
    by = m.y2 - Math.sin(a) * s * 0.72;
  g.beginPath();
  g.moveTo(m.x, m.y);
  g.lineTo(bx, by);
  g.stroke();
  g.beginPath();
  g.moveTo(m.x2, m.y2);
  for (const d of [1, -1]) g.lineTo(m.x2 - Math.cos(a - d * 0.46) * s, m.y2 - Math.sin(a - d * 0.46) * s);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = w * 0.5;
  g.fill();
  g.stroke();
}
function pill(g, text, x, y, px, color) {
  g.font = fontFor(px);
  const w = g.measureText(text).width + px * 0.9,
    h = px * 1.55;
  g.fillStyle = color;
  g.beginPath();
  roundRect(g, x - w / 2, y - h / 2, w, h, h / 2);
  g.fill();
  g.fillStyle = inkOn(color);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x, y + px * 0.05);
}
export function roundRect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function ruler(g, m, w, u) {
  const a = Math.atan2(m.y2 - m.y, m.x2 - m.x) + Math.PI / 2,
    t = w * 3.4;
  g.beginPath();
  g.moveTo(m.x, m.y);
  g.lineTo(m.x2, m.y2);
  for (const [x, y] of [
    [m.x, m.y],
    [m.x2, m.y2],
  ]) {
    g.moveTo(x - Math.cos(a) * t, y - Math.sin(a) * t);
    g.lineTo(x + Math.cos(a) * t, y + Math.sin(a) * t);
  }
  g.stroke();
  pill(
    g,
    `${lengthOf(m)} px`,
    (m.x + m.x2) / 2,
    (m.y + m.y2) / 2,
    fontOf({ size: m.size === 'l' ? 'm' : 's' }, u),
    m.color,
  );
}
function words(g, m, u) {
  const px = fontOf(m, u),
    lines = String(m.text).split('\n'),
    left = m.x + (m.bg ? px * 0.45 : 0),
    top = m.y + (m.bg ? px * 0.25 : 0);
  g.font = fontFor(px);
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.lineJoin = 'round';
  if (m.bg) {
    g.fillStyle = m.color;
    g.beginPath();
    roundRect(g, m.x, m.y, m.w, m.h, px * 0.35);
    g.fill();
  }
  lines.forEach((l, i) => {
    const y = top + px * 1.34 * (i + 0.5);
    if (!m.bg) {
      g.strokeStyle = rim(m.color);
      g.lineWidth = px * 0.17;
      g.strokeText(l, left, y);
    }
    g.fillStyle = m.bg ? inkOn(m.color) : m.color;
    g.fillText(l, left, y);
  });
}
function lens(g, m, src, w) {
  g.save();
  g.beginPath();
  g.arc(m.x, m.y, m.r, 0, 7);
  g.fillStyle = '#fff';
  g.fill();
  g.clip();
  const s = m.r / (m.z || 2);
  g.drawImage(src, m.x - s, m.y - s, s * 2, s * 2, m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
  g.restore();
  g.save();
  g.shadowColor = 'rgba(0,0,0,.28)';
  g.shadowBlur = w * 3;
  g.lineWidth = w * 1.2;
  g.strokeStyle = m.color;
  g.beginPath();
  g.arc(m.x, m.y, m.r, 0, 7);
  g.stroke();
  g.restore();
}
function trail(g, m, w) {
  const p = m.pts;
  g.beginPath();
  g.moveTo(...p[0]);
  if (p.length === 2 || m.t === 'marker') for (const q of p.slice(1)) g.lineTo(...q);
  else {
    for (let i = 1; i < p.length - 1; i++)
      g.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    g.lineTo(...p.at(-1));
  }
  if (m.t === 'marker') {
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = 0.55;
    g.lineCap = 'butt';
  }
  g.lineWidth = w;
  g.stroke();
}
export function paintMark(g, m, src, u) {
  const w = strokeOf(m, u);
  g.save();
  g.lineWidth = w;
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = g.fillStyle = m.color;
  if (m.t === 'arrow') head(g, m, w);
  else if (m.t === 'line') {
    g.beginPath();
    g.moveTo(m.x, m.y);
    g.lineTo(m.x2, m.y2);
    g.stroke();
  } else if (m.t === 'size') ruler(g, m, w * 0.7, u);
  else if (m.t === 'mosaic') mosaic(g, m, src, u);
  else if (m.t === 'text') words(g, m, u);
  else if (m.t === 'lens') lens(g, m, src, w);
  else if (m.t === 'step') {
    const r = badgeOf(m, u);
    g.shadowColor = 'rgba(0,0,0,.22)';
    g.shadowBlur = r * 0.35;
    g.beginPath();
    g.arc(m.x, m.y, r, 0, 7);
    g.fill();
    g.shadowColor = 'transparent';
    g.lineWidth = r * 0.14;
    g.strokeStyle = '#fff';
    g.stroke();
    g.fillStyle = inkOn(m.color);
    g.font = fontFor(Math.round(r * (m.n > 9 ? 0.95 : 1.15)), 700);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(m.n), m.x, m.y + r * 0.06);
  } else if (m.pts) trail(g, m, w);
  else {
    g.beginPath();
    if (m.t === 'oval') g.ellipse(m.x + m.w / 2, m.y + m.h / 2, m.w / 2, m.h / 2, 0, 0, 7);
    else roundRect(g, m.x, m.y, m.w, m.h, w * 1.1);
    if (m.fill) {
      g.globalAlpha = 0.24;
      g.fill();
      g.globalAlpha = 1;
    }
    g.stroke();
  }
  g.restore();
}
// 馬賽克墊在最下面，先畫的線不會被蓋掉；其他照畫的順序
export function paintMarks(g, marks, src, u) {
  for (const m of marks) if (m.t === 'mosaic') paintMark(g, m, src, u);
  for (const m of marks) if (m.t !== 'mosaic') paintMark(g, m, src, u);
}

export const render = async (src, { marks, crop, u = unitOf(src.width, src.height) }) => {
  const b = crop || { x: 0, y: 0, w: src.width, h: src.height },
    c = newCanvas(b.w, b.h),
    g = c.getContext('2d');
  await fontsFor(marks, u);
  g.translate(-b.x, -b.y);
  g.drawImage(src, 0, 0);
  paintMarks(g, marks, src, u);
  return c;
};
/** 存檔用：馬賽克直接蓋進像素、裁掉的部分丟掉，剩下的標註還能再改。→ { out（給人看的）, base（下次編輯的底圖，沒變就是 null）, marks } */
export async function flatten(src, state) {
  const hidden = state.marks.filter((m) => m.t === 'mosaic'),
    rest = state.marks.filter((m) => m.t !== 'mosaic'),
    out = await render(src, state);
  if (!hidden.length && !state.crop) return { out, base: null, marks: state.marks };
  return {
    out,
    base: await render(src, { ...state, marks: hidden }),
    marks: state.crop ? rest.map((m) => shift(m, -state.crop.x, -state.crop.y)) : rest,
  };
}
export { canvasBlob };
