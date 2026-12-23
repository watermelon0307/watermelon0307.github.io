// 資料庫首頁：上面一句話建立，下面是我的資料庫。每張卡片放的是裡面真正的內容，照它平常怎麼看就怎麼縮小。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { Page, Icon, IconBtn, Btn, Img, Input, menu, toast, confirm, usePress } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, fmtRelDay, dateOf, fmtAgo } from '../../core/time.mjs';
import { collectionSource, defaultView, shownFields } from '../../views/source.mjs';
import { applyView } from '../../views/filter.mjs';
import { Value, Opt } from '../../views/cell.mjs';
import { isEmpty, isErr } from '../../views/fields.mjs';
import { coverOf } from '../../views/gallery.mjs';
import { databases, copyDatabase, rowsOf } from './build.mjs';
import { TEMPLATES } from './templates.mjs';
import { newFromText, newFromTemplate, newBlank, openTemplates, openImport } from './create.mjs';

const START = ['gamedev', 'oc', 'books', 'subs', 'recipes', 'courses'];
export default function Home() {
  const [t, set] = useState(''), list = databases().slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (lastOf(a) < lastOf(b) ? 1 : -1)), others = store.all('collection').filter((c) => c.system), make = () => { const s = t.trim(); if (s) { newFromText(s); set(''); } else newBlank(); };
  return html`<${Page} title="資料庫" class="db-home" wide more=${[{ label: '匯入檔案或表格', icon: 'import', run: () => openImport() }, { label: '從範本開始', icon: 'layout-grid', run: openTemplates }, { label: '從空白開始', icon: 'plus', run: newBlank }]}>
    <form class="db-ask" onSubmit=${(e) => { e.preventDefault(); make(); }}><${Input} value=${t} onInput=${set} icon="magic-wand" placeholder="想管理什麼？例如 訂閱的服務，記月費、扣款日" aria-label="描述想管理什麼" /><${Btn} kind="primary" type="submit" icon="plus">${t.trim() ? '建立' : '新增'}</${Btn}></form>
    ${list.length > 0 && html`<div class="db-grid">${list.map((c) => html`<${DbCard} key=${c.id} c=${c} />`)}</div>`}
    <section class="db-start"><header><h2>${list.length ? '再加一個' : '從這些開始'}</h2><${Btn} kind="plain" size="s" onClick=${openTemplates}>全部範本</${Btn}></header><div>${TEMPLATES.filter((x) => START.includes(x.id)).map((x) => html`<button type="button" key=${x.id} onClick=${() => newFromTemplate(x.id)}><${Icon} n=${x.icon} /><span><b>${x.name}</b><small>${x.desc}</small></span></button>`)}<button type="button" onClick=${() => openImport()}><${Icon} n="import" /><span><b>匯入檔案</b><small>CSV、Excel、JSON，或直接貼上表格</small></span></button></div></section>
    ${others.length > 0 && html`<section class="db-start is-sys"><header><h2>其他功能裡的資料</h2></header><div>${others.map((c) => html`<button type="button" key=${c.id} onClick=${() => go(c.home || '#/database/' + c.id)}><${Icon} n=${c.icon || 'database'} /><span><b>${titleOf(c)}</b></span></button>`)}</div></section>`}</${Page}>`;
}
const lastOf = (c) => rowsOf(c.id).reduce((m, r) => (r.updatedAt > m ? r.updatedAt : m), c.updatedAt);
export async function removeDatabase(c, after) {
  const rows = rowsOf(c.id); if (rows.length && !(await confirm({ title: `刪除「${titleOf(c)}」？`, text: `裡面的 ${rows.length} 筆會一起移到垃圾桶，30 天內都能救回來。`, ok: '刪除', danger: true }))) return; store.remove([c.id, ...rows.map((r) => r.id)], { label: `刪除資料庫「${titleOf(c)}」` }); after?.(); toast(`「${titleOf(c)}」已移到垃圾桶`, { undo: true, icon: 'trash' });
}
function DbCard({ c }) {
  const source = collectionSource(c.id), open = () => go('#/database/' + c.id), more = (e) => menu(e, [{ label: '打開', icon: 'arrow-right', run: open }, { label: c.pinned ? '取消釘選' : '釘在最前面', icon: 'push-pin', run: () => store.update(c.id, { pinned: !c.pinned }, { label: '釘選' }) }, { label: '複製一份', icon: 'copy-simple', run: () => { copyDatabase(c.id, true); toast('已複製', { undo: true }); } }, { label: '只複製欄位', icon: 'copy', run: () => { copyDatabase(c.id, false); toast('已複製欄位和視圖', { undo: true }); } }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => removeDatabase(c) }], { title: titleOf(c), width: 200 }), press = usePress(more, open);
  if (!source) return null; const n = source.items.length;
  return html`<article class="db-card" ...${press}><header><${Icon} n=${c.icon || 'database'} /><a href=${'#/database/' + c.id} onClick=${(e) => e.preventDefault()}>${titleOf(c)}</a>${c.pinned && html`<${Icon} n="push-pin" class="db-pin" />`}<${IconBtn} n="dots-three" size="s" label=${`「${titleOf(c)}」的選項`} onClick=${(e) => { e.stopPropagation(); more(e.currentTarget); }} /></header><${Preview} source=${source} /><footer>${n ? `${n} 筆` : '還沒有資料'}<span>${fmtAgo(lastOf(c))}</span></footer></article>`;
}

// ---------- 縮小版：照第一個視圖的樣子 ----------
function Preview({ source }) {
  const view = source.views[0] || defaultView(source, 'table'), out = useMemo(() => applyView(source, view, { all: view.type === 'board' }), [source, view]), pics = useMemo(() => out.items.slice(0, 40).map((o) => coverOf(source, { ...view, cover: view.cover || undefined }, o)).filter(Boolean).slice(0, 4), [out]);
  if (!out.items.length) return html`<div class="db-pv is-blank"><p>${source.fields.slice(0, 5).map((f) => f.name).join('　')}</p></div>`;
  if (['gallery', 'masonry'].includes(view.type) && pics.length > 1) return html`<div class="db-pv is-pics n-${pics.length}">${pics.map((p, i) => html`<${Img} key=${i} id=${p.blobId || p.url} />`)}</div>`;
  if (view.type === 'board') return html`<div class="db-pv is-board">${out.groups.filter((g) => !g.none).slice(0, 4).map((g) => html`<div key=${g.id}><${Opt} o=${{ name: g.name, color: g.color || 'gray' }} />${g.items.slice(0, 3).map((o) => html`<span key=${o.id}>${titleOf(o)}</span>`)}${g.items.length > 3 && html`<small>還有 ${g.items.length - 3}</small>`}</div>`)}</div>`;
  const date = source.field(view.date) || (['calendar', 'timeline', 'gantt'].includes(view.type) ? source.fields.find((f) => f.type === 'date') : null); if (date && ['calendar', 'timeline', 'gantt'].includes(view.type)) { const day = (o) => { const v = source.get(o, date.id); const at = v?.start || v; return at ? dateOf(at) : ''; }, soon = out.items.filter((o) => day(o) >= today()).sort((a, b) => (day(a) < day(b) ? -1 : 1)).slice(0, 4); if (soon.length) return html`<div class="db-pv is-days">${soon.map((o) => html`<div key=${o.id}><small>${fmtRelDay(day(o))}</small><span>${titleOf(o)}</span></div>`)}</div>`; }
  const side = shownFields(source, view).find((f) => ['status', 'select', 'rating', 'progress', 'currency', 'date'].includes(f.type) && out.items.some((o) => !isEmpty(source.get(o, f.id))));
  return html`<div class="db-pv is-rows">${out.items.slice(0, 4).map((o) => { const v = side && source.get(o, side.id); return html`<div key=${o.id}><span>${titleOf(o)}</span>${side && !isEmpty(v) && !isErr(v) && html`<${Value} field=${side} value=${v} source=${source} item=${o} bare />`}</div>`; })}</div>`;
}
