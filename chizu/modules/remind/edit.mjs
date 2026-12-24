// 一個鬧鐘：幾點、哪幾天、叫什麼、什麼聲音。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Chip, DateField, Field, Input, Select, TimeField, loadCSS, toast } from '../../core/ui.mjs';
import { ONLY_OPEN, saveAlarm, setSaid } from './acts.mjs';
import { EVERYDAY, WEEKEND, WORKDAYS, daysText, nextDay } from './logic.mjs';
import { SOUNDS, tryRing } from './ring.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);   // 今日頁的小工具、搜尋、芝芝都會直接打開這張表

const QUICK = [['只響一次', []], ['每天', EVERYDAY], ['平日', WORKDAYS], ['週末', WEEKEND]], NAMES = ['一', '二', '三', '四', '五', '六', '日'], NAPS = [5, 10, 15, 20, 30];
export function AlarmForm({ close, id, start }) {
  const old = id ? store.peek(id) : null, [a, set] = useState(() => ({ time: '07:00', days: [], date: null, title: '', sound: 'bell', snooze: 10, ...(old && { time: old.time, days: old.days || [], date: old.date, title: old.title || '', sound: old.sound || 'bell', snooze: old.snooze || 10 }), ...start })), put = (p) => set((x) => ({ ...x, ...p }));
  const once = !a.days.length, day = a.date && a.date >= today() ? a.date : nextDay(a.time), flip = (d) => put({ days: a.days.includes(d) ? a.days.filter((x) => x !== d) : [...a.days, d].sort((x, y) => x - y) });
  const save = () => { const made = saveAlarm({ ...a, date: a.date, on: true }, id); toast(`${setSaid(made)}。${ONLY_OPEN}`, { undo: true, icon: 'alarm-clock' }); close(made.id); };
  const drop = () => { store.remove(id, { label: '刪除鬧鐘' }); toast('移到垃圾桶了', { undo: true }); close(); };
  return html`<div class="cz-form rm-f">
    <${Field} label="幾點"><${TimeField} value=${a.time} clear=${false} label="幾點響" onChange=${(time) => time && put({ time })} /></${Field}>
    <${Field} label="重複"><div class="rm-days" role="group" aria-label="星期幾響">${NAMES.map((n, i) => html`<button type="button" key=${n} aria-pressed=${a.days.includes(i + 1)} aria-label=${'星期' + n} class=${a.days.includes(i + 1) ? 'is-on' : ''} onClick=${() => flip(i + 1)}>${n}</button>`)}</div>
      <div class="cz-chips">${QUICK.map(([n, days]) => html`<${Chip} key=${n} on=${(daysText(a.days) || '只響一次') === n} onClick=${() => put({ days })}>${n}</${Chip}>`)}</div></${Field}>
    ${once && html`<${Field} row label="哪一天"><${DateField} size="s" clear=${false} min=${today()} value=${day} label="哪一天響" onChange=${(date) => date && put({ date })} /></${Field}>`}
    <${Field} label="名稱"><${Input} value=${a.title} placeholder="起床、吃藥、趕車" maxlength="60" onInput=${(title) => put({ title })} onEnter=${save} /></${Field}>
    <${Field} row label="聲音"><span class="rm-snd"><${Select} size="s" label="聲音" value=${a.sound} options=${SOUNDS} onChange=${(sound) => { put({ sound }); tryRing(sound); }} /><${Btn} size="s" icon="play" onClick=${() => tryRing(a.sound)}>試聽</${Btn}></span></${Field}>
    <${Field} row label="按「等一下」再響"><${Select} size="s" label="等多久再響" value=${a.snooze} options=${NAPS.map((v) => ({ v, label: `${v} 分鐘後` }))} onChange=${(snooze) => put({ snooze })} /></${Field}>
    <div class="cz-line rm-f-end">${id && html`<${Btn} kind="plain" icon="trash-2" onClick=${drop}>刪除</${Btn}>`}<span class="sp" /><${Btn} kind="primary" onClick=${save}>${id ? '存好' : '設好鬧鐘'}</${Btn}></div></div>`;
}
