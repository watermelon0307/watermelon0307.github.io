// 剪藏的網址：#/clipper 清單　/<id> 讀一篇　/marks 全部畫線　/tabs、/tabs/<id> 分頁組　/ways 怎麼剪　/open 開網頁　/catch 從書籤小程式、擴充功能接過來
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Duo, Skeleton, Page, Guard } from '../../core/ui.mjs';
import { ClipList } from './list.mjs';

const lazy = (load, name) => function Later(props) { const [m, set] = useState(null); useEffect(() => { let on = true; load().then((x) => on && set(() => x[name])); return () => { on = false; }; }, []); return m ? html`<${m} ...${props} />` : html`<${Page} title="" back=${props.back}><${Skeleton} lines=${6} /></${Page}>`; };
const Reader = lazy(() => import('./page.mjs'), 'Reader'), Ways = lazy(() => import('./ways.mjs'), 'Ways'), Catch = lazy(() => import('./catch.mjs'), 'Catch'), TabsPage = lazy(() => import('./tabs.mjs'), 'TabsPage'), Browse = lazy(() => import('./browse.mjs'), 'Browse');
export default function Clipper({ path = [], query: q = {} }) {
  const pane = usePane(), [a, b] = path, narrow = pane.size === 'narrow'; if (a === 'catch') return html`<${Catch} query=${q} />`;
  if (a === 'open') return html`<${Browse} query=${q} back=${() => pane.go('#/clipper')} />`;
  const home = () => pane.go(a === 'tabs' ? '#/clipper/tabs' : '#/clipper', { replace: false }), back = narrow ? home : undefined, id = a === 'tabs' ? b : a && !['marks', 'ways'].includes(a) ? a : null;
  const list = html`<${ClipList} tab=${a === 'tabs' || a === 'marks' ? a : ''} query=${q} now=${id} />`;
  const detail = a === 'ways' ? html`<${Ways} back=${back} />` : a === 'tabs' && b ? html`<${TabsPage} key=${b} id=${b} back=${back} />` : id ? html`<${Guard} name="這一篇" key=${id}><${Reader} id=${id} query=${q} back=${back} /></${Guard}>` : store.count('webclip') || a ? html`<${Pick} />` : html`<${Ways} first />`;
  if (a === 'marks' && !narrow) return list;
  return html`<${Duo} id="clipper" width=${360} open=${!!id || a === 'ways'} list=${list} detail=${detail} />`;
}
const Pick = () => html`<div class="cw-pick"><p>從左邊挑一篇來讀</p></div>`;
