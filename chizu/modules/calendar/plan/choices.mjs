// 「明天下午」這種模糊的時間：給三個時刻，並標出哪個有空。選哪個由使用者決定。
import { nowISO, today, hm } from '../../../core/time.mjs';
import { scheduleOpts, calTz } from '../../../core/agenda.mjs';
import { freeSlots } from '../../../cal/index.mjs';
import { put, lengthOf, defaultLength } from '../create/draft.mjs';
import { localTime } from '../create/words.mjs';
import { busyList, clashOf } from './check.mjs';

export function timeChoices(f, limit = 3) {
  const past = (t) => f.date === today() && t <= hm(); let times = (f.fuzzy?.[0]?.suggest || []).filter((t) => !past(t));
  if (!times.length && f.date) times = freeSlots(busyList(f.date, f.date), scheduleOpts({ now: nowISO(), from: f.date, to: f.date, durationMin: f.length || defaultLength(), limit, tz: calTz(), constraints: f.constraints || undefined })).map((s) => localTime(s.startAt)).sort();
  if (!times.length) times = ['09:00', '14:00', '19:00'].filter((t) => !past(t));
  const list = times.slice(0, limit).map((t) => { const c = clashOf({ ...put(f, { start: t }), length: lengthOf(f) || defaultLength() }); return { value: t, label: t, free: !c.hits.length, note: c.hits.length ? `有「${c.hits[0].title}」` : '有空' }; });
  const best = list.find((x) => x.free); if (best && list.some((x) => !x.free || x !== best)) best.note = '有空，建議'; return list;
}
