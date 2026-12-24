// 我們家這七天：家庭行事曆的日程、家人的生日、輪到誰做家事、要買的。畫面、芝芝的工具、傳給家人的都是這一份。
//   familyWeek() 活的資料（給自己看）→ sheetOf(week) 只有字的一份（給家人看）→ weekText / weekLink；fromLink 讀別人傳來的
import { calTz, occurrences } from '../../core/agenda.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { addDays, diffDays, isDate, isTime, today } from '../../core/time.mjs';
import { forOthers, isHidden, isTz, zonedToISO } from '../../cal/index.mjs';
import { localDay, localTime, sayDay } from '../calendar/create/words.mjs';
import { linkTo, str, unpack } from '../calendar/extras/link.mjs';
import { upcomingBirthdays } from '../contacts/data.mjs';
import { wantList } from '../kitchen/data.mjs';
import { choreList, people } from './data.mjs';
import { turnOf } from './facts.mjs';

export const DAYS = 7;

// ---------- 家庭行事曆 ----------
export const OWN = 'family';                                                         // 編號固定：兩台裝置各自建立，同步起來還是同一個
const live = (id) => { const c = store.get(id); return c && !c.deletedAt ? c : null; };
/** 家裡用哪一個行事曆：平常是自己的「家庭」，也可以換成全家共用的 Google 或 Apple 行事曆 */
export const familyId = () => { const id = settings.get('home.calendar', OWN); return id !== OWN && live(id) ? id : OWN; };
export const pickCalendar = (id) => settings.set('home.calendar', id === OWN ? undefined : id);
export const calendarChoices = () => [{ v: OWN, label: '家庭' }, ...store.all('calendar').filter((c) => ![OWN, 'main'].includes(c.id)).map((c) => ({ v: c.id, label: titleOf(c) }))];
/** 要加日程了才真的建立。選的那個只能看時，加到自己的「家庭」 */
export function familyCalendar() {
  const id = familyId(); if (id !== OWN && !live(id).readonly) return id;
  if (store.peek(OWN)?.deletedAt) store.restore(OWN, { undo: false }); else if (!store.peek(OWN)) store.create('calendar', { id: OWN, title: '家庭', color: '#E9AF63', hidden: false, visibility: 'shared' }, { undo: false, source: 'chizu' });
  return OWN;
}

// ---------- 這七天 ----------
const GROUP = /^(?:我?家人?|家庭|家裡|家族|親人|親戚|親屬)$/, CALL = /^(?:老?爸爸?|老?媽媽?|阿[公嬤媽爸]|[爺奶]{2}|外[公婆]|哥哥|姊姊|姐姐|弟弟|妹妹|老[公婆]|[兒女]兒|兒子|寶寶|寶貝)$/;
const isKin = (p) => { const names = [p.title, p.nick].filter(Boolean), home = people(); return (p.tags || []).some((t) => GROUP.test(t)) || names.some((n) => CALL.test(n) || home.includes(n)); };
export function familyWeek(from = today()) {
  const to = addDays(from, DAYS - 1), ours = new Set([OWN, familyId()]), first = (o) => { const d = localDay(o.startAt); return d < from ? from : d; };
  const events = occurrences(from, to, { all: true }).filter((o) => ours.has(o.event.calendarId) && o.event.status !== 'cancelled'), births = upcomingBirthdays(DAYS - 1, from).filter((x) => isKin(x.p));
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i)).map((date) => ({ date, births: births.filter((x) => x.b.date === date).map((x) => x.p), events: events.filter((o) => first(o) === date) }));
  const turns = choreList(from).filter((x) => x.next <= to).map(({ c, next }) => ({ c, date: next < from ? from : next, who: turnOf(c) })).sort((a, b) => a.date.localeCompare(b.date) || (a.c.at || '99').localeCompare(b.c.at || '99'));
  return { from, to, days: days.filter((d) => d.births.length || d.events.length), turns, buy: wantList().open, hidden: events.filter((o) => isHidden(o)).length };
}

/** 家裡怎麼叫他：有暱稱就用暱稱 */
export const callOf = (p) => p.nick || titleOf(p);

// ---------- 給家人看的一份 ----------
const wanted = (w) => [w.title, w.amount].filter(Boolean).join(' ');
/** 一件日程要寫什麼。給家人的（open 沒有開）：設成「只有我」的只剩時間和「忙碌」 */
export function rowOf(o, { open = false } = {}) {
  const e = open ? o.event : forOthers(o).event, last = localDay(o.endAt || o.startAt);
  return { title: titleOf(e), at: localTime(o.startAt) || '', end: o.allDay ? '' : localTime(o.endAt) || '', until: o.allDay && last > localDay(o.startAt) ? last : '', place: e.location || '' };
}
export const sheetOf = (w, opts) => ({
  from: w.from,
  days: w.days.map((d) => ({ date: d.date, rows: [...d.births.map((p) => ({ title: `${callOf(p)}生日`, at: '', end: '', until: '', place: '' })), ...d.events.map((o) => rowOf(o, opts))] })),
  turns: w.turns.map((t) => ({ title: t.c.title, date: t.date, who: t.who || '' })), buy: w.buy.map(wanted)
});
export const isBlank = (s) => !s.days.length && !s.turns.length && !s.buy.length;
export const timeText = (r) => (r.until ? `到 ${sayDay(r.until, { plain: true })}` : r.at ? (r.end && r.end !== r.at ? `${r.at}–${r.end}` : r.at) : '');
const day = (d) => sayDay(d, { plain: true });                                       // 傳出去的字晚點才會有人看，不能寫「明天」
export function weekText(s) {
  const part = (name, rows) => (rows.length ? `【${name}】\n${rows.join('\n')}` : '');
  return [
    `我們家這七天（${day(s.from)}到 ${day(addDays(s.from, DAYS - 1))}）`,
    part('日程', s.days.flatMap((d) => d.rows.map((r) => [day(d.date), timeText(r), `${r.title}${r.place ? `（${r.place}）` : ''}`].filter(Boolean).join(' ')))),
    part('家事', s.turns.map((t) => `${day(t.date)} ${t.title}${t.who ? `：${t.who}` : ''}`)), part('要買的', s.buy.length ? [s.buy.join('、')] : [])
  ].filter(Boolean).join('\n\n');
}
// 日期寫成第幾天、沒有的欄位不寫：連結短一點，QR 的格子才大
const trim = (row) => { const r = [...row]; while (r.length && !r[r.length - 1]) r.pop(); return r; };
const pack = (s) => ({ f: s.from, z: calTz(), d: s.days.flatMap((d) => d.rows.map((r) => trim([diffDays(s.from, d.date), r.title, r.at, r.end, r.place, r.until]))), c: s.turns.map((t) => trim([diffDays(s.from, t.date), t.title, t.who])), b: s.buy });
export const weekLink = (s) => linkTo('see', pack(s), '#/home/us');
/** 別人傳來的連結一律當成不可信：每一欄都檢查過、長度有限才拿來顯示 */
export function fromLink(text) {
  const x = unpack(text); if (!isDate(x.f)) throw new Error('這個連結不完整，請家人重新傳一次。');
  const rows = (l) => (Array.isArray(l) ? l : []).slice(0, 80).filter((r) => Array.isArray(r) && Number.isInteger(r[0]) && r[0] >= 0 && r[0] < DAYS && str(r[1])), time = (v) => (isTime(v) ? v : ''), days = new Map();
  for (const [n, title, at, end, place, until] of rows(x.d)) { const date = addDays(x.f, n); if (!days.has(date)) days.set(date, []); days.get(date).push({ title: str(title, 80), at: time(at), end: time(end), place: str(place, 80), until: isDate(until) ? until : '' }); }
  return { from: x.f, tz: isTz(x.z) ? x.z : calTz(), days: [...days].sort((a, b) => a[0].localeCompare(b[0])).map(([date, list]) => ({ date, rows: list })), turns: rows(x.c).map(([n, title, who]) => ({ date: addDays(x.f, n), title: str(title, 40), who: str(who, 20) })), buy: (Array.isArray(x.b) ? x.b : []).slice(0, 80).map((v) => str(v, 40)).filter(Boolean) };
}
/** 傳來的其中一件，變成「加進我的日程」的連結（和別人分享單一件日程走同一條路） */
export function addLink(s, date, r) { const at = (d, t) => zonedToISO(d, t, s.tz), over = r.end && r.end < r.at; return linkTo('add', { t: r.title, p: r.place || undefined, z: s.tz, ...(r.at ? { s: at(date, r.at), e: at(over ? addDays(date, 1) : date, r.end || r.at) } : { s: date, e: r.until || date }) }); }
