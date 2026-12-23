// 想到就聯絡：快到的生日、好久沒聯絡的人。手機放在清單最上面，寬畫面放右邊整頁。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate, fmtShort } from '../../core/time.mjs';
import { Avatar, Btn, Empty, IconBtn, Page, Section, menu, toast } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { later, lineOf, neglected, people, upcomingBirthdays } from './data.mjs';
import { openPerson } from './form.mjs';

export const spanText = (days) => (days >= 700 ? `${Math.floor(days / 365)} 年` : days >= 60 ? `${Math.round(days / 30)} 個月` : days >= 21 ? `${Math.round(days / 7)} 週` : `${days} 天`);
export const birthdayText = (b) => (b.days === 0 ? '今天生日' : b.days === 1 ? '明天生日' : `${fmtShort(b.date)} 生日，還有 ${b.days} 天`) + (b.age > 0 ? `・${b.age} 歲` : '');
const snooze = (p, at) => menu(at, [{ label: '兩週後再提', icon: 'clock', run: () => { later(p.id); toast('兩週後再提', { undo: true }); } }, { label: '一個月後再提', icon: 'calendar-blank', run: () => { later(p.id, 30); toast('一個月後再提', { undo: true }); } }, { label: '不用再提他', icon: 'bell-slash', run: () => { store.update(p.id, { quiet: true }, { label: '不再提起' }); toast('之後不提了', { undo: true }); } }], { title: titleOf(p) });

export function NearRow({ p, text, wait }) {
  const pane = usePane(), href = '#/contacts/' + p.id;
  return html`<div class="cz-row is-tap ct-near"><a class="cz-row-main" href=${href} onClick=${(e) => { e.preventDefault(); pane.go(href); }}><${Avatar} name=${titleOf(p)} src=${p.avatar} size=${36} /><span class="cz-row-tx"><b>${titleOf(p)}</b><small>${text}</small></span></a>${wait && html`<div class="cz-row-end"><${IconBtn} n="clock" label="晚點再提" onClick=${(e) => snooze(p, e.currentTarget)} /></div>`}</div>`;
}
/** 清單上面的幾行。沒有就不出現 */
export function Near() {
  const born = upcomingBirthdays(14).slice(0, 2), quiet = neglected().slice(0, 2); if (!born.length && !quiet.length) return null;
  return html`<div class="ct-nears">${born.map(({ p, b }) => html`<${NearRow} key=${'b' + p.id} p=${p} text=${birthdayText(b)} />`)}${quiet.filter((x) => !born.some((y) => y.p.id === x.p.id)).map((x) => html`<${NearRow} key=${x.p.id} p=${x.p} text=${`${spanText(x.days)}沒聯絡`} wait />`)}</div>`;
}
/** 寬畫面還沒點人時的右半邊 */
export function Lately() {
  const born = upcomingBirthdays(60).slice(0, 6), quiet = neglected().slice(0, 6), fresh = people().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4), none = !born.length && !quiet.length;
  return html`<${Page} title="這陣子" class="ct-lately">${none && html`<${Empty} art=${html`<${Chizu} state="rest" size=${120} label="" />`} title="最近沒有要記得的事" text="幫朋友填上生日，或設定多久聯絡一次，時間到了會放在這裡。" />`}
    ${born.length > 0 && html`<${Section} title="快到的生日">${born.map(({ p, b }) => html`<${NearRow} key=${p.id} p=${p} text=${birthdayText(b)} />`)}</${Section}>`}
    ${quiet.length > 0 && html`<${Section} title="好久沒聯絡">${quiet.map((x) => html`<${NearRow} key=${x.p.id} p=${x.p} text=${`${spanText(x.days)}沒聯絡${x.p.next ? `・想聊 ${x.p.next}` : ''}`} wait />`)}</${Section}>`}
    <${Section} title="最近加入" action=${html`<${Btn} kind="plain" size="s" icon="plus" onClick=${() => openPerson()}>新增</${Btn}>`}>${fresh.map((p) => html`<${NearRow} key=${p.id} p=${p} text=${lineOf(p) || fmtDate(p.createdAt, { week: false }) + ' 加入'} />`)}</${Section}></${Page}>`;
}
