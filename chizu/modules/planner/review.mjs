// 每週回顧：這週做了什麼的事實、GTD 要看的三處、把回顧存成一則筆記。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { inboxNow, occurrences } from '../../core/agenda.mjs';
import { today, dateOf, nowISO, fmtDuration, weekNumber, weekday } from '../../core/time.mjs';
import { catName } from '../../core/kinds.mjs';
import { live, isOpen, isLate, isWaiting, doneEntries } from '../tasks/logic.mjs';
import { goals, progressOf } from './goals.mjs';
import { rangeOf, periodOf, spanText } from './periods.mjs';
import { setWeek, focusOf } from './week.mjs';

/** 要回顧哪一週：週一、週二看上一週，其他時候看這一週 */
export const weekToReview = (now = today()) => (weekday(now) <= 2 ? periodOf('week', dateOf(new Date(Date.parse(now + 'T12:00') - 4 * 864e5))) : periodOf('week', now));

/** GTD 要看的地方，每一處還剩幾件。都是 0 就是清爽的 */
export function openEnds() {
  const tasks = live().filter((t) => isOpen(t) && !t.someday), withNext = new Set(tasks.filter((t) => t.projectId && !isWaiting(t)).map((t) => t.projectId));
  return {
    inbox: inboxNow().length, late: tasks.filter((t) => isLate(t)).length, waiting: tasks.filter(isWaiting),
    stuck: store.all('project', { archived: false }).filter((p) => p.status === 'active' && !withNext.has(p.id)), someday: live().filter((t) => isOpen(t) && t.someday).length
  };
}
/** 這一週的事實：做完幾件、專注多久、花在哪一類、行程、目標、三件重要的做到哪 */
export function factsOf(week) {
  const { from, to } = rangeOf('week', week), inWeek = (iso) => { const d = dateOf(iso); return d >= from && d <= to; };
  const done = doneEntries({ from }).filter((x) => inWeek(x.at)), ses = store.all('session').filter((s) => s.type !== 'break' && s.startAt && inWeek(s.startAt)), minutes = Math.round(ses.reduce((n, s) => n + (s.minutes || 0), 0)), cats = new Map();
  for (const s of ses) { const c = s.category || store.peek(s.taskId)?.category; if (c && c !== 'other') cats.set(c, (cats.get(c) || 0) + (s.minutes || 0)); }
  const top = [...cats].sort((a, b) => b[1] - a[1])[0], focus = focusOf(week);
  return { week, from, to, done: done.map((x) => x.t), count: done.length, minutes, topCat: top ? { id: top[0], name: catName(top[0]), minutes: Math.round(top[1]) } : null, events: occurrences(from, to).filter((o) => o.event.status !== 'cancelled' && !o.allDay).length, focus: focus.map((t) => ({ title: titleOf(t), done: t.status === 'done' })), goals: goals().filter((g) => g.status === 'active' && ['quarter', 'month'].includes(g.level)).map((g) => ({ id: g.id, title: titleOf(g), text: progressOf(g).text, ratio: progressOf(g).ratio })).slice(0, 6) };
}
/** 幾句事實，不評分 */
export function sayFacts(f) {
  const l = [f.count ? `做完 ${f.count} 件事` : '', f.minutes ? `專注 ${fmtDuration(f.minutes)}` : '', f.events ? `有 ${f.events} 個行程` : ''].filter(Boolean), out = [l.length ? `這週${l.join('，')}。` : '這週沒有留下紀錄，也沒關係。'];
  if (f.topCat) out.push(`花最多時間的是${f.topCat.name}。`); const n = f.focus.filter((x) => x.done).length; if (n) out.push(n === f.focus.length ? '重要的事都做到了。' : `重要的 ${f.focus.length} 件做完 ${n} 件。`);
  return out.join('');
}
export const QUESTIONS = [['good', '哪裡順利？'], ['stuck', '哪裡卡住？'], ['next', '下週想先做什麼？']];
export const reviewNote = (week) => store.all('note').find((n) => n.weekReview === week) || null;
const list = (items) => items.map((x) => `- ${x}`).join('\n');
export function reviewText(f, a) {
  const part = (title, body) => (body?.trim() ? `## ${title}\n${body.trim()}` : '');
  return [sayFacts(f), part('哪裡順利', a.good), part('哪裡卡住', a.stuck), part('下週想先做', a.next), f.goals.length ? part('目標', list(f.goals.map((g) => `${g.title}：${g.text}`))) : '', f.done.length ? part('這週做完的', list([...new Set(f.done.map((t) => titleOf(t)))].slice(0, 30))) : ''].filter(Boolean).join('\n\n');
}
/** 存成筆記。同一週再存一次會更新原本那則，不會變成兩則 */
export async function saveReview(week, answers) {
  const { createNote, toContent, noteFields } = await import('../notes/data.mjs'), f = factsOf(week), markdown = reviewText(f, answers), title = `第 ${weekNumber(f.from)} 週回顧（${spanText(f)}）`, old = reviewNote(week);
  let note; if (old && !old.sealed) { const { blocks } = await toContent({ markdown }); note = store.update(old.id, { ...noteFields({ title, blocks }), reviewAnswers: answers }, { label: '更新每週回顧' }); }
  else note = await createNote({ title, markdown, tags: ['每週回顧'], day: f.to < today() ? f.to : today(), weekReview: week, reviewAnswers: answers }, { label: '存下每週回顧' });
  settings.set('tasks.reviewedAt', nowISO()); setWeek(week, { reviewedAt: nowISO() }); return note;
}
export const reviewed = (week) => settings.get('plan.weeks', {})[week]?.reviewedAt || null;
