// 分享一件日程時的「誰看得到」：設成「只有我」的只給時間和「忙碌」，想讓對方看到內容，按一下就改。規則本身在 cal/share.mjs。
import { html } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { calTz, occurrenceByKey, editEvent } from '../../../core/agenda.mjs';
import { today } from '../../../core/time.mjs';
import { eventCardText, isHidden } from '../../../cal/index.mjs';
import { Btn, Note, copyText, toast } from '../../../core/ui.mjs';

/** 分享的畫面開著時改了「誰看得到」，要馬上跟著變 */
export const liveOf = (o) => { store.get(o.event.id); return (o.key && occurrenceByKey(o.key)) || o; };
// 重複日程的某一次自己設過，就只改那一次
export const showContent = (o) => editEvent(o, { visibility: 'people' }, { scope: store.peek(o.event.id)?.overrides?.[o.originalDate]?.visibility ? 'one' : 'all', label: '讓對方看到內容' });

export const HiddenNote = ({ o }) => (isHidden(o) ? html`<${Note} icon="lock" action=${html`<${Btn} size="s" onClick=${() => { showContent(o); toast('對方會看到名稱和地點了', { undo: true }); }}>讓對方看到</${Btn}>`}>這件設成「只有我」，只會寫時間和「忙碌」。</${Note}>` : null);

/** 貼給別人的文字：某一次的時間，內容照「誰看得到」 */
export const shareText = (o, options = {}) => eventCardText({ ...o.event, startAt: o.startAt, endAt: o.endAt, allDay: o.allDay }, { now: today(), tz: calTz(), ...options });
export async function copyShare(o, options) {
  if (!(await copyText(shareText(o, options)))) return;
  if (!isHidden(o)) toast('文字已複製，貼給對方就好');
  else toast('已複製。這件設成「只有我」，只寫了時間和「忙碌」', { icon: 'lock', action: { label: '改成有內容', run: () => { showContent(o); copyShare(liveOf(o), options); } } });
}
/** 整批匯出時的那一句：其中幾個會寫成「忙碌」 */
export function hiddenLine(list) {
  const own = list.filter((x) => isHidden(x)).length, n = list.filter((x) => isHidden(x, { many: true })).length; if (!n) return '';
  return `其中 ${n} 個設成「只有我」${n > own ? '或「指定的人」' : ''}，會寫成「忙碌」`;
}
