// 找出圖裡的每一行字：先把底弄白，再把相鄰的筆畫連成一行，雜訊、外框、表格線都丟掉。純計算，不碰 DOM。
// 不用辨識核心自己的版面分析：多欄、對話框、照片邊緣它常常讀錯或整塊漏掉。
import {
  blank,
  blobsOf,
  blur,
  crop,
  eraseRules,
  flatten,
  groundOf,
  inkOf,
  resize,
  rotate,
  skewOf,
  turn,
} from './pixels.mjs';

const MAX = 2400,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  right = (b) => b.x + b.w,
  low = (b) => b.y + b.h;
const over = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
const join = (a, b) => {
  const x = Math.min(a.x, b.x),
    y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(right(a), right(b)) - x, h: Math.max(low(a), low(b)) - y };
};
const median = (l) => {
  const s = [...l].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};

/** 底有多花（照片的雜點）。平的截圖是 0 */
export function noiseOf(img) {
  const h = new Int32Array(256);
  let n = 0;
  const st = Math.max(1, Math.floor(img.data.length / 90000));
  for (let i = 2; i < img.data.length - 2; i += st) {
    h[Math.abs(2 * img.data[i] - img.data[i - 1] - img.data[i + 1]) >> 1]++;
    n++;
  }
  let c = 0,
    v = 0;
  while (v < 255 && (c += h[v]) < n * 0.6) v++;
  return v;
}

/** 把圖變成白紙黑字。回傳 { img（灰階）, bin（字的點）, noise } */
export function clean(gray, { radius, noise = noiseOf(gray), sign = 0 } = {}) {
  const src = noise >= 3 ? blur(gray, noise >= 9 ? 2 : 1) : gray,
    r = radius || clamp(Math.max(gray.w, gray.h) / 24, 18, 60);
  const img = flatten(src, { radius: r, floor: clamp(noise * 5, 44, 96), sign });
  return { img, bin: inkOf(img, 138), noise, radius: r };
}

// 這一塊像不像筆畫：太小的是雜點，太大又空的是外框，又大又實的是圖片，又粗又大的是紙角的陰影
function inky(b, W, H, dust, unit) {
  if (b.n < dust || (b.w < 2 && b.h < 2)) return false;
  const big = Math.max(b.w, b.h),
    fill = b.n / (b.w * b.h);
  if (b.h > H * 0.34 || b.w > W * 0.5) return false;
  if (big > 90 && fill < 0.06) return false;
  if (b.w > 60 && b.h > 60 && fill > 0.82) return false;
  if (b.w > b.h * 14 || b.h > b.w * 14) return false;
  if (!unit) return true;
  const thick = (2 * b.n) / b.e;
  if (big > unit * 1.15 && thick > big * 0.27 && Math.min(b.w, b.h) > unit * 0.5) return false;
  if (b.w > b.h * 2.2 && fill > 0.82 && b.h > unit * 0.5) return false;
  return !ruled(b, unit) && !(b.h > unit * 2.2 && b.w < b.h * 0.35);
}
// 表格線、底線斷掉剩下的一小截
const ruled = (b, unit) =>
  (b.w > unit * 1.3 && b.h < unit * 0.2) ||
  (b.w > unit * 3 && b.h < unit * 0.3) ||
  (b.h > unit * 1.5 && b.w < b.h * 0.2);
// 框（儲存格、按鈕、照片邊）：比字大、中間空空的，裡面還有別的筆畫
function dropFrames(list, unit) {
  const big = list.filter((b) => (b.w > unit * 1.5 || b.h > unit * 1.5) && b.n < b.w * b.h * 0.3);
  if (!big.length) return list;
  const gone = new Set(
    big.filter((f) => {
      let n = 0;
      for (const b of list)
        if (b !== f && b.x > f.x && b.y > f.y && right(b) < right(f) && low(b) < low(f) && ++n > 2) return true;
      return false;
    }),
  );
  return list.filter((b) => !gone.has(b));
}

// 一筆有多大：「一」很扁，但字和旁邊一樣大
const bulk = (b) => Math.max(b.h, Math.min(b.w, b.h * 7) * 0.9);
/** 把筆畫連成一行一行。wide：字距放多寬還算同一段（以字高計）。within：[上, 下]，上下併列只在這個範圍裡做 */
export function rowsOf(list, { wide = 0.62, within } = {}) {
  const n = list.length,
    up = list.map((_, i) => i),
    root = (i) => {
      while (up[i] !== i) {
        up[i] = up[up[i]];
        i = up[i];
      }
      return i;
    };
  const size = list.map(bulk),
    order = list.map((_, i) => i).sort((a, b) => list[a].x - list[b].x);
  const far = Math.max(...size, 1) * wide * 2;
  for (let i = 0; i < n; i++) {
    const A = list[order[i]],
      sa = size[order[i]];
    let reach = right(A);
    for (let j = i + 1; j < n; j++) {
      const B = list[order[j]],
        sb = size[order[j]];
      if (B.x > reach + far) break;
      const gap = B.x - right(A);
      if (gap > Math.min(Math.max(sa, sb) * wide * 1.7, Math.min(sa, sb) * wide * 4)) continue;
      const v = over(A.y, low(A), B.y, low(B)),
        small = Math.min(A.h, B.h);
      if (v < small * 0.45) continue;
      if (Math.max(A.h, B.h) > small * 5 && small > 12) continue;
      up[root(order[i])] = root(order[j]);
    }
  }
  const g = new Map();
  for (let i = 0; i < n; i++) {
    const r = root(i),
      b = list[i],
      o = g.get(r);
    if (o) {
      Object.assign(o, join(o, b));
      o.parts.push(b);
    } else g.set(r, { x: b.x, y: b.y, w: b.w, h: b.h, parts: [b] });
  }
  return settle(stack([...g.values()], within));
}
// 上下結構的字排在一起（體育、電費、星星），中間剛好有一條橫的空隙，上半和下半會各連成一行，認出來是兩行亂碼。
// 左右對得齊、上下貼在一起、裡面有比這一行還扁的筆畫（半個字才會這樣）的，併回同一行
// within：細修某一列時，切進來的上一行、下一行只剩半截，看起來正像半個字。兩半都要落在那一列原本的範圍裡才併
function stack(rows, within) {
  const out = [...rows].sort((a, b) => a.y - b.y),
    inside = (r) => !within || over(r.y, low(r), within[0], within[1]) >= r.h * 0.6;
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++)
      if (inside(out[i]) && inside(out[j]) && halves(out[i], out[j])) {
        const b = out.splice(j, 1)[0];
        Object.assign(out[i], join(out[i], b));
        out[i].parts.push(...b.parts);
        j = i; // 併完變高了，前面跳過的重新看
      }
  return out;
}
function halves(a, b) {
  const H = Math.max(low(a), low(b)) - a.y,
    gap = b.y - low(a);
  if (gap > Math.max(1.5, H * 0.09) || gap < -Math.min(a.h, b.h) * 0.3) return false;
  if (Math.max(a.h, b.h) > H * 0.72) return false;
  if (over(a.x, right(a), b.x, right(b)) < Math.max(a.w, b.w) * 0.72) return false;
  const flat = (r) => r.parts.some((p) => p.w >= r.h * 1.2 && p.w <= H * 1.35 && p.h > 2);
  return flat(a) || flat(b);
}
// 落單的點、頓號、引號、「二」的上下兩筆：收回它旁邊那一行
function settle(rows) {
  rows.sort((a, b) => b.w * b.h - a.w * a.h);
  const keep = [];
  for (const r of rows) {
    let best = null,
      near = Infinity;
    for (const k of keep) {
      const m = k.h * 0.42,
        inY = over(r.y, low(r), k.y - m * 0.35, low(k) + m * 0.35) >= r.h * 0.6,
        gap = Math.max(0, r.x - right(k), k.x - right(r));
      if (!inY || gap > k.h * 0.75 || r.h > k.h * 1.25 || gap >= near) continue;
      near = gap;
      best = k;
    }
    if (best) {
      Object.assign(best, join(best, r));
      best.parts.push(...r.parts);
    } else keep.push(r);
  }
  return keep;
}
const inkHeight = (r) => {
  const hs = r.parts.map(bulk).sort((a, b) => b - a);
  return hs[Math.min(hs.length - 1, Math.floor(hs.length * 0.12))];
};
// 這一行像不像字：只有一小塊、整塊實心、比字小太多的都不是
function wordy(r, unit) {
  const n = r.parts.length,
    ink = r.parts.reduce((s, p) => s + p.n, 0),
    fill = ink / (r.w * r.h);
  r.em = Math.max(inkHeight(r), 4);
  if (r.em < 5 || (n < 4 && r.em < unit * 0.42)) return false;
  if (n < 3 && r.w < r.h * 0.2) return false;
  if (n === 1 && (fill > 0.7 || r.w < unit * 0.25) && r.w < unit * 0.6) return false;
  if (fill > 0.8 && r.h > unit * 0.4) return false;
  return !(n <= 2 && r.h < unit * 0.3 && r.w < unit * 0.6);
}

/** 一行裡隔很開的幾段（表格、收據）排成同一列 → [{ y, h, em, segs:[…] }] */
export function lineUp(rows) {
  const list = [...rows].sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2),
    used = new Set(),
    out = [];
  for (const r of list) {
    if (used.has(r)) continue;
    used.add(r);
    const segs = [r];
    let box = { ...r };
    for (;;) {
      let hit = null;
      for (const s of list) {
        if (used.has(s)) continue;
        const v = over(box.y, low(box), s.y, low(s));
        if (
          v < Math.min(box.h, s.h) * 0.62 ||
          (Math.max(box.em, s.em) > Math.min(box.em, s.em) * 1.7 && Math.min(box.w, s.w) > Math.max(box.em, s.em) * 2.5)
        )
          continue;
        if (segs.some((k) => over(k.x, right(k), s.x, right(s)) > 0)) continue;
        hit = s;
        break;
      }
      if (!hit) break;
      used.add(hit);
      segs.push(hit);
      box = { ...join(box, hit), em: Math.max(box.em, hit.em) };
    }
    segs.sort((a, b) => a.x - b.x);
    out.push({ ...box, em: Math.max(...segs.map((s) => s.em)), segs });
  }
  return out;
}
/** 閱讀順序：左右兩欄先讀完左邊再讀右邊；表格一列一列讀。回傳一串「列」，每列有一段或好幾段 */
export function readingOrder(rows) {
  if (rows.length < 2) return lineUp(rows);
  const em = median(rows.map((r) => r.em));
  // 能不能從中間直直切一刀，左右兩邊都是完整的字
  const xs = [...rows].sort((a, b) => a.x - b.x);
  let cut = null,
    edge = right(xs[0]);
  for (let i = 1; i < xs.length; i++) {
    const gap = xs[i].x - edge;
    if (gap > em * 1.5 && (!cut || gap > cut.gap)) cut = { gap, x: edge + gap / 2 };
    edge = Math.max(edge, right(xs[i]));
  }
  // 上下也看一次：有明顯空白的先上下分開（標題在上、兩欄在下）
  const ys = [...rows].sort((a, b) => a.y - b.y),
    parts = [];
  let base = low(ys[0]),
    group = [ys[0]];
  for (let i = 1; i < ys.length; i++) {
    if (ys[i].y >= base - 1) {
      parts.push({ group, gap: ys[i].y - base });
      group = [];
    }
    group.push(ys[i]);
    base = Math.max(base, low(ys[i]));
  }
  parts.push({ group, gap: 0 });
  if (cut) {
    const L = rows.filter((r) => r.x < cut.x),
      R = rows.filter((r) => r.x >= cut.x);
    if (!tabular(L, R, em)) return [...readingOrder(L), ...readingOrder(R)];
    return lineUp(rows);
  }
  if (parts.length > 1) {
    const out = [];
    let run = [];
    const flush = () => {
      if (run.length) out.push(...(run.length < rows.length ? readingOrder(run) : lineUp(run)));
      run = [];
    };
    // 一次只分開「切得出左右欄」與「切不出」的段落，連續的多欄要留在一起才看得出是表格還是欄
    let kind = null;
    for (const p of parts) {
      const k = p.group.length > 1;
      if (kind !== null && k !== kind) flush();
      kind = k;
      run.push(...p.group);
    }
    flush();
    return out;
  }
  return lineUp(rows);
}
// 左右一列一列對得齊、每格又短的是表格
function tabular(L, R, em) {
  const pair = (a, list) =>
    list.some(
      (b) => Math.abs(a.y + a.h / 2 - b.y - b.h / 2) < em * 0.32 && Math.max(a.em, b.em) < Math.min(a.em, b.em) * 1.45,
    );
  if (L.length === 1 || R.length === 1) return pair(L[0], R) && pair(R[0], L);
  const share = (A, B) => A.filter((a) => pair(a, B)).length / A.length,
    wide = (A) => median(A.map((a) => a.w / a.em));
  return share(R, L) >= 0.7 && share(L, R) >= 0.4 && Math.min(wide(L), wide(R)) < 9;
}

// 直的還是橫的：把圖轉個方向再連一次，哪個方向連得比較長
const strung = (rows) => {
  let s = 0,
    n = 0;
  for (const r of rows) {
    const k = r.parts.length;
    s += ((k * Math.max(r.w, r.h)) / Math.max(1, Math.min(r.w, r.h))) * (r.w >= r.h ? 1 : 0.2);
    n += k;
  }
  return n ? s / n : 0;
};
const flip = (b) => ({ x: b.y, y: b.x, w: b.h, h: b.w, n: b.n });
export function directionOf(list, unit = sizeOf(list)) {
  const L = list.filter((b) => bulk(b) > unit * 0.45);
  if (L.length < 6) return { dir: 'h', sure: 0 };
  const tight = { wide: 0.3 },
    h = strung(rowsOf(L, tight)),
    v = strung(rowsOf(L.map(flip), tight));
  return { dir: v > h * 1.35 ? 'v' : 'h', sure: Math.max(h, v) / Math.max(0.01, Math.min(h, v)) };
}

/**
 * 整張圖 → { rows, img, k, angle, W, H, dir }。rows 的座標在 img 上；k＝img 比原圖放大幾倍，angle＝轉正了幾度。
 * hold：已經知道方向時不再判斷
 */
export function layout(gray, { deskew = true } = {}) {
  let k = 1,
    src = gray;
  const long = Math.max(gray.w, gray.h);
  if (long > MAX) {
    k = MAX / long;
    src = resize(gray, gray.w * k, gray.h * k);
  }
  let c = clean(src),
    list = strokes(c, src),
    unit = sizeOf(list);
  const zoom = Math.min(24 / (unit || 24), 2.4, Math.sqrt(4.2e6 / (gray.w * gray.h)));
  if (unit && unit < 18 && k === 1 && zoom > 1.2) {
    k = zoom;
    src = resize(gray, gray.w * k, gray.h * k);
    c = clean(src);
    list = strokes(c, src);
    unit = sizeOf(list);
  } // 字太小：放大再看一次，筆畫才不會黏在一起、標點才不會不見
  let angle = 0;
  if (deskew && list.length > 12) {
    const { dir } = directionOf(list),
      s = skewOf(dir === 'v' ? turn(paintOf(list, c), 90) : paintOf(list, c));
    if (Math.abs(s.angle) > 0.35 && s.sure > 1.12) {
      angle = s.angle;
      src = rotate(src, angle, edgeTone(src));
      c = clean(src);
      list = strokes(c, src);
      unit = sizeOf(list);
    }
  }
  // 底色的範圍要跟著字的大小：小按鈕裡的字要看近一點，大標題的筆畫比「附近」還粗、要看遠一點，不然會被當成底挖空
  if (unit && Math.abs(c.radius / (unit * 1.15) - 1) > 0.25) {
    c = clean(src, { radius: clamp(unit * 1.15, 14, 90) });
    list = strokes(c, src, unit);
  }
  const big = unit ? clean(src, { radius: clamp(unit * 3.4, 60, 220) }) : null;
  return {
    src,
    k,
    angle,
    tone: edgeTone(src),
    W: gray.w,
    H: gray.h,
    unit,
    dir: directionOf(list).dir,
    list,
    img: c.img,
    bin: c.bin,
    noise: c.noise,
    big,
  };
}
function strokes(c, src, known) {
  const dust = c.noise >= 3 ? 7 : 3;
  let all = blobsOf(c.bin);
  const unit = known || sizeOf(all.filter((b) => inky(b, src.w, src.h, dust))) || 18;
  if (eraseRules(c.img, c.bin, { long: Math.max(unit * 3.2, 34), thick: Math.max(3, unit / 5) })) all = blobsOf(c.bin);
  return dropFrames(
    all.filter((b) => inky(b, src.w, src.h, dust, unit)),
    unit,
  );
}
// 字大概多高：用面積加權，雜點才不會拉低
function sizeOf(list) {
  const v = list.filter((b) => b.h >= 5 && b.w < b.h * 5).sort((a, b) => a.h - b.h);
  let s = 0;
  const all = v.reduce((n, b) => n + b.w * b.h, 0);
  for (const b of v) {
    s += b.w * b.h;
    if (s >= all * 0.5) return b.h;
  }
  return 0;
}
const edgeTone = (img) => {
  const v = [];
  for (let x = 0; x < img.w; x += 7) v.push(img.data[x], img.data[(img.h - 1) * img.w + x]);
  for (let y = 0; y < img.h; y += 7) v.push(img.data[y * img.w], img.data[y * img.w + img.w - 1]);
  return median(v);
};
function paintOf(list, c) {
  const out = blank(c.bin.w, c.bin.h);
  for (const b of list)
    for (let y = b.y; y < low(b); y++) {
      const a = y * out.w;
      for (let x = b.x; x < right(b); x++) if (c.bin.data[a + x]) out.data[a + x] = 1;
    }
  return out;
}

/** 這一頁（已經是橫的）裡的每一列 */
export function pageRows(lay) {
  const pick = (list) => rowsOf(list).filter((r) => wordy(r, lay.unit)),
    hit = (a, b) =>
      over(a.x, right(a), b.x, right(b)) > Math.min(a.w, b.w) * 0.4 &&
      over(a.y, low(a), b.y, low(b)) > Math.min(a.h, b.h) * 0.4;
  let rows = pick(lay.list);
  // 特別大的標題第一次會漏掉或只剩碎片：用看得遠的那一份補上
  if (lay.big)
    for (const t of pick(strokes(lay.big, lay.src, lay.unit * 2.4)).filter(
      (r) => r.em > lay.unit * 1.9 && r.parts.length > 1,
    )) {
      const hits = rows.filter((r) => hit(r, t));
      if (hits.every((r) => r.em < t.em * 0.6 && (r.parts.length < 3 || r.em < lay.unit * 0.6)))
        rows = [...rows.filter((r) => !hits.includes(r)), t];
    }
  return readingOrder(rows);
}

const high = (l) => {
  const s = [...l].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length * 0.72)] : 0;
};
// 底色照這一行的字高重算一次，再把外框收準：小按鈕、表頭、大標題都會變乾淨，被旁邊吃掉的字也找得回來
function refine(row, lay, sign = 0) {
  const tall =
      high(
        row.segs
          .flatMap((s) => s.parts)
          .map(bulk)
          .filter((h) => h > Math.min(row.em, lay.unit * 1.2) * 0.35),
      ) || row.em,
    m = Math.ceil(tall * 1.3),
    ox = row.x - m,
    oy = row.y - m,
    img = crop(lay.src, ox, oy, row.w + m * 2, row.h + m * 2, lay.tone);
  const c = clean(img, { radius: clamp(tall * 1.1, 8, 260), noise: lay.noise, sign }),
    dust = lay.noise >= 3 ? 7 : 3,
    mid = row.y + row.h / 2 - oy;
  let all = blobsOf(c.bin);
  if (eraseRules(c.img, c.bin, { long: tall * 2.4, thick: Math.max(3, tall / 5) })) all = blobsOf(c.bin);
  const dash = (b) =>
      b.w > tall * 1.3 && b.w < tall * 3.2 && b.h < tall * 0.2 && Math.abs(b.y + b.h / 2 - mid) < row.h * 0.22,
    dashes = all.filter(dash); // 破折號留著，表格線擦掉
  for (const b of all) if (ruled(b, tall) && !dash(b)) wipe(c.img, b);
  const parts = dropFrames(
      all.filter((b) => inky(b, 1e6, 1e6, dust, tall)),
      tall,
    ),
    segs = rowsOf(parts, { within: [row.y - oy, low(row) - oy] }).filter((r) => wordy(r, tall) && r.y < mid && low(r) > mid),
    { up, down } = c.img,
    mixed = !sign && up > 0 && down > 0 && Math.min(up, down) > Math.max(up, down) * 0.3;
  if (!segs.length && inked(c.img, m, m + row.w, m, m + row.h) < tall * tall * 0.25) return null;
  if (!segs.length)
    return {
      row: { ...row, x: m, y: m, segs: row.segs.map((s) => ({ ...s, x: s.x - ox, y: s.y - oy })) },
      sheet: c.img,
      ox,
      oy,
      mixed,
    };
  for (const b of dashes)
    if (segs.some((q) => right(q) < b.x + 2) && segs.some((q) => q.x > right(b) - 2))
      segs.push({ ...b, em: tall, parts: [b] });
  // 重算後兩端少了字（花的底、描邊的字）就照原來的寬度，只收上下
  const x0 = row.x - ox,
    x1 = x0 + row.w,
    left = Math.min(...segs.map((s) => s.x)),
    end = Math.max(...segs.map(right)),
    fill = (x, w) => segs.push({ x, y: segs[0].y, w, h: segs[0].h, em: tall, parts: [] });
  if (left > x0 + tall * 0.5) fill(x0, left - x0);
  if (end < x1 - tall * 0.5) fill(end, x1 - end);
  segs.sort((a, b) => a.x - b.x);
  const box = segs.reduce(join);
  return { row: { ...box, em: Math.max(...segs.map((s) => s.em)), segs }, sheet: c.img, ox, oy, mixed };
}
const wipe = (img, b) => {
  for (let y = Math.max(0, b.y - 1); y < Math.min(img.h, low(b) + 1); y++)
    img.data.fill(255, y * img.w + Math.max(0, b.x - 1), y * img.w + Math.min(img.w, right(b) + 1));
};
const inked = (img, x0, x1, y0, y1) => {
  let n = 0;
  for (let y = Math.max(0, y0); y < Math.min(img.h, y1); y++)
    for (let x = Math.max(0, x0); x < Math.min(img.w, x1); x++) if (img.data[y * img.w + x] < 120) n++;
  return n;
};

/** 一列 → 幾張剛好的橫條（表格、收據隔很開的各切一張，連在一起認空隙會變成亂碼）→ { pieces:[{ img, x, w, gap }], box, em, mixed }。mixed：亮暗都有（描邊的字），要用 sign 再切一次比較 */
export function stripOf(found, lay, { height = 46, margin = 0.16, sign = 0 } = {}) {
  const fine = refine(found, lay, sign);
  if (!fine) return null;
  const { row, sheet, ox, oy, mixed } = fine,
    em = row.em,
    pad = Math.max(2, Math.round(em * margin)),
    runs = [],
    h = row.h + pad * 2,
    z = height / h;
  for (const s of row.segs) {
    const r = runs.at(-1),
      gap = r ? s.x - r.to : 0;
    if (r && gap < em) r.to = Math.max(r.to, right(s));
    else runs.push({ from: s.x, to: right(s), gap: gap / em });
  }
  const pieces = runs.map((s, i) => {
    const to = s.to + (i === runs.length - 1 ? tail(sheet, s.to, row.y, row.h, em) : 0),
      w = to - s.from + pad * 2;
    return {
      img: resize(crop(sheet, s.from - pad, row.y - pad, w, h), Math.max(8, w * z), height),
      x: s.from - pad + ox,
      w,
      gap: s.gap,
    };
  });
  return { pieces, box: { x: row.x + ox, y: row.y + oy, w: row.w, h: row.h }, em, mixed };
}
// 行尾淡淡的句號、逗號：右邊半個字裡只有淡的東西才一起帶進來，有黑的就是別的東西
function tail(img, x, y, h, em) {
  const w = Math.round(em * 0.62),
    to = Math.min(img.w, x + w);
  let faint = false;
  for (let j = Math.max(0, y); j < Math.min(img.h, y + h); j++)
    for (let i = x + 2; i < to; i++) {
      const v = img.data[j * img.w + i];
      if (v < 120) return 0;
      if (v < 200) faint = true;
    }
  return faint ? w : 0;
}
/** 直排的一欄 → 把每個字切開，改成橫的一排（這樣不用另外的直排語言檔） */
export function columnStrip(col, lay, { height = 46 } = {}) {
  const em = Math.max(col.w, 6),
    ys = new Int32Array(col.h);
  for (const p of col.parts) for (let y = p.y; y < low(p); y++) ys[y - col.y]++;
  const cells = [];
  let a = 0;
  while (a < col.h) {
    while (a < col.h && !ys[a]) a++;
    if (a >= col.h) break;
    let b = a;
    while (b < col.h && ys[b]) b++;
    cells.push([a, b]);
    a = b;
  }
  // 上下分開的筆畫（二、言）併回一個字：高度不到一個字的往下併
  const glyphs = [];
  for (const c of cells) {
    const g = glyphs.at(-1);
    if (g && c[1] - g[0] <= em * 1.12 && (g[1] - g[0] < em * 0.62 || c[1] - c[0] < em * 0.5) && c[0] - g[1] < em * 0.34)
      g[1] = c[1];
    else glyphs.push([...c]);
  }
  const m = Math.ceil(em * 1.2),
    sheet = clean(crop(lay.src, col.x - m, col.y - m, col.w + m * 2, col.h + m * 2, lay.tone), {
      radius: clamp(em * 1.05, 8, 260),
      noise: lay.noise,
    }).img;
  const pad = Math.max(1, Math.round(em * 0.07)),
    cell = em + pad * 2,
    strip = blank(cell * glyphs.length, cell, 255);
  glyphs.forEach(([p, q], i) => {
    const h = Math.min(cell, q - p),
      im = crop(sheet, m - pad, m + p, cell, h),
      top = Math.round((cell - h) / 2);
    for (let r = 0; r < h; r++)
      strip.data.set(im.data.subarray(r * cell, (r + 1) * cell), (top + r) * strip.w + i * cell);
  });
  return { img: resize(strip, Math.max(8, (strip.w * height) / cell), height), z: height / cell, glyphs, cell };
}
export { groundOf, turn };
