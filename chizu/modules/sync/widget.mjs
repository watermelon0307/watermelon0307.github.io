import { html, useEffect } from '../../core/lib.mjs';
import { Btn, Icon, Progress, cx, loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { places, running, startSync, loadedPlaces } from '../../sync/index.mjs';
import { usePane } from '../../core/router.mjs';
import { overview } from './look.mjs';
import { pressBackup } from './tools.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function LastBackup({ size }) {
  const pane = usePane(), o = overview(places.value, running.value); useEffect(() => { startSync(); }, []); if (!loadedPlaces.value) return html`<${Box} title="備份" to="#/sync"><div class="sy-w" /></${Box}>`;
  return html`<${Box} title="備份" to="#/sync"><div class=${cx('sy-w', 't-' + o.tone)}><${Icon} n=${o.icon} size=${22} /><div><b>${o.title}</b>${(size !== 's' || !o.empty) && html`<small>${o.sub}</small>`}</div></div>
    ${o.busy ? html`<${Progress} value=${o.value} label="備份進度" />` : html`<${Btn} size="s" icon=${o.empty ? 'plus' : 'cloud-arrow-up'} onClick=${() => (o.empty ? pane.go('#/sync/add') : pressBackup())}>${o.empty ? '選一個地方放' : '現在備份'}</${Btn}>`}</${Box}>`;
}
