// 在背景執行緒認二維碼，畫面才不會卡。收 { id, px, w, h, both }，回 { id, text, at }；at 是四個角，認不出來 text 是空的。
import jsQR from './jsqr.mjs';

onmessage = ({ data: { id, px, w, h, both } }) => {
  let r = null; try { r = jsQR(new Uint8ClampedArray(px), w, h, { inversionAttempts: both ? 'attemptBoth' : 'dontInvert' }); } catch { /* 畫面太糊時偶爾會算錯，當作沒看到 */ }
  const p = r?.location; postMessage({ id, text: r?.data || '', at: p ? [p.topLeftCorner, p.topRightCorner, p.bottomRightCorner, p.bottomLeftCorner].map((q) => [q.x, q.y]) : null });
};
