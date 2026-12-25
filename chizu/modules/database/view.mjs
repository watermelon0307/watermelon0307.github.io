// 資料庫。#/database 全部、#/database/資料庫id、#/database/資料庫id/資料id（整頁看一筆）。?new 開一個
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Empty, Skeleton, menu, objectMenu, pickIcon, usePress, prompt, toast, cx } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import * as D from './data.mjs';

let loading = null, V = null; const load = () => (loading ||= import('../../views/index.mjs').then((m) => (V = m)));
export function useViews() { const [, tick] = useState(0); useEffect(() => { let on = true; if (!V) load().then(() => on && tick(1)); return () => { on = false; }; }, []); return V; }
export const openNew = async (go) => (await import('./new.mjs')).openNew(go);

export default function Database({ path, query }) {
  const pane = usePane(), c = path[0] ? store.get(path[0]) : null, r = path[1] ? store.get(path[1]) : null;
  useEffect(() => { if (query.new != null) { pane.go('#/database', { replace: true }); openNew(pane.go); } }, [query.new]);
  if (path[1] && c && r && !r.deletedAt) return html`<${One} key=${r.id} c=${c} id=${r.id} />`;
  if (c?.kind === 'collection' && !c.deletedAt) return html`<${Table} key=${c.id} c=${c} />`;
  return html`<${Shelf} gone=${!!path[0]} />`;
}

// ── 全部的資料庫 ──
function Card({ c, go }) {
  const press = usePress((at) => menu(at, objectMenu(c), { title: titleOf(c) })), l = D.rows(c.id), top = l.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3), href = '#/database/' + c.id;
  return html`<article class=${cx('db-c', 't-' + (c.color || 'sea'))} ...${press}><a href=${href} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(href); }}><i><${Icon} n=${iconOf(c)} /></i><b>${titleOf(c)}</b><small>${l.length ? `${l.length} 筆・${fmtAgo(top[0].updatedAt)}` : '還沒有資料'}</small>${top.length > 0 && html`<ul>${top.map((o) => html`<li key=${o.id}>${titleOf(o)}</li>`)}</ul>`}</a><${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(c)}」的更多`} onClick=${(e) => menu(e.currentTarget, objectMenu(c), { title: titleOf(c) })} /></article>`;
}
function Shelf({ gone }) {
  const pane = usePane(), all = D.all(), own = all.filter((c) => !c.appId), apps = all.filter((c) => c.appId), add = () => openNew(pane.go); usePlace({ title: '資料庫', ids: own.slice(0, 8).map((c) => c.id) }); useEffect(() => { load(); if (gone) toast('那個資料庫已經不在了'); }, []);
  return html`<${Page} class="db" title="資料庫" actions=${own.length > 0 && (pane.size === 'narrow' ? html`<${IconBtn} n="plus" kind="primary" label="新增資料庫" onClick=${add} />` : html`<${Btn} kind="primary" icon="plus" onClick=${add}>新增資料庫</${Btn}>`)}>
    ${own.length ? html`<div class="db-g">${own.map((c) => html`<${Card} key=${c.id} c=${c} go=${pane.go} />`)}</div>` : html`<${Empty} icon="database" title="讓同一類的東西有個家" text="書、電影、聯絡人、案子，一種一個資料庫。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${add}>新增資料庫</${Btn}>`} />`}
    ${apps.length > 0 && html`<h2 class="db-h">應用裡的資料</h2><div class="db-g">${apps.map((c) => html`<${Card} key=${c.id} c=${c} go=${pane.go} />`)}</div>`}</${Page}>`;
}

// ── 一個資料庫 ──
export const saveViews = (id, l, label) => store.update(id, { views: l }, { label: label || '改視圖', merge: 'dv' + id, keepTime: true });
function Table({ c }) {
  const pane = usePane(), id = c.id, go = (r) => pane.go('#/database/' + id + '/' + r); useEffect(() => D.see(id), []);
  usePlace({ title: `資料庫「${titleOf(c)}」`, ids: [id], text: () => [`欄位：${c.fields.map((f) => f.name).join('、')}`, ...D.rows(id).slice(0, 60).map((r) => '- ' + Object.entries(D.plain(id, r)).map(([k, v]) => `${k}：${v}`).join('；'))].join('\n') });
  const more = () => [{ label: '改名', icon: 'pencil', run: async () => { const t = await prompt({ title: '改名', value: c.title }); if (t?.trim()) store.update(id, { title: t.trim() }, { label: '改名' }); } }, { label: '欄位', icon: 'columns-3', run: async () => (await import('./new.mjs')).openFields(id) }, { label: '匯入表格', icon: 'upload', hint: 'CSV、Excel、JSON', run: async () => (await import('./new.mjs')).importInto(id) }, { label: c.locked ? '解除鎖定' : '鎖定，只能看', icon: c.locked ? 'lock-open' : 'lock', run: () => store.update(id, { locked: !c.locked }, { label: '鎖定' }) }, '-', ...objectMenu(c, { hide: ['open', 'rename'] })];
  const title = html`<span class=${'db-t t-' + (c.color || 'sea')}><button type="button" aria-label="換圖示" onClick=${async (e) => { const i = await pickIcon(e.currentTarget, c.icon); if (i !== undefined) store.update(id, { icon: i }, { label: '換圖示' }); }}><${Icon} n=${iconOf(c)} /></button><h1>${titleOf(c)}</h1></span>`;
  return html`<${Page} class="db db-one" wide title=${title} back=${() => pane.go('#/database')} more=${more}><${TableBody} c=${c} go=${go} /></${Page}>`;
}

/** 一個資料庫的視圖（沒有頁首）：自訂應用的分頁也用這個。go(id)：窄的時候整頁打開 */
export function TableBody({ c, go }) {
  const pane = usePane(), V = useViews(), id = c.id, s = V?.collectionSource(id), n = D.rows(id).length, open = (o) => (pane.size === 'narrow' ? go(o.id) : import('../../views/peek.mjs').then((m) => m.peek(o.id)));
  return html`${!V || !s ? html`<${Skeleton} lines=${6} />` : html`<${V.ViewHost} source=${s} views=${c.views} activeId=${D.viewOf(id)} onActive=${(v) => D.setView(id, v)} onViews=${(l, label) => saveViews(id, l, label)} onOpen=${open} empty=${html`<${Empty} small icon=${iconOf(c)} title=${n ? '沒有符合條件的' : '還沒有資料'} action=${!n && !c.locked && html`<${Btn} kind="primary" size="s" icon="plus" onClick=${() => open(s.create({}))}>新增第一筆</${Btn}>`} />`} />`}`;
}

// ── 整頁看一筆 ──
/** 整頁看一筆；base 是這個資料庫的網址，自訂應用裡會不一樣 */
export function One({ c, id, base = '#/database/' + c.id }) {
  const pane = usePane(), [R, set] = useState(null), o = store.get(id), l = D.rows(c.id), i = l.findIndex((x) => x.id === id), to = (k) => pane.go(`${base}/${l[k].id}`, { replace: true }); useEffect(() => { import('../../views/peek.mjs').then((m) => set(() => m.Record)); }, []);
  usePlace({ title: `「${titleOf(o)}」（${titleOf(c)}）`, ids: [id], text: () => Object.entries(D.plain(c.id, store.peek(id))).map(([k, v]) => `${k}：${v}`).join('\n') });
  return html`<${Page} class="db db-rec" back=${() => pane.go(base)} title=${html`<a class="db-up" href=${base} onClick=${(e) => { e.preventDefault(); pane.go(base); }}>${titleOf(c)}</a>`} actions=${l.length > 1 && html`<${IconBtn} n="chevron-up" label="上一筆" disabled=${i <= 0} onClick=${() => to(i - 1)} /><${IconBtn} n="chevron-down" label="下一筆" disabled=${i < 0 || i >= l.length - 1} onClick=${() => to(i + 1)} />`} more=${() => objectMenu(o, { hide: ['open'] })}>${R ? html`<${R} id=${id} page compact=${false} />` : html`<${Skeleton} lines=${5} />`}</${Page}>`;
}
