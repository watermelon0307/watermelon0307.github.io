// 還缺什麼就問什麼。每一題都附上可以直接點的選項，選項的 value 就是要填回草稿的值。
import { addDays, dateLabel, timeLabel } from './env.mjs';

const choice = (value, label) => ({ label, value });

const UNTIL = /^到/;
/** 只說時段、或完全沒說幾點。 */
function startQuestion(fuzzy, env, kind) {
  const list = fuzzy ? fuzzy.suggest : [env.prefs.morning, env.prefs.afternoon, env.prefs.evening], options = list.map((t) => choice(t, timeLabel(t)));
  if (!fuzzy && kind === 'event') options.push(choice('allDay', '整天'));
  return { field: 'start', text: fuzzy ? (UNTIL.test(fuzzy.phrase) ? `${fuzzy.phrase} 結束，幾點開始？` : `「${fuzzy.phrase}」要幾點？`) : kind === 'reminder' ? '幾點提醒？' : '幾點開始？', options };
}
const dayQuestion = (env) => ({ field: 'date', text: '這件事是哪一天？', options: ['今天', '明天', '後天', null].map((name, n) => { const d = addDays(env.today, n); return choice(d, name ?? dateLabel(d, env)); }) });

/** 這份草稿還不能直接建立的地方。回答一題之後再叫一次，就是剩下的題目。 */
export function missing(draft, env) {
  const out = [], { kind, date, start, recurrence, fuzzy } = draft, rough = fuzzy.find((f) => f.field === 'start');
  if (!draft.title && (date || start || recurrence)) out.push({ field: 'title', text: '這段時間要做什麼？', options: [] });
  if (!date && recurrence) out.push({ field: 'date', text: '是哪一天？', options: [] });
  else if (!date && kind === 'event') out.push(dayQuestion(env));
  const open = !start && !draft.allDay && (date || recurrence || kind === 'reminder');
  if (kind === 'task' ? rough && !draft.dueTime : open || (rough && !start)) out.push(startQuestion(rough, env, kind));
  return out;
}
