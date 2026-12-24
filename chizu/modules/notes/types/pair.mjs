// 原始碼和成品兩邊捲到同一個地方。
// 一行網址在右邊可能是一大張圖，照比例捲會越差越遠；所以記住「第幾行是哪一塊」，一段一段對。

/** 讀好的文件（mdToBlocks 加 segments）→ [{ line, id }]，由上到下 */
export function tiesOf(doc, src) {
  const { lines, list } = doc.segments, head = src.split('\n').length - lines.length;              // 最前面的筆記屬性不算在段落裡
  return list.flatMap(({ from, to, blocks }) => blocks.map((b, i) => ({ line: head + from + Math.floor((i * (to - from)) / blocks.length), id: b.id })));
}

/** 兩邊的刻度 [[原始碼的高度, 成品的高度], …]，有頭有尾，兩邊都一直往下 */
export function marksOf(ties, lineY, blockY, end) {
  const out = [[0, 0]];
  for (const { line, id } of ties) { const m = [lineY(line), blockY(id)], was = out[out.length - 1]; if (m.every((y, i) => y != null && y > was[i] && y < end[i])) out.push(m); }
  return [...out, end];
}

/** 一邊的高度換成另一邊的。side：0 從原始碼換過去，1 從成品換過去 */
export function across(marks, y, side) {
  const k = Math.max(1, marks.findIndex((m) => m[side] >= y)), [a, b] = [marks[k - 1], marks[k]], other = 1 - side;
  return a[other] + (b[other] - a[other]) * Math.min(1, (y - a[side]) / Math.max(1, b[side] - a[side]));
}

/** 量兩邊現在每一段在哪裡 */
export function measure(source, view, ties) {
  const inside = (box) => { const top = box.getBoundingClientRect().top - box.scrollTop; return (el) => (el ? el.getBoundingClientRect().top - top : null); };
  const lines = source.querySelector('.eb-cl')?.children || [], blocks = new Map([...view.querySelectorAll('[data-id]')].map((el) => [el.dataset.id, el])), a = inside(source), b = inside(view);
  return marksOf(ties, (n) => a(lines[n]), (id) => b(blocks.get(id)), [source.scrollHeight, view.scrollHeight]);
}

const room = (el) => Math.max(0, el.scrollHeight - el.clientHeight);
/** 讓另一邊跟上。對的那個點從畫面最上面慢慢移到最下面，所以捲到頭、捲到底，兩邊都會一起到 */
export function follow(source, view, ties, side) {
  const [from, to] = side ? [view, source] : [source, view]; if (!room(from)) return;
  to.scrollTop = (across(measure(source, view, ties), (from.scrollTop * from.scrollHeight) / room(from), side) * room(to)) / to.scrollHeight;
}

/** 沒改到的段落沿用上一次的區塊：圖和公式才不會每打一個字就重畫一次 */
export function keepSame(doc, was) {
  const textOf = (d, s) => d.segments.lines.slice(s.from, s.to).join('\n'), pool = new Map(), swap = new Map();
  for (const s of was?.segments.list || []) { const k = textOf(was, s); if (!pool.has(k)) pool.set(k, []); pool.get(k).push(s.blocks); }
  for (const s of doc.segments.list) { const old = pool.get(textOf(doc, s))?.shift(); if (old?.length === s.blocks.length) { s.blocks.forEach((b, i) => swap.set(b.id, old[i])); s.blocks = old; } }
  return { ...doc, blocks: doc.blocks.map((b) => swap.get(b.id) || b) };
}
