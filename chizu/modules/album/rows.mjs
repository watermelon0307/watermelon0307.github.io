// 照片牆的排法：等高緊密排列，一列剛好滿；同一個月裡不同天的接著排，換天的那張上面寫日期。
// 純函式：給照片的比例和日期，回傳每一列在哪裡，畫面只畫看得到的幾列，幾千張也順。
/** items:[{ r 比例, day }]　→ [{ at:[索引], h }]，每一列的高度盡量接近 row */
export function justify(ratios, width, { row = 180, gap = 4 } = {}) {
  const out = []; let line = [], sum = 0; const high = (n, s) => (width - gap * (n - 1)) / s;
  const end = (h) => { out.push({ at: line, h }); line = []; sum = 0; };
  ratios.forEach((r, i) => {
    const before = line.length ? high(line.length, sum) : Infinity, after = high(line.length + 1, sum + r);
    if (after < row && line.length && before - row < row - after) { end(before); line = [i]; sum = r; if (high(1, sum) <= row) end(high(1, sum)); return; }   // 加進來會太矮：這張放下一列比較剛好
    line.push(i); sum += r; if (after <= row) end(after);
  });
  if (line.length) { const h = high(line.length, sum); end(h > row * 1.35 ? row : h); }                                                   // 最後一列照片太少不硬撐滿
  return out;
}
const HEAD = 58, LABEL = 26;
/** 整面牆 → { rows:[{ y, h, top, month, cells:[{ i, x, w }], labels:[{ x, w, day }] }], heads:[{ y, month, n, first }], height } */
export function layWall(items, width, { row = 180, gap = 4, labels = true, heads = true } = {}) {
  const out = { rows: [], heads: [], height: 0 }; if (!(width > 0)) return out; let y = 0, i = 0;
  while (i < items.length) {
    const month = heads ? items[i].day.slice(0, 7) : ''; let j = i; while (j < items.length && (!heads || items[j].day.slice(0, 7) === month)) j++;
    if (heads) { out.heads.push({ y, month, n: j - i, first: i }); y += HEAD; }
    const base = i; let prev = '';
    for (const line of justify(items.slice(i, j).map((o) => o.r), width, { row, gap })) {
      let x = 0; const cells = [], tags = [];
      for (const k of line.at) { const o = items[base + k], w = o.r * line.h; if (labels && o.day !== prev) { if (tags.length) tags.at(-1).w = x - tags.at(-1).x; tags.push({ x, w: width - x, day: o.day }); prev = o.day; } cells.push({ i: base + k, x, w }); x += w + gap; }
      const top = tags.length ? LABEL : 0; out.rows.push({ y, h: line.h, top, month, cells, labels: tags }); y += top + line.h + gap;
    }
    y += heads ? 10 : 0; i = j;
  }
  out.height = y; return out;
}
/** 看得到的列：二分找第一列，不用每次從頭掃 */
export function visible(rows, from, to) {
  let a = 0, b = rows.length; while (a < b) { const m = (a + b) >> 1; if (rows[m].y + rows[m].top + rows[m].h < from) a = m + 1; else b = m; }
  let e = a; while (e < rows.length && rows[e].y < to) e++; return [a, e];
}
