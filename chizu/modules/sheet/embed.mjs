// 嵌在筆記、儀表板裡的試算表：只能看和捲動，按「打開」才去改。那邊改了，這裡馬上跟著變。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { Btn, IconBtn, Skeleton, cx, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { needStyle } from './css.mjs';
import { GridView, useSession } from './board.mjs';
import { ChartBody, chartRows, homeOf } from './charts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 唯讀的試算表。sheet：哪一張（名稱）；range：先捲到哪裡；height：格子區多高；open：不要「打開」按鈕就給 false。 */
export function SheetView({ id, sheet = '', range = '', height = 0, open = true }) {
  const o = store.get(id), pane = usePane(), s = useSession(id, { readOnly: true, quiet: true }), [ready, set] = useState(false); useEffect(() => { needStyle().then(() => set(true)); }, []); useEffect(() => { if (s && !s.broken && (sheet || range)) s.goTo([sheet && `'${sheet.replace(/'/g, "''")}'`, range || 'A1'].filter(Boolean).join('!')); }, [s, sheet, range]);
  if (!o || o.deletedAt || o.kind !== 'sheet' || s?.broken) return html`<div class="ss-embed"><p class="ss-embed-no">這本試算表刪掉了，或還沒同步到這台裝置</p></div>`; if (!s || !ready) return html`<div class="ss-embed" style=${{ height: (height || 240) + 'px' }}><${Skeleton} lines=${5} /></div>`;
  const now = s.cur.value, tabs = s.book.sheets.filter((x) => !x.hidden), u = now.bounds(), h = height || Math.min(340, Math.max(112, ((u?.r2 ?? 2) + 2) * 28)); s.doc.rev.value;
  return html`<div class="ss-embed"><div style=${{ height: h + 'px' }}><${GridView} s=${s} bare on=${{}} /></div>${(open || tabs.length > 1) && html`<footer><div class="ss-tabs-l">${tabs.length > 1 && !sheet && tabs.map((x) => html`<button type="button" key=${x.id} class=${cx('ss-tab', x === now && 'is-on')} onClick=${() => s.show(x)}><span>${x.name}</span></button>`)}</div>${open && html`<${Btn} size="s" kind="plain" onClick=${() => pane.go(`#/sheet/${id}?at=${encodeURIComponent(`'${now.name.replace(/'/g, "''")}'!A1`)}`)}>打開</${Btn}>`}</footer>`}</div>`;
}
/** 只放其中一張圖表（給儀表板用）。 */
export function SheetChart({ id, chart, height = 220 }) { const s = useSession(id, { readOnly: true, quiet: true }), rev = s?.doc?.rev.value, got = useMemo(() => { if (!s?.book) return null; for (const x of s.book.sheets) { const c = (x.extra.charts || []).find((y) => y.id === chart); if (c) return { c, data: chartRows(homeOf(s, c, x), c) }; } return null; }, [s, rev, chart]); return got ? html`<${ChartBody} c=${got.c} data=${got.data} height=${height} />` : null; }
export { IconBtn, titleOf };
