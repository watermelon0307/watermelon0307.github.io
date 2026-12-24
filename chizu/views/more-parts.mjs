// 日曆、時間軸、甘特圖、四象限、樹狀…共用的零件：拖曳、點一下、選單、排日期、一行一筆。
import { html, useRef, useEffect } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Check, Empty, Field, Select, menu, toast, popover, pickDate, justDragged, loadCSS, useLatest, dragPress, dragScroll, dragging, confirm } from '../core/ui.mjs';
import { today, fmtRelDay, fmtShort, diffDays } from '../core/time.mjs';
import { viewInfo } from './registry.mjs';
import { toneProps, Meta } from './cell.mjs';
import { iconFor, standIn } from './fields.mjs';
import { isDue, dateFields, spanOf, moveWrites, spanWrites, placeWrites, clearWrites, stretchSpan } from './more-dates.mjs';

if (typeof document !== 'undefined') await loadCSS(new URL('./more.css', import.meta.url).href);      // 等樣式到了才算載入好，不會先閃一下沒排版的樣子

export const NONE = [];
export const nameOf = (source, item) => source.get(item, 'title') || standIn(source, item) || '未命名';
/** 視圖自己的設定，放進「顯示」面板。noFields：這種視圖用不到欄位清單 */
export const setPanel = (type, panel, more) => Object.assign(viewInfo(type), { panel, ...more });
export const Pick = ({ label, value, options, none, onChange }) => html`<${Field} label=${label} row><${Select} size="s" label=${label} value=${value ?? ''} options=${[...(none ? [{ v: '', label: none }] : []), ...options]} onChange=${(v) => onChange(v || null)} /></${Field}>`;
export const asOptions = (fields) => fields.map((f) => ({ v: f.id, label: f.name, icon: iconFor(f) }));

// ---------- 顏色 ----------
const COLORED = ['status', 'select', 'multi', 'color'];
export const colorFields = (source) => source.fields.filter((f) => COLORED.includes(f.type) && !f.hidden);
/** 用哪一欄上色：自己選的，不然看狀態 */
export function colorField(source, view) {
  const id = view.opts?.color; if (id === 'none') return null;
  return (id && source.field(id)) || source.stateField || colorFields(source)[0] || null;
}
export function toneOf(source, field, item) {
  const v = field && source.get(item, field.id), one = Array.isArray(v) ? v[0] : v;
  return toneProps(field?.type === 'color' ? one : field?.options?.find((o) => o.id === one)?.color || 'gray');
}
/** 圖表、圖譜吃的顏色：色票名直接給，色盤裡沒有的換成變數（--mv-gray 在 more.css） */
export const paintOf = (color) => (!color || color === 'gray' ? 'var(--mv-gray)' : color === 'red' ? 'var(--bad)' : color);
export const colorOf = (source, field, item) => { const v = field && source.get(item, field.id), one = Array.isArray(v) ? v[0] : v; return field?.type === 'color' ? one || null : field?.options?.find((o) => o.id === one)?.color || null; };
export const ColorPick = ({ source, view, opt }) => colorFields(source).length > 0 && html`<${Pick} label="顏色" value=${view.opts?.color === 'none' ? '' : colorField(source, view)?.id} none="不分顏色" options=${asOptions(colorFields(source))} onChange=${(v) => opt({ color: v || 'none' })} />`;

// ---------- 寫入 ----------
/** 一步可復原；寫不進去時照實說原因 */
export function write(source, list, label, { tell = true } = {}) {
  if (!list.length) return false;
  try { source.setMany(list, { label }); if (tell) toast(label, { undo: true }); return true; } catch (e) { toast(e.message, { tone: 'warn' }); return false; }
}
export async function removeItems(source, ids, after) {
  if (ids.length > 1 && !(await confirm({ title: `刪除 ${ids.length} 筆？`, text: '會移到垃圾桶，30 天內都能救回來。', ok: '刪除', danger: true }))) return false;
  source.remove(ids); after?.(); toast(ids.length > 1 ? `已刪除 ${ids.length} 筆` : '已移到垃圾桶', { undo: true, icon: 'trash' }); return true;
}

// ---------- 點一下與選單 ----------
export function tapItem(p, item) {
  return (e) => { if (justDragged() || e.defaultPrevented) return; if (e.metaKey || e.ctrlKey || p.selection.size) p.select([item.id], 'toggle'); else if (e.shiftKey) p.select([item.id], 'range'); else p.open(item); };
}
export function itemMenu(e, p, item, extra = NONE) {
  const on = p.selection.has(item.id), more = extra.filter(Boolean);
  return menu(e, [...more, more.length > 0 && '-', { label: on ? '取消選取' : '選取', icon: 'square-check', run: () => p.select([item.id], 'toggle') }, ...p.source.menu(item)], { title: nameOf(p.source, item), width: 210 });
}
/** 在畫布這種沒有元素可以靠的地方開選單 */
export const pointAt = (x, y) => ({ getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y, x, y, width: 0, height: 0 }) });
const rectAt = (e) => { const r = e?.currentTarget?.getBoundingClientRect?.() || e?.getBoundingClientRect?.(); return r ? { getBoundingClientRect: () => r } : undefined; };

export const spanText = (span) => (span.start === span.end ? fmtRelDay(span.start) : `${fmtShort(span.start)} – ${fmtShort(span.end)}`);
/** 從選單改日期：拖曳做得到的，這裡都做得到 */
export async function chooseDate(at, p, item) {
  const { source, view } = p, f = dateFields(source, view), span = spanOf(source, view, item, f), now = span && (f.main === f.b ? span.end : span.start), day = await pickDate(at, now, { clear: !!span });
  if (day === undefined || day === now) return; const s = source.again?.() || source;
  if (day === null) write(s, clearWrites(s, view, item), '拿掉日期'); else write(s, span ? moveWrites(s, view, item, diffDays(now, day)) : placeWrites(s, view, item, day), `改到 ${fmtRelDay(day)}`);
}
export function dateMenu(e, p, item) {
  const { source, view } = p, f = dateFields(source, view), span = spanOf(source, view, item, f), at = rectAt(e); if (p.readonly || !f.canMove) return NONE;
  const by = (days, label) => ({ label, run: () => write(source, moveWrites(source, view, item, days), days > 0 ? `往後延${label}` : `提前${label}`) });
  const grow = (days, label) => { const next = stretchSpan(span, 'end', addDay(span.end, days)); return { label, run: () => write(source, spanWrites(source, view, item, next), label) }; };
  return [{ label: span ? '改日期' : '排日期', icon: 'calendar-days', run: () => chooseDate(at, p, item) },
    span && { label: '往後延', icon: 'arrow-right', sub: [by(1, '一天'), by(3, '三天'), by(7, '一週'), by(30, '三十天')] },
    span && { label: '提前', icon: 'arrow-left', sub: [by(-1, '一天'), by(-3, '三天'), by(-7, '一週')] },
    span && f.canStretch && { label: '拉長或縮短', icon: 'move-horizontal', sub: [grow(1, '多一天'), grow(7, '多一週'), span.end > span.start && grow(-1, '少一天')].filter(Boolean) },
    span && { label: '拿掉日期', icon: 'calendar-x', run: () => write(source, clearWrites(source, view, item), '拿掉日期') }].filter(Boolean);
}
const addDay = (d, n) => { const [y, m, k] = d.split('-').map(Number), t = new Date(y, m - 1, k + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
/** Alt＋方向鍵搬日期，加 Shift 是拉長或縮短 */
export function dateKeys(p, item, { up = 7 } = {}) {
  return (e) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -up, ArrowDown: up }[e.key]; if (!n || !e.altKey || p.readonly) return; e.preventDefault(); e.stopPropagation();
    const { source, view } = p, f = dateFields(source, view), span = spanOf(source, view, item, f); if (!span) return;
    if (e.shiftKey) { if (f.canStretch) write(source, spanWrites(source, view, item, stretchSpan(span, 'end', addDay(span.end, n))), '調整長短'); } else write(source, moveWrites(source, view, item, n), '改日期');
  };
}
export function isLate(source, fields, item, span, day) { return !!span && span.end < day && !source.done(item) && (isDue(fields.b) || isDue(fields.a) || source.kind === 'task'); }

// ---------- 拖曳 ----------
/**
 * 一個容器裡的東西都能拖：帶 data-grab="id" 的是整個搬，裡面帶 data-edge="start|end" 的是拉長短。
 * pick(元素, { x, y }) 回傳這次拖曳要記的東西（回 null 就不拖）；move(記的, x, y)；drop(記的, x, y)；cancel(記的)
 */
export function useGrab(ref, handlers) {
  const now = useLatest(handlers);
  useEffect(() => {
    const el = ref.current; if (!el) return; let got = null, raf = 0, at = [0, 0];
    const loop = () => { if (!got) return; dragScroll(...at); now.current.move(got, ...at); raf = requestAnimationFrame(loop); };
    const act = {
      begin(e, s) { if (now.current.disabled) return false; got = now.current.pick(s.el, { x: s.x, y: s.y }); if (!got) return false; at = [e.clientX, e.clientY]; if (got.label) dragging.value = { data: { ids: got.ids || [] }, x: at[0], y: at[1], title: got.label, icon: got.icon }; raf = requestAnimationFrame(loop); return true; },
      move(e) { at = [e.clientX, e.clientY]; if (got?.label) dragging.value = { ...dragging.peek(), x: at[0], y: at[1] }; },
      end(e, s, cancel) { cancelAnimationFrame(raf); const g = got; got = null; dragging.value = null; if (!g) return; if (cancel) now.current.cancel?.(g); else now.current.drop(g, ...at); }
    };
    const a = dragPress(el, act), b = dragPress(el, { ...act, handle: '[data-edge], [data-link]', skip: 'input' });
    return () => { a(); b(); cancelAnimationFrame(raf); if (got) dragging.value = null; };
  }, []);
}
export const Edges = () => html`<i class="mv-e is-l" data-edge="start" data-nodrag aria-hidden="true" /><i class="mv-e is-r" data-edge="end" data-nodrag aria-hidden="true" />`;
/** 指標底下是哪一天（看畫面上帶 data-day 的格子） */
export const dayUnder = (x, y) => document.elementsFromPoint(x, y).find((el) => el.dataset?.day)?.dataset.day || null;

// ---------- 一行一筆 ----------
export function ItemRow({ p, item, fields = NONE, tick, sub, end, extra, tone, onOpen, class: c }) {
  const { source } = p, done = tick?.on(item), title = nameOf(source, item), late = end?.late;
  return html`<div class=${cx('mv-ir', done && 'is-done', p.selection.has(item.id) && 'is-on', c)} data-grab=${item.id}>
    ${tick ? html`<${Check} size="s" on=${done} disabled=${p.readonly} label=${done ? '取消完成' : '完成'} onChange=${(v) => tick.set(item, v)} />` : tone && html`<i class=${cx('mv-dot', tone.class)} style=${tone.style} />`}
    <button type="button" class="mv-ir-b" onClick=${onOpen || tapItem(p, item)} onContextMenu=${(e) => itemMenu(e, p, item, extra?.(e))}><b>${title}</b>${(sub || fields.length > 0) && html`<span class=${cx('mv-ir-m', late && 'is-late')}>${sub}<${Meta} source=${source} item=${item} fields=${fields} /></span>`}</button>${end}</div>`;
}

// ---------- 還沒有日期的 ----------
/** 寬的時候放旁邊、可以拖過去；窄的時候收成一條，點開逐一排日期 */
export function Undated({ p, items, fields, side, onHide }) {
  if (!items.length) return null; const { source } = p;
  if (!side) return html`<button type="button" class="mv-un-bar" onClick=${(e) => popover(e, () => html`<${UndatedList} p=${p} ids=${items.map((o) => o.id)} />`, { width: 340, cls: 'vw-pop is-panel' })}><${Icon} n="calendar-x" /><span>還沒排日期</span><b>${items.length}</b><${Icon} n="caret-up" class="mv-un-c" /></button>`;
  return html`<aside class="mv-un" aria-label="還沒排日期"><header><h3>還沒排日期</h3><small>${items.length}</small><span class="sp" /><${IconBtn} n="x" size="s" label="收起來" onClick=${onHide} /></header><div>${items.slice(0, 80).map((o) => html`<button type="button" key=${o.id} class=${cx('mv-un-i', p.selection.has(o.id) && 'is-on')} data-grab=${o.id} onClick=${tapItem(p, o)} onContextMenu=${(e) => itemMenu(e, p, o, dateMenu(e, p, o))}><b>${nameOf(source, o)}</b><span><${Meta} source=${source} item=${o} fields=${fields.slice(0, 2)} /></span></button>`)}</div></aside>`;
}
function UndatedList({ p, ids }) {
  const source = p.source.again?.() || p.source, list = ids.map((id) => source.item(id)).filter((o) => o && !spanOf(source, p.view, o)), live = { ...p, source };
  return html`<div class="vw-panel mv-un-p"><header><h3>還沒排日期</h3></header>${list.length ? list.map((o) => html`<div class="mv-ir" key=${o.id}><button type="button" class="mv-ir-b" onClick=${() => p.open(o)}><b>${nameOf(source, o)}</b></button>${!p.readonly && html`<${Btn} size="s" icon="calendar-plus" onClick=${(e) => chooseDate(e.currentTarget, live, o)}>排日期</${Btn}>`}</div>`) : html`<p class="vw-hint">都排好了。</p>`}</div>`;
}
export const isToday = (d) => d === today();
export { Icon, Empty };
