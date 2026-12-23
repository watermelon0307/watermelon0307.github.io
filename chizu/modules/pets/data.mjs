// 寵物的資料與動作：每隻一筆，疫苗、驅蟲、看診、用藥、體重是另外一筆一筆的紀錄。
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { fromDraft } from '../../core/agenda.mjs';
import { addDays, nowISO, today } from '../../core/time.mjs';
import { defineBook, field, option } from '../home/life/book.mjs';
import { KINDS, RECORDS, SEX, dueOf, nextDays, todayList, weightsOf } from './facts.mjs';

export const pets = defineBook({ system: 'pets', part: 'pet', title: '寵物', icon: 'paw-print', color: 'caramel', home: '#/pets', fields: [
  field('kind', '是什麼', 'select', { options: KINDS.map((k) => option(k.v, k.label)) }), field('breed', '品種', 'text'), field('sex', '性別', 'select', { options: SEX.filter((s) => s.v).map((s) => option(s.v, s.label)) }), field('fixed', '結紮了', 'checkbox'), field('born', '生日', 'date'), field('home', '來家裡的那天', 'date'), field('chip', '晶片號碼', 'text'), field('coat', '毛色特徵', 'text'), field('photo', '照片', 'image'),
  field('food', '吃什麼', 'longtext'), field('allergy', '不能吃', 'text'), field('likes', '喜歡', 'text'), field('fears', '害怕', 'text'), field('vet', '獸醫', 'text'), field('vetPhone', '獸醫電話', 'phone'), field('sos', '24 小時醫院', 'text'), field('sosPhone', '24 小時醫院電話', 'phone'), field('owner', '聯絡人', 'text'), field('ownerPhone', '聯絡電話', 'phone'), field('note', '備註', 'longtext')] });
export const records = defineBook({ system: 'pets', part: 'record', title: '寵物紀錄', icon: 'clipboard-list', color: 'caramel', home: '#/pets', fields: [
  field('petId', '哪一隻', 'text'), field('kind', '種類', 'select', { options: Object.entries(RECORDS).map(([v, r]) => option(v, r.label)) }), field('date', '日期', 'date'), field('next', '下次', 'date'), field('clinic', '在哪裡', 'text'), field('weight', '體重', 'number'), field('cost', '花費', 'currency'), field('dose', '一次多少', 'text'), field('until', '吃到哪天', 'date'), field('files', '附件', 'file'), field('note', '備註', 'longtext')] });

export const family = () => [...pets.all()].sort((a, b) => a.order - b.order || (a.createdAt < b.createdAt ? -1 : 1));
export const recordsOf = (petId) => records.all().filter((r) => r.petId === petId).sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : (a.date === b.date && a.createdAt < b.createdAt) ? 1 : -1));
export const dueFor = (petId) => dueOf(recordsOf(petId));
export const todayFor = (p, day = today()) => todayList(p, recordsOf(p.id), day);
export const onePet = (name) => { const q = String(name || '').trim(), all = family(); return !q ? (all.length === 1 ? all[0] : null) : all.find((p) => p.title === q) || all.find((p) => q.includes(p.title) || p.title.includes(q)) || null; };
export const lastSeen = () => family().find((p) => p.id === settings.get('pets.last', null)) || family()[0];

/** 勾今天的小事；只留最近兩個月，不然會越存越大 */
export function tick(petId, key, day = today()) {
  const p = pets.peek(petId), had = p.ticks?.[day] || [], on = !had.includes(key), from = addDays(day, -60), ticks = Object.fromEntries(Object.entries({ ...p.ticks, [day]: on ? [...had, key] : had.filter((k) => k !== key) }).filter(([d]) => d >= from));
  pets.save(petId, { ticks, tickedAt: nowISO() }, { label: `${p.title}：${on ? '做好了' : '還沒做'}` }); return on;
}
/** 記一筆。有寫體重的，也更新護照上的體重 */
export function addRecord(petId, { book, ...d }) {
  const p = pets.peek(petId); if (!p) throw new Error('找不到這隻寵物。'); const info = RECORDS[d.kind] || RECORDS.note, title = d.title || (d.kind === 'weight' ? `${d.weight} 公斤` : info.label);
  return store.tx(`${p.title}：${title}`, () => records.add({ icon: info.icon, ...d, title, petId, date: d.date || today() }));
}
export const saveRecord = (id, { book, ...d }) => records.save(id, { ...d, title: d.kind === 'weight' ? `${d.weight} 公斤` : d.title || RECORDS[d.kind].label });
/** 又做了一次：照上次的間隔算下次 */
export function again(r, day = today()) { const gap = r.next && r.date ? Math.max(1, Math.round((Date.parse(r.next) - Date.parse(r.date)) / 86400000)) : nextDays(r.kind, r.title); return { kind: r.kind, title: r.title, clinic: r.clinic || '', date: day, next: gap ? addDays(day, gap) : null }; }
export const latestWeight = (petId) => weightsOf(recordsOf(petId)).at(-1) || null;

/** 把「下次」排進日程。同一件事排過就回原本那個 */
export function schedule(r) {
  const p = pets.peek(r.petId), title = `${p.title} ${r.title}`, old = r.eventId && store.peek(r.eventId); if (old && !old.deletedAt) return old;
  return store.tx(`把「${title}」排進日程`, () => { const e = store.create('event', { ...fromDraft({ kind: 'event', title, date: r.next, allDay: true, category: 'life', reminders: [1440], note: r.clinic || '' }).data, links: [{ to: r.petId, rel: '相關' }] }); records.save(r.id, { eventId: e.id }); return e; });
}
