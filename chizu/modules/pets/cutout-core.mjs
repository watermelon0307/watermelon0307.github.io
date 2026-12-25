// 去背的計算，和畫面分開才好測
/** 從邊緣開始，把和旁邊顏色接近的連在一起擦掉；回傳遮罩（1＝留下） */
export function erase({ data, width: w, height: h }, tol) {
  const m = new Uint8Array(w * h).fill(1), q = new Int32Array(w * h), t = tol * tol * 3; let a = 0, b = 0; const add = (i) => { if (m[i]) { m[i] = 0; q[b++] = i; } };
  for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); } for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
  while (a < b) { const i = q[a++], x = i % w, k = i * 4; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) { if (j < 0 || j >= w * h || !m[j]) continue; const n = j * 4, r = data[k] - data[n], g = data[k + 1] - data[n + 1], c = data[k + 2] - data[n + 2]; if (r * r + g * g + c * c < t) add(j); } }
  return m;
}
