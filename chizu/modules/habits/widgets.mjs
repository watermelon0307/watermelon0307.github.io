// 首頁小工具：島嶼狀態（會動的小島）與快捷打卡。和習慣島讀的是同一份紀錄。
import { html } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, Progress, cx } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { running, isDue, doneOn, valOn, goalOf } from './data.mjs';
import * as W from './world.mjs';
import { IsleScene, PlantPic } from './scene.mjs';
import { plantOf, stageOf } from './data.mjs';
import { press, iconOf } from './ui.mjs';

const list = () => { const T = today(); return running().filter((h) => isDue(h) || doneOn(h, T)); };
export function isle({ size }) {
  const pane = usePane(), T = today(), l = list(), at = settings.get('isle.at', null), cur = W.ISLE[at] ? at : l[0] ? W.isleOf(l[0]) : 'dawn', lv = W.levelOf(), ok = l.filter((h) => doneOn(h, T)).length;
  return html`<${Box} title=${W.ISLE[cur].name} to="#/habits" note=${`Lv.${lv.lv} ${lv.title}`}><div class="hi hi-wg"><button type="button" class="hi-wg-s" aria-label="打開習慣島" onClick=${() => pane.go('#/habits')}><${IsleScene} model=${W.modelOf(cur)} height=${size === 's' ? 110 : size === 'l' ? 220 : 160} label=${`${W.ISLE[cur].name}現在的樣子`} /></button>${size !== 's' && html`<div class="hi-wg-l"><span>今天 ${ok} / ${l.length}</span><${Progress} value=${ok} max=${Math.max(1, l.length)} label="今天的習慣" /></div>`}</div></${Box}>`;
}
export function tap({ size }) {
  const pane = usePane(), T = today(), l = list().slice(0, { s: 4, m: 6, l: 12 }[size] || 6);
  return html`<${Box} title="快捷打卡" to="#/habits/list">${l.length ? html`<div class=${cx('hi hi-taps', size === 's' && 'is-s')}>${l.map((h) => { const n = valOn(h, T), g = goalOf(h), ok = doneOn(h, T); return html`<button type="button" key=${h.id} class=${cx(ok && 'is-on')} style=${{ '--c': h.color || 'var(--matcha)', '--p': Math.min(100, (n / g) * 100) + '%' }} aria-label=${`「${titleOf(h)}」${ok ? '做到了' : '記一次'}`} aria-pressed=${ok} onClick=${(e) => press(h, e, pane.go)}><i>${size === 's' ? html`<${Icon} n=${iconOf(h)} />` : html`<${PlantPic} kind=${plantOf(h)} stage=${stageOf(h).i} color=${h.color} size=${36} pot=${false} />`}${ok && html`<em><${Icon} n="check" /></em>`}</i><span>${titleOf(h)}</span></button>`; })}</div>` : html`<p class="td-quiet">還沒有今天要做的習慣。</p><${Btn} size="s" icon="plus" onClick=${() => pane.go('#/habits?new=')}>新增</${Btn}>`}</${Box}>`;
}
