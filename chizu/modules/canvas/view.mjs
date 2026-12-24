// #/canvas 清單　#/canvas/<id> 打開一張（?at=物件 直接看到那個物件，at=all 看全部）　#/canvas/new?start=flow 用某種起點開一張新的
import { html, useEffect } from '../../core/lib.mjs';
import { Page, Empty, Btn } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { usePane, go } from '../../core/router.mjs';
import CanvasList, { createCanvas } from './list.mjs';
import { startOf } from './starts.mjs';
import { Board } from './board.mjs';

export const Gone = ({ home, name }) => html`<${Page} title=${name} back=${() => go(home, { replace: true })}><${Empty} icon="search-x" title="找不到這一張" text="可能已經刪除，或還沒同步到這台裝置。" action=${html`<${Btn} onClick=${() => go(home, { replace: true })}>回清單</${Btn}>`} /></${Page}>`;
function New({ query }) {
  useEffect(() => { const st = startOf(query.start), o = createCanvas({ title: query.title || st?.name || '', ...(st ? { doc: st.make(), mode: st.mode || 'free' } : {}) }); go('#/canvas/' + o.id, { replace: true }); }, []);
  return null;
}
function At({ s, id }) { useEffect(() => { if (id === 'all') s.surface.fit(undefined, { maxZoom: 1.2 }); else if (id && s.surface.node(id)) { s.surface.select([id]); s.surface.fit([id], { maxZoom: 1.2 }); } }, [id]); return null; }
export default function CanvasView({ path = [], query = {} }) {
  const pane = usePane(), [id] = path, o = id && id !== 'new' ? store.get(id) : null;
  if (!id) return html`<${CanvasList} />`;
  if (id === 'new') return html`<${New} query=${query} />`;
  if (!o || o.deletedAt || o.kind !== 'canvas') return html`<${Gone} home="#/canvas" name="畫布" />`;
  return html`<${Board} key=${id} id=${id} back=${() => pane.back()}>${(s) => query.at && html`<${At} s=${s} id=${query.at} />`}</${Board}>`;
}
