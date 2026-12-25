// 首頁的資料庫：最近打開過的幾個。
import { html } from '../../core/lib.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { Icon, IconBtn } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { all, rows } from './data.mjs';
import { openNew } from './view.mjs';

export function recent({ size }) { const l = all().slice(0, { s: 3, m: 5, l: 9 }[size]); return html`<${Box} title="資料庫" to="#/database" action=${html`<${IconBtn} n="plus" size="s" label="新增資料庫" onClick=${() => openNew(go)} />`}>${l.length ? html`<div class="td-ls">${l.map((c) => html`<a key=${c.id} href=${'#/database/' + c.id}><${Icon} n=${iconOf(c)} /><b>${titleOf(c)}</b><small>${rows(c.id).length} 筆</small></a>`)}</div>` : html`<p class="td-quiet">書、電影、聯絡人，一種一個。</p>`}</${Box}>`; }
recent.line = () => { const l = all(); return { text: l.length ? `${l.length} 個資料庫` : '還沒有資料庫', to: '#/database', blank: !l.length, act: { label: '新增', run: () => openNew(go) } }; };
