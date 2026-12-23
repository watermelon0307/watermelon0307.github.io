import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Seg, Empty, List, Row, Icon, usePress, objectMenu, menu } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Quick } from './quick.mjs';
import { Room } from './room.mjs';
import { createDecision, titleFor, stateText, isDue, calibration } from './model.mjs';

function One({ d, pane }) { const press = usePress((at) => menu(at, objectMenu(d), { title: titleFor(d) })), due = isDue(d); return html`<${Row} icon=${d.state === 'open' ? 'circle-dashed' : due ? 'history' : d.state === 'reviewed' ? 'check-check' : 'check'} title=${titleFor(d)} sub=${stateText(d)} onClick=${() => pane.go('#/decide/' + d.id)} end=${html`<${Icon} n="caret-right" size=${16} />`} ...${press} />`; }
const Group = ({ title, list, pane }) => list.length > 0 && html`<section class="dc-group"><h2>${title}</h2><${List}>${list.map((d) => html`<${One} key=${d.id} d=${d} pane=${pane} />`)}</${List}></section>`;
function Log({ pane, fresh }) {
  const all = store.all('decision', { archived: false }).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), due = all.filter(isDue), c = calibration(all); usePlace({ title: '決策室', ids: all.map((d) => d.id)});
  if (!all.length) return html`<${Empty} art=${html`<${Chizu} state="think" size=${112} label="" />`} title="慢慢想清楚的地方" text="把選項、在意的事寫下來打分，看看結果穩不穩。之後還能回來對答案。" action=${html`<${Btn} kind="primary" onClick=${fresh}>新的決定</${Btn}>`} />`;
  return html`<div class="dc-logs"><${Group} title="可以回頭看了" list=${due} pane=${pane} /><${Group} title="還在想" list=${all.filter((d) => d.state === 'open')} pane=${pane} /><${Group} title="決定了" list=${all.filter((d) => d.state === 'decided' && !due.includes(d))} pane=${pane} /><${Group} title="回頭看過的" list=${all.filter((d) => d.state === 'reviewed')} pane=${pane} />${c.n > 2 && html`<p class="dc-hint">回頭看過 ${c.n} 個決定，${c.again} 個再來一次還是會這樣選。${c.sure.n ? `說有八成以上把握的 ${c.sure.n} 個，${c.sure.ok} 個跟想的一樣或更好。` : ''}</p>`}</div>`;
}
export default function Decide({ path }) {
  const pane = usePane(), room = path[0] === 'room', fresh = () => pane.go(`#/decide/${createDecision({ options: ['', ''] }).id}/options`); if (path[0] && !room) return html`<${Room} key=${path[0]} id=${path[0]} step=${path[1]} pane=${pane} />`;
  return html`<${Page} title="決策盤" wide=${!room} actions=${room && store.all('decision', { archived: false }).length > 0 && html`<${Btn} kind="primary" icon="plus" onClick=${fresh}>新的決定</${Btn}>`} tabs=${html`<${Seg} value=${room ? 'room' : 'pick'} label="決策盤的分頁" onChange=${(v) => pane.go(v === 'room' ? '#/decide/room' : '#/decide', { replace: true })} options=${[{ v: 'pick', label: '幫我選' }, { v: 'room', label: '想清楚' }]} />`}>${room ? html`<${Log} pane=${pane} fresh=${fresh} />` : html`<${Quick} pane=${pane} />`}</${Page}>`;
}
