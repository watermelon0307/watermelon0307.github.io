// 島、清單、單一習慣頁共用的動作：打卡、補記、跳過、暫停、刪除。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today, addDays, fmtRelDay } from '../../core/time.mjs';
import { menu, toast, prompt, confirm } from '../../core/ui.mjs';
import { cheer } from '../../mascot/doing.mjs';
import * as L from './logic.mjs';

export const artOf = (h) => h.art || null;
const said = (h, date) => { const s = L.stateOf(h, date); if (s === 'done' && !h.avoid) { cheer('happy', { say: `${titleOf(h)}，做到了`, from: 'done' }); const t = L.todayCount(date); if (t.all > 1 && t.done === t.all) toast('今天想做的都做到了'); } };
// 點一下。時間型的不直接打勾，先問要不要現在開始；回傳 true 表示有記下東西（給動畫用）
export function hit(h, at, date = today()) {
  if (L.measureOf(h) === 'time' && !h.avoid && date === today()) { timeMenu(h, at, date); return false; }
  const before = L.stateOf(h, date), n = L.tap(h, date), after = L.stateOf(n, date); if (before !== 'done') said(n, date); if (h.avoid && after === 'over' && before !== 'over') toast('記下來了。這段時間先這樣，下次再說。'); return after !== before || L.valueOn(n, date) > L.valueOn(h, date);
}
export const startNow = (h) => go(`#/focus?start=${Math.max(1, L.targetOf(h) - L.valueOn(h))}&habit=${h.id}`);
function timeMenu(h, at, date) { const left = Math.max(0, L.targetOf(h) - L.valueOn(h, date)), done = left === 0; menu(at, [{ label: done ? '再做 10 分鐘' : `開始做 ${left} 分鐘`, icon: 'play', run: () => (done ? go(`#/focus?start=10&habit=${h.id}`) : startNow(h)) }, !done && { label: '已經做完了', icon: 'check', run: () => { said(L.setValue(h.id, date, L.targetOf(h)), date); } }, { label: '自己記幾分鐘…', icon: 'pencil-simple', run: () => askValue(h, date) }, L.valueOn(h, date) > 0 && { label: '清掉今天的', icon: 'eraser', run: () => L.setValue(h.id, date, 0) }].filter(Boolean), { title: titleOf(h) }); }
export async function askValue(h, date) { const v = await prompt({ title: `${titleOf(h)}・${fmtRelDay(date)}`, label: L.unitOf(h), type: 'number', value: String(L.valueOn(h, date) || ''), placeholder: String(L.targetOf(h)), ok: '記下' }); if (v == null) return; const n = Number(v); if (!(n >= 0)) return void toast('要填數字'); said(L.setValue(h.id, date, n), date); }
// 補記某一天：有做就好的直接切換，其他的填數字
export const mark = (h, date) => (L.measureOf(h) === 'check' && !h.avoid ? L.tap(h, date) : askValue(h, date));

export function habitMenu(h, at, { edit, list } = {}) {
  const T = today(), Y = addDays(T, -1), s = L.stateOf(h), v = L.valueOn(h), i = list ? list.findIndex((x) => x.id === h.id) : -1, move = (d) => { const l = list.slice(); l.splice(i + d, 0, l.splice(i, 1)[0]); store.tx('調整順序', () => l.forEach((x, k) => (x.order || 0) !== k && store.update(x.id, { order: k }))); };
  return menu(at, [
    { label: '看紀錄', icon: 'calendar-dots', run: () => go('#/habits/' + h.id) }, (L.measureOf(h) !== 'check' || h.avoid) && v > 0 && { label: `少記 ${h.avoid ? 1 : L.stepOf(h)} ${L.unitOf(h)}`, icon: 'minus', run: () => L.setValue(h.id, T, v - (h.avoid ? 1 : L.stepOf(h))) },
    { label: L.measureOf(h) === 'check' && !h.avoid && L.doneOn(h, Y) ? '昨天其實沒做' : '補記昨天', icon: 'clock-counter-clockwise', run: () => mark(h, Y) }, !h.avoid && ['todo', 'skip'].includes(s) && { label: s === 'skip' ? '今天還是做' : '今天跳過', icon: 'skip-forward', run: () => L.setSkip(h.id, T, s !== 'skip') },
    '-', { label: '修改', icon: 'pencil-simple', run: () => (edit ? edit(h) : openForm(h)) }, i > 0 && { label: '往前移', icon: 'arrow-up', run: () => move(-1) }, i >= 0 && i < list.length - 1 && { label: '往後移', icon: 'arrow-down', run: () => move(1) }, { label: h.paused ? '繼續這個習慣' : '先暫停', icon: h.paused ? 'play' : 'pause', run: () => { L.setPaused(h.id, !h.paused); toast(h.paused ? '繼續了' : '先收起來，之前長的都留著', { undo: true }); } }, { label: '刪除', icon: 'trash', danger: true, run: () => drop(h) }
  ].filter(Boolean), { title: titleOf(h) });
}
export async function drop(h) { const n = L.grown(h); if (n > 6 && !(await confirm({ title: `刪掉「${titleOf(h)}」？`, text: `已經做過 ${n} 天。只是想休息的話，可以先暫停。`, ok: '刪除', danger: true }))) return false; store.remove(h.id, { label: '刪除習慣' }); toast('刪掉了', { undo: true }); return true; }
export const openForm = (h, start) => import('./form.mjs').then((m) => m.openForm(h, start));
