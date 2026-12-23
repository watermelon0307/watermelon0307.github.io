// 計畫的入口：網址決定看哪一層，或打開目標、排一週、倒推、試算、回顧。
//   #/planner/<year|quarter|month|week|day>/<期間>　goal/<id>　new　plan/<週>　back　sim　review/<週>
import { html, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { loaded } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Skeleton, Empty, Btn, useAsync } from '../../core/ui.mjs';
import { isLevel, periodOf, rangeOf } from './periods.mjs';
import { goals } from './goals.mjs';
import { Book } from './book.mjs';

const PAGES = { goal: () => import('./goal.mjs'), new: () => import('./make.mjs'), plan: () => import('./weekplan.mjs'), back: () => import('./back-view.mjs'), sim: () => import('./sim-view.mjs'), review: () => import('./review-view.mjs') };
const FORMS = ['new', 'back', 'sim'];                                               // 網址帶著要填的內容：內容換了就重新開始
const ready = new Map();
/** 用到才載入的頁面 */
function Later({ name, ...p }) {
  const [M, err, again] = useAsync(async () => { if (!ready.has(name)) ready.set(name, (await PAGES[name]()).default); return { View: ready.get(name) }; }, [name]), V = ready.get(name) || M?.View, pane = usePane();
  if (V) return html`<${V} ...${p} />`;
  return html`<${Page} title="計畫" back=${pane.back}>${err ? html`<${Empty} icon="cloud-off" title="這一頁沒有載入成功" text="連上網路後再試一次。" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} />` : html`<${Skeleton} lines=${6} />`}</${Page}>`;
}
export default function Planner({ path, query }) {
  const [a, b] = path, level = isLevel(a) ? a : goals().length ? settings.get('plan.level', 'week') : 'quarter';
  useEffect(() => { if (isLevel(a)) settings.set('plan.level', a); }, [a]);
  if (!loaded.value) return html`<${Page} title="計畫"><${Skeleton} lines=${6} /></${Page}>`;
  if (PAGES[a]) return html`<${Later} key=${a + (b || '') + (FORMS.includes(a) ? JSON.stringify(query) : '')} name=${a} id=${b} query=${query} />`;
  const period = periodOf(level, rangeOf(level, b).from); return html`<${Book} key=${level} level=${level} period=${period} />`;
}
