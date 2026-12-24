// 今日頁的兩個小工具：下一個鬧鐘、接下來的三個提醒
import { html } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { IconBtn, List, Row, loadCSS, useNow } from '../../core/ui.mjs';
import { pauseOf } from '../../core/remind.mjs';
import { Box } from '../today/widgets.mjs';
import { alarms, nextAlarm, openAlarm } from './acts.mjs';
import { clockOf, dayOf, leftText, nameOf, tillText } from './logic.mjs';
import { sourceName, useComing } from './view.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

const Add = () => html`<${IconBtn} n="plus" size="s" label="新增鬧鐘" onClick=${() => openAlarm()} />`;
export function NextAlarm() {
  const now = +useNow(30000), n = nextAlarm(now), some = alarms().length;
  return html`<${Box} title="下一個鬧鐘" to="#/remind" action=${html`<${Add} />`}>${n ? html`<button type="button" class="rm-w" onClick=${() => openAlarm(n.a.id)}><time class="num">${n.a.time}</time><span><b>${nameOf(n.a)}</b><small>${dayOf(n.t)}・還有 ${leftText(n.t, now)}</small></span></button>` : html`<p class="rm-w-no">${some ? '鬧鐘都關著' : '還沒有鬧鐘'}</p>`}</${Box}>`;
}
export function NextThree() {
  const list = useComing(2), now = Date.now(), p = pauseOf();
  return html`<${Box} title="接下來的提醒" to="#/remind" note=${p ? `安靜${tillText(p.until)}` : list?.length > 3 ? `${list.length} 個` : ''}>${list?.length ? html`<${List}>${list.slice(0, 3).map((r) => html`<${Row} key=${r.key} class="rm-it" lead=${html`<time class="num">${clockOf(r.t, now)}</time>`} title=${r.title} sub=${sourceName(r)} onClick=${() => go(r.open || '#/remind')} />`)}</${List}>` : list && html`<p class="rm-w-no">今天和明天沒有要提醒的事</p>`}</${Box}>`;
}
