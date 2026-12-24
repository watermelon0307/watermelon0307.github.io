// 第二大腦。五頁：地圖（我知道些什麼）、問答、整理、卡片盒、重溫；更多裡面是「怎麼長出來的」。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Empty, Guard, Page, Seg, Skeleton, useAsync } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Home } from './home.mjs';

const TABS = [{ v: '', label: '地圖' }, { v: 'ask', label: '問答' }, { v: 'tidy', label: '整理' }, { v: 'box', label: '卡片盒' }, { v: 'recall', label: '重溫' }];
const PAGES = new Set(['ask', 'tidy', 'box', 'recall', 'time', 'snap', 'pages']), OWN = new Set(['snap', 'pages']), FULL = new Set(['', 'topic', 'box']);

export default function Brain(route) {
  const pane = usePane(), [tab = '', id] = route.path, at = PAGES.has(tab) ? tab : '', [ids, setIds] = useState([]);
  usePlace({ title: '第二大腦', ids });
  const more = () => [{ label: '怎麼長出來的', icon: 'history', run: () => pane.go('#/brain/time') }, { label: '留一份快照', icon: 'camera', run: async () => (await import('./snaps.mjs')).takeWithToast() }, { label: '頁面快照', icon: 'file-clock', run: () => pane.go('#/brain/pages') }, { label: '到思考室想一想', icon: 'lightbulb', run: () => pane.go('#/thinking') }, '-', { label: '設定', icon: 'gear', run: () => pane.go('#/settings/brain') }];
  if (OWN.has(at)) return html`<${Guard} key=${at}><${Later} name=${at} route=${route} /></${Guard}>`;                // 這兩頁自己有標題列
  if (at === 'time') return html`<${Page} class="br-page" title="怎麼長出來的" back=${() => pane.go('#/brain')} more=${more}><${Guard}><${Later} name="time" route=${route} /></${Guard}></${Page}>`;
  const tabs = html`<${Seg} label="第二大腦" value=${at} options=${TABS} onChange=${(v) => pane.go('#/brain' + (v ? '/' + v : ''))} block=${pane.size === 'narrow'} />`;
  return html`<${Page} class=${'br-page br-p-' + (at || 'map')} title="第二大腦" tabs=${tabs} more=${more} wide flush=${FULL.has(at)}><${Guard} key=${at}>${at ? html`<${Later} key=${at} name=${at} route=${route} onIds=${setIds} />` : html`<${Home} route=${route} topic=${tab === 'topic' ? id : route.query.topic} onIds=${setIds} />`}</${Guard}></${Page}>`;
}
// 地圖以外的頁面點到才載入
function Later({ name, ...props }) {
  const [m, err, again] = useAsync(() => import(`./${name}.mjs`), [name]); if (err) return html`<${Empty} icon="wifi-off" title="這一頁沒有載入成功" text="檢查一下網路再試一次。" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} />`;
  return m ? html`<${m.default} ...${props} />` : html`<div class="br-pad"><${Skeleton} lines=${6} /></div>`;
}
