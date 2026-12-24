// 臉是畫在一張小圖上再貼到頭上：眼睛、鼻子、嘴。照著真的動物畫，沒有眉毛，也不做表情。
import { lerp, css, paint, rgb, tint } from './math.mjs';

const SIZE = 512, kept = new Map();
/** 一張臉的畫布。half 是半邊多寬（頭的單位），at 是中心；同一種動物重用同一張 */
export function face(key, half, at, draw) {
  let cv = kept.get(key); if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = SIZE; cv.ver = 0; kept.set(key, cv); } const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SIZE, SIZE);
  const k = SIZE / 2 / half; g.setTransform(k, 0, 0, -k, SIZE / 2 - at[0] * k, SIZE / 2 + at[1] * k); draw(g); cv.ver++; cv.half = half; cv.at = at; return cv;
}

/** 腳趾中間的縫：腳掌前端三道深一點的毛 */
export function toes(q, c) { if (q.base !== 'paw' && q.base !== 'toe') return c; const z = q.way[2], front = q.base === 'paw' ? q.way[1] > -.2 || q.way[0] > .2 : q.way[0] > .1 || (q.way[1] > .1 && q.t > .5), d = Math.min(Math.abs(z), Math.abs(z - .46), Math.abs(z + .46)); return front && d < .075 && (q.t > .55) ? tint(c, -.42) : c; }
/** 一隻眼睛。w、h 半寬半高；open 0–1；pupil 瞳孔的半寬半高；look [左右, 上下]；side −1 左邊那隻 */
export function eye(g, { x, y, w, h, tilt = 0, iris, pupil, look = [0, 0], open = 1, rim = '#2A2220', lid, side = 1, round = 0, white }) {
  g.save(); g.translate(x, y); g.rotate(tilt); g.scale(side, 1); const up = h * lerp(-.55, 1, open), low = -h * .86, k = lerp(.62, .56, round), shape = () => { g.beginPath(); g.moveTo(-w, -h * .16); g.bezierCurveTo(-w * k, up * 1.25, w * k * .8, up * 1.32, w, h * .2); g.bezierCurveTo(w * k, low * 1.22, -w * k * .7, low * 1.3, -w, -h * .16); g.closePath(); };
  g.lineJoin = 'round'; if (open > .12) {
    g.save(); shape(); g.clip(); g.fillStyle = white || css(paint(iris[1], rim, .5)); g.fillRect(-w * 2, -h * 2, w * 4, h * 4); const lx = look[0] * side * w * .3, ly = look[1] * h * .25, r = Math.max(w * .86, h * 1.02), f = g.createRadialGradient(lx, ly - r * .3, r * .1, lx, ly, r); f.addColorStop(0, iris[0]); f.addColorStop(.62, css(paint(iris[0], iris[1], .55))); f.addColorStop(.9, iris[1]); f.addColorStop(1, css(paint(iris[1], rim, .7))); g.fillStyle = f; g.beginPath(); g.arc(lx, ly, r, 0, 7); g.fill();
    if (pupil) { g.fillStyle = '#120E10'; g.beginPath(); g.ellipse(lx, ly, Math.min(pupil[0], r * .8), Math.min(pupil[1], r * .86), 0, 0, 7); g.fill(); }
    const s = g.createLinearGradient(0, up * 1.1, 0, up * .1); s.addColorStop(0, 'rgba(20,12,14,.62)'); s.addColorStop(1, 'rgba(20,12,14,0)'); g.fillStyle = s; g.fillRect(-w * 2, -h, w * 4, h * 3); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(lx - w * .22 * side, ly + h * .36, w * .15, h * .19, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.ellipse(lx + w * .3 * side, ly - h * .4, w * .22, h * .12, -.4, 0, 7); g.fill(); g.restore();
    g.strokeStyle = rim; g.lineWidth = h * .17; shape(); g.stroke(); g.lineWidth = h * .3; g.beginPath(); g.moveTo(-w, -h * .16); g.bezierCurveTo(-w * k, up * 1.25, w * k * .8, up * 1.32, w, h * .2); g.stroke(); g.lineWidth = h * .18; g.beginPath(); g.moveTo(-w, -h * .16); g.lineTo(-w * 1.24, -h * .5); g.stroke();
  } else { g.strokeStyle = rim; g.lineWidth = h * .3; g.lineCap = 'round'; g.beginPath(); g.moveTo(-w, -h * .1); g.bezierCurveTo(-w * k, low * .62, w * k, low * .62, w, h * .16); g.stroke(); }
  if (lid) { g.strokeStyle = css(rgb(lid), .35); g.lineWidth = h * .16; g.beginPath(); g.moveTo(-w * .9, up * .75 + h * .3); g.quadraticCurveTo(0, up * 1.3 + h * .34, w * .95, up * .7 + h * .42); g.stroke(); }
  g.restore();
}
/** 珠子一樣的眼睛：兔子、倉鼠、鳥。r 半徑，ring 外圈的顏色 */
export function bead(g, { x, y, r, color = '#1B1414', glow = '#5A3A28', open = 1, ring, side = 1, wide = 1.12 }) {
  g.save(); g.translate(x, y); if (ring) { g.fillStyle = ring; g.beginPath(); g.ellipse(0, 0, r * wide * 1.28, r * 1.28, 0, 0, 7); g.fill(); }
  if (open < .12) { g.strokeStyle = color; g.lineWidth = r * .24; g.lineCap = 'round'; g.beginPath(); g.moveTo(-r * wide, r * .06); g.quadraticCurveTo(0, -r * .5, r * wide, r * .06); g.stroke(); g.restore(); return; }
  g.beginPath(); g.ellipse(0, -r * (1 - open) * .3, r * wide, r * Math.max(.2, open), 0, 0, 7); g.clip(); const f = g.createRadialGradient(r * .15, -r * .35, r * .1, 0, 0, r * 1.1); f.addColorStop(0, glow); f.addColorStop(.55, color); f.addColorStop(1, '#0D090A'); g.fillStyle = f; g.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.ellipse(-r * .3 * side, r * .4, r * .2, r * .16, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(200,215,235,.26)'; g.beginPath(); g.ellipse(r * .2, -r * .5, r * .5, r * .2, -.2, 0, 7); g.fill(); g.restore();
}
