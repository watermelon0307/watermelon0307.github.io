// 把動畫的某一刻畫到 canvas：編輯、播放、存成 GIF 都用這一份。
import { artImage, pictureOf } from '../creator/portrait.mjs';
import { people } from '../creator/data.mjs';
import { celAt, onion, poseAt } from './anim-model.mjs';

/** 先把每一層要用的圖準備好 → Map(圖層或格子 id → 圖) */
export async function loadArt(m) {
  const out = new Map(); await Promise.all((m.layers || []).map(async (l) => {
    if (l.type === 'pic') out.set(l.id, await pictureOf(l.pic?.blobId || l.pic?.url)); else if (l.type === 'who') { const p = people.peek(l.who); out.set(l.id, p ? await artImage(p, { face: l.face, crop: 'full' }) : null); } else if (l.type === 'cels') await Promise.all((l.cels || []).map(async (c) => out.set(c.id, await pictureOf(c.img)))); })); return out;
}
function body(c, l, img) {
  const w = l.w || 300, h = l.h || 300; if (l.type === 'text') { const size = l.size || 64; c.font = `700 ${size}px 'Noto Sans TC',sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = l.color || '#2f2a25'; String(l.text || '').split('\n').forEach((t, i, all) => c.fillText(t, 0, (i - (all.length - 1) / 2) * size * 1.3)); return; }
  if (l.type === 'shape') { c.fillStyle = l.color || '#ffd66b'; c.beginPath(); if (l.shape === 'rect') c.roundRect?.(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.06) ?? c.rect(-w / 2, -h / 2, w, h); else if (l.shape === 'star') for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.42 : 1; c.lineTo((Math.cos(a) * w * r) / 2, (Math.sin(a) * h * r) / 2); } else c.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); c.closePath(); c.fill(); return; }
  if (img) { const iw = img.naturalWidth || img.width || 1, ih = img.naturalHeight || img.height || 1, k = Math.min(w / iw, h / ih); c.drawImage(img, (-iw * k) / 2, (-ih * k) / 2, iw * k, ih * k); }
}
function put(c, m, l, pose, img, alpha = 1) { c.save(); c.globalAlpha = Math.max(0, Math.min(1, pose.o)) * alpha; c.translate(m.w / 2 + pose.x, m.h / 2 + pose.y); c.rotate((pose.r * Math.PI) / 180); c.scale(pose.s, pose.s); body(c, l, img); c.restore(); }
/** ghost：要不要畫洋蔥皮（圖層 id，或 null） */
export function drawAnim(c, m, t, art, { ghost = null, bg = true } = {}) {
  c.save(); c.clearRect(0, 0, m.w, m.h); if (bg && m.bg) { c.fillStyle = m.bg; c.fillRect(0, 0, m.w, m.h); }
  for (const l of [...(m.layers || [])].reverse()) {
    if (l.hide) continue; const pose = poseAt(l, t), cel = l.type === 'cels' ? celAt(l, t) : null; if (ghost === l.id) { const o = onion(l, t); if (l.type === 'cels') { if (o.before) put(c, m, l, pose, art.get(o.before.id), 0.28); if (o.after) put(c, m, l, pose, art.get(o.after.id), 0.16); } else { if (o.before) put(c, m, l, { ...pose, ...o.before }, art.get(l.id), 0.24); if (o.after) put(c, m, l, { ...pose, ...o.after }, art.get(l.id), 0.14); } }
    put(c, m, l, pose, l.type === 'cels' ? cel && art.get(cel.id) : art.get(l.id));
  } c.restore();
}
/** 點到哪一層（由上往下），用外框判斷 */
export function hit(m, t, x, y) { for (const l of m.layers || []) { if (l.hide || l.lock) continue; const p = poseAt(l, t), dx = x - m.w / 2 - p.x, dy = y - m.h / 2 - p.y, a = (-p.r * Math.PI) / 180, s = p.s || 0.001, lx = (dx * Math.cos(a) - dy * Math.sin(a)) / s, ly = (dx * Math.sin(a) + dy * Math.cos(a)) / s, w = l.type === 'text' ? Math.max(...String(l.text || ' ').split('\n').map((q) => [...q].length)) * (l.size || 64) : l.w || 300, h = l.type === 'text' ? (l.size || 64) * 1.4 : l.h || 300; if (Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2) return l.id; } return null; }
