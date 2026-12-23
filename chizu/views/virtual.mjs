// 很長的清單只畫看得到的部分。先把「分組標題、每一筆、新增列」攤平成一串有高度的列，再依捲動位置切出要畫的那一段。
import { useState, useLayoutEffect, useCallback, Component } from '../core/lib.mjs';

/**
 * → { rows:[{ t:'group'|'item'|'add', key, y, h, item?, group?, i? }], flat:[只有 item 的列], total }
 * 沒有分組時只有 item，最後一列是 add（add:false 就不要）。同一筆出現在兩組時 key 不同。
 */
export function layoutRows({ items, groups = [], folded = [], h = 42, gh = 44, ah = 42, add = true, gap = 0 }) {
  const rows = [], flat = []; let y = 0; const put = (t, key, height, more) => { const r = { t, key, y, h: height, ...more }; rows.push(r); y += height; return r; };
  const list = (its, g) => { for (const item of its) { const r = put('item', g ? g.id + '|' + item.id : item.id, h, { item, group: g, i: flat.length }); flat.push(r); } };
  if (!groups.length) { list(items); if (add) put('add', 'add', ah); } else groups.forEach((g, i) => { if (i && gap) y += gap; const shut = folded.includes(g.id || '-'); put('group', 'g|' + g.id, gh, { group: g, folded: shut }); if (shut) return; list(g.items, g); if (add && !g.fixed) put('add', 'a|' + g.id, ah, { group: g }); });
  return { rows, flat, total: y };
}
const seek = (rows, y) => { let a = 0, b = rows.length; while (a < b) { const m = (a + b) >> 1; if (rows[m].y + rows[m].h <= y) a = m + 1; else b = m; } return a; };
/** 目前要畫的列。scroller 是會捲動的元素，offset 是列表上方固定不動的高度（表頭）。 */
export function useRows(scroller, { rows, total }, offset = 0) {
  const [r, set] = useState([0, 40]), calc = useCallback(() => { const el = scroller.current; if (!el) return; const top = el.scrollTop - offset, a = Math.max(0, (seek(rows, top - 260) >> 2) << 2), b = Math.min(rows.length, ((seek(rows, top + (el.clientHeight || 800) + 260) >> 2) + 2) << 2); set((o) => (o[0] === a && o[1] === b ? o : [a, b])); }, [rows, total, offset]);
  useLayoutEffect(() => { const el = scroller.current; if (!el) return undefined; calc(); const ro = new ResizeObserver(calc); ro.observe(el); el.addEventListener('scroll', calc, { passive: true }); return () => { ro.disconnect(); el.removeEventListener('scroll', calc); }; }, [calc]);
  return rows.slice(r[0], r[1]);
}
/** 只有收到的東西變了才重畫（裡面不能用 hooks）。 */
export const pure = (draw) => class extends Component { shouldComponentUpdate(next) { const p = this.props; for (const k in next) if (next[k] !== p[k]) return true; return false; } render(p) { return draw(p); } };
