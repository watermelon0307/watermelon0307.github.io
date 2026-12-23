// 打開一本試算表的畫面：格子在中間，工具在四周。寬螢幕的面板靠右，窄螢幕從下面出來，都不蓋住整張表，邊看邊調。
import { html, useState, useRef, useLayoutEffect, useEffect } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Skeleton, Empty, toast, cx, isTouch, useLatest, useFileDrop, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { usePane, useBare, go } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { toDelimited } from '../../calc/csv.mjs';
import { Session, nameOf, one } from './session.mjs';
import { Grid } from './grid/grid.mjs';
import { readyKey } from './grid/keys.mjs';
import { CellEditor, FxBar, Hint, useHint } from './typing.mjs';
import { Head, Tools, Dock, Tabs, Stats, Zoom, Shown, Said, noteOf, io } from './bars.mjs';
import { cellMenu, filterMenu, optionsMenu } from './menus.mjs';
import { onCopy, onPaste } from './clipboard.mjs';
import { Charts, startChart } from './charts.mjs';
import * as ops from './ops.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 很大的表要一兩秒才排得好，先讓外框出來。 */
export function useSession(id, opts) {
  const [s, set] = useState(null);
  useLayoutEffect(() => { let made = null, t = 0; const make = () => { try { made = new Session(id, opts); if (!opts?.quiet) window.__sheet = made; set(made); } catch (e) { console.error(e); set({ broken: true }); } }; if ((store.peek(id)?.size?.cells || 0) > 30000) t = setTimeout(make, 40); else make(); return () => { clearTimeout(t); made?.destroy(); if (window.__sheet === made) window.__sheet = null; }; }, [id]); return s;
}

/** 格子本身。bare 只看不選，給嵌在別的地方用。 */
export function GridView({ s, bare = false, on = {}, actions, hint, children }) {
  const host = useRef(), scroll = useRef(), space = useRef(), canvas = useRef(), over = useRef(), floats = useRef(), act = useLatest(on), keys = useLatest(actions), [g, set] = useState(null);
  useLayoutEffect(() => { const x = new Grid({ host: host.current, scroll: scroll.current, space: space.current, canvas: canvas.current, over: over.current, floats: floats.current }, s, { bare, on: new Proxy({}, { get: (_, k) => act.current[k] }) }); set(x); return () => x.destroy(); }, [s]);
  const key = (e) => { if (bare || e.target !== scroll.current) return; if (readyKey(s, e, keys.current)) return; if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !s.locked) host.current.querySelector('.ss-type')?.focus({ preventScroll: true }); };
  const clip = bare ? {} : { onCopy: (e) => onCopy(s, e), onCut: (e) => onCopy(s, e, true), onPaste: (e) => onPaste(s, e) };
  return html`<div class=${cx('ss-grid', bare && 'is-bare')} ref=${host} onKeyDown=${key} ...${clip}><div class="ss-scroll" ref=${scroll} tabindex=${bare ? undefined : 0} role="group" aria-label=${`${s.cur.value.name}，${s.cur.value.rows} 列 ${s.cur.value.cols} 欄`}><div class="ss-space" ref=${space}><div class="ss-stick"><canvas ref=${canvas} aria-hidden="true"></canvas><div class="ss-over" ref=${over}><div class="ss-floats" ref=${floats}>${g && html`<${Charts} s=${s} g=${g} bare=${bare} />`}</div>${g && !bare && html`<${CellEditor} s=${s} g=${g} actions=${keys} hint=${hint?.ref} />${hint && s.edit.value?.where === 'cell' && html`<${Hint} s=${s} hint=${hint} g=${g} />`}<${Knobs} s=${s} g=${g} /><${Tip} s=${s} g=${g} />${!s.locked && html`<${AddRows} s=${s} g=${g} />`}`}${g && children}</div></div></div></div>${!bare && html`<${Speak} s=${s} />`}</div>`;
}
// 讀螢幕的人：移到哪一格就念哪一格
function Speak({ s }) { const { row, col } = s.sel.value; s.doc.rev.value; return html`<p class="sr" aria-live="polite">${s.edit.value ? '' : `${nameOf(one(row, col))} ${s.sheet.textAt(row, col) || '空白'}`}</p>`; }
// 手指拖的把手：左上、右下兩個圓點；選到整欄整列時多一個調整寬度的
function Knobs({ s, g }) {
  const a = useRef(), b = useRef(), w = useRef(), v = s.sel.value, fill = s.filling.value, box = v.boxes.at(-1), cols = box.r1 === 0 && box.r2 >= s.cur.value.rows - 1, rows = box.c1 === 0 && box.c2 >= s.cur.value.cols - 1, show = isTouch.value && !s.edit.value;
  useLayoutEffect(() => { if (!show) return; const at = (end) => () => { const q = g.rect(s.box), x = end ? q.x + q.w : q.x, y = end ? q.y + q.h : q.y; const X = rows ? g.hw + 60 : x, Y = cols ? g.hh + 60 : y; return X < g.hw - 6 || Y < g.hh - 6 || X > g.w + 8 || Y > g.h + 8 ? null : { x: X - 22, y: Y - 22 }; }, off = [a.current && g.pin(a.current, at(false)), g.pin(b.current, at(true)), w.current && g.pin(w.current, () => { const q = g.rect(s.box); return cols ? { x: Math.min(q.x + q.w, g.w - 24) - 22, y: g.hh / 2 - 22 } : { x: g.hw / 2 - 22, y: Math.min(q.y + q.h, g.h - 24) - 22 }; })]; return () => off.forEach((f) => f?.()); }, [g, show, fill, cols, rows]);
  if (!show || (s.locked && fill)) return null; const pull = (end) => (e) => { g.knob(e, end); if (fill) { const up = () => { s.filling.value = false; removeEventListener('pointerup', up); }; addEventListener('pointerup', up); } };
  return html`${!fill && html`<span class="ss-knob" ref=${a} onPointerDown=${pull(false)}><i /></span>`}<span class=${cx('ss-knob', fill && 'is-fill')} ref=${b} onPointerDown=${pull(true)}><i /></span>${(cols || rows) && !s.locked && html`<span class=${cx('ss-knob is-size', rows && 'is-row')} ref=${w} onPointerDown=${(e) => { e.preventDefault(); g.sizing(e, cols ? 'col' : 'row', Math.min(cols ? box.c2 : box.r2, (cols ? s.sheet.cols : s.sheet.rows) - 1)); }}><i><${Icon} n=${cols ? 'move-horizontal' : 'move-vertical'} size=${14} /></i></span>`}`;
}
// 滑過去就說明：註解、錯誤。電腦上選到壞掉的格子也會說
function Tip({ s, g }) {
  const r = useRef(), h = g.hover.value, v = s.sel.value; s.doc.rev.value; const at = h || (!isTouch.value && s.single && !s.edit.value ? { row: v.row, col: v.col, sel: true } : null), info = at && noteOf(s, at.row, at.col), show = info && (h || info.bad || info.link || info.rule);
  useLayoutEffect(() => { if (!show) return; return g.pin(r.current, () => { const q = g.cellRect(at.row, at.col), w = r.current.offsetWidth, hh = r.current.offsetHeight, right = q.x + q.w + 8; if (q.y + q.h < g.hh || q.y > g.h || q.x > g.w || q.x + q.w < g.hw) return null; return right + w < g.w - 4 ? { x: right, y: Math.max(g.hh + 4, Math.min(q.y, g.h - hh - 4)) } : q.x - w - 8 > g.hw ? { x: q.x - w - 8, y: Math.min(q.y, g.h - hh - 4) } : { x: Math.max(4, g.w - w - 4), y: q.y + q.h + 6 + hh < g.h ? q.y + q.h + 6 : q.y - hh - 6 }; }); }, [g, show, at?.row, at?.col]);
  return show ? html`<div class="ss-tip" ref=${r} onPointerEnter=${() => clearTimeout(g.tipT)} onPointerLeave=${() => g.tip(null)}><${Said} s=${s} info=${info} /></div>` : null;
}
function AddRows({ s, g }) { const r = useRef(); useLayoutEffect(() => g.pin(r.current, () => { const y = g.endY + 14; return y > g.h ? null : { x: g.hw + 12, y }; }), [g]); return html`<button type="button" class="ss-add" ref=${r} onClick=${() => s.more(100)}><${Icon} n="plus" size=${15} />再加 100 列</button>`; }

// ── 右邊（手機在下面）的面板 ──
const PANELS = { format: ['格式'], cond: ['條件格式'], rules: ['下拉選單與限制'], names: ['名稱'], sort: ['照好幾欄排序'], dedupe: ['刪除重複的列'], chart: ['圖表'], pivot: ['樞紐分析'], fn: ['函式'] }, made = new Map();
function Side({ s, small }) {
  const p = s.panel.value, [, tick] = useState(0), C = p && made.get(p.name); useEffect(() => { if (!p || made.has(p.name)) return; let on = true; import(`./panels/${p.name}.mjs`).then((m) => { made.set(p.name, m.default); if (on) tick((n) => n + 1); }, (e) => { console.error(e); toast('這個面板沒有載入成功，再試一次。', { tone: 'bad' }); s.panel.value = null; }); return () => { on = false; }; }, [p?.name]);
  if (!p) return null; const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); s.closePanel(); } };
  return html`<aside class=${cx('ss-side', small && 'is-small')} aria-label=${PANELS[p.name]?.[0]} onKeyDown=${key}><header><h2>${p.title || PANELS[p.name]?.[0]}</h2><${IconBtn} n="x" label="關閉" onClick=${() => s.closePanel()} /></header><div class="ss-side-b">${C ? html`<${C} key=${p.name + (p.id || '')} s=${s} small=${small} args=${p} />` : html`<${Skeleton} lines=${4} />`}</div></aside>`;
}
/** 手機：選到的格子有話要說時，在輸入列上面說。 */
function Notice({ s }) { const v = s.sel.value; s.doc.rev.value; if (s.edit.value) return s.edit.value.bad ? html`<div class="ss-notice is-bad" role="alert"><${Icon} n="circle-alert" size=${16} />${s.edit.value.bad}</div>` : null; const info = s.single && noteOf(s, v.row, v.col); return info ? html`<div class="ss-notice"><${Said} s=${s} info=${info} /></div>` : null; }

export function Board({ id, at, back }) {
  const pane = usePane(), box = useRef(), [w, setW] = useState(pane.width || 800), s = useSession(id, { at }), small = w < 700; useBare(w < 700 && pane.id === 'main');
  useLayoutEffect(() => { const ro = new ResizeObserver(() => box.current && setW(box.current.clientWidth)); ro.observe(box.current); setW(box.current.clientWidth); return () => ro.disconnect(); }, []);
  return html`<div class=${cx('ss-app', small && 'is-small')} ref=${box}>${s?.broken ? html`<${Empty} icon="file-warning" title="這本打不開" text="內容可能壞了。到時光機找回前一個版本試試。" action=${html`<${Btn} onClick=${() => go('#/history')}>打開時光機</${Btn}>`} />` : s && s.id === id ? html`<${Editor} key=${id} s=${s} small=${small} back=${back} />` : html`<div class="ss-wait"><${Skeleton} lines=${8} /></div>`}</div>`;
}
function Editor({ s, small, back }) {
  const hint = useHint(s), box = useRef(), o = store.get(s.id), e = s.edit.value, actions = { find: (rep) => { s.finding.value = { q: '', hits: [], at: 0, ...s.finding.peek(), rep: !!rep || !!s.finding.peek()?.rep }; }, chart: () => startChart(s), pivot: () => import('./panels/pivot.mjs').then((m) => m.startPivot(s)), options: () => { const { row, col } = s.sel.peek(); optionsMenu(s, row, col, s.grid.under(row, col)); }, touch: isTouch.value };
  const on = { menu: (at) => cellMenu(s, at, actions), filter: (c, at) => { if (!s.edit.peek() || s.commit()) filterMenu(s, c, at); }, options: (r, c, at) => optionsMenu(s, r, c, at), type: () => { if (s.startEdit({ where: 'bar' })) s.barInput?.current?.focus({ preventScroll: true }); }, link: (u) => { if (/^#/.test(u)) go(u); else if (/^(https?|mailto|tel):/i.test(u)) window.open(u, '_blank', 'noopener,noreferrer'); } };
  useFileDrop(box, (d) => { const f = d.files?.find?.((x) => /\.(xlsx|csv|tsv|txt)$/i.test(x.name)); if (f && !s.locked) io().then((m) => m.importInto(s, f)); });
  const name = (ev) => import('../../core/ui.mjs').then((m) => { const list = [...s.book.names.values()]; m.menu(ev.currentTarget, [...list.slice(0, 12).map((n) => ({ label: n.name, hint: n.raw.slice(1), run: () => s.goTo(n.name) })), list.length > 0 && '-', { label: '管理名稱', icon: 'tag', run: () => s.openPanel('names') }]); });
  return html`<div class="ss-in" ref=${box}><${Place} s=${s} /><${Head} s=${s} small=${small} back=${back} actions=${actions} />${!small && html`<${Tools} s=${s} actions=${actions} /><div class="ss-fxw"><${FxBar} s=${s} hint=${hint} onName=${name} />${e?.where === 'bar' && html`<${Hint} s=${s} hint=${hint} />`}</div>`}
    <div class="ss-mid"><div class="ss-board"><${GridView} s=${s} on=${on} actions=${actions} hint=${hint} />${s.finding.value && html`<${Finder} s=${s} />`}</div><${Side} s=${s} small=${small} /></div>
    ${small ? html`<div class="ss-low"><${Notice} s=${s} />${e?.where === 'bar' && html`<${Hint} s=${s} hint=${hint} up=${true} />`}${!e && html`<div class="ss-low-t"><${Tabs} s=${s} /><${Shown} s=${s} /><${Stats} s=${s} /></div>`}<${FxBar} s=${s} hint=${hint} small=${true} onName=${name} />${!e && html`<${Dock} s=${s} actions=${actions} />`}</div>` : html`<footer class="ss-foot"><${Tabs} s=${s} /><${Shown} s=${s} /><${Stats} s=${s} /><${Zoom} s=${s} /></footer>`}</div>`;
}
/** 給芝芝看的：選到的那一塊；沒選就給附近這張表的前面幾列。 */
/** 告訴芝芝現在看的是哪一塊。停下來才讀，拖著選的時候不會一直重讀；設成不給芝芝看的就什麼都不說 */
function Place({ s }) {
  const o = store.get(s.id), ok = !!o && canShareWithAI(o), [text, set] = useState(''), v = s.sel.value, rev = s.doc.rev.value, sheet = s.cur.value;
  useEffect(() => { if (!ok) return; const t = setTimeout(() => set(around(s)), 250); return () => clearTimeout(t); }, [v, rev, sheet, ok]);
  usePlace(ok ? { title: titleOf(o), ids: [s.id], text, apply: s.locked ? undefined : (t) => { if (!s.edit.peek()) s.startEdit({ text: /^\s*=/.test(t) ? t.trim() : t }); else s.type(t, t.length); } } : null); return null;
}
function around(s) { const x = s.sheet, u = x.bounds(); if (!u) return `工作表「${x.name}」是空的`; const b = s.single ? { r1: u.r1, c1: u.c1, r2: Math.min(u.r2, u.r1 + 40), c2: Math.min(u.c2, u.c1 + 14) } : x.clip(s.range), r2 = Math.min(b.r2, b.r1 + 60), c2 = Math.min(b.c2, b.c1 + 20), v = s.sel.peek(); return `工作表「${x.name}」，目前在 ${nameOf(one(v.row, v.col))}，下面是 ${nameOf({ ...b, r2, c2 })}：\n${toDelimited(x.texts(nameOf({ r1: b.r1, c1: b.c1, r2, c2 })), '\t', { newline: '\n' })}`; }

// ── 尋找與取代 ──
function Finder({ s }) {
  const f = s.finding.value, r = useRef(), rev = s.doc.rev.value, [rep, setRep] = useState(''), [o, setO] = useState({ all: false, matchCase: false, whole: false, regex: false, formulas: false }); useEffect(() => { r.current?.focus(); r.current?.select(); }, []);
  const look = (q, opt = o, keep = false) => { let hits = [], bad = ''; if (q) try { for (const x of opt.all ? s.book.sheets.filter((y) => !y.hidden) : [s.sheet]) for (const h of x.find(q, { regex: opt.regex, matchCase: opt.matchCase, whole: opt.whole, formulas: opt.formulas })) { const p = x.at(h.ref); hits.push({ sheet: x, row: p.row, col: p.col }); if (hits.length > 9999) break; } } catch (e) { bad = e.message; } const v = s.sel.peek(), at = keep ? Math.min(f.at, Math.max(0, hits.length - 1)) : Math.max(0, hits.findIndex((h) => h.sheet === s.sheet && (h.row > v.row || (h.row === v.row && h.col >= v.col)))); s.finding.value = { ...s.finding.peek(), q, hits, at, bad }; if (!keep && hits.length) jump(at); };
  const jump = (i) => { const x = s.finding.peek(), h = x.hits[(i + x.hits.length) % x.hits.length]; if (!h) return; const back = { ...x, at: (i + x.hits.length) % x.hits.length }; if (h.sheet !== s.sheet) s.show(h.sheet); s.pick(h.row, h.col); s.finding.value = back; }; useEffect(() => { if (f.q) look(f.q, o, true); }, [rev]);
  const set = (k) => { const n = { ...o, [k]: !o[k] }; setO(n); look(f.q, n); }, swap = (every) => { let n = 0; const h = f.hits[f.at]; if (!h) return; s.do('取代', () => { for (const x of every ? new Set(f.hits.map((y) => y.sheet)) : [h.sheet]) n += x.replace(f.q, rep, { regex: o.regex, matchCase: o.matchCase, whole: o.whole, formulas: o.formulas, ...(every ? {} : { range: nameOf(one(h.row, h.col)) }) }).cells; }); if ((every || f.hits.length < 2) && !isTouch.value) r.current?.focus({ preventScroll: true });   // 按鈕接著會變成不能按，焦點掉了 Esc 就沒有用
    if (every) toast(`換掉 ${n} 格`, { action: n ? { label: '復原', run: () => s.undo() } : undefined }); };
  const opt = (k, t, label) => html`<button type="button" class=${cx('ss-fo', o[k] && 'is-on')} aria-pressed=${o[k]} title=${label} onClick=${() => set(k)}>${t}</button>`, close = () => { s.finding.value = null; s.grid?.focus(); };
  return html`<div class="ss-find" role="search" onKeyDown=${(e) => { e.stopPropagation(); if (e.key === 'Escape') close(); }}><div><input ref=${r} type="text" value=${f.q} placeholder="找什麼" aria-label="找什麼" spellcheck="false" onInput=${(e) => look(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); jump(f.at + (e.shiftKey ? -1 : 1)); } }} /><small>${f.bad ? '寫法有誤' : f.q ? (f.hits.length ? `${f.at + 1} / ${f.hits.length}` : '沒有') : ''}</small><${IconBtn} n="chevron-up" size="s" label="上一個" disabled=${!f.hits.length} onClick=${() => jump(f.at - 1)} /><${IconBtn} n="chevron-down" size="s" label="下一個" disabled=${!f.hits.length} onClick=${() => jump(f.at + 1)} /><${IconBtn} n="x" size="s" label="關閉尋找" onClick=${close} /></div>
    ${f.rep && !s.locked && html`<div><input type="text" value=${rep} placeholder="換成" aria-label="換成" onInput=${(e) => setRep(e.currentTarget.value)} /><${Btn} size="s" disabled=${!f.hits.length} onClick=${() => swap(false)}>取代</${Btn}><${Btn} size="s" disabled=${!f.hits.length} onClick=${() => swap(true)}>全部</${Btn}></div>`}<div class="ss-find-o">${opt('all', '整本', '所有工作表都找')}${opt('whole', '整格相同', '整格的內容都一樣才算')}${opt('matchCase', '分大小寫', '大小寫要一樣')}${opt('formulas', '算式', '也找算式裡的字')}${opt('regex', '.*', '用正規表達式找')}${!f.rep && !s.locked && html`<button type="button" class="ss-fo" onClick=${() => { s.finding.value = { ...f, rep: true }; }}>取代…</button>`}</div></div>`;
}
export { ops };
