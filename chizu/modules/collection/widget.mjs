import { html } from '../../core/lib.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, IconBtn } from '../../core/ui.mjs';
import { Box, Go } from '../today/widgets.mjs';
import { selectWorks, typeOf } from './model.mjs';
import { works } from './data.mjs';

const current = () => selectWorks(works(), { status: 'active' });
export default function Continue({ size }) {
  const pane = usePane(), rows = current().slice(0, { s: 2, m: 4, l: 7 }[size]);
  const add = html`<${IconBtn} n="plus" size="s" label="新增作品" onClick=${() => pane.go('#/collection?new=1')} />`;
  return html`<${Box} title="收藏館" to="#/collection" action=${add}>
    ${rows.length ? html`<div class="td-ls">${rows.map(o => {
      const { progress, total, media } = o.props, type = typeOf(media);
      return html`<${Go} key=${o.id} to=${'#/collection/' + o.id}>
        <${Icon} n=${type.icon} /><b>${titleOf(o)}</b>
        <small>${progress || 0}${total ? '/' + total : ''} <span>${type.unit}</span></small>
      </${Go}>`;
    })}</div>` : html`<p class="td-quiet"><${Go} to="#/collection">挑一部作品開始吧</${Go}></p>`}
  </${Box}>`;
}
Continue.line = () => {
  const o = current()[0];
  return { text: o ? titleOf(o) : '挑一部作品開始吧', to: o ? '#/collection/' + o.id : '#/collection', blank: !o };
};
