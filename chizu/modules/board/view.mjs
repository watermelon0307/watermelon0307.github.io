// #/board 上次那一塊（還沒有就是空的）　#/board/new 空的　#/board/all 所有板子　#/board/<板> ?at=<圖> ?do=practice
import { html, useRef, useMemo } from '../../core/lib.mjs';
import { Page, Empty, Btn } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { lastBoard } from './data.mjs';
import { Screen } from './screen.mjs';
import { BoardList } from './list.mjs';

const alive = (id) => { const o = store.get(id); return o && !o.deletedAt && o.kind === 'board' ? o : null; };

function Gone({ pane }) {
  const back = html`<${Btn} onClick=${() => pane.go('#/board/all', { replace: true })}>看所有板子</${Btn}>`;
  return html`<${Page} title="參考板"><${Empty} icon="search-x" title="找不到這塊板子" text="可能已經刪除，或還沒同步到這台裝置。" action=${back} /></${Page}>`;
}

export default function BoardView({ path = [], query = {} }) {
  const pane = usePane(), want = path[0], open = useRef({ id: undefined, key: 0 });
  const id = useMemo(() => (want === 'new' ? null : want || lastBoard()?.id || null), [want]);
  if (want === 'all') return html`<${BoardList} />`;
  if (id && !alive(id)) return html`<${Gone} pane=${pane} />`;
  // 空的板子放了第一張圖才有自己的網址：網址換了，畫面不能重開
  if (open.current.id !== id) open.current = { id, key: open.current.key + 1 };
  const born = (made) => { open.current.id = made; pane.go('#/board/' + made, { replace: true }); };
  if (id) settings.set('board.last', id);
  return html`<${Screen} key=${open.current.key} id=${id} at=${query.at} start=${query.do} onBorn=${born} />`;
}
