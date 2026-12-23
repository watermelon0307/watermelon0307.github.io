// 設定頁的「健康」一節：給不給芝芝看、要記哪些、提醒、匯出與刪除的入口。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { List, Row, loadCSS } from '../../core/ui.mjs';
import { prefs } from './data.mjs';
import { AISwitch } from './privacy.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export default function HealthSettings() {
  const pane = usePane(), p = prefs(), r = p.remind, on = [r.water.on && '喝水', r.bed.on && '睡前', r.med.on && '吃藥', r.cycle.on && '週期'].filter(Boolean);
  return html`<div class="hl"><${AISwitch} /><${List}><${Row} icon="list-checks" title="要記哪些" meta=${`${p.on.length} 種`} onClick=${() => pane.go('#/health/setup')} /><${Row} icon="bell" title="提醒" meta=${on.join('、') || '關'} onClick=${() => pane.go('#/health/setup/remind')} /><${Row} icon="shield" title="匯出與全部刪除" onClick=${() => pane.go('#/health/privacy')} /></${List}></div>`;
}
