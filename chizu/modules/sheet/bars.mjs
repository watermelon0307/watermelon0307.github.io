// 格子四周的列：標題、工具、工作表分頁、狀態。手機把常用的放在底部。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { Icon, IconBtn, EditText, Btn, popover, toast, sheet as openSheet, headStart, headEnd, cx, copyText, useSort, pickColor, showKey, confirm, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { formatText } from '../../calc/sheet.mjs';
import * as ops from './ops.mjs';
import { menu, active, numMenu, numName, BorderPick, AlignPick, colorOf, tidyItems, insertItems, fillItems, sumMenu } from './menus.mjs';
import { KEYS } from './grid/keys.mjs';
import { whyBad } from './fx.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const keep = (e) => e.preventDefault();                                              // 按工具列時不要把焦點從格子拿走
/** 打到一半去按工具：先把打的放好，放不進去就不動。 */
const after = (s, fn) => (e) => { if (s.edit.peek() && !s.commit()) return; fn(e?.currentTarget || e); };
export async function trash(o) { store.remove(o.id, { label: '刪除試算表' }); toast(`「${o.title || '未命名的試算表'}」已移到垃圾桶`, { undo: true }); }
export const io = () => import('./io.mjs');

export function moreItems(s, { small, actions }) {
  const o = s.obj, lock = s.locked, x = s.sheet, fz = x.frozen, { row, col } = s.sel.peek();
  return [{ label: '匯出', icon: 'file-down', sub: [{ label: 'Excel', hint: '.xlsx', run: () => io().then((m) => m.exportAs(s, 'xlsx')) }, { label: 'CSV', hint: '這一張', run: () => io().then((m) => m.exportAs(s, 'csv')) }, { label: 'TSV', hint: '這一張', run: () => io().then((m) => m.exportAs(s, 'tsv')) }] }, !lock && { label: '把檔案加進來', icon: 'file-up', run: () => io().then((m) => m.askInto(s)) }, '-',
    { label: '尋找與取代', icon: 'search', keys: 'mod+f', run: () => actions.find() }, !lock && { label: '樞紐分析', icon: 'table-properties', run: () => actions.pivot() }, !lock && { label: '條件格式', icon: 'paintbrush', run: () => s.openPanel('cond') }, !lock && { label: '下拉選單與限制', icon: 'list-checks', run: () => s.openPanel('rules') }, { label: '名稱', icon: 'tag', run: () => s.openPanel('names') },
    !lock && { label: '凍結', icon: 'snowflake', sub: [{ label: '第一列', checked: fz.rows === 1 && !fz.cols, run: () => ops.freeze(s, 1, 0) }, { label: '第一欄', checked: fz.cols === 1 && !fz.rows, run: () => ops.freeze(s, 0, 1) }, { label: '第一列和第一欄', checked: fz.rows === 1 && fz.cols === 1, run: () => ops.freeze(s, 1, 1) }, row + col > 0 && { label: '到選取的格子', run: () => ops.freeze(s, row, col) }, (fz.rows || fz.cols) && { label: '取消凍結', run: () => ops.freeze(s, 0, 0) }] },
    '-', { label: '縮放', icon: 'zoom-in', sub: [0.5, 0.75, 1, 1.25, 1.5, 2].map((z) => ({ label: `${z * 100}%`, checked: Math.abs(s.zoom.peek() - z) < 0.01, run: () => s.setZoom(z) })) }, { label: x.extra.plain ? '顯示格線' : '隱藏格線', icon: 'grid-3x3', run: () => s.do('格線', () => { x.extra = { ...x.extra, plain: !x.extra.plain }; }) }, !small && { label: '鍵盤快捷鍵', icon: 'keyboard', run: showKeys }, { label: o?.locked ? '解鎖' : '鎖住不給改', icon: o?.locked ? 'lock-open' : 'lock', run: () => store.update(s.id, { locked: !o?.locked }, { label: o?.locked ? '解鎖' : '鎖住' }) }, '-', { label: '再複製一本', icon: 'copy', run: () => { s.doc.flush(); const n = store.create('sheet', { ...pick(store.peek(s.id)), title: `${o.title || '試算表'}（複本）` }, { label: '複製試算表' }); go('#/sheet/' + n.id); } }, { label: '刪除', icon: 'trash-2', danger: true, run: () => { trash(o); go('#/sheet', { replace: true }); } }];
}
export const pick = ({ book, bookText, look, excerpt, size, tags, spaceId }) => ({ book, bookText, look, excerpt, size, ...(tags ? { tags } : {}), ...(spaceId ? { spaceId } : {}) });
const showKeys = () => openSheet(() => html`<div class="ss-keyl">${KEYS.map(([k, t]) => html`<p key=${k}><span>${t}</span><kbd>${showKey ? showKey(k) : k}</kbd></p>`)}</div>`, { title: '鍵盤快捷鍵', size: 's' });

export function Head({ s, small, back, actions }) {
  const o = store.get(s.id) || {}, [undo, redo] = s.doc.steps.value; s.cur.value;
  return html`<header class="ss-head">${back ? html`<${IconBtn} n="chevron-left" label="回試算表清單" onClick=${back} />` : headStart.value && html`<${headStart.value} />`}<${EditText} class="ss-title" value=${o.title || ''} placeholder="未命名的試算表" onSave=${(t) => store.update(s.id, { title: t.trim() }, { label: '改試算表名稱' })} />${o.locked && html`<button type="button" class="ss-lock" onClick=${() => store.update(s.id, { locked: false }, { label: '解鎖' })}><${Icon} n="lock" size=${14} />已鎖住</button>`}${s.doc.trouble.value && html`<button type="button" class="ss-lock is-bad" onClick=${() => { s.doc.dirty = true; s.doc.save(); }}>沒有存好，再試一次</button>`}<span class="sp" />${!s.readOnly && html`<${IconBtn} n="undo-2" label=${undo ? `復原：${s.doc.hist.undoLabel}` : '復原'} disabled=${!undo} onMouseDown=${keep} onClick=${() => s.undo()} /><${IconBtn} n="redo-2" label="重做" disabled=${!redo} onMouseDown=${keep} onClick=${() => s.redo()} />`}<${IconBtn} n="ellipsis" label="更多" onClick=${after(s, (el) => menu(el, moreItems(s, { small, actions })))} />${headEnd.value && html`<${headEnd.value} />`}</header>`;
}

// 寫在外面：放在 Tools 裡的話，每畫一次就是新的元件，整排按鈕會拆掉重裝，鍵盤焦點也跟著不見
const Tool = ({ s, n, label, on, run, k, dis }) => html`<${IconBtn} n=${n} label=${label + (k && showKey ? `（${showKey(k)}）` : '')} on=${on} disabled=${dis} size="s" onMouseDown=${keep} onClick=${after(s, run)} />`;
export function Tools({ s, actions }) {
  const st = active(s), lock = s.locked, f = s.cur.value.filtering, merged = s.sheet.mergedIn(s.box.r1, s.box.c1, s.box.r2, s.box.c2), pop = (C, w) => (el) => popover(el, ({ close }) => html`<${C} s=${s} done=${close} />`, { width: w }); s.doc.geo.value;
  if (lock) return null;
  return html`<div class="ss-tools" role="toolbar" aria-label="格式"><button type="button" class="ss-num" title="數字格式" onMouseDown=${keep} onClick=${after(s, (el) => numMenu(s, el))}>${numName(st.num)}<${Icon} n="chevron-down" size=${14} /></button><${Tool} s=${s} n="decimals-arrow-left" label="少一位小數" run=${() => ops.decimals(s, -1)} /><${Tool} s=${s} n="decimals-arrow-right" label="多一位小數" run=${() => ops.decimals(s, 1)} /><i />
    <${Tool} s=${s} n="bold" label="粗體" k="mod+b" on=${!!st.b} run=${() => ops.toggle(s, 'b')} /><${Tool} s=${s} n="italic" label="斜體" k="mod+i" on=${!!st.i} run=${() => ops.toggle(s, 'i')} /><${Tool} s=${s} n="strikethrough" label="刪除線" on=${!!st.s} run=${() => ops.toggle(s, 's')} /><span class="ss-tint" style=${{ '--c': st.color || 'var(--ink)' }}><${Tool} s=${s} n="baseline" label="文字顏色" run=${(el) => colorOf(s, el, 'color')} /></span><span class="ss-tint" style=${{ '--c': st.bg || 'var(--line)' }}><${Tool} s=${s} n="paint-bucket" label="底色" run=${(el) => colorOf(s, el, 'bg')} /></span><i />
    <${Tool} s=${s} n="grid-2x2" label="框線" run=${pop(BorderPick, 296)} /><${Tool} s=${s} n=${{ center: 'align-center', right: 'align-right' }[st.align] || 'align-left'} label="對齊與換行" run=${pop(AlignPick, 264)} /><${Tool} s=${s} n="table-cells-merge" label=${merged ? '取消合併' : '合併儲存格'} on=${merged} dis=${!merged && s.single} run=${() => ops.merge(s)} /><i />
    <${Tool} s=${s} n="funnel" label=${f ? '關掉篩選' : '篩選'} on=${!!f} run=${() => ops.toggleFilter(s)} /><${Tool} s=${s} n="arrow-up-down" label="排序與整理" run=${(el) => menu(el, tidyItems(s))} /><${Tool} s=${s} n="sigma" label="加總與函式" run=${(el) => sumMenu(s, el)} /><${Tool} s=${s} n="paintbrush" label="條件格式" run=${() => s.openPanel('cond')} /><${Tool} s=${s} n="chart-column" label="畫成圖表" run=${() => actions.chart()} /></div>`;
}

/** 手機底部的工具：一格一件事，細項放進選單。 */
export function Dock({ s, actions }) {
  const run = (fn) => after(s, fn), items = [['format', 'type', '格式', () => s.openPanel('format')], ['insert', 'plus', '插入', (el) => menu(el, [...insertItems(s), '-', { label: '刪除這幾列', icon: 'trash-2', run: () => ops.remove(s, 'row') }, { label: '刪除這幾欄', icon: 'trash-2', run: () => ops.remove(s, 'col') }])], ['fill', 'arrow-down-to-line', '填滿', (el) => menu(el, fillItems(s, { touch: true }))], ['tidy', 'funnel', '整理', (el) => menu(el, [...tidyItems(s), { label: '條件格式', icon: 'paintbrush', run: () => s.openPanel('cond') }, { label: '下拉選單與限制', icon: 'list-checks', run: () => s.openPanel('rules') }])], ['chart', 'chart-column', '圖表', () => actions.chart()]];
  if (s.locked) return null; const now = s.panel.value?.name; return html`<nav class="ss-dock" aria-label="工具">${items.map(([k, n, label, fn]) => html`<button type="button" key=${k} class=${now === k ? 'is-on' : ''} onClick=${run(fn)}><${Icon} n=${n} /><span>${label}</span></button>`)}</nav>`;
}

// ── 工作表分頁 ──
const tabMenu = (s, x) => (e) => menu(e?.currentTarget || e, [{ label: '改名字', icon: 'pencil', run: () => ops.renameSheet(s, x) }, { label: '複製', icon: 'copy', run: () => ops.copySheet(s, x) }, { label: '顏色', icon: 'palette', run: async () => { const v = await pickColor(document.querySelector('.ss-tab.is-on'), x.color, { clear: true }); if (v !== undefined) ops.paintSheet(s, x, v || null); } }, { label: '往左移', icon: 'arrow-left', disabled: s.book.sheets.indexOf(x) === 0, run: () => ops.moveSheet(s, x, -1) }, { label: '往右移', icon: 'arrow-right', disabled: s.book.sheets.indexOf(x) === s.book.sheets.length - 1, run: () => ops.moveSheet(s, x, 1) }, { label: '隱藏', icon: 'eye-off', run: () => ops.hideSheet(s, x) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: async () => { if (!x.bounds() || (await confirm({ title: `刪除「${x.name}」？`, text: '這張工作表的內容會一起刪掉，可以按復原救回來。', ok: '刪除', danger: true }))) ops.removeSheet(s, x); } }]);
export function Tabs({ s }) {
  const box = useRef(), now = s.cur.value; s.doc.geo.value; s.doc.turn.value; const list = s.book.sheets.filter((x) => !x.hidden), off = s.book.sheets.filter((x) => x.hidden), lock = s.locked;
  useSort(box, { onSort: ({ id, index }) => { const x = s.book.sheets.find((y) => String(y.id) === id), to = list.filter((y) => y !== x)[index], at = to ? s.book.sheets.filter((y) => y !== x).indexOf(to) : s.book.sheets.length - 1; if (x && !lock) s.do('移動工作表', (_, b) => b.moveSheet(x, at), { whole: true }); } }); useEffect(() => { box.current?.querySelector('.is-on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [now]);
  const tap = (x) => (e) => { if (x === now) { if (!lock && !s.edit.peek()) tabMenu(s, x)(e); return; } if (s.edit.peek() && !s.edit.peek().text.startsWith('=') && !s.commit()) return; s.show(x); };
  return html`<div class="ss-tabs">${!lock && html`<${IconBtn} n="plus" size="s" label="新增工作表" onMouseDown=${keep} onClick=${after(s, () => ops.addSheet(s))} />`}${(list.length > 4 || off.length > 0) && html`<${IconBtn} n="menu" size="s" label="所有工作表" onClick=${(e) => menu(e.currentTarget, [...list.map((x) => ({ label: x.name, checked: x === now, run: () => s.show(x) })), off.length && '-', ...off.map((x) => ({ label: x.name, icon: 'eye-off', hint: '藏起來的', run: () => (lock ? toast('先解鎖，才能顯示藏起來的工作表。', { tone: 'warn' }) : ops.hideSheet(s, x, false)) }))])} />`}<div class="ss-tabs-l" ref=${box} data-list="tabs" role="tablist">${list.map((x) => html`<button type="button" role="tab" key=${x.id} data-id=${String(x.id)} aria-selected=${x === now} class=${cx('ss-tab', x === now && 'is-on')} onMouseDown=${keep} onClick=${tap(x)} onDblClick=${() => !lock && ops.renameSheet(s, x)} onContextMenu=${(e) => { e.preventDefault(); s.show(x); if (!lock) tabMenu(s, x)(e); }}>${x.color && html`<i style=${{ background: x.color }} />`}${x.extra.pivot && html`<${Icon} n="table-properties" size=${14} />`}<span>${x.name}</span></button>`)}</div></div>`;
}

// ── 狀態 ──
/** 選到的數字加起來多少。選得很大時等一下再算，拖選才不會頓。 */
export function useStats(s) {
  const v = s.sel.value, rev = s.doc.rev.value, x = s.cur.value, [out, set] = useState(null);
  useEffect(() => { if (s.single && !v.boxes[0].wide) { set(null); return; } const t = setTimeout(() => { try { set(s.sheet.stats(s.ranges)); } catch { set(null); } }, v.boxes.reduce((n, b) => n + (Math.min(b.r2, x.rows) - b.r1 + 1) * (Math.min(b.c2, x.cols) - b.c1 + 1), 0) > 20000 ? 160 : 20); return () => clearTimeout(t); }, [v, rev, x]); return out;
}
// 狀態列只要看得懂大小，小數留兩位；點一下複製的是完整的數字
const brief = (v, text) => { if (text !== undefined && text !== formatText(v, '')) return text; const r = Math.abs(v) >= 1 ? Math.round(v * 100) / 100 : v; return formatText(r, Number.isInteger(r) ? '#,##0' : Math.abs(r) >= 1 ? '#,##0.0#' : ''); };
const Stat = ({ label, value, plain }) => html`<button type="button" title="點一下複製" onMouseDown=${keep} onClick=${() => copyText(String(plain ?? value)).then((ok) => ok !== false && toast(`已複製 ${value}`))}><small>${label}</small>${value}</button>`;
export function Stats({ s }) { const q = useStats(s); if (!q || !q.count) return null; const t = q.text || {}; return html`<div class="ss-stats" aria-live="polite">${q.numbers > 0 && html`${t.sum !== '' && html`<${Stat} label="加總" value=${brief(q.sum, t.sum)} plain=${q.sum} />`}<${Stat} label="平均" value=${brief(q.average, t.average)} plain=${q.average} />`}<${Stat} label="個數" value=${q.count} /></div>`; }
export function Zoom({ s }) { const z = s.zoom.value; return html`<div class="ss-zoom"><${IconBtn} n="minus" size="s" label="縮小" onMouseDown=${keep} onClick=${() => s.setZoom(z - (z > 1 ? 0.25 : 0.1))} /><button type="button" title="回到 100%" onMouseDown=${keep} onClick=${() => s.setZoom(1)}>${Math.round(z * 100)}%</button><${IconBtn} n="plus" size="s" label="放大" onMouseDown=${keep} onClick=${() => s.setZoom(z + (z >= 1 ? 0.25 : 0.1))} /></div>`; }
export function Shown({ s }) { s.doc.rev.value; const f = s.cur.value.filterInfo?.(); if (!f || !s.cur.value.filtering.cols.size) return null; return html`<button type="button" class="ss-shown" onMouseDown=${keep} onClick=${() => s.do('全部顯示', (x) => { for (const c of [...x.filtering.cols.keys()]) x.filtering.cols.delete(c); x.refilter(); })}><${Icon} n="funnel" size=${14} />${f.shown} / ${f.total} 列<b>全部顯示</b></button>`; }

/** 這一格有話要說：錯在哪裡、註解、連結、限制。 */
export function noteOf(s, row, col) {
  const x = s.sheet, c = x.peek(row, col), bad = whyBad(x, row, col), rule = x.ruleAt(row, col)?.rule; return !bad && !c?.note && !c?.link && !rule?.message ? null : { bad, note: c?.note, link: c?.link, rule: rule?.message };
}
/** 壞掉的格子：先說哪裡壞了，再說怎麼辦。錯誤是別格傳過來的時候，點名字可以直接過去。 */
function Bad({ s, bad }) {
  const { title, text, from } = bad, rest = text.startsWith(title) ? text.slice(title.length).replace(/^[，。]\s*/, '') : text;
  const jump = () => { s.show(from.sheet); s.pick(from.row, from.col); };
  if (!from) return html`<p class="ss-said is-bad"><b>${title}</b><span>${rest}</span></p>`;
  return html`<p class="ss-said is-bad"><b><button type="button" class="ss-a" onClick=${jump}>${from.name}</button> 先壞了</b><span>${text}</span></p>`;
}
const Line = ({ icon, children }) => html`<p class="ss-said"><${Icon} n=${icon} size=${15} />${children}</p>`;
const opens = (link) => (/^#/.test(link) ? { href: link } : { href: /^(https?|mailto|tel):/i.test(link) ? link : undefined, target: '_blank', rel: 'noopener noreferrer' });
export function Said({ s, info }) {
  const { bad, note, link, rule } = info;
  return html`${bad && html`<${Bad} s=${s} bad=${bad} />`}
    ${note && html`<${Line} icon="message-square"><span>${note}</span></${Line}>`}
    ${rule && html`<${Line} icon="info"><span>${rule}</span></${Line}>`}
    ${link && html`<${Line} icon="link-2"><a class="ss-a" ...${opens(link)}>${link}</a></${Line}>`}`;
}
export { Btn };
