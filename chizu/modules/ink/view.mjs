// #/ink 手寫本的首頁　#/ink/<筆記 id> 打開一本（?page=3 到第三頁）　#/ink/new?paper=dot 拿一張紙就開始　#/ink/import 選 PDF 或圖片
import { html, useEffect } from '../../core/lib.mjs';
import { store, loaded } from '../../core/store.mjs';
import { usePane, go } from '../../core/router.mjs';
import { Page, Empty, Btn } from '../../core/ui.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import Shelf, { importFiles } from './shelf.mjs';
import { Studio } from './studio.mjs';
import { createInk } from './data.mjs';
loadCSS(new URL('./ink.css', import.meta.url).href);

function New({ query }) { useEffect(() => { createInk({ paper: query.paper, title: query.title || '', shape: query.shape }).then((n) => go('#/ink/' + n.id, { replace: true })); }, []); return null; }
export default function InkView({ path = [], query = {} }) {
  const pane = usePane(), [id] = path, note = id && !['new', 'import'].includes(id) ? store.get(id) : null;
  if (!id || id === 'import') return html`<${Shelf} key="shelf" />`;
  if (id === 'new') return html`<${New} query=${query} />`; if (!note && !loaded.value) return null;
  const ok = note && note.kind === 'note' && !note.deletedAt && (note.type === 'ink' || note.blocks?.some((b) => b.type === 'ink'));
  if (!ok) return html`<${Page} title="手寫" back=${() => pane.go('#/ink', { replace: true })}><${Empty} icon="search-x" title="找不到這一本" text="可能已經刪除，或還沒同步到這台裝置。" action=${html`<${Btn} onClick=${() => pane.go('#/ink', { replace: true })}>回手寫</${Btn}>`} /></${Page}>`;
  return html`<${Studio} key=${id} note=${note} query=${query} />`;
}
export { importFiles };
