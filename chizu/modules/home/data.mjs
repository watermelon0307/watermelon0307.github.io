// 家的資料與動作：家務、設備、共用資訊。帳單不在這裡存，直接用記帳那邊的固定收支。
import { settings } from '../../core/settings.mjs';
import { secrets } from '../../core/secrets.mjs';
import { store } from '../../core/store.mjs';
import { addDays, today } from '../../core/time.mjs';
import { defineBook, field, option } from './life/book.mjs';
import { uid } from './life/kit.mjs';
import { choreIcon, dial, everyText, finished, gearIcon, gearParts, nextOf, partState } from './facts.mjs';

export const chores = defineBook({ system: 'home', part: 'chore', title: '家務', icon: 'house', color: 'sea', home: '#/home', fields: [field('every', '幾天一次', 'number'), field('who', '誰做', 'multi_select', { options: [] }), field('last', '上次做', 'date'), field('at', '幾點', 'time'), field('note', '備註', 'longtext')] });
export const gear = defineBook({ system: 'home', part: 'gear', title: '家裡的設備', icon: 'plug', color: 'sea', home: '#/home/gear', fields: [field('model', '型號', 'text'), field('serial', '序號', 'text'), field('bought', '買的日期', 'date'), field('place', '放在哪', 'text'), field('service', '維修找誰', 'text'), field('phone', '維修電話', 'phone'), field('manualUrl', '說明書', 'url'), field('files', '附件', 'file'), field('note', '備註', 'longtext')] });
export const INFO = [{ v: 'wifi', label: 'Wi-Fi', icon: 'wifi' }, { v: 'phone', label: '電話', icon: 'phone' }, { v: 'note', label: '家裡的事', icon: 'sticky-note' }];
export const info = defineBook({ system: 'home', part: 'info', title: '家裡的事', icon: 'info', color: 'sea', home: '#/home/info', fields: [field('kind', '種類', 'select', { options: INFO.map((i) => option(i.v, i.label)) }), field('phone', '電話', 'phone'), field('ssid', 'Wi-Fi 名稱', 'text'), field('note', '內容', 'longtext'), field('guest', '客人看得到', 'checkbox')] });

// ---------- 誰住在這裡、什麼時候不在家 ----------
export const people = () => [...new Set([...settings.get('home.people', []), ...chores.all().flatMap((c) => c.who || [])].filter(Boolean))];
const TONES = ['caramel', 'sea', 'taro', 'matcha', 'strawberry', 'cheese'];
/** 每個人固定一個顏色名稱 */
export const toneFor = (name) => TONES[[...String(name)].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length];
export const inkFor = (name) => `var(--${toneFor(name)})`;
/** 正在旅行的那一趟（旅行模組的資料），家務會先停 */
export const tripNow = (day = today()) => { const r = store.all('record', { archived: false }).find((x) => x.home === '#/travel' && x.props?.start && x.props.start <= day && (x.props.end || x.props.start) >= day); return r ? { from: r.props.start, to: r.props.end || r.props.start, title: r.title } : null; };
export function awayNow(day = today()) { const a = settings.get('home.away', null); return a && a.to >= day ? a : settings.get('home.awayWithTrip', true) ? tripNow(day) : null; }

// ---------- 家務 ----------
export const choreList = (day = today()) => { const away = awayNow(day); return chores.all().map((c) => ({ c, next: nextOf(c, day, away), part: dial(c, day, away) })).sort((a, b) => b.part - a.part || (a.next < b.next ? -1 : a.next > b.next ? 1 : (a.c.at || '99') < (b.c.at || '99') ? -1 : 1)); };
export const dueNow = (day = today()) => choreList(day).filter((x) => x.next <= day);
export function doChore(id, { who, day = today() } = {}) { const c = chores.peek(id); if (!c) throw new Error('找不到這件家事。'); return chores.save(id, finished(c, who, day), { label: `${c.title}做好了` }); }
export const addChore = ({ title, every, days, ...more }) => chores.add({ title: title.trim(), icon: choreIcon(title), every: every || (days?.length ? null : 7), days: days || null, who: [], turn: 0, log: [], start: today(), ...more });
export const oneChore = (name) => { const q = String(name || '').trim(), all = chores.all(); return !q ? null : all.find((c) => c.title === q) || all.filter((c) => q.includes(c.title) || c.title.includes(q)).sort((a, b) => b.title.length - a.title.length)[0] || null; };
/** 延後：這次先跳過，過兩天再說 */
export const later = (id, n = 2) => { const c = chores.peek(id), every = c.every || 7, last = addDays(today(), n - every); return chores.save(id, c.days?.length ? { last: today() } : { last: c.last && c.last > last ? c.last : last }, { label: `${c.title}過兩天再做` }); };

// ---------- 設備 ----------
export const partsDue = (days = 0, day = today()) => gear.all().flatMap((g) => (g.parts || []).map((p) => ({ g, p, s: partState(p, day) }))).filter((x) => x.s.left <= days).sort((a, b) => a.s.left - b.s.left);
export function addGear(d) { const icon = gearIcon(d.title); return gear.add({ icon, parts: gearParts(d.title).map((p) => ({ id: uid(), ...p, last: today(), stock: 0 })), repairs: [], ...d }); }
export function changePart(gearId, partId, day = today()) { const g = gear.peek(gearId), p = g.parts.find((x) => x.id === partId); return gear.save(gearId, { parts: g.parts.map((x) => (x.id === partId ? { ...x, last: day, ...(x.stock > 0 && { stock: x.stock - 1 }) } : x)) }, { label: `${g.title}：${p.name}` }); }
export function addRepair(gearId, d) { const g = gear.peek(gearId); return gear.save(gearId, { repairs: [...(g.repairs || []), { id: uid(), at: today(), ...d }].sort((a, b) => (a.at < b.at ? 1 : -1)) }, { label: `${g.title}的維修紀錄` }); }
export const oneGear = (name) => { const q = String(name || '').trim(), all = gear.all(); return !q ? null : all.find((g) => g.title === q) || all.find((g) => q.includes(g.title) || g.title.includes(q)) || null; };

// ---------- Wi-Fi：密碼只放在密碼保管處，這裡只記名字 ----------
export const keyOf = (ssid) => `家裡 Wi-Fi：${ssid}`;
export async function saveInfo(id, { pass, ...d }) {
  const old = id && info.peek(id), row = { ...d, title: d.title || d.ssid || d.phone || '家裡的事', icon: INFO.find((i) => i.v === d.kind)?.icon };
  if (d.kind === 'wifi') {
    row.title = d.ssid; const was = old?.ssid;
    if (was && was !== d.ssid && await secrets.has(keyOf(was))) { if (!pass) pass = await secrets.use(keyOf(was)); await secrets.remove(keyOf(was)); }
    if (pass) await secrets.set(keyOf(d.ssid), pass, { note: '家裡的 Wi-Fi 密碼' });
  }
  return old ? info.save(id, row) : info.add(row);
}
export async function dropInfo(id) { const x = info.peek(id); if (x.kind === 'wifi') await secrets.remove(keyOf(x.ssid)); return info.drop(id, `刪除「${x.title}」`); }
export const byKind = (kind) => info.all().filter((x) => x.kind === kind).sort((a, b) => a.order - b.order || (a.createdAt < b.createdAt ? -1 : 1));
export { everyText };
