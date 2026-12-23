// 替一塊板子排整理或畫圖的時間：有時間就進日曆，只有日期就進待辦。兩邊都連回這塊板子。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Field, Input, DateField, TimeField, DurationField, sheet, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today, addDays, atISO, addMinutes } from '../../core/time.mjs';

export function planBoard(board, { title, day, time, minutes = 60 }) {
  const source = { kind: 'board', id: board.id };
  return store.tx(`排「${title.slice(0, 20)}」`, () => {
    const made = time ? store.create('event', { title, startAt: atISO(day, time), endAt: addMinutes(atISO(day, time), minutes), category: 'create', source }) : store.create('task', { title, due: day, category: 'create', source });
    store.link(made.id, board.id, '相關');
    return made;
  });
}
export const openPlan = (board) => sheet(({ close }) => html`<${Plan} board=${board} close=${close} />`, { title: '排整理時間', size: 's' });
function Plan({ board, close }) {
  const [title, setTitle] = useState(`整理「${titleOf(board)}」`), [day, setDay] = useState(addDays(today(), 1)), [time, setTime] = useState(null), [minutes, setMinutes] = useState(60);
  const save = () => {
    const made = planBoard(board, { title: title.trim() || '整理參考圖', day, time, minutes });
    close();
    toast(time ? '排進日曆了' : '放進待辦了', { undo: true, icon: 'check', action: { label: '打開', run: () => go(routeOf(made)) } });
  };
  return html`<div class="rb-plan">
    <${Field} label="要做什麼"><${Input} value=${title} onInput=${setTitle} /></${Field}>
    <${Field} label="哪一天"><${DateField} value=${day} clear=${false} onChange=${(d) => d && setDay(d)} /></${Field}>
    <${Field} label="幾點"><div class="rb-pair"><${TimeField} value=${time} placeholder="不指定" onChange=${setTime} />${time && html`<${DurationField} value=${minutes} onChange=${setMinutes} />`}</div></${Field}>
    <${Btn} kind="primary" size="l" block onClick=${save}>${time ? '排進日曆' : '放進待辦'}</${Btn}>
  </div>`;
}
