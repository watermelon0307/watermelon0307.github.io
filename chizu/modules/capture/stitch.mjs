// 長截圖：找出兩張圖重疊在哪裡，接成一張。純計算（灰階圖 { w, h, data } 進來），畫在 long.mjs。
// 上面的狀態列、下面的分頁列每一張都一樣，只留第一張的頂和最後一張的底。
const CELLS = 32;
/** 每一列的樣子：橫向分 32 格取平均。最右邊是捲軸，每張位置不同，不看 */
export function linesOf({ w, h, data }) {
  const W = Math.floor(w * 0.96),
    out = new Float32Array(h * CELLS),
    step = Math.max(1, Math.floor(W / CELLS / 6));
  for (let y = 0; y < h; y++)
    for (let c = 0; c < CELLS; c++) {
      let s = 0,
        n = 0;
      for (let x = Math.floor((c * W) / CELLS); x < Math.floor(((c + 1) * W) / CELLS); x += step) {
        s += data[y * w + x];
        n++;
      }
      out[y * CELLS + c] = s / (n || 1);
    }
  const busy = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let d = 0;
    for (let c = 1; c < CELLS; c++) d += Math.abs(out[y * CELLS + c] - out[y * CELLS + c - 1]);
    if (y) for (let c = 0; c < CELLS; c++) d += Math.abs(out[y * CELLS + c] - out[(y - 1) * CELLS + c]);
    busy[y] = d / CELLS;
  }
  return { h, rows: out, busy };
}
const gap = (A, a, B, b) => {
  let s = 0;
  for (let c = 0; c < CELLS; c++) s += Math.abs(A.rows[a * CELLS + c] - B.rows[b * CELLS + c]);
  return s / CELLS;
};
function same(A, B, bottom) {
  const most = Math.floor(Math.min(A.h, B.h) * 0.35);
  let n = 0,
    slip = 0;
  for (let i = 0; i < most; i++) {
    if (gap(A, bottom ? A.h - 1 - i : i, B, bottom ? B.h - 1 - i : i) < 4) {
      n = i + 1;
      slip = 0;
    } else if (++slip > 2) break;
  }
  return n;
}
/** b 接在 a 下面的位置 → { at（b 的內容從 a 的第幾列開始）, head, foot（兩張共同的頂和底）, overlap, score（0–1） }；找不到重疊回 null */
export function join(A, B) {
  let head = same(A, B, false),
    foot = same(A, B, true);
  const plain = (from, to, L) => {
    for (let y = from; y < to; y++) if (L.busy[y] > 1.2) return false;
    return true;
  };
  if (plain(0, head, A)) head = 0;
  if (plain(A.h - foot, A.h, A)) foot = 0; // 只是空白剛好一樣，不算固定的頂和底
  const la = A.h - head - foot,
    lb = B.h - head - foot,
    least = Math.max(24, Math.round(Math.min(la, lb) * 0.05));
  if (la < least || lb < least) return null;
  let best = null;
  const cost = (d, step, limit = Infinity) => {
    const n = Math.min(la - d, lb);
    let s = 0,
      k = 0;
    for (let i = 0; i < n; i += step) {
      const w = 0.15 + Math.min(4, B.busy[head + i]);
      s += gap(A, head + d + i, B, head + i) * w;
      k += w;
      if (k > 60 && s / k > limit * 3) return Infinity;
    }
    return s / k;
  };
  const rich = (d) => {
    let n = 0;
    for (let i = 0; i < Math.min(la - d, lb); i++) if (B.busy[head + i] > 1.5) n++;
    return n;
  };
  const step = Math.max(1, Math.round(la / 420));
  for (let d = 0; d <= la - least; d += step) {
    const c = cost(d, Math.max(2, step), best?.c);
    if (!best || c < best.c) best = { d, c };
  }
  if (!best) return null;
  for (let d = Math.max(0, best.d - step); d <= Math.min(la - least, best.d + step); d++) {
    const c = cost(d, 1);
    if (c < best.c || best.c === undefined) best = { d, c };
  }
  const c = cost(best.d, 1);
  if (c > 9 || rich(best.d) < 10) return null;
  return { at: head + best.d, head, foot, overlap: Math.min(la - best.d, lb), score: Math.max(0, 1 - c / 9) };
}
/** 每張圖畫哪幾列、畫在哪裡。joins[i]＝第 i 張和第 i+1 張怎麼接（null＝直接接在下面）；nudge：使用者微調幾點 */
export function plan(sizes, joins, nudge = []) {
  const parts = [];
  let top = 0;
  sizes.forEach((h, i) => {
    const before = joins[i - 1],
      after = joins[i],
      from = before ? before.head + Math.round(before.overlap / 2) : 0,
      to = after ? h - after.foot : h;
    if (i)
      top = before
        ? parts[i - 1].origin + before.at - before.head + (nudge[i - 1] || 0)
        : parts[i - 1].y + parts[i - 1].h + (nudge[i - 1] || 0);
    if (i) {
      const p = parts[i - 1],
        y = top + from;
      p.h = Math.max(1, Math.min(p.h, y - p.y));
    }
    parts.push({ i, from, h: Math.max(1, to - from), y: top + from, origin: top });
  });
  return { parts, height: parts.length ? parts.at(-1).y + parts.at(-1).h : 0 };
}
