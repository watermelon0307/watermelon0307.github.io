// 寵物的資料與動作：每隻一筆，疫苗、驅蟲、看診、用藥、體重是另外一筆一筆的紀錄。
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { fromDraft } from '../../core/agenda.mjs';
import { addDays, nowISO, today } from '../../core/time.mjs';
import { defineBook, field, option } from '../home/life/book.mjs';
import { KINDS, RECORDS, SEX, SUPPLIES, dueOf, nextDays, supplyKind, todayList, weightsOf } from './facts.mjs';
import { isLow, openNew, restock, stockLeft } from '../home/life/stock.mjs';

export const pets = defineBook({ system: 'pets', part: 'pet', title: '寵物', icon: 'paw-print', color: 'caramel', home: '#/pets', fields: [
  field('kind', '是什麼', 'select', { options: KINDS.map((k) => option(k.v, k.label)) }), field('breed', '品種', 'text'), field('sex', '性別', 'select', { options: SEX.filter((s) => s.v).map((s) => option(s.v, s.label)) }), field('fixed', '結紮了', 'checkbox'), field('born', '生日', 'date'), field('home', '來家裡的那天', 'date'), field('chip', '晶片號碼', 'text'), field('coat', '毛色特徵', 'text'), field('photo', '照片', 'image'),
  field('food', '吃什麼', 'longtext'), field('allergy', '不能吃', 'text'), field('likes', '喜歡', 'text'), field('fears', '害怕', 'text'), field('vet', '獸醫', 'text'), field('vetPhone', '獸醫電話', 'phone'), field('sos', '24 小時醫院', 'text'), field('sosPhone', '24 小時醫院電話', 'phone'), field('owner', '聯絡人', 'text'), field('ownerPhone', '聯絡電話', 'phone'), field('note', '備註', 'longtext')] });
export const records = defineBook({ system: 'pets', part: 'record', title: '寵物紀錄', icon: 'clipboard-list', color: 'caramel', home: '#/pets', fields: [
  field('petId', '哪一隻', 'text', { hidden: true }), field('kind', '種類', 'select', { options: Object.entries(RECORDS).map(([v, r]) => option(v, r.label)) }), field('date', '日期', 'date'), field('next', '下次', 'date'), field('clinic', '在哪裡', 'text'), field('weight', '體重', 'number'), field('cost', '花費', 'currency'), field('dose', '一次多少', 'text'), field('until', '吃到哪天', 'date'), field('files', '附件', 'file'), field('note', '備註', 'longtext')] });

// 飼料、貓砂這些會用完的。petIds 空的＝大家一起用；spans 是最近幾包真的用了幾天
export const supplies = defineBook({ system: 'pets', part: 'supply', title: '寵物用品', icon: 'package', color: 'caramel', home: '#/pets', fields: [
  field('kind', '種類', 'select', { options: SUPPLIES.map((k) => option(k.v, k.label)) }), field('by', '怎麼算', 'select', { options: [option('pack', '一包用好幾天'), option('count', '一天用幾個')] }), field('stock', '還有幾個', 'number'), field('unit', '單位', 'text'), field('opened', '開封日', 'date'), field('lasts', '一包大約幾天', 'number'), field('perDay', '一天用幾個', 'number'), field('countedAt', '哪天數的', 'date'), field('lead', '剩幾天提醒', 'number'), field('size', '規格', 'text'), field('price', '價錢', 'currency'), field('shop', '在哪裡買', 'text'), field('note', '備註', 'longtext')] });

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

// ---------- 用品 ----------
/** 快用完的排前面。給了 petId 就只列牠的和大家一起用的 */
export const suppliesFor = (petId) => { const day = today(), left = (s) => stockLeft(s, day).days ?? 9999; return supplies.all().filter((s) => !petId || !s.petIds?.length || s.petIds.includes(petId)).sort((a, b) => left(a) - left(b) || (a.createdAt < b.createdAt ? -1 : 1)); };
export const lowSupplies = (petId) => suppliesFor(petId).filter((s) => isLow(s, today()));
/** 說「貓砂」「咪咪的飼料」是哪一樣；分不出來就 null */
export function supplyNamed(text) {
  const q = String(text || '').replace(/\s/g, ''); if (!q) return null; const all = supplies.all(), who = family().find((p) => q.includes(p.title)), mine = who ? all.filter((s) => s.petIds?.includes(who.id)) : [], pool = mine.length ? mine : all, bare = who ? q.replace(who.title, '').replace(/^的/, '') : q;
  const exact = pool.find((s) => s.title.replace(/\s/g, '') === bare) || pool.find((s) => bare.length > 1 && s.title.replace(/\s/g, '').includes(bare)); if (exact) return exact;
  const kind = SUPPLIES.find((k) => k.word.test(bare)), same = kind ? pool.filter((s) => s.kind === kind.v) : []; return same.length === 1 ? same[0] : null;
}
export const whose = (s) => (s.petIds || []).map((id) => pets.peek(id)?.title).filter(Boolean).join('、');
export const openSupply = (id, day = today()) => { const s = supplies.peek(id); return supplies.save(id, openNew(s, day), { label: `開了新的「${s.title}」` }); };
export const boughtSupply = (id, n = 1, more = {}) => { const s = supplies.peek(id); return supplies.save(id, { ...restock(s, n, today()), ...more }, { label: `「${s.title}」買了 ${n} ${s.unit || '包'}` }); };
export const countSupply = (id, n) => { const s = supplies.peek(id); return supplies.save(id, { stock: Math.max(0, n), ...(s.by === 'count' && { countedAt: today() }) }, { label: `「${s.title}」剩 ${n} ${s.unit || '包'}` }); };
export function addSupply({ kind = 'other', ...d }, opts) { const k = supplyKind(kind); return supplies.add({ icon: k.icon, kind: k.v, by: k.by, unit: k.unit, stock: 0, lead: 7, petIds: [], ...(k.by === 'count' ? { perDay: k.perDay, countedAt: today() } : { lasts: k.lasts, opened: today() }), ...d }, opts); }
/** 購物清單上已經有哪幾樣（買好了會自己補回來，見 kitchen/data.mjs checkout） */
export const onList = () => new Set(store.all('record').filter((r) => r.more?.forId && !r.props?.done).map((r) => r.more.forId));
export async function putOnList(id) { const s = supplies.peek(id), who = whose(s), { wantMore } = await import('../kitchen/data.mjs'); return wantMore([{ name: s.title, amount: s.by === 'count' ? '' : `1 ${s.unit || '包'}`, note: who ? `${who}的快用完了` : '快用完了', aisle: 'home', forId: s.id }]); }
