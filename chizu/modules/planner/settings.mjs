// 設定頁的「規劃」：哪幾天休息、哪幾天少做一點、一天最多排多少、什麼時候精神好。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtDuration, WEEK } from '../../core/time.mjs';
import { Field, Select, TimeField, loadCSS, cx } from '../../core/ui.mjs';
import { prefs, setPrefs } from './days.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const DAYS = [1, 2, 3, 4, 5, 6, 7], opt = (l) => l.map((v) => ({ v, label: fmtDuration(v) }));
function Days({ k, other, label }) { const p = prefs(), on = p[k]; return html`<div class="pl-wd" role="group" aria-label=${label}>${DAYS.map((d) => html`<button type="button" key=${d} aria-pressed=${on.includes(d)} aria-label=${'週' + WEEK[d % 7]} class=${cx(on.includes(d) && 'is-on')} onClick=${() => setPrefs({ [k]: on.includes(d) ? on.filter((x) => x !== d) : [...on, d].sort(), [other]: p[other].filter((x) => x !== d) })}>${WEEK[d % 7]}</button>`)}</div>`; }
const Span = ({ k, label }) => { const w = prefs()[k], set = (x) => setPrefs({ [k]: { ...w, ...x } }); return html`<span class="pl-span"><${TimeField} value=${w.start} clear=${false} label=${label + '開始'} onChange=${(start) => set({ start })} /><i>到</i><${TimeField} value=${w.end} clear=${false} label=${label + '結束'} onChange=${(end) => set({ end })} /></span>`; };
export default function PlannerSettings() {
  settings.get('plan.prefs', {}); const p = prefs();
  return html`<div class="pl-set"><${Field} label="休息日" hint="排程不會放東西進來，你自己還是可以排"><${Days} k="rest" other="light" label="休息日" /></${Field}><${Field} label="少做一點的日子"><${Days} k="light" other="rest" label="少做一點的日子" /></${Field}>
    <${Field} row label="少做一點時最多排"><${Select} label="少做一點時最多排" value=${p.lightMax} options=${opt([30, 60, 90, 120, 150])} onChange=${(lightMax) => setPrefs({ lightMax })} /></${Field}><${Field} row label="平常一天最多排"><${Select} label="平常一天最多排" value=${p.dayMax} options=${opt([120, 180, 240, 300, 360, 480, 600])} onChange=${(dayMax) => setPrefs({ dayMax })} /></${Field}>
    <${Field} row label="精神最好的時候" hint="難的事會先排在這裡"><${Span} k="peak" label="精神最好" /></${Field}><${Field} row label="容易累的時候" hint="放簡單的小事"><${Span} k="low" label="容易累" /></${Field}></div>`;
}
