// 「媽媽生日是 9 月 15 日」「外婆農曆八月初三生日」：單純在說誰的生日，每年都過。
// 生日派對、要買蛋糕、那天幾點吃飯，說的是那一次的事，不算。
import { fold } from './fold.mjs';
import { BIRTHDAY } from './lexicon.mjs';
import { parseSchedule } from './schedule.mjs';
import { parseWhen } from './query.mjs';

const pad = (n) => String(n).padStart(2, '0'), LEAD = /^(?:請|幫我|麻煩|記得|記一下|記住|記下|記|新增|加入|加|設定)+(?=.)/, ENGLISH_IS = /\s+is$/i;
/** → { title, who, date, year, month, day, lunar:{ month, day, leap }|null, remind:[提前幾天] }；year 沒說就是 null。不是在說生日回 null。 */
export function parseBirthday(text, ctx) {
  const { items } = parseSchedule(text, ctx), d = items.length === 1 ? items[0] : null, rule = d?.recurrence;
  if (!rule || !/yearly$/.test(rule.freq) || d.start || d.dueTime || d.location || d.checklist.length) return null;
  const name = d.title.replace(LEAD, '').replace(ENGLISH_IS, ''), hit = BIRTHDAY.exec(fold(name)); if (!hit) return null;
  // 「爸爸的生日」和「爸爸生日」是同一個
  const who = name.slice(0, hit[1].length).replace(/的$/, ''), title = who && !/[a-z]/i.test(who) && !/^[我你他她]$/.test(who) ? `${who}生日` : name;
  const said = parseWhen(text, ctx)?.date || d.date, past = said && said < String(ctx.now).slice(0, 10), lunar = rule.lunar || null;
  const month = lunar?.month ?? rule.byMonth?.[0] ?? +said.slice(5, 7), day = lunar?.day ?? rule.byMonthDay?.[0] ?? +said.slice(8);
  return { title, who, date: said || d.date, year: past && !lunar ? +said.slice(0, 4) : null, month, day, md: `${pad(month)}-${pad(day)}`, lunar, remind: d.reminders.map((r) => Math.round(r.offsetMinutes / 1440)).filter((n) => n >= 0) };
}
