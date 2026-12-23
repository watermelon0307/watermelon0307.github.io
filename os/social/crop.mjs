// 裁一張照片：框固定，照片用手指移動、兩指縮放；也能用方向鍵、滾輪和下面的拉桿。頭像、群頭像、名片照片共用。
//   const data = await crop(stage, 檔案或圖片網址, { title, ratio: 1, round: true, side: 1024 })   → JPEG data URL，取消是 null
import { h, icon, btn, iconBtn, range, setRange, css } from './kit.mjs';

export async function crop(stage, src, { title = '調整照片', ratio = 1, round = ratio === 1, side = 1024, ok = '使用' } = {}) {
  await css(import.meta.url, './me.css');
  const own = typeof src !== 'string', url = own ? URL.createObjectURL(src) : src, img = new Image(); img.src = url; img.alt = '';
  try { await img.decode(); } catch { if (own) URL.revokeObjectURL(url); throw new Error('這張圖讀不出來，換一張試試'); }
  const nw = img.naturalWidth, nh = img.naturalHeight, at = { x: 0, y: 0, k: 1, min: 1 }, down = new Map(); let W = 0, H = 0, turn = 0, slider;
  const box = h('div.cr-box', { tabindex: '0', role: 'application', 'aria-label': '移動照片：方向鍵移動，加號和減號縮放', style: { aspectRatio: String(ratio) } }, img, h('i', { class: round && 'round' }));
  const w = () => (turn % 2 ? nh : nw), hh = () => (turn % 2 ? nw : nh);
  const put = () => {   // 照片永遠蓋滿框
    at.k = Math.min(at.min * 5, Math.max(at.min, at.k)); at.x = Math.min(0, Math.max(W - w() * at.k, at.x)); at.y = Math.min(0, Math.max(H - hh() * at.k, at.y));
    const t = [[0, 0], [nh, 0], [nw, nh], [0, nw]][turn]; img.style.transform = `translate(${at.x + t[0] * at.k}px, ${at.y + t[1] * at.k}px) rotate(${turn * 90}deg) scale(${at.k})`;
    if (slider) setRange(slider, Math.log(at.k / at.min) / Math.log(5));
  };
  const zoom = (k, cx = W / 2, cy = H / 2) => { const old = at.k; at.k = Math.min(at.min * 5, Math.max(at.min, k)); at.x = cx - (cx - at.x) * at.k / old; at.y = cy - (cy - at.y) * at.k / old; put(); };
  const fit = () => { const nx = box.clientWidth, ny = box.clientHeight; if (!nx || !ny) return; const first = !W, cx = first ? w() / 2 : (W / 2 - at.x) / at.k, cy = first ? hh() / 2 : (H / 2 - at.y) / at.k, rel = first ? 1 : at.k / at.min; W = nx; H = ny; at.min = Math.max(W / w(), H / hh()); at.k = at.min * rel; at.x = W / 2 - cx * at.k; at.y = H / 2 - cy * at.k; put(); };
  const local = (e) => { const r = box.getBoundingClientRect(), s = r.width / box.offsetWidth || 1; return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }; };   // 畫布在平板上會放大，座標要除回來
  box.addEventListener('pointerdown', (e) => { try { box.setPointerCapture(e.pointerId); } catch { /* 已經放開了 */ } down.set(e.pointerId, local(e)); });
  box.addEventListener('pointermove', (e) => {
    const old = down.get(e.pointerId); if (!old) return; const now = local(e), other = [...down].find(([id]) => id !== e.pointerId)?.[1];
    if (other) { const a = Math.hypot(old.x - other.x, old.y - other.y), b = Math.hypot(now.x - other.x, now.y - other.y); at.x += (now.x - old.x) / 2; at.y += (now.y - old.y) / 2; if (a > 8) zoom(at.k * b / a, (now.x + other.x) / 2, (now.y + other.y) / 2); } else { at.x += now.x - old.x; at.y += now.y - old.y; put(); }
    down.set(e.pointerId, now);
  });
  for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, (e) => down.delete(e.pointerId));
  box.addEventListener('wheel', (e) => { e.preventDefault(); const p = local(e); zoom(at.k * Math.exp(-e.deltaY * .0016), p.x, p.y); }, { passive: false });
  box.addEventListener('keydown', (e) => { const step = { ArrowLeft: [16, 0], ArrowRight: [-16, 0], ArrowUp: [0, 16], ArrowDown: [0, -16] }[e.key]; if (step) { at.x += step[0]; at.y += step[1]; put(); } else if (e.key === '+' || e.key === '=') zoom(at.k * 1.1); else if (e.key === '-') zoom(at.k / 1.1); else return; e.preventDefault(); });
  slider = range(0, (v) => zoom(at.min * 5 ** v), { min: 0, max: 1, step: .01, label: '縮放' });
  const cut = () => {
    const c = document.createElement('canvas'), out = Math.min(side, Math.max(320, Math.round(W / at.k))); c.width = out; c.height = Math.round(out / ratio); const g = c.getContext('2d'), s = out / W; g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(s * at.k, 0, 0, s * at.k, s * at.x, s * at.y); if (turn) { g.translate(w() / 2, hh() / 2); g.rotate(turn * Math.PI / 2); g.translate(-nw / 2, -nh / 2); } g.drawImage(img, 0, 0); return c.toDataURL('image/jpeg', .92);
  };
  const s = stage.sheet({ title, body: h('div', box, h('div.cr-bar', icon('minus'), slider, icon('plus'), iconBtn('rotate', '轉 90 度', () => { turn = (turn + 1) % 4; W = 0; fit(); }))), foot: btn(ok, () => s.close(cut()), { kind: 'main', block: true }) });
  const see = new ResizeObserver(fit); see.observe(box); fit();
  const r = await s.done; see.disconnect(); if (own) URL.revokeObjectURL(url); return typeof r === 'string' ? r : null;
}
