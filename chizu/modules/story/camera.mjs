// 一格分鏡怎麼動、怎麼畫。播放、錄成影片、PDF 都用這一份，看到什麼就存成什麼。
import { pictureOf } from '../creator/portrait.mjs';

export const SIZES = ['大遠景', '遠景', '全景', '中景', '近景', '特寫', '大特寫'], MOVES = ['固定', '推近', '拉遠', '左搖', '右搖', '上移', '下移', '跟拍', '手持'], ANGLES = ['平視', '俯視', '仰視', '傾斜'], TRANS = ['直接切', '淡入', '疊化', '黑場'];
export const RATIOS = ['16:9', '2.35:1', '4:3', '1:1', '9:16'], ratioOf = (r) => { const [a, b] = String(r || '16:9').split(':').map(Number); return a && b ? a / b : 16 / 9; };
/** 這一刻鏡頭的樣子（純函式）：k 放大幾倍，x、y 往哪邊移（畫面的比例） */
export function lens(move, p) {
  const t = p < 0 ? 0 : p > 1 ? 1 : p, e = t * t * (3 - 2 * t), wide = 1.14; switch (move) {
    case '推近': return { k: 1 + e * 0.22, x: 0, y: 0 }; case '拉遠': return { k: 1.22 - e * 0.22, x: 0, y: 0 }; case '左搖': return { k: wide, x: -0.06 + e * 0.12, y: 0 }; case '右搖': return { k: wide, x: 0.06 - e * 0.12, y: 0 };
    case '上移': return { k: wide, x: 0, y: -0.06 + e * 0.12 }; case '下移': return { k: wide, x: 0, y: 0.06 - e * 0.12 }; case '跟拍': return { k: 1.1 + Math.sin(t * 6) * 0.004, x: 0.04 - e * 0.08, y: Math.sin(t * 9) * 0.004 }; case '手持': return { k: 1.05, x: Math.sin(t * 11) * 0.006 + Math.sin(t * 5.3) * 0.005, y: Math.cos(t * 8.7) * 0.006 };
    default: return { k: 1, x: 0, y: 0 }; }
}
/** 播到第幾秒是哪一格 → { i, p 這格走了多少, left } */
export function shotAt(shots, sec) { let at = 0; for (let i = 0; i < shots.length; i++) { const d = Math.max(0.2, +shots[i].sec || 0); if (sec < at + d || i === shots.length - 1) return { i, p: Math.min(1, Math.max(0, (sec - at) / d)), from: at, d }; at += d; } return { i: -1, p: 0, from: 0, d: 0 }; }
export const totalOf = (shots) => shots.reduce((n, s) => n + Math.max(0.2, +s.sec || 0), 0);
export const loadShots = async (shots) => new Map(await Promise.all(shots.map(async (s) => [s.id, await pictureOf(s.pic?.blobId || s.pic?.url || s.thumb)])));

function wrap(c, text, w) { const out = []; let line = ''; for (const ch of String(text)) { if (ch === '\n' || (c.measureText(line + ch).width > w && line)) { out.push(line); line = ch === '\n' ? '' : ch; } else line += ch; } if (line) out.push(line); return out; }
function still(c, shot, img, p, W, H) {
  const l = lens(shot.move, p); c.save(); c.translate(W / 2 + l.x * W, H / 2 + l.y * H); c.scale(l.k, l.k); if (shot.angle === '傾斜') { c.rotate(-0.06); c.scale(1.1, 1.1); } c.translate(-W / 2, -H / 2);
  if (img) { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = shot.pic ? Math.max(W / iw, H / ih) : Math.min(W / iw, H / ih); c.fillStyle = shot.pic ? '#1d1a18' : '#ffffff'; c.fillRect(-W, -H, W * 3, H * 3); c.drawImage(img, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k); }
  else { c.fillStyle = '#f4efe6'; c.fillRect(-W, -H, W * 3, H * 3); c.fillStyle = '#6d645b'; c.font = `500 ${Math.round(H * 0.052)}px 'Noto Sans TC',sans-serif`; c.textAlign = 'center'; const rows = wrap(c, shot.act || shot.scene || '還沒畫', W * 0.7).slice(0, 4); rows.forEach((t, i) => c.fillText(t, W / 2, H / 2 + (i - (rows.length - 1) / 2) * H * 0.078)); }
  c.restore();
}
/** 畫一格（含轉場和字幕） */
export function drawShot(c, shots, imgs, sec, W, H, { text = true, who = (s) => s.who } = {}) {
  const { i, p, d } = shotAt(shots, sec), s = shots[i]; c.save(); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); if (!s) { c.restore(); return; } const spent = p * d, soft = Math.min(0.6, d / 3), prev = shots[i - 1];
  if (s.trans === '疊化' && prev && spent < soft) { still(c, prev, imgs.get(prev.id), 1, W, H); c.globalAlpha = spent / soft; } still(c, s, imgs.get(s.id), p, W, H); c.globalAlpha = 1; const dark = s.trans === '淡入' && spent < soft ? 1 - spent / soft : s.trans === '黑場' && spent < soft ? 1 - Math.max(0, spent / soft) : 0; if (dark) { c.fillStyle = `rgba(0,0,0,${dark})`; c.fillRect(0, 0, W, H); }
  if (text && s.line) { const name = who(s), size = Math.round(H * 0.05); c.font = `600 ${size}px 'Noto Sans TC',sans-serif`; c.textAlign = 'center'; const rows = wrap(c, (name ? name + '：' : '') + s.line, W * 0.84).slice(0, 3); rows.forEach((t, k) => { const y = H - size * 1.1 - (rows.length - 1 - k) * size * 1.4; c.lineJoin = 'round'; c.lineWidth = size * 0.2; c.strokeStyle = 'rgba(0,0,0,.72)'; c.strokeText(t, W / 2, y); c.fillStyle = '#fff'; c.fillText(t, W / 2, y); }); }
  c.restore();
}
/** 照真實時間播一遍，同時錄下來。瀏覽器沒有直接轉檔的功能，所以片子多長就要等多久 */
export async function record({ canvas, draw, total, fps = 30, want = 'WebM', onStep = () => {}, signal }) {
  const { recordFormat } = await import('../media/engine/record.mjs'), f = recordFormat('video', want); if (!f || !canvas.captureStream) throw new Error('這個瀏覽器不能錄影片。換成 Chrome、Edge 或 Firefox，或改存 GIF、PDF。');
  const stream = canvas.captureStream(fps), rec = new MediaRecorder(stream, { mimeType: f.mime, videoBitsPerSecond: 8e6 }), parts = []; rec.ondataavailable = (e) => e.data.size && parts.push(e.data); const ended = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = () => no(new Error('錄到一半停住了，再試一次。')); }); draw(0); rec.start(500);
  await new Promise((ok) => { const t0 = performance.now(), tick = () => { const sec = (performance.now() - t0) / 1000; if (signal?.aborted || sec >= total) { draw(Math.max(0, total - 0.001)); ok(); return; } draw(sec); onStep(sec / total); requestAnimationFrame(tick); }; tick(); });
  await new Promise((ok) => setTimeout(ok, 120)); rec.stop(); await ended; stream.getTracks().forEach((t) => t.stop()); if (signal?.aborted) return null; return { blob: new Blob(parts, { type: f.mime.split(';')[0] }), ext: f.ext, name: f.name };
}
