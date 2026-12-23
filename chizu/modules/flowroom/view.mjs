// #/flowroom 打字的地方和最近的圖　#/flowroom/<id> 一邊文字、一邊圖
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Gone } from '../canvas/view.mjs';
import Home from './home.mjs';
import { Room } from './room.mjs';

export default function FlowroomView({ path = [] }) {
  const pane = usePane(), [id] = path, o = id ? store.get(id) : null;
  if (!id) return html`<${Home} />`;
  if (!o || o.deletedAt || o.kind !== 'canvas') return html`<${Gone} home="#/flowroom" name="流程室" />`;
  return html`<${Room} key=${id} id=${id} back=${() => pane.back()} />`;
}
