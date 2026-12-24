// 助理用得到的動作。和畫面呼叫同一份 acts.mjs。
import { store } from '../../core/store.mjs';
import { canShareWithAI, modules } from '../../core/registry.mjs';
import { at, isTime, today, addDays, ymd, hm } from '../../core/time.mjs';
import { pauseOf } from '../../core/remind.mjs';
import { ONLY_OPEN, alarms, delayReminder, nextAlarm, nextOf, nextReminders, quiet, saveAlarm, setSaid, skipNext, skipReminder, turn, wake } from './acts.mjs';
import { clockOf, dayOf, daysText, isLive, nameOf, sayTime, sourceOf, tidyDays, tillText, whenText } from './logic.mjs';
import { spanOf } from './quiet.mjs';

const full = (a) => `${sayTime(a.time)}${a.title ? `「${a.title}」` : '的鬧鐘'}`, same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** 說的是哪幾個鬧鐘：時刻、名稱或 id；沒說的時候只有一個就是它。want 先挑開著的或關著的 */
function find(which, want) {
  const all = alarms(); if (!all.length) throw new Error('還沒有設過鬧鐘'); if (which === 'all') return all; const key = String(which || '').trim(), near = (l) => (want === undefined ? l : l.filter((a) => isLive(a) === want));
  if (!key) { const l = near(all); if (l.length === 1 || all.length === 1) return [l[0] || all[0]]; throw new Error(`有 ${(l.length ? l : all).length} 個鬧鐘：${(l.length ? l : all).slice(0, 5).map(full).join('、')}。說是幾點的那一個`); }
  const other = isTime(key) ? `${String((+key.slice(0, 2) + 12) % 24).padStart(2, '0')}${key.slice(2)}` : '', hit = all.filter((a) => a.id === key || a.time === key), l = hit.length ? hit : other ? all.filter((a) => a.time === other) : all.filter((a) => a.title && (a.title.includes(key) || key.includes(a.title)));
  if (!l.length) throw new Error(`沒有${isTime(key) ? ` ${sayTime(key)}` : `叫「${key}」`}的鬧鐘。現在有：${all.slice(0, 5).map(full).join('、')}`); const pick = near(l); return pick.length ? pick : l;
}
// 「明天的鬧鐘不用響」沒說是哪一個：就是最快要響的那一個
const aimed = (a) => (a.once && !a.on && !a.which && nextAlarm() ? [nextAlarm().a] : find(a.which, !a.on));
const row = (a) => ({ id: a.id, 時刻: a.time, 名稱: nameOf(a), 哪幾天: whenText(a), 開著: isLive(a), 下一次: nextOf(a) ? `${dayOf(nextOf(a).t)} ${a.time}` : undefined });
const about = (r) => store.peek(String(r.open || '').split('?')[0].split('/').pop()), nameOfSource = (r) => modules.get(sourceOf(r))?.name || '提醒';
async function one(what) {
  const l = await nextReminders(); if (!l.length) throw new Error('這七天沒有要提醒的事'); const key = String(what || '').trim(), hit = key ? l.find((r) => r.title === key) || l.find((r) => r.title.includes(key) || key.includes(r.title)) || l.find((r) => nameOfSource(r) === key) : l[0];
  if (!hit) throw new Error(`這七天沒有叫「${key}」的提醒。接下來有：${l.slice(0, 4).map((r) => r.title).join('、')}`); return hit;
}
const goal = (r, a) => { if (a.minutes) return r.t + a.minutes * 60000; const [d, t] = String(a.to || '').replace('T', ' ').split(' '), n = +at(d, (t || '09:00').slice(0, 5)); if (!Number.isFinite(n) || n <= Date.now()) throw new Error('要改到什麼時候？說一個還沒過的時間'); return n; };

export const run = {
  async set_alarm(a) {
    if (!isTime(a.time)) throw new Error('幾點響？說一個時間，例如早上七點'); const days = tidyDays(a.days), old = alarms().find((x) => x.time === a.time && same(x.days || [], days) && (!a.title || !x.title || x.title === a.title));
    const made = saveAlarm({ ...(a.title && { title: a.title }), time: a.time, days, date: a.date || null, ...(a.sound && { sound: a.sound }), ...(a.snooze && { snooze: a.snooze }), on: true }, old?.id);
    return { message: `${old ? '本來就有這個鬧鐘，打開了' : '鬧鐘設好了'}：${days.length ? daysText(days) : ''}${full(made)}。${setSaid(made)}。${ONLY_OPEN}，重要的用手機內建的鬧鐘。`, ids: [made.id], open: '#/remind', data: row(made) };
  },
  async list_alarms() { const l = alarms(), n = nextAlarm(); return { message: !l.length ? '還沒有設鬧鐘。說「平日早上六點半叫我起床」就會設好。' : `${n ? `下一個鬧鐘是${dayOf(n.t)}${full(n.a)}。` : '鬧鐘都關著。'}${l.length > 1 ? `一共 ${l.length} 個：${l.slice(0, 6).map((a) => `${daysText(a.days)}${full(a)}${isLive(a) ? '' : '（關著）'}`).join('、')}` : ''}`, ids: l.slice(0, 6).map((a) => a.id), open: '#/remind', data: l.map(row) }; },
  async toggle_alarm(a) {
    const l = aimed(a); if (a.once && !a.on) { const said = l.map((x) => ({ x, n: skipNext(x) })).filter((y) => y.n); if (!said.length) throw new Error('這個鬧鐘本來就關著'); return { message: said.map(({ x, n }) => (x.days?.length ? `${dayOf(n.t)}的${full(x)}不會響，之後照舊` : `${dayOf(n.t)}的${full(x)}關掉了`)).join('。'), ids: l.map((x) => x.id), open: '#/remind' }; }
    store.tx(a.on ? '打開鬧鐘' : '關掉鬧鐘', () => l.forEach((x) => turn(x.id, !!a.on))); return { message: a.on ? l.map((x) => `${full(x)}打開了，${setSaid(store.peek(x.id))}`).join('。') + `。${ONLY_OPEN}。` : `${l.map(full).join('、')}關掉了`, ids: l.map((x) => x.id), open: '#/remind' };
  },
  async change_alarm(a) { const [x] = find(a.which), made = saveAlarm({ ...(a.time && { time: a.time }), ...(a.days && { days: a.days }), ...(a.date && { date: a.date }), ...(a.title && { title: a.title }), ...(a.sound && { sound: a.sound }), on: true }, x.id); return { message: `改好了：${daysText(made.days)}${full(made)}。${setSaid(made)}`, ids: [made.id], open: '#/remind' }; },
  async delete_alarm(a) { const l = find(a.which); store.remove(l.map((x) => x.id), { label: '刪除鬧鐘' }); return { message: `${l.map(full).join('、')}移到垃圾桶了`, open: '#/remind' }; },
  async list_reminders(a, ctx) {
    const edge = +at(addDays(today(), a.day === 'today' ? 1 : a.day === 'tomorrow' ? 2 : 7), '00:00'), begin = a.day === 'tomorrow' ? +at(addDays(today(), 1), '00:00') : 0; let l = (await nextReminders()).filter((r) => r.t >= begin && r.t < edge && (!a.from || nameOfSource(r).includes(a.from) || a.from.includes(nameOfSource(r))));
    if (ctx?.source === 'ai') l = l.filter((r) => { const o = about(r); return !o || canShareWithAI(o); });
    const n = nextAlarm(), span = { today: '今天', tomorrow: '明天' }[a.day] || '這七天', p = pauseOf(), bell = n && n.t < edge && n.t >= begin ? `鬧鐘是${dayOf(n.t)}${full(n.a)}。` : '';
    return { message: `${l.length ? `${span}${a.day === 'today' ? '還' : ''}有 ${l.length} 個提醒：${l.slice(0, 5).map((r) => `${clockOf(r.t)} ${r.title}`).join('、')}${l.length > 5 ? '…' : ''}。` : `${span}沒有要提醒的事。`}${bell}${p ? `現在安靜${tillText(p.until)}，先收著。` : ''}`, open: '#/remind', data: l.slice(0, 40).map((r) => ({ 時間: `${ymd(new Date(r.t))} ${hm(new Date(r.t))}`, 名稱: r.title, 來源: nameOfSource(r) })) };
  },
  async skip_reminder(a) { const { text, back } = skipReminder(await one(a.what)); return { message: text, undo: back, open: '#/remind' }; },
  async delay_reminder(a) { const r = await one(a.what), { text, back } = delayReminder(r, goal(r, a)); return { message: text, undo: back, open: '#/remind' }; },
  async pause_reminders(a) {
    if (a.off) { if (!pauseOf()) return { message: '提醒本來就開著', open: '#/remind' }; const { text, back } = wake(); return { message: `${text}，收著的會一次告訴你`, undo: back, open: '#/remind' }; }
    const { text, back } = quiet(spanOf(a.until)); return { message: `好，${text}。急的、標成重要的和鬧鐘還是會響，其他的到時候一次告訴你。`, undo: back, open: '#/remind' };
  },
  async export_alarms(a) { const { saveICS } = await import('./export-view.mjs'), n = await saveICS({ alarm: true, coming: !!a.reminders }); return { message: n ? `存成檔案了，裡面有 ${n} 個。用手機打開它，選加進行事曆，時間到手機會提醒你。` : '現在沒有開著的鬧鐘可以存', open: '#/remind' }; }
};
export const look = {
  toggle_alarm(a) { return aimed(a).map((x) => { const n = nextOf(x); return { title: full(x), before: isLive(x) ? '開著' : '關著', after: a.on ? '打開' : a.once && x.days?.length && n ? `${dayOf(n.t)}這次不響，之後照舊` : '關掉' }; }); },
  change_alarm(a) { const [x] = find(a.which), out = []; if (a.time) out.push({ title: '幾點', before: sayTime(x.time), after: sayTime(a.time) }); if (a.days) out.push({ title: '哪幾天', before: whenText(x), after: daysText(a.days) || '只響一次' }); if (a.title) out.push({ title: '名稱', before: nameOf(x), after: a.title }); return out; },
  delete_alarm(a) { return find(a.which).map((x) => ({ title: full(x), before: whenText(x), after: '垃圾桶' })); },
  async skip_reminder(a) { const r = await one(a.what); return [{ title: r.title, before: `${clockOf(r.t)} 提醒`, after: '這次不提醒' }]; },
  async delay_reminder(a) { const r = await one(a.what); return [{ title: r.title, before: clockOf(r.t), after: clockOf(goal(r, a)) }]; },
  pause_reminders(a) { const p = pauseOf(), now = p ? `安靜${tillText(p.until)}` : '照常'; if (a.off) return [{ title: '提醒', before: now, after: '照常' }]; const s = spanOf(a.until); return [{ title: '提醒', before: now, after: `${s.from ? dayOf(s.from) + '起' : ''}安靜${tillText(s.until)}`, note: '急的、標成重要的和鬧鐘還是會響' }]; }
};
