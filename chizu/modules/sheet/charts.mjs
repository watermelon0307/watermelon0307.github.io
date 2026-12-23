// 放在表上的圖表。圖存在工作表的 charts 裡，只記範圍和樣子；資料永遠從格子現讀，格子變了圖就跟著變。
import { html, useRef, useState, useLayoutEffect, useEffect, useMemo } from '../../core/lib.mjs';
import { IconBtn, menu, toast, cx, loadCSS } from '../../core/ui.mjs';
import { shortId } from '../../core/id.mjs';
import { tableIn } from './model.mjs';
import { dataBox } from './ops.mjs';
import { nameOf } from './session.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
let lib = null; const load = () => (lib ||= import('../../charts/index.mjs'));
export const homeOf = (s, c, home = s.sheet) => (c.sheet ? s.book.find(c.sheet) : home);
/** 範圍 → 圖表吃的物件列。第一個不是數字的欄當名稱，其餘數字欄各是一組。 */
export function chartRows(sheet, c) {
  if (!sheet || c.lost) return null; const t = tableIn(sheet, c.box, { header: c.header }), blank = (v) => v === null || v === '', seen = (r) => !sheet.isHidden(c.box.r1 + (t.header ? 1 : 0) + r); let { head, rows } = t; rows = rows.filter((r, i) => !r.every(blank) && seen(i)); if (c.turn) { const all = [head, ...rows], w = head.length; head = all.map((r, i) => String(r[0] ?? `列 ${i}`)); rows = Array.from({ length: w - 1 }, (_, k) => all.map((r) => r[k + 1])); }
  const nums = head.map((_, i) => i).filter((i) => { const v = rows.map((r) => r[i]).filter((x) => !blank(x)); return v.length && v.filter((x) => typeof x === 'number').length >= v.length * 0.7; }); let x = c.x != null ? head.indexOf(c.x) : head.findIndex((_, i) => !nums.includes(i)); const year = x < 0 && nums.length > 1 && /年|月|日|季|週|編號|year|month|date/i.test(head[nums[0]]); if (year) x = nums[0]; const ys = nums.filter((i) => i !== x && !(c.hide || []).includes(head[i])); if (!ys.length) return { rows: [], head, x: null, ys: [], nums: nums.map((i) => head[i]) };
  const key = x < 0 ? '項目' : head[x]; return { head, x: key, ys: ys.map((i) => head[i]), nums: nums.filter((i) => i !== x).map((i) => head[i]), rows: rows.map((r, i) => ({ [key]: x < 0 ? String(i + 1) : blank(r[x]) ? '（空白）' : year ? String(r[x]) : r[x], ...Object.fromEntries(ys.map((k) => [head[k], typeof r[k] === 'number' ? r[k] : null])) })) };
}
export const TYPES = [['bar', '長條', 'chart-column'], ['hbar', '橫條', 'chart-bar'], ['line', '折線', 'chart-line'], ['area', '面積', 'chart-area'], ['stacked', '堆疊', 'chart-column-stacked'], ['donut', '圓環', 'chart-pie'], ['scatter', '散布', 'chart-scatter'], ['radar', '雷達', 'radar'], ['treemap', '方塊', 'layout-dashboard'], ['funnel', '漏斗', 'filter']];
/** 看資料長什麼樣子挑一張圖：有時間用折線，占比用圓環，其餘比大小用長條。 */
export async function suggest(d) { if (!d?.rows.length) return 'bar'; const { autoChart } = await load(); let best = null; try { best = autoChart(d.rows).map((x) => x.chart).find((t) => TYPES.some(([k]) => k === t)); } catch { /* 用下面的 */ } const time = d.rows.every((r) => /^\d{4}([-/年]\d{1,2})?/.test(String(r[d.x]))); return time && d.rows.length > 2 ? 'line' : best && !['radar', 'treemap', 'funnel'].includes(best) ? best : 'bar'; }
function propsFor(c, d) {
  const y = d.ys[0], one = { x: d.x, y }, many = { x: d.x, series: d.ys.map((k) => ({ key: k, name: k })) }, t = c.type; if (t === 'donut' || t === 'treemap' || t === 'funnel') return { data: d.rows.map((r) => ({ name: String(r[d.x]), value: r[y] ?? 0 })) }; if (t === 'scatter') { const two = d.ys.length > 1; return { data: d.rows.filter((r) => r[d.ys[0]] !== null), x: two ? d.ys[0] : (r, i) => i + 1, y: two ? d.ys[1] : d.ys[0], label: d.x, xName: two ? d.ys[0] : '第幾筆', yName: two ? d.ys[1] : d.ys[0], trend: two }; }
  return { data: d.rows, ...(d.ys.length > 1 ? many : one), ...(t === 'hbar' ? { direction: 'horizontal' } : t === 'bar' ? { direction: 'vertical' } : {}) };
}
/** 畫一張圖（表上的、面板裡的預覽、筆記裡的都用這個）。 */
export function ChartBody({ c, data, height }) {
  const [C, set] = useState(null); useEffect(() => { load().then((m) => set(() => m.Chart), (e) => console.error(e)); }, []); if (!data) return html`<p class="ss-ch-no">原本的資料被刪掉了，重新選一次範圍。</p>`; if (!data.rows.length || !data.ys.length) return html`<p class="ss-ch-no">這個範圍裡沒有數字。</p>`; if (!C) return null;
  const type = { hbar: 'bar', stacked: 'bar' }[c.type] || c.type; return html`<${C} type=${type} ...${propsFor(c, data)} ...${c.type === 'stacked' ? { stacked: true, direction: 'vertical' } : {}} title=${c.title || undefined} unit=${c.unit || undefined} height=${height} table=${false} animate=${false} />`;
}
export const setChart = (s, id, patch, label = '改圖表') => s.do(label, (x) => { x.extra = { ...x.extra, charts: (x.extra.charts || []).map((c) => (c.id === id ? { ...c, ...(typeof patch === 'function' ? patch(c) : patch) } : c)) }; }, { merge: 'ch' + id });
export const dropChart = (s, id) => { if (s.do('刪除圖表', (x) => { x.extra = { ...x.extra, charts: (x.extra.charts || []).filter((c) => c.id !== id) }; })) toast('已刪除圖表', { action: { label: '復原', run: () => s.undo() } }); };
/** 圖放在哪一格：不壓在凍結的列和欄底下，不然標題會被蓋住 */
export const clearOf = (sheet, { row, col }) => ({ row: Math.max(sheet.frozen.rows, row), col: Math.max(sheet.frozen.cols, col) });
/** 用選到的範圍畫一張圖，放在資料旁邊。 */
export async function startChart(s, { type, title = '', box = dataBox(s), sheet = s.sheet } = {}) {
  const c0 = { box }, d = chartRows(sheet, c0); if (!d || !d.ys.length) return void toast('選一塊有數字的範圍，再畫圖。', { tone: 'warn' }); const g = s.grid, used = sheet.bounds() || box, wide = !g || g.w > 700, list = sheet.extra.charts || [], n = list.length;
  const at = clearOf(sheet, wide ? { row: Math.max(0, box.r1), col: used.c2 + 1 } : { row: used.r2 + 2, col: 0 }), c = { id: shortId(8), box, type: type || (await suggest(d)), title: title || (d.ys.length === 1 ? d.ys[0] : ''), at, dx: 16 + (n % 5) * 18, dy: 4 + (n % 5) * 18, w: wide ? 440 : Math.min(340, (g?.w || 380) / (g?.z || 1) - 50), h: 280 };
  if (!s.do('畫圖表', (x) => { x.fit(at.row + 12, at.col + 5); x.extra = { ...x.extra, charts: [...(x.extra.charts || []), c] }; })) return; s.openPanel('chart', { id: c.id, show: { sheet, box } }); requestAnimationFrame(() => { s.grid?.reveal(at.row + 9, at.col + 3); s.grid?.reveal(at.row, at.col); }); return c;
}
export function Charts({ s, g, bare }) { s.doc.geo.value; const x = s.cur.value, list = x.extra.charts || []; return html`${list.map((c) => html`<${Float} key=${c.id} s=${s} g=${g} c=${c} bare=${bare} />`)}`; }
function Float({ s, g, c, bare }) {
  const r = useRef(), rev = s.doc.rev.value, x = s.cur.value, src = homeOf(s, c, x), z = s.zoom.value, data = useMemo(() => { try { return chartRows(src, c); } catch { return null; } }, [rev, c, src]), [live, setLive] = useState(null), on = s.panel.value?.name === 'chart' && s.panel.value.id === c.id, w = live?.w ?? c.w, h = live?.h ?? c.h;
  useLayoutEffect(() => { g.stale = true; g.dirty(); return g.pin(r.current, () => { const q = g.chartBox({ ...c, ...live }); return { x: g.px(q.x) - g.sx - g.fx, y: g.px(q.y) - g.sy - g.fy }; }); }, [g, c, live]);
  const open = () => { if (!s.locked) s.openPanel('chart', { id: c.id, show: src && !c.lost ? { sheet: src, box: c.box } : null }); }, drag = (size) => (e) => {
    if (bare || s.locked || e.button) return; const touch = e.pointerType !== 'mouse'; if (touch && !on && !size) return; e.preventDefault(); e.stopPropagation(); const el = e.currentTarget, x0 = e.clientX, y0 = e.clientY; let d = null; try { el.setPointerCapture(e.pointerId); } catch { /* 指標已經放開 */ }
    const mv = (ev) => { const dx = (ev.clientX - x0) / z, dy = (ev.clientY - y0) / z; if (!d && Math.hypot(dx, dy) < 4) return; d = size ? { w: Math.max(200, c.w + dx), h: Math.max(140, c.h + dy) } : { dx: (c.dx || 0) + dx, dy: (c.dy || 0) + dy }; setLive(d); }, up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); setLive(null); if (!d) { if (!size) open(); return; } if (size) return setChart(s, c.id, { w: Math.round(d.w), h: Math.round(d.h) }, '圖表大小'); const q = g.chartBox({ ...c, ...d }), px = Math.max(g.cols.start(x.frozen.cols), q.x), py = Math.max(g.rows.start(x.frozen.rows), q.y), col = g.cols.find(px), row = g.rows.find(py); setChart(s, c.id, { at: { row, col }, dx: Math.round(px - g.cols.start(col)), dy: Math.round(py - g.rows.start(row)) }, '搬圖表'); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  const more = (e) => menu(e.currentTarget, [{ label: '改圖表', icon: 'pencil', run: open }, { label: '大小', icon: 'scaling', sub: [['小', 320, 220], ['中', 440, 280], ['大', 620, 380]].map(([label, W, H]) => ({ label, checked: c.w === W && c.h === H, run: () => setChart(s, c.id, { w: W, h: H }, '圖表大小') })) }, { label: '搬到選取的格子', icon: 'move', run: () => setChart(s, c.id, { at: clearOf(x, s.sel.peek()), dx: 0, dy: 0 }, '搬圖表') }, { label: '存成圖片', icon: 'image-down', run: async () => { const m = await load(); m.downloadChart(r.current.querySelector('.ss-ch-b'), { name: c.title || '圖表' }).catch(() => toast('沒有存成功，再試一次。', { tone: 'bad' })); } }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => dropChart(s, c.id) }]);
  return html`<figure class=${cx('ss-ch', on && 'is-on', live && 'is-live')} ref=${r} style=${{ width: w * z + 'px', height: h * z + 'px' }} aria-label=${c.title || '圖表'}><div class="ss-ch-z" style=${{ width: w + 'px', height: h + 'px', transform: z === 1 ? undefined : `scale(${z})` }}><div class="ss-ch-b" onPointerDown=${drag(false)} onClick=${(e) => { if (!on && !bare && e.detail && matchMedia('(pointer: coarse)').matches) open(); }}><${ChartBody} c=${c} data=${data} height=${h - (c.title ? 84 : 52) - (data?.ys.length > 1 ? 26 : 0)} /></div></div>${!bare && !s.locked && html`<${IconBtn} n="ellipsis" size="s" label="圖表的更多動作" class="ss-ch-m" onClick=${more} /><span class="ss-ch-g" onPointerDown=${drag(true)} aria-hidden="true" />`}</figure>`;
}
export { nameOf };
