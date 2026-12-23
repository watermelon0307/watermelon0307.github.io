// #/sheet 清單　#/sheet/<id> 打開一本（?at=工作表!B3 直接到那一格）　#/sheet/new?start=ledger 用範本開一本
import { html, useEffect } from '../../core/lib.mjs';
import { Page, Empty, Btn } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { usePane, go } from '../../core/router.mjs';
import SheetList, { createSheet } from './list.mjs';
import { startOf } from './starts.mjs';
import { Board } from './board.mjs';

function New({ query }) { useEffect(() => { const st = startOf(query.start); go('#/sheet/' + createSheet({ title: query.title || st?.name || '', book: st?.make() }).id, { replace: true }); }, []); return null; }
export default function SheetView({ path = [], query = {} }) {
  const pane = usePane(), [id] = path, o = id && id !== 'new' ? store.get(id) : null; if (!id) return html`<${SheetList} />`; if (id === 'new') return html`<${New} query=${query} />`;
  if (!o || o.deletedAt || o.kind !== 'sheet') return html`<${Page} title="試算表" back=${() => go('#/sheet', { replace: true })}><${Empty} icon="search-x" title="找不到這一本" text="可能已經刪除，或還沒同步到這台裝置。" action=${html`<${Btn} onClick=${() => go('#/sheet', { replace: true })}>回清單</${Btn}>`} /></${Page}>`;
  return html`<${Board} key=${id} id=${id} at=${query.at} back=${() => (pane.id === 'main' ? pane.go('#/sheet') : pane.back())} />`;
}
