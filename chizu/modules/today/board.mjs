// 首頁的格子。同一列一樣高、一定排滿；還沒有內容的小工具收成一行放在最下面，不佔一整張卡。
import { html, signal, computed, useEffect, useMemo, useRef, useState, useLayoutEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { widgets, modules, isOn, regSig } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { booting } from '../../shell/state.mjs';
import { Btn, IconBtn, Icon, Guard, Empty, Spinner, menu, useSort, moveIn, cx, toast, loadCSS, reduced } from '../../core/ui.mjs';
import { justDragged } from '../../core/ui/sort.mjs';
import { saveLayout, arrange, colsOf, widthOf, WIDTHS, NAMES } from './layout.mjs';
import { openGallery } from './edit.mjs';

// 「今日」和側欄共用同一個載入工作。失敗後仍能手動重試。
const got = new Map(), bad = new Map(), loading = new Map(), arrived = signal(0);
export async function load(id) {
  const w = widgets.get(id); if (!w || got.has(id)) return;
  if (loading.has(id)) return loading.get(id);
  const job = loadWidget(id, w);
  loading.set(id, job);
  try { await job; } finally { loading.delete(id); arrived.value = arrived.peek() + 1; }
}
async function loadWidget(id, w) {
  const mod = modules.get(w.module);
  try { const [m] = await Promise.all([w.load(), mod?.base && !mod.noStyle && mod.id !== 'today' && loadCSS(new URL('./style.css', mod.base).href)]); got.set(id, m.default || m); bad.delete(id); } catch (e) { console.error(e); bad.set(id, e); }
}
export const ready = (id) => {
  if (got.has(id) || bad.has(id)) return true;
  arrived.value;
  return false;
};
// 只追蹤佈局內的工具。有一張卡還在下載時，其他卡可以先顯示。
export function useWidgets(wanted, edit = false) {
  const signature = JSON.stringify(wanted);
  const active = useMemo(() => computed(() => JSON.stringify(wanted.filter(id => {
    const w = widgets.get(id);
    if (!w) { regSig.value; return false; }
    return edit || !w.module || isOn(w.module);
  }))), [signature, edit]).value;
  const ids = useMemo(() => JSON.parse(active), [active]);
  useEffect(() => { for (const id of ids) if (!ready(id)) load(id); }, [ids]);
  return ids;
}
// 單獨畫一個小工具（右側面板用）：放「少」的那一種
export function Body({ id }) { const w = widgets.get(id), C = got.get(id), cfg = settings.get('kit.cfg', {})[id] || {}; return C ? html`<${Guard} name=${w.title}><${C} size=${(w.sizes || ['m'])[0]} half cfg=${cfg} setCfg=${(c) => settings.set('kit.cfg', (v = {}) => ({ ...v, [id]: { ...v[id], ...c } }))} title=${w.title} /></${Guard}>` : html`<p class="cz-dim">「${w.title}」沒有載入成功。</p>`; }
// 一行版：小工具自己給 line()→{ text, to, blank, act:{ label, run } }；blank 是「還沒有東西」
const lineOf = (id) => { const w = widgets.get(id); try { return got.get(id)?.line?.() || { text: w.desc }; } catch { return { text: w.desc }; } };

function Line({ id }) {
  const w = widgets.get(id), l = lineOf(id), to = l.to || '#/' + w.module, pane = usePane();
  return html`<div class=${cx('td-sl', 't-' + (w.tint || modules.get(w.module)?.tint || 'cheese'), l.blank && 'is-blank')}><a href=${to} onClick=${(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); pane.go(to); }}><${Icon} n=${w.icon} /><b>${w.title}</b><small>${l.text}</small></a>${l.act ? html`<${Btn} size="s" onClick=${l.act.run}>${l.act.label}</${Btn}>` : html`<${Icon} n="caret-right" />`}</div>`;
}
const Lines = ({ ids, span }) => html`<div class="td-w" style=${{ '--span': span }}><div class="td-c td-lines">${ids.map((id) => html`<${Line} key=${id} id=${id} />`)}</div></div>`;

function Card({ it, edit, layout, cols, hold, setDraft }) {
  const w = widgets.get(it.id), C = got.get(it.id), [, again] = useState(0), up = (patch) => saveLayout(layout.id, (l) => ({ items: l.items.map((i) => (i.id === it.id ? { ...i, ...patch } : i)) }));
  const body = !w ? html`<p class="cz-dim">這個小工具目前關著。</p>` : it.size === 'x' ? html`<div class="td-lines"><${Line} id=${it.id} /></div>` : !C ? html`<${Empty} small icon="warning-circle" title="這一塊沒有載入成功" action=${html`<${Btn} size="s" onClick=${() => load(it.id).then(() => again((n) => n + 1))}>再試一次</${Btn}>`} />`
    : html`<${Guard} name=${w.title}><${C} size=${it.span === 1 ? 's' : it.size} half=${it.span === 1} cfg=${it.cfg || {}} setCfg=${(cfg) => up({ cfg: { ...it.cfg, ...cfg } })} edit=${edit} title=${w.title} /></${Guard}>`;
  return html`<div class=${cx('td-w', hold && 'is-hold', !w && 'is-gone', it.size === 'x' && 'is-x')} data-id=${it.id} style=${{ '--span': it.span }} onClick=${edit && w ? (e) => { if (!justDragged() && !e.target.closest('button')) sizeMenu({ x: e.clientX, y: e.clientY }, it, w, up); } : undefined}><div class="td-c" inert=${edit ? true : undefined}>${body}</div>${edit && html`<${Tools} it=${it} w=${w} layout=${layout} up=${up} />${w && it.size !== 'x' && html`<${Grip} it=${it} w=${w} cols=${cols} setDraft=${setDraft} up=${up} />`}`}</div>`;
}

// ── 編輯：拿掉、寬度與多寡、拉右下角 ──
const sizeMenu = (at, it, w, up) => menu(at, [{ head: '寬度' }, ...WIDTHS.map((x) => ({ label: x.label, checked: it.size !== 'x' && widthOf(it) === x.v, run: () => up({ w: x.v, ...(it.size === 'x' && { size: 'm' }) }) })), { head: '內容' }, ...[...(w.sizes || ['m']), 'x'].map((v) => ({ label: NAMES[v], checked: it.size === v, run: () => up({ size: v, w: v === 'x' ? undefined : it.size === 'x' ? undefined : widthOf(it) }) }))], { title: w.title });
function Tools({ it, w, layout, up }) {
  const name = w?.title || '小工具', drop = () => { const items = layout.items; saveLayout(layout.id, (l) => ({ items: l.items.filter((i) => i.id !== it.id) })); toast(`拿掉「${name}」`, { action: { label: '放回去', run: () => saveLayout(layout.id, { items }) } }); };
  return html`<div class="td-tools"><span><${Icon} n="dots-six-vertical" />${name}</span>${w && html`<${IconBtn} n="dots-three" size="s" label=${`「${name}」的大小`} onClick=${(e) => sizeMenu(e.currentTarget, it, w, up)} />`}<${IconBtn} n="x" size="s" label=${`拿掉「${name}」`} onClick=${drop} /></div>`;
}
function Grip({ it, w, cols, setDraft, up }) {
  const g = useRef(null), list = w.sizes || ['m'], clamp = (i, n) => Math.max(0, Math.min(n - 1, i)), now = widthOf(it);
  const calc = (e) => { const s = g.current, c = (e.clientX - s.left + 8) / s.col, u = (c * 6) / cols; return { w: cols === 2 ? (c < 1.45 ? 2 : Math.max(3, s.w)) : WIDTHS.reduce((a, b) => (Math.abs(b.v - u) < Math.abs(a.v - u) ? b : a)).v, size: list[clamp(list.indexOf(s.size) + Math.round((e.clientY - s.y) / 84), list.length)] }; };
  const key = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); up({ w: WIDTHS[clamp(WIDTHS.findIndex((x) => x.v === now) + d[0], 4)].v, size: list[clamp(list.indexOf(it.size) + d[1], list.length)] }); };
  const down = (e) => { e.preventDefault(); e.stopPropagation(); const b = e.currentTarget.closest('.td-board'); e.currentTarget.setPointerCapture(e.pointerId); g.current = { y: e.clientY, left: e.currentTarget.closest('.td-w').getBoundingClientRect().left, col: (b.clientWidth + 14) / cols, size: it.size, w: now }; setDraft({ id: it.id, w: now, size: it.size }); };
  const end = (e) => { if (!g.current) return; const v = e.type === 'pointerup' && calc(e); g.current = null; setDraft(null); if (v) up(v); };
  return html`<button type="button" class="td-grip" aria-label=${`拉「${w.title}」的大小，也可以按方向鍵`} onKeyDown=${key} onPointerDown=${down} onPointerMove=${(e) => { if (g.current) setDraft({ id: it.id, ...calc(e) }); }} onPointerUp=${end} onPointerCancel=${end}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.500 5v2A6.500 6.500 0 0 1 7 13.500H5" /></svg></button>`;
}

// 換了位置就滑過去，看得出是誰換到哪裡
function useGlide(ref, key) {
  const was = useRef(new Map());
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return; const o = el.getBoundingClientRect(), now = new Map(), calm = reduced.peek() || document.documentElement.dataset.motion === 'off';
    for (const c of el.children) { if (!c.dataset.id) continue; const r = c.getBoundingClientRect(), p = [r.left - o.left, r.top - o.top], b = was.current.get(c.dataset.id); now.set(c.dataset.id, p); if (b && !calm && Math.abs(b[0] - p[0]) + Math.abs(b[1] - p[1]) > 2) c.animate([{ transform: `translate(${b[0] - p[0]}px,${b[1] - p[1]}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.7,.3,1)' }); }
    was.current = now;
  }, [key]);
}

export function Board({ layout, edit }) {
  const pane = usePane(), r = useRef(), [draft, setDraft] = useState(null);
  // 模組會分批註冊。儲存的佈局不變時，仍要補載後到的小工具，保留已經顯示的卡片。
  const ids = useWidgets(layout.items.map(i => i.id), edit), on = new Set(ids);
  const complete = ids.every(ready), cols = colsOf(pane.width - (pane.size === 'narrow' ? 0 : 48)), blank = settings.get('today.blank', 'line'), cards = [], rest = [];
  if (complete || !edit) for (let it of layout.items) {
    if (!edit && (!on.has(it.id) || !ready(it.id))) continue;
    if (draft?.id === it.id) it = { ...it, ...draft }; if (cols === 2 && widgets.get(it.id)?.full && widthOf(it) < 3) it = { ...it, w: 3 };
    if (!edit && it.size !== 'x' && blank !== 'show' && got.has(it.id) && lineOf(it.id).blank) { if (blank === 'line') rest.push(it.id); } else cards.push(it);
  }
  const placed = arrange(cards, cols), out = []; let run = [];
  useSort(r, { disabled: !edit, onSort: ({ id, index }) => saveLayout(layout.id, (l) => ({ items: moveIn(l.items, id, index) })) }); useGlide(r, placed.map((x) => x.id + x.span + x.size).join() + edit);
  const flush = () => { if (run.length) out.push(html`<${Lines} key=${'x' + run[0]} ids=${run} span=${cols} />`); run = []; };   // 連在一起的「一行」併成一張卡
  for (const it of placed) { if (it.size === 'x' && !edit) { run.push(it.id); continue; } flush(); out.push(html`<${Card} key=${it.id} it=${it} edit=${edit} layout=${layout} cols=${cols} hold=${draft?.id === it.id} setDraft=${setDraft} />`); } flush();
  if (rest.length) out.push(html`<${Lines} key="rest" ids=${rest} span=${cols} />`);
  // 只有外部模組的佈局在開機時也有內容，先等註冊結束再決定是否顯示空白提示。
  const busy = !complete || (booting.value && layout.items.some((it) => !widgets.has(it.id)));
  return html`<div class=${cx('td-board', edit && 'is-edit')} data-list="board" data-axis="grid" style=${{ '--cols': cols }} ref=${r} aria-busy=${busy}>
    ${out}
    ${!out.length && html`<div class="td-none">${busy ? html`<${Spinner} />` : html`<${Empty} icon="squares-four" title="這個佈局還沒有小工具" text="加幾個你每天都會看的。" action=${html`<${Btn} icon="plus" onClick=${() => openGallery(layout.id)}>加小工具</${Btn}>`} />`}</div>`}
  </div>`;
}
