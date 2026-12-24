// #/projects　總覽　#/projects/new　建立　#/projects/gantt　好幾個專案的甘特圖　#/projects/<id>[/milestones|notes|analysis|log]　一個專案　?t=<任務id> 打開那一件
import { html, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import Home from './home.mjs';
import AllGantt from './gantt.mjs';
import { ProjectPage, Missing } from './project.mjs';
import { openCreate } from './create.mjs';

export default function Projects({ path = [], query = {} }) {
  const [id, tab = ''] = path, fresh = id === 'new'; useEffect(() => { if (fresh) { go('#/projects', { replace: true }); openCreate({ template: query.from }); } }, [fresh]);
  if (!id || fresh) return html`<${Home} />`; if (id === 'gantt') return html`<${AllGantt} />`; const p = store.get(id);
  return p?.kind === 'project' && !p.deletedAt ? html`<${ProjectPage} key=${id} p=${p} tab=${tab} query=${query} />` : html`<${Missing} p=${p} />`;
}
