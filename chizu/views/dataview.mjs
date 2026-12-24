// <DataView/>：把一份來源用某一種視圖畫出來。負責載入視圖、套用篩選排序分組、多選與批次列；工具列在 host.mjs。
import { html, useState, useRef, useMemo, useEffect, useCallback } from '../core/lib.mjs';
import { cx, Btn, Empty, Guard, toast, useSize, useNow } from '../core/ui.mjs';
import { usePane } from '../core/router.mjs';
import { settings } from '../core/settings.mjs';
import { today } from '../core/time.mjs';
import { titleOf } from '../core/registry.mjs';
import { store } from '../core/store.mjs';
import { applyView, countRules } from './filter.mjs';
import { viewInfo, NEEDS } from './registry.mjs';
import { valuesFromFilter, BatchBar, NeedField } from './parts.mjs';

const NONE = new Set(), loaded = new Map();
export async function loadView(type) { const info = viewInfo(type); if (!loaded.has(info.load)) loaded.set(info.load, (await info.load()).default); return loaded.get(info.load); }
function useView(type) {
  const info = viewInfo(type), [, tick] = useState(0), [err, setErr] = useState(null), ready = loaded.get(info.load);
  useEffect(() => { setErr(null); if (!ready) loadView(type).then(() => tick((n) => n + 1)).catch((e) => { console.warn(e); setErr(e); }); }, [info.load]);
  return [ready, err, () => { setErr(null); loadView(type).then(() => tick((n) => n + 1)).catch(setErr); }];
}
/**
 * onView(要改的設定, 選項)：不給就只能看，不能改版面。height：'auto' 讓內容自己長高（放在頁面中間用）；不給就填滿外層。
 * query：搜尋字；onOpen(item)：不給就用 source.open；empty：沒有資料時要放的東西。
 */
export function DataView({ source, view, onView, selection: given, onSelection, height, query = '', readonly, onOpen, empty, class: c, bar = true }) {
  const box = useRef(), dim = useSize(box), pane = usePane(), w = dim?.w || dim?.width || pane.width || 800, size = w < 600 ? 'narrow' : w < 960 ? 'mid' : 'wide', [own, setOwn] = useState(NONE), raw = given || own, info = viewInfo(view.type); useNow(6e5);
  const day = today(), first = settings.get('week.first', 1), missing = (info.needs || []).find((n) => { const f = source.fields.find((x) => x.id === view[NEEDS[n].set]); return !f; }), [swap, setSwap] = useState(null), stand = swap === view.type, [View, err, again] = useView(stand ? 'table' : view.type);   // stand：載入不了時先用表格頂著，不改使用者的設定
  const out = useMemo(() => applyView(source, view, { query, today: day, weekStart: first, all: view.type === 'board' }), [source, view.filter, view.sort, view.group, view.limit, view.type, view.opts?.by, view.opts?.groupOrder, query, day, first]);
  const alive = useMemo(() => new Set(source.items.map((o) => o.id)), [source.items]), selection = useMemo(() => (raw.size ? new Set([...raw].filter((id) => alive.has(id))) : NONE), [raw, alive]), last = useRef(null), now = useRef({}); now.current = { source, view, out, selection, onView, onOpen };
  const select = useCallback((ids, mode = 'set') => {
    const cur = now.current, next = new Set(mode === 'set' ? ids : cur.selection), list = cur.out.items; if (mode === 'toggle') ids.forEach((id) => (next.has(id) ? next.delete(id) : next.add(id))); if (mode === 'add') ids.forEach((id) => next.add(id));
    if (mode === 'range') { const a = list.findIndex((o) => o.id === last.current), b = list.findIndex((o) => o.id === ids[0]); if (a < 0) next.add(ids[0]); else list.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((o) => next.add(o.id)); } last.current = ids.at(-1); (onSelection || setOwn)(next);
  }, [onSelection]);
  const open = useCallback((item, how) => (now.current.onOpen ? now.current.onOpen(item, how) : now.current.source.open(item, how)), []), patch = useCallback((p, o) => now.current.onView?.(p, o), []);
  // 新增的那一筆會照篩選條件帶值；還是被條件擋住時要說一聲，不然像是沒加到
  const create = useCallback((values = {}, o) => { const { source: s, view: v } = now.current; let made; try { made = s.create({ ...valuesFromFilter(s, v.filter), ...values }, o); } catch (e) { toast(e.message, { tone: 'warn' }); return null; } setTimeout(() => { if (now.current.view.filter?.rules?.length && !now.current.out.items.some((x) => x.id === made.id) && store.peek(made.id)) toast(`「${titleOf(made)}」加好了，但不符合現在的篩選條件`, { action: { label: '打開', run: () => open(made) } }); }, 60); return made; }, []);
  const filtered = query.trim() || countRules(view.filter, source), none = !out.items.length && html`<div class="vw-none-b">${filtered && source.items.length ? html`<${Empty} small icon="funnel" title="沒有符合的資料" text=${query.trim() ? `找不到「${query.trim()}」` : '換個條件看看'} action=${!query.trim() && onView && html`<${Btn} size="s" onClick=${() => patch({ filter: { op: 'and', rules: [] } })}>清除篩選</${Btn}>`} />` : empty || html`<${Empty} small icon=${source.icon || 'database'} title="還沒有資料" text=${source.create && !readonly && !source.readonly ? (view.type === 'table' ? '新增第一筆，或從試算表複製後直接貼上。' : '') : ''} action=${view.type !== 'table' && source.create && !readonly && !source.readonly && html`<${Btn} size="s" icon="plus" onClick=${() => { const o = create(); if (o) open(o); }}>新增一筆</${Btn}>`} />`}</div>`;
  const props = { source, view, items: out.items, groups: out.groups, total: out.total, patch, selection, select, open, create, query, readonly: readonly || source.readonly, narrow: size === 'narrow', size, width: w, height, auto: height === 'auto', empty: none, today: day, fixed: !onView };
  return html`<div class=${cx('vw', 'v-' + view.type, 'is-' + size, height === 'auto' && 'is-auto', c)} ref=${box} style=${height && height !== 'auto' ? { height: typeof height === 'number' ? height + 'px' : height } : undefined}><${Guard} key=${view.type + stand}>${missing && !stand ? html`<${NeedField} source=${source} info=${info} need=${missing} patch=${patch} />` : err ? html`<${Empty} icon="warning-circle" title="這個視圖沒有載入成功" text="檢查一下網路再試一次。" action=${html`<div class="vw-acts"><${Btn} onClick=${again}>再試一次</${Btn}>${view.type !== 'table' && html`<${Btn} kind="plain" onClick=${() => setSwap(view.type)}>先用表格看</${Btn}>`}</div>`} />` : View ? html`<${View} ...${props} />` : html`<div class="vw-wait" />`}</${Guard}>${bar && !onSelection && selection.size > 0 && html`<${BatchBar} source=${source} view=${view} groups=${out.groups} ids=${[...selection]} clear=${() => select([], 'set')} readonly=${readonly} />`}</div>`;
}
