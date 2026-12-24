// 選要安靜多久。按一下就算數，選錯了有復原。
import { html, useState } from '../../core/lib.mjs';
import { addDays, at, today } from '../../core/time.mjs';
import { Btn, DateField, Icon, List, Row, TimeField, loadCSS } from '../../core/ui.mjs';
import { quiet, say } from './acts.mjs';
import { dayOf, tillText } from './logic.mjs';
import { CHOICES, morning, spanOf } from './quiet.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);   // 「先不要提醒我」從指令列、頂端也會打開，樣式自己帶

export function Quiet({ close }) {
  const [own, setOwn] = useState(null), go = (span) => { say(quiet(span)); close(true); }, until = own ? +at(own.date, own.time) : 0;
  return html`<${List}>${CHOICES.map(({ label, say: words }) => { const s = spanOf(words); return html`<${Row} key=${label} icon="moon" title=${label} sub=${`${s.from ? dayOf(s.from) + '起' : ''}${tillText(s.until)}`} onClick=${() => go(s)} />`; })}
      <${Row} icon="clock" title="自己選" end=${own && html`<${Icon} n="chevron-down" size=${16} />`} onClick=${() => setOwn(own ? null : { date: addDays(today(), 1), time: morning() })} /></${List}>
    ${own && html`<div class="cz-line rm-own"><${DateField} size="s" clear=${false} min=${today()} value=${own.date} label="安靜到哪一天" onChange=${(date) => date && setOwn({ ...own, date })} /><${TimeField} size="s" clear=${false} value=${own.time} label="安靜到幾點" onChange=${(time) => time && setOwn({ ...own, time })} /><span class="sp" /><${Btn} size="s" kind="primary" disabled=${until <= Date.now()} onClick=${() => go({ until })}>安靜</${Btn}></div>`}`;
}
