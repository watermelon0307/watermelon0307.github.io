// 首頁的參考板：最近動過的幾塊；素材：最近收的幾個。
import { html } from '../../core/lib.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { IconBtn, loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { boardsAll, assets } from './data.mjs';
import { Cover, newBoard } from './view.mjs';
import { Tile, addMenu } from './assets.mjs';
import { menu } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const add = () => newBoard(go);
export function boards({ size }) { const l = boardsAll().slice(0, { s: 1, m: 2, l: 4 }[size]); return html`<${Box} title="參考板" to="#/board" action=${html`<${IconBtn} n="plus" size="s" label="新增參考板" onClick=${add} />`}>${l.length ? html`<div class="bd-wg">${l.map((b) => html`<a key=${b.id} href=${'#/board/' + b.id}><${Cover} b=${b} /><b>${titleOf(b)}</b></a>`)}</div>` : html`<p class="td-quiet">把參考圖攤在一起看。</p>`}</${Box}>`; }
boards.line = () => { const l = boardsAll(); return { text: l.length ? `最近動過「${titleOf(l[0])}」` : '還沒有參考板', to: l.length ? '#/board/' + l[0].id : '#/board', blank: !l.length, act: { label: '新增', run: add } }; };
export function lib({ size }) { const l = assets().slice(0, { s: 3, m: 6, l: 12 }[size]); return html`<${Box} title="素材" to="#/board/assets" action=${html`<${IconBtn} n="plus" size="s" label="收進素材" onClick=${(e) => menu(e.currentTarget, addMenu())} />`}>${l.length ? html`<div class="bd-wl">${l.map((a) => html`<${Tile} key=${a.id} a=${a} open=${() => go('#/board/assets')} />`)}</div>` : html`<p class="td-quiet">常用的圖和顏色收在這裡。</p>`}</${Box}>`; }
lib.line = () => { const n = assets().length; return { text: n ? `${n} 個素材` : '還沒有素材', to: '#/board/assets', blank: !n }; };
