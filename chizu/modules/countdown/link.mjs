// 從別的東西帶入：日程的日期、待辦的期限、專案的期限、人物的生日
import { titleOf } from '../../core/registry.mjs';
import { dateOf, today } from '../../core/time.mjs';
import { toLunar } from '../../cal/lunar.mjs';

export { titleOf };
export function dateOfObject(o) {
  const links = [{ to: o.id, rel: '來源' }];
  if (o.kind === 'person') { if (!o.birthday) return { title: `${titleOf(o)}生日`, mode: 'yearly', links }; const l = o.birthdayLunar && toLunar(o.birthday); return { title: `${titleOf(o)}生日`, mode: 'yearly', date: o.birthday, lunar: l ? { year: l.year, month: l.month, day: l.day, leap: l.leap } : null, links }; }
  const date = o.kind === 'event' ? dateOf(o.startAt) : o.due || o.start || ''; return { title: titleOf(o), date, mode: date && date < today() ? 'since' : 'until', links };
}
