// 專注小島：計時、場景、音景、紀錄、自習室、工地。這裡只分頁。
import { html } from '../../core/lib.mjs';
import { Btn, Empty } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { room } from './begin.mjs';
import './parts.mjs';
import Room from './room.mjs';
import { Home } from './home.mjs';
import { Scenes } from './scenes.mjs';
import { Mixer } from './mixer.mjs';
import { Log } from './log.mjs';
import { Site } from './site.mjs';
import { Plan } from './plan.mjs';
import { Halls, Hall } from './halls.mjs';
import { Frame } from './ui.mjs';

export { openLog } from './log.mjs';
export default function Focus({ path = [], query = {} }) {
  const pane = usePane(), [a = '', b] = path; if (room.value) return html`<${Room} />`;
  if (a === '') return html`<${Home} query=${query} />`; if (a === 'scene') return html`<${Scenes} />`; if (a === 'sound') return html`<${Mixer} />`; if (a === 'log') return html`<${Log} />`; if (a === 'site') return html`<${Site} />`; if (a === 'plan') return html`<${Plan} coach=${query.ai != null} />`; if (a === 'hall') return b ? html`<${Hall} id=${b} key=${b} />` : html`<${Halls} />`;
  return html`<${Frame} title="專注小島"><${Empty} icon="timer" title="沒有這一頁" action=${html`<${Btn} onClick=${() => pane.go('#/focus')}>回專注首頁</${Btn}>`} /></${Frame}>`;
}
