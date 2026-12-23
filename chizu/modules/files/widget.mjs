import { html, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Empty, Skeleton, Btn } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { load, loaded, allRows } from './data.mjs';
import { sizeText } from './types.mjs';
import { Thumb } from './thumbs.mjs';
import { pickAndAdd } from './acts.mjs';

const css = loadCSS(new URL('./style.css', import.meta.url).href);
export default function Recent({ size }) {
  const pane = usePane(); useEffect(() => { load(); void css; }, []); if (!loaded.value) return html`<${Skeleton} lines=${3} />`; const list = allRows().slice(0, { s: 3, m: 6, l: 12 }[size] || 6);
  if (!list.length) return html`<${Empty} small icon="folders" title="還沒有檔案" action=${html`<${Btn} size="s" onClick=${() => pickAndAdd()}>放進檔案</${Btn}>`} />`;
  return html`<div class=${'fx-w is-' + size}>${list.map((r) => html`<button type="button" key=${r.id} onClick=${() => pane.go('#/files/all?f=' + r.id)}><${Thumb} r=${r} /><span><b>${r.name}</b><small>${[sizeText(r.size), fmtAgo(r.at)].join('・')}</small></span></button>`)}</div>`;
}
