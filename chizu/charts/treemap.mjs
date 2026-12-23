// 矩形樹圖：面積就是份量。可以分兩層（分類 → 項目），點分類會放大進去看。
import { html, useMemo, useState, useEffect } from '../core/lib.mjs';
import { Frame, memo, useSlots } from './frame.mjs';
import { items } from './data.mjs';
import { makeFormat, toNumber, shares, shareText } from './format.mjs';
import { inkFor } from './theme.mjs';
import { sum, f2, clamp } from './scale.mjs';
import { fitText, wrapText } from './measure.mjs';

const GOLD = (1 + Math.sqrt(5)) / 2, REST = '__rest';

/**
 * 切磚：由大到小一排一排放，每一排盡量接近黃金比例，不會切出又細又長的條（Bruls 等人的 squarified 演算法）。
 * values 要由大到小；回傳跟 values 對齊的 [x, y, w, h]。
 */
export function squarify(values, x, y, w, h, ratio = GOLD) {
  const out = [];
  let rest = sum(values), i = 0;
  while (i < values.length) {
    // 總和是 0 或空間用完：剩下的都是零面積
    if (!(rest > 0) || w <= 0 || h <= 0) { out.push([x, y, 0, 0]); i++; continue; }
    const k = Math.max(h / w, w / h) / (rest * ratio), worst = (total, lo, hi) => { const b = total * total * k; return Math.max(hi / b, b / lo); };
    let end = i + 1, total = values[i], lo = total, hi = total, best = worst(total, lo, hi);
    for (; end < values.length; end++) {
      const v = values[end], next = worst(total + v, Math.min(lo, v), Math.max(hi, v));
      if (next > best) break;
      total += v; lo = Math.min(lo, v); hi = Math.max(hi, v); best = next;
    }
    const across = w < h, depth = ((across ? h : w) * total) / rest;
    let at = across ? x : y;
    for (let j = i; j < end; j++) { const size = total ? ((across ? w : h) * values[j]) / total : 0; out.push(across ? [at, y, size, depth] : [x, at, depth, size]); at += size; }
    if (across) { y += depth; h -= depth; } else { x += depth; w -= depth; }
    rest -= total; i = end;
  }
  return out;
}

/** 平的清單、{ 名稱: 數字 }、巢狀 children、或帶 group 欄位的列 → [{ id, name, value, kids? }]，都由大到小 */
export function treeData(p) {
  const big = (a, b) => b.value - a.value;
  if (p.group) {
    const key = p.group, rows = Array.isArray(p.data) ? p.data : [], by = new Map();
    for (const r of rows) { const g = (typeof key === 'function' ? key(r) : r?.[key]) ?? ''; const name = g === '' ? '沒有分類' : String(g); if (!by.has(name)) by.set(name, []); by.get(name).push(r); }
    const parts = [...by].map(([name, list]) => { const q = items({ ...p, data: list }); return { id: name, name, value: sum(q.list.map((d) => d.value)), kids: q.list.sort(big), note: q.note }; });
    return { list: parts.filter((d) => d.value > 0).sort(big), note: parts.map((d) => d.note).find(Boolean) || '' };
  }
  const nested = Array.isArray(p.data) ? p.data : p.data?.children;
  if (Array.isArray(nested) && nested.some((d) => d?.children?.length)) return { list: nested.map((d) => branch(d)).filter((d) => d.value > 0).sort(big), note: '' };
  const { list, note } = items(p);
  return { list: list.filter((d) => d.value > 0).sort(big), note };
}
function branch(d) {
  const name = d.name ?? d.title ?? d.label ?? '沒有名稱', kids = (d.children || []).map(branch).filter((k) => k.value > 0).sort((a, b) => b.value - a.value);
  return { ...d, id: d.id ?? name, name: String(name), value: kids.length ? sum(kids.map((k) => k.value)) : Math.max(0, toNumber(d.value) ?? 0), kids: kids.length ? kids : undefined };
}

// 太多小塊只會是一片碎屑：留最大的，其餘併成一塊（全部在表格裡）
function trim(list, max) {
  if (list.length <= max) return list;
  const rest = list.slice(max - 1);
  return [...list.slice(0, max - 1), { id: REST, name: `其他（${rest.length} 項）`, value: sum(rest.map((d) => d.value)), slot: -1, folded: rest.map((d) => d.name) }];
}

function draw(ctx, view, p, fmt, open) {
  const { W, H, fs, theme, hidden } = ctx, dark = theme.tone === 'dark', shown = view.list.filter((d) => !hidden.has(d.id)), total = sum(shown.map((d) => d.value)), whole = shares(shown.map((d) => d.value)), GAP = 2, head = fs + 9, tiles = [], heads = [];
  const tint = (d) => theme.ramp(ctx.color(d), 7)[dark ? 2 : 1];
  squarify(shown.map((d) => d.value), 0, 0, W + GAP, H + GAP).forEach(([x, y, w, h], i) => {
    const d = shown[i], own = d.kids && w > 46 && h > head + 24;
    if (!own) { tiles.push({ d, x, y, w: w - GAP, h: h - GAP, c: tint(d), i, share: shareText(whole[i], d.value) }); return; }
    // 分類名稱佔一行，下面是裡面的項目；整塊用同一個色，靠間隔分開
    heads.push({ d, x, y, w: w - GAP, h: head, c: tint(d), share: shareText(whole[i], d.value) });
    const kids = trim(d.kids, Math.max(3, Math.round((w * h) / 1500)));
    squarify(kids.map((k) => k.value), x, y + head, w, h - head).forEach(([kx, ky, kw, kh], j) => tiles.push({ d: { ...kids[j], id: d.id + '/' + kids[j].id }, up: d, x: kx, y: ky, w: kw - GAP, h: kh - GAP, c: tint(d), i, share: shareText(Math.round((kids[j].value / total) * 100), kids[j].value) }));
  });
  const all = [...tiles.map((t) => [t.d.id, t]), ...heads.map((t) => [t.d.id, { ...t, group: true }])], at = new Map(all), r = (t) => Math.max(0, Math.min(6, t.w / 4, t.h / 4));
  const words = (t) => {
    const pad = Math.min(8, t.w * 0.1), room = t.w - pad * 2, lh = fs + 3, value = fmt.short(t.d.value), rows = Math.floor((t.h - 8) / lh);
    if (rows < 1 || room < fs * 1.8) return null;
    const names = wrapText(t.d.name, room, ctx.width, Math.min(3, Math.max(1, rows - 1))), ink = inkFor(t.c), num = rows > names.length && ctx.width(value, fs, 600) <= room;
    if (!names.length || (names[0].endsWith('…') && names[0].length < 3)) return null;
    return html`<g style=${{ fill: ink }}>${names.map((l, k) => html`<text key=${k} class="cht-t in nm" x=${f2(t.x + pad)} y=${f2(t.y + 5 + fs + k * lh)}>${l}</text>`)}${num && html`<text class="cht-t in" x=${f2(t.x + pad)} y=${f2(t.y + 5 + fs + names.length * lh)}>${value}</text>`}</g>`;
  };
  return {
    keys: [...heads.map((t) => t.d.id), ...tiles.map((t) => t.d.id)], first: (heads[0] || tiles[0])?.d.id, pickable: heads.length > 0,
    hit(x, y) { const on = (t) => x >= t.x - 1 && x <= t.x + t.w + 1 && y >= t.y - 1 && y <= t.y + t.h + 1; return (heads.find(on) || tiles.find(on))?.d.id ?? null; },
    svg: html`<g class="cht-fade">${tiles.map((t) => html`<g key=${t.d.id}><rect x=${f2(t.x)} y=${f2(t.y)} width=${f2(Math.max(0.5, t.w))} height=${f2(Math.max(0.5, t.h))} rx=${f2(r(t))} fill=${ctx.fill(t.c, t.i)} />${words(t)}</g>`)}
      ${heads.map((t) => { const name = fitText(t.d.name, t.w - 6, ctx.width), value = fmt.short(t.d.value), from = t.x + 2 + ctx.width(name) + 7; return html`<g key=${t.d.id} class="cht-group"><text class="cht-t name" x=${f2(t.x + 2)} y=${f2(t.y + fs + 1)}>${name}</text>${from + ctx.width(value) < t.x + t.w - 4 && html`<text class="cht-t n" x=${f2(from)} y=${f2(t.y + fs + 1)}>${value}</text>`}</g>`; })}</g>`,
    focus(id) {
      const t = at.get(id);
      if (!t) return null;
      const rows = [{ name: t.share, value: fmt.value(t.d.value) }], title = t.up ? `${t.up.name}　${t.d.name}` : t.d.name, inside = t.d.kids && !t.group ? t.d.kids.length : 0;
      return {
        x: t.x + t.w / 2, y: t.y + (t.group ? 0 : Math.min(t.h / 3, 18)), below: t.group ? t.h + 8 : 30, title, rows, note: t.group ? '點一下放大看' : inside ? `裡面有 ${inside} 項` : t.d.folded ? t.d.folded.slice(0, 4).join('、') + (t.d.folded.length > 4 ? '…' : '') : '', text: `${title}：${t.share}，${fmt.value(t.d.value)}`, datum: { ...t.d, group: t.up?.name, share: t.d.value / total },
        pick: t.d.kids ? () => open(t.d) : undefined, over: html`<rect class="cht-pick" x=${f2(t.x - 1)} y=${f2(t.y - 1)} width=${f2(t.w + 2)} height=${f2(t.h + 2)} rx=${f2(r(t) + 1)} />`
      };
    }
  };
}

/** 矩形樹圖。用法見 index.mjs。 */
export const Treemap = memo((p) => {
  const tree = useMemo(() => treeData(p), [p.data, p.x, p.y, p.name, p.value, p.group]), fmt = useMemo(() => makeFormat(p.format, p.unit), [p.format, p.unit]), [path, setPath] = useState([]), slotOf = useSlots(), total = sum(tree.list.map((d) => d.value));
  useEffect(() => setPath([]), [tree]);
  const list = useMemo(() => slotOf(trim(tree.list, p.max || 40)).map((d) => (tree.list.length > 8 && !tree.list.some((q) => q.kids) && !d.color ? { ...d, slot: d.slot === -1 && d.id === REST ? -1 : 0 } : d)), [tree, p.max]);
  // 放大之後裡面的項目沿用外層的顏色，看得出還在同一類
  const inside = path.length ? path[path.length - 1] : null, view = inside ? { list: trim(inside.kids, 40).map((d) => ({ ...d, slot: inside.slot, color: inside.color })) } : { list };
  const step = (n) => setPath(path.slice(0, n)), above = path.length > 0 && html`<nav class="cht-crumbs" aria-label="目前看的範圍"><button type="button" onClick=${() => step(0)}>全部</button>${path.map((d, i) => html`<span key=${i}><i aria-hidden="true">›</i>${i === path.length - 1 ? html`<b aria-current="true">${d.name}</b>` : html`<button type="button" onClick=${() => step(i + 1)}>${d.name}</button>`}</span>`)}</nav>`;
  const flat = tree.list.flatMap((d) => (d.kids ? d.kids.map((k) => [d.name, k.name, k.value]) : [['', d.name, d.value]])), many = tree.list.some((d) => d.kids);
  return html`<${Frame} p=${p} kind="treemap" name="矩形樹圖" above=${above} empty=${!total} items=${view.list} legend=${false} height=${(W) => clamp(W * 0.62, 220, 320)} note=${tree.note}
    draw=${(ctx) => draw(ctx, view, p, fmt, (d) => p.drill !== false && setPath([...path, { ...d, slot: d.slot ?? inside?.slot }]))}
    table=${() => ({ head: [...(many ? ['分類'] : []), '項目', '數字', '占比'], rows: flat.map((r) => [...(many ? [r[0]] : []), r[1], fmt.value(r[2]), shareText(Math.round((r[2] / total) * 100), r[2])]), raw: flat.map((r) => [...(many ? [r[0]] : []), r[1], r[2], r[2] / total]) })}
    summary=${total ? `${tree.list.length} ${many ? '類' : '項'}，合計 ${fmt.value(total)}，最大的是${tree.list[0].name}` : '沒有資料'} />`;
});
