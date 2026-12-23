// 把照片印成一種墨：雙色（duo）、報紙的網點（dots）、郵票的雕版線條（line）。
// 直接算在畫布上，存成圖片時跟畫面一樣，不靠瀏覽器的混色效果。
const hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** 裁切 { x, y 焦點在照片上的位置 0–1, s 放大 1–4 } → 照片要放多大、放在哪裡。焦點盡量在正中間，但不露邊；所以換版型、換比例，臉都還在 */
export function place(img, crop, w, h) {
  const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(w / iw, h / ih) * (crop?.s || 1), W = iw * k, H = ih * k, at = (box, size, f) => Math.min(0, Math.max(box - size, box / 2 - f * size));
  return { x: at(w, W, crop?.x ?? .5), y: at(h, H, crop?.y ?? .45), w: W, h: H };
}
function cut(g, img, crop, w, h) { const p = place(img, crop, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(img, p.x, p.y, p.w, p.h); }
/** 明暗 0–1。先把最暗最亮拉開，再把整張的亮度調到差不多：很暗的照片印成一種墨，臉也看得見 */
function light(g, w, h, o) {
  const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h), n = new Uint32Array(256);
  for (let i = 0; i < L.length; i++) { const a = d[i * 4 + 3] / 255, v = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) * a + 255 * (1 - a); L[i] = v; n[v | 0]++; }
  let lo = 0, hi = 255, s = 0, mean = 0; const few = L.length * .012; while (lo < 120 && (s += n[lo]) < few) lo++; s = 0; while (hi > 135 && (s += n[hi]) < few) hi--;
  for (let i = 0; i < L.length; i++) { L[i] = Math.min(1, Math.max(0, (L[i] - lo) / (hi - lo))); mean += L[i]; } mean = Math.min(.95, Math.max(.05, mean / L.length));
  const k = Math.min(1.25, Math.max(.5, Math.log(o.mid || .46) / Math.log(mean))); if (Math.abs(k - 1) > .03) for (let i = 0; i < L.length; i++) L[i] **= k; return L;
}
const lum = (c) => c[0] * .3 + c[1] * .59 + c[2] * .11;
/** 印在 canvas 上。o：{ mode, dark, light（不給就是透明）, q 一個設計點幾個像素, pitch 網點或線條的間距, mid 印出來的平均亮度, fade 從下面算起這個比例慢慢變成 to 這個顏色 }
 *  深色的紙配淺色的墨：墨印在亮的地方，照片才不會變成底片 */
export function print(canvas, img, crop, w, h, o) {
  const q = o.q || 3, W = Math.max(1, Math.round(w * q)), H = Math.max(1, Math.round(h * q)), g = canvas.getContext('2d', { willReadFrequently: true });
  canvas.width = W; canvas.height = H; let D = hex(o.dark), B = o.light && hex(o.light); const flip = B && lum(D) > lum(B);
  if (o.mode === 'duo') {
    if (flip) [D, B] = [B, D]; cut(g, img, crop, W, H); const L = light(g, W, H, o), out = g.createImageData(W, H), d = out.data, from = H * (1 - (o.fade || 0)), T = hex(o.to || o.dark);
    for (let i = 0; i < L.length; i++) { const y = i / W | 0, u = o.fade && y > from ? (y - from) / (H - from) : 0, f = u * u * (3 - 2 * u), t = L[i], j = i * 4; for (let c = 0; c < 3; c++) d[j + c] = (D[c] + (B[c] - D[c]) * t) * (1 - f) + T[c] * f; d[j + 3] = 255; } g.putImageData(out, 0, 0); return;
  }
  // 網點與線條：先縮成一格一格的明暗，再照明暗決定點多大、線多粗
  const p = (o.pitch || 3) * q, sw = Math.ceil(W / p * 2) + 2, sh = Math.ceil(H / p * 2) + 2, small = document.createElement('canvas'); small.width = sw; small.height = sh;
  const s = small.getContext('2d', { willReadFrequently: true }); cut(s, img, crop, sw, sh); const L = light(s, sw, sh, o), ink = (x, y) => { const v = L[Math.min(sh - 1, Math.max(0, Math.round(y / H * (sh - 1)))) * sw + Math.min(sw - 1, Math.max(0, Math.round(x / W * (sw - 1))))]; return flip ? v : 1 - v; };
  if (B) { g.fillStyle = o.light; g.fillRect(0, 0, W, H); } g.fillStyle = o.dark; g.beginPath();
  if (o.mode === 'dots') {
    const r = p * Math.SQRT1_2, n = Math.ceil((W + H) / p) + 2;   // 網線轉 45 度，跟真的報紙一樣
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const x = (i - j) * r, y = (i + j) * r; if (x < -p || y < -p || x > W + p || y > H + p) continue; const k = Math.sqrt(ink(x, y)) * p * .72; if (k > .3) { g.moveTo(x + k, y); g.arc(x, y, k, 0, 7); } }
  } else for (let y = p / 2; y < H + p; y += p) {
    const up = [], dn = []; for (let x = 0; x <= W; x += q) { const k = ink(x, y) ** 1.15 * p * .56, wave = Math.sin(x / W * 5 + y / H * 3) * p * .3; up.push([x, y + wave - k]); dn.push([x, y + wave + k]); }
    g.moveTo(...up[0]); for (const v of up) g.lineTo(...v); for (const v of dn.reverse()) g.lineTo(...v); g.closePath();
  }
  g.fill();
}
