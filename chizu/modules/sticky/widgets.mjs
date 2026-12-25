// 首頁的便利貼：最前面的幾張，點了就打開；「貼一張」不用離開首頁。
import { html } from '../../core/lib.mjs';
import { IconBtn, loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { onWall, stick, headOf } from './data.mjs';
import { Note, openSticky } from './view.mjs';

loadCSS(new URL('./style.css', import.meta.url).href); loadCSS(new URL('../../canvas/pane.css', import.meta.url).href);
const add = () => openSticky(stick('').id, { fresh: true });
export function wall({ size }) { const l = onWall(null).slice(0, { s: 2, m: 4, l: 8 }[size]); return html`<${Box} title="便利貼" to="#/sticky" action=${html`<${IconBtn} n="plus" size="s" label="貼一張" onClick=${add} />`}>${l.length ? html`<div class="sk-w">${l.map((o) => html`<${Note} key=${o.id} o=${o} open=${openSticky} mini />`)}</div>` : html`<p class="td-quiet">想到什麼就貼一張。</p>`}</${Box}>`; }
wall.line = () => { const l = onWall(null); return { text: l.length ? `${l.length} 張，最前面的是「${headOf(l[0])}」` : '還沒有便利貼', to: '#/sticky', blank: !l.length, act: { label: '貼一張', run: add } }; };
