// 紀念冊的日子怎麼算。天數、週年、農曆用倒數模組那一套；聯絡人的生日即時讀，不複製。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { addDays, at, dateOf, diffDays, fmtDate, today, weekday } from '../../core/time.mjs';
import { toLunar } from '../../cal/lunar.mjs';
import { look, lunarLine, milestones, spanText } from '../countdown/days.mjs';
import { nextBirthday, people } from '../contacts/data.mjs';

export const TYPES = [
  { v: 'love', label: '在一起', icon: 'heart', lead: '在一起', count: 'since', first: true, tone: 'strawberry', style: 'full' }, { v: 'birthday', label: '生日', icon: 'cake', lead: '來到世界', count: 'next', tone: 'cheese', style: 'calendar', years: '歲' },
  { v: 'wedding', label: '結婚', icon: 'gem', lead: '結婚', count: 'since', tone: 'taro', style: 'frame' }, { v: 'pet', label: '毛孩', icon: 'paw-print', lead: '來到家裡', count: 'since', first: true, tone: 'caramel', style: 'ticket' },
  { v: 'home', label: '新家', icon: 'house', lead: '住進來', count: 'since', tone: 'matcha', style: 'film' }, { v: 'start', label: '開始', icon: 'sprout', lead: '開始到現在', count: 'since', tone: 'sea', style: 'ring' }, { v: 'miss', label: '想念', icon: 'cloud', lead: '離開', count: 'since', tone: 'cocoa', style: 'letter' }, { v: 'other', label: '其他', icon: 'star', lead: '已經', count: 'since', tone: 'cheese', style: 'plain' }
];
export const typeOf = (a) => TYPES.find((t) => t.v === a?.type) || TYPES.at(-1);
export const HEX = { cheese: '#e9b23c', caramel: '#c58a50', taro: '#8b7bb8', matcha: '#7f9a62', strawberry: '#cf6b78', sea: '#5c8fab', cocoa: '#85705f', red: '#bf4a42', gray: '#8c867e' };
export const toneOf = (a) => (a.color?.[0] === '#' ? a.color : HEX[a.color] || HEX[typeOf(a).tone]);

const years = (a) => ({ mode: 'yearly', date: a.date, lunar: a.lunar || undefined }), since = (a) => ({ mode: 'since', date: a.date, first: !!a.first });
/** 聯絡人的生日：沒有另外做成一頁的，也排進來 */
export function fromPeople(T = today()) {
  const own = new Set(store.all('anniversary').filter((a) => a.personId && a.type === 'birthday').map((a) => a.personId)); return people().filter((p) => p.birthday && !own.has(p.id)).map((p) => { const b = nextBirthday(p, T); return b && { id: 'p-' + p.id, person: p.id, title: `${titleOf(p)}的生日`, type: 'birthday', count: 'next', date: /^\d{4}/.test(p.birthday) && +p.birthday.slice(0, 4) > 1 ? p.birthday : null, next: b, lunar: !!p.birthdayLunar, photo: p.avatar ? [{ blobId: p.avatar }] : [], style: p.avatar ? 'ring' : 'calendar', remind: [], color: 'cheese' }; }).filter(Boolean);
}
export const mine = () => store.all('anniversary', { archived: false }).filter((a) => a.date);
/** 下一次週年 → { target, days, dir, years } */
export const nextOf = (a, T = today()) => (a.next ? { target: a.next.date, days: a.next.days, dir: a.next.days ? 'left' : 'today', years: a.next.age || null } : look(years(a), T));
/** 全部的日子：固定的在前，其他照下一次還有幾天 */
export function allDays(T = today()) { return [...mine(), ...fromPeople(T)].map((a) => ({ a, n: nextOf(a, T) })).sort((x, y) => (y.a.pinned ? 1 : 0) - (x.a.pinned ? 1 : 0) || x.n.days - y.n.days).map((x) => x.a); }
export function dayOf(id, T = today()) { return id?.startsWith('p-') ? fromPeople(T).find((a) => a.id === id) || null : ((a) => (a?.kind === 'anniversary' && !a.deletedAt ? a : null))(store.get(id)); }

const comma = (n) => n.toLocaleString('en-US'), dots = (d) => d.replace(/-/g, '.');
/** 一頁上要寫的字。big 是那個大大的數字 */
export function faceOf(a, T = today()) {
  const t = typeOf(a), n = nextOf(a, T), s = a.date ? look(since(a), T) : null, unit = t.years || '年', turn = n.years ? (t.v === 'birthday' ? `${n.years} 歲` : `${n.years} 週年`) : '', isToday = n.dir === 'today' && (!s || s.dir === 'past') && (n.years !== null || t.v === 'birthday');
  const base = { title: a.title, date: a.date ? dots(a.date) : dots(n.target), from: a.date || n.target, week: `星期${'一二三四五六日'[weekday(a.date || n.target) - 1]}`, lunar: a.lunar ? lunarLine(a.date || n.target) : '', note: a.note || '', tone: toneOf(a), today: isToday, part: s?.dir === 'past' ? 1 - Math.min(1, n.days / 365) : 0, next: isToday ? `今天${turn || t.label}` : n.dir === 'left' && turn ? `再 ${n.days} 天${t.v === 'birthday' ? '滿' : '是'} ${turn}` : n.dir === 'left' ? `再 ${n.days} 天` : '' };
  if (s?.dir === 'left') return { ...base, lead: '還有', big: comma(s.days), unit: '天', line: fmtDate(a.date, { week: false }), next: '', part: 0 };
  if (a.count === 'next' || !s) return isToday ? { ...base, lead: turn ? '今天' : '', big: n.years ? String(n.years) : '今天', unit: n.years ? unit : '', line: fmtDate(n.target, { week: false }) } : { ...base, lead: '還有', big: comma(n.days), unit: '天', line: [fmtDate(n.target, { week: false }), turn].filter(Boolean).join('　') };
  return { ...base, lead: t.lead, big: comma(s.days), unit: '天', line: isToday ? base.next : spanText(a.date, T) };
}
export const sayFace = (f) => `${f.title}，${f.lead}${f.big}${f.unit}，${f.line}`;
/** 接下來的大日子：整數天和週年；照農曆過的，週年用農曆那天 */
export function ahead(a, T = today(), count = 3) {
  if (!a.date || a.date > T) return []; const n = nextOf(a, T), t = typeOf(a), list = a.count === 'next' || t.v === 'birthday' ? [] : milestones(since(a), T, 6).filter((m) => !(a.lunar && /週年/.test(m.name))); if ((a.lunar || t.v === 'birthday') && n.years) list.push({ name: t.v === 'birthday' ? `${n.years} 歲` : `${n.years} 週年`, date: n.target, left: n.days }); return list.sort((x, y) => x.left - y.left).slice(0, count);
}
/** 每年一張：從那一年到今年，一年一格 */
export function yearSlots(a, T = today()) { if (!a.date || a.date > T) return []; const from = +a.date.slice(0, 4), to = +T.slice(0, 4), first = Math.max(from, to - 60), shots = a.shots || []; return Array.from({ length: to - first + 1 }, (_, i) => { const year = to - i; return { year, n: year - from, shot: shots.find((s) => s.year === year) || null }; }); }
export const lunarFrom = (date) => { const l = toLunar(date); return l && { year: l.year, month: l.month, day: l.day, leap: !!l.leap }; };

export function save(id, { lunar, ...d }, opts) {
  const old = id ? store.peek(id) : null, date = d.date || old?.date, data = { ...d, title: (d.title || old?.title || '').trim(), ...(lunar !== undefined && { lunar: lunar && date ? (lunar === true || d.date ? lunarFrom(date) : lunar) : null }) }; if (!data.title) throw new Error('寫一下是什麼日子'); if (!date) throw new Error('選一下日期');
  return id ? store.update(id, data, { label: `修改「${data.title}」`, ...opts }) : store.create('anniversary', data, { label: `加上「${data.title}」`, ...opts });
}
export const setShot = (a, year, blobId, note = '') => store.update(a.id, { shots: [...(a.shots || []).filter((s) => s.year !== year), ...(blobId ? [{ id: shortId(), year, blobId, note }] : [])].sort((x, y) => x.year - y.year) }, { label: `${year} 年的照片` });
/** 提醒：每年那天之前幾天、當天，還有滿整數天。連到聯絡人生日的由聯絡人提醒，這裡不重複 */
export function reminders({ from, to }) {
  const out = [], first = dateOf(new Date(from).toISOString()), days = Math.max(1, diffDays(first, dateOf(new Date(to).toISOString())) + 1);
  for (const a of mine()) { if (a.personId && a.type === 'birthday') continue; for (let i = 0; i < days; i++) {
    const day = addDays(first, i), when = +at(day, '09:00'); if (when < from || when > to) continue; const push = (key, title, body) => out.push({ key: `ks-${a.id}-${key}`, at: when, title, body, icon: 'heart', open: '#/keepsake/' + a.id });
    if (a.date <= day) { const n = nextOf(a, day); if ((a.remind || []).includes(n.days)) push(`${n.target}-${n.days}`, n.days ? `${a.title}：還有 ${n.days} 天` : `今天是${a.title}`, n.years ? (a.type === 'birthday' ? `${n.years} 歲` : `滿 ${n.years} 年`) : lunarLine(n.target)); }
    if (a.big && a.type !== 'birthday') { const m = milestones(since(a), day, 6).find((x) => x.left === 0 && /天$/.test(x.name)); if (m) push('m' + m.date, `${a.title}：第 ${m.name}`, '今天剛好滿'); }
  } } return out;
}
