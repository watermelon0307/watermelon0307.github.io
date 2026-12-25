// 參考板。#/board 全部的板子、#/board/assets 素材、#/board/板子id
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { imagesFrom } from '../../core/image.mjs';
import { Page, Seg, Btn, IconBtn, Img, Empty, menu, objectMenu, usePress, useFileDrop, pickFiles, toast, cx } from '../../core/ui.mjs';
import { useRef } from '../../core/lib.mjs';
import { usePlace } from '../../ai/context.mjs';
import * as D from './data.mjs';

const TABS = [{ v: 'boards', label: '板子' }, { v: 'assets', label: '素材' }];
export const safe = async (fn) => { try { return await fn(); } catch (e) { toast(e.message, { tone: 'bad' }); return null; } };
export async function newBoard(go, files) { const b = D.addBoard(); if (files?.length) await safe(async () => D.putPics(b.id, await D.saveAll(files))); go('#/board/' + b.id); return b; }

export default function Board({ path, query }) {
  const one = path[0] && path[0] !== 'assets' ? store.get(path[0]) : null, [One, set] = useState(null), pane = usePane();
  useEffect(() => { if (one) import('./one.mjs').then((m) => set(() => m.One)); }, [!!one]);
  useEffect(() => { if (query.new != null) newBoard((h) => pane.go(h, { replace: true })); }, [query.new]);
  if (one?.kind === 'refboard' && !one.deletedAt) return One ? html`<${One} key=${one.id} b=${one} />` : null;
  return path[0] === 'assets' ? html`<${Assets} />` : html`<${Shelf} />`;
}
const tabs = (v, pane) => html`<${Seg} label="參考板" value=${v} options=${TABS} onChange=${(x) => pane.go(x === 'assets' ? '#/board/assets' : '#/board', { replace: true })} />`;

/** 封面：前四張圖拼在一起；沒有圖就用色塊 */
export function Cover({ b }) {
  const pics = D.picsOf(b).slice(0, 4), cols = (b.nodes || []).filter((n) => n.type === 'swatch').slice(0, 5);
  return html`<div class=${cx('bd-cv', !pics.length && cols.length > 0 && 'is-c')} data-n=${pics.length}>${pics.length ? pics.map((n) => html`<${Img} key=${n.id} id=${n.data.blobId} alt="" />`) : cols.length ? cols.map((n) => html`<i key=${n.id} style=${{ background: n.data.hex }} />`) : html`<span>${(b.nodes || []).length ? `${b.nodes.length} 個東西` : '空白'}</span>`}</div>`;
}
function Card({ b, go }) {
  const press = usePress((at) => menu(at, objectMenu(b), { title: titleOf(b) })), n = D.picsOf(b).length;
  return html`<article class="bd-c" ...${press}><a href=${'#/board/' + b.id} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go('#/board/' + b.id); }}><${Cover} b=${b} /><b>${titleOf(b)}</b><small>${[n && `${n} 張圖`, fmtAgo(b.updatedAt)].filter(Boolean).join('・')}</small></a><${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(b)}」的更多`} onClick=${(e) => menu(e.currentTarget, objectMenu(b), { title: titleOf(b) })} /></article>`;
}
function Shelf() {
  const pane = usePane(), l = D.boardsAll(), r = useRef(), pick = async () => { const f = await pickFiles({ accept: 'image/*', multiple: true }); if (f.length) newBoard(pane.go, f); }; usePlace({ title: '參考板', ids: l.slice(0, 8).map((b) => b.id) });
  useFileDrop(r, { onDrop: (dt) => safe(async () => { const f = await imagesFrom(dt); if (f.length) newBoard(pane.go, f); }) });
  return html`<${Page} class="bd" title="參考板" tabs=${tabs('boards', pane)} actions=${l.length > 0 && (pane.size === 'narrow' ? html`<${IconBtn} n="plus" kind="primary" label="新增參考板" onClick=${() => newBoard(pane.go)} />` : html`<${Btn} kind="primary" icon="plus" onClick=${() => newBoard(pane.go)}>新增參考板</${Btn}>`)}><div class="bd-drop" ref=${r}>
    ${l.length ? html`<div class="bd-g">${l.map((b) => html`<${Card} key=${b.id} b=${b} go=${pane.go} />`)}</div>` : html`<${Empty} icon="images" title="把參考圖攤開來看" text="照片、截圖、配色放在同一塊，旁邊寫想法。" action=${html`<${Btn} onClick=${() => newBoard(pane.go)}>空白的板子</${Btn}><${Btn} kind="primary" icon="image-plus" onClick=${pick}>挑幾張圖</${Btn}>`} />`}</div></${Page}>`;
}

// ── 素材頁 ──
function Assets() { const pane = usePane(), [M, set] = useState(null); useEffect(() => { import('./assets.mjs').then(set); }, []); return M ? html`<${M.AssetsPage} tabs=${tabs('assets', pane)} />` : html`<${Page} class="bd" title="參考板" tabs=${tabs('assets', pane)} />`; }
