// 同步與備份：首頁回答「現在安不安全、上次什麼時候、東西在哪裡」，其他事各有一頁。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Skeleton, Empty, Btn, Spinner } from '../../core/ui.mjs';
import { loadedPlaces, startSync } from '../../sync/index.mjs';
import { Home } from './home.mjs';

const PAGES = { add: ['選一個地方放', () => import('./add.mjs')], place: ['備份地點', () => import('./place.mjs')], conflicts: ['兩邊都改過', () => import('./conflicts.mjs')], conflict: ['兩邊都改過', () => import('./conflicts.mjs')], import: ['搬進來', () => import('./import.mjs')], export: ['帶走', () => import('./export.mjs')], restore: ['回到以前', () => import('./restore.mjs')], check: ['檢查備份', () => import('./check.mjs')], peer: ['傳到另一台', () => import('./peer.mjs')] };
const ready = new Map();
function Later({ name, route }) {
  const [title, load] = PAGES[name], pane = usePane(), [, tick] = useState(0), [bad, setBad] = useState(null), View = ready.get(name);
  useEffect(() => { let on = true; setBad(null); if (!ready.has(name)) load().then((m) => { ready.set(name, m.default); if (on) tick((x) => x + 1); }, (e) => { console.error(e); if (on) setBad(e); }); return () => { on = false; }; }, [name]);
  if (View) return html`<${View} key=${name} path=${route.path.slice(1)} query=${route.query || {}} />`;
  return html`<${Page} title=${title} back=${() => pane.go('#/sync')} class="sy">${bad ? html`<${Empty} icon="wifi-off" title="這一頁沒有載入成功" text="連上網路再試一次。" action=${html`<${Btn} onClick=${() => location.reload()}>重新整理</${Btn}>`} />` : html`<div class="sy-wait"><${Spinner} /></div>`}</${Page}>`;
}
export default function View({ route }) {
  useEffect(() => { startSync(); }, []);
  if (!loadedPlaces.value) return html`<${Page} title="同步與備份" class="sy"><${Skeleton} lines=${5} /></${Page}>`;
  return PAGES[route.path[0]] ? html`<${Later} key=${route.path[0]} name=${route.path[0]} route=${route} />` : html`<${Home} />`;
}
