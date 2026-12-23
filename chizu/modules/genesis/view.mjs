// 造物的網址怎麼分。首頁、做、改、我的應用、發布在這個資料夾；執行與編輯器在 genesis/ 與 builder/。
//   #/genesis　做：/make　骨架：/templates　我的應用：/apps[/<id>]　改造：/edit/<id>　助手：/helper/<id>　分享：/publish/<id>　匯入：/import
//   #/genesis/app/<id>/<頁>　執行　　#/genesis/build/<id>/<模式>　編輯器
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Skeleton, Empty, Btn } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import Home from './home/index.mjs';

const PAGES = {
  make: () => import('./generate/make.mjs'), templates: () => import('./home/gallery.mjs'), apps: () => import('./apps/desk.mjs'), info: () => import('./apps/info.mjs'), edit: () => import('./apps/change-view.mjs'),
  helper: () => import('./apps/helper.mjs'), publish: () => import('./publish/index.mjs'), import: () => import('./publish/import.mjs'), app: () => import('./apps/run.mjs'), build: () => import('./builder/index.mjs')
};
const ready = new Map();
function Later({ name, ...props }) {
  const [, up] = useState(0), [bad, setBad] = useState(null), pane = usePane(), View = ready.get(name);
  useEffect(() => { if (ready.has(name)) return; let on = true; setBad(null); PAGES[name]().then((m) => { ready.set(name, m.default); if (on) up((n) => n + 1); }, (e) => { console.error(e); if (on) setBad(e); }); return () => { on = false; }; }, [name]);
  if (View) return html`<${View} ...${props} />`; if (bad) return html`<div class="cz-page"><${Empty} icon="cloud-off" title="這一頁沒有載入成功" text="可能是網路中斷了一下。" action=${html`<${Btn} onClick=${() => pane.go('#/genesis')}>回到造物</${Btn}>`} /></div>`; return html`<div class="cz-page"><div class="cz-pb"><${Skeleton} lines=${5} /></div></div>`;
}
export default function Genesis({ path = [], query = {} }) {
  const [at, id, ...rest] = path; if (!at) return html`<${Home} query=${query} />`; if (at === 'apps') return id ? html`<${Later} name="info" id=${id} query=${query} />` : html`<${Later} name="apps" query=${query} />`;
  return at !== 'info' && PAGES[at] ? html`<${Later} name=${at} id=${id} path=${rest} query=${query} />` : html`<${Home} query=${query} />`;
}
