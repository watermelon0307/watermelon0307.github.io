// 衣櫃的資料：衣服、存起來的穿搭、每天穿了什麼。
import { store } from '../../core/store.mjs';
import { addDays, today, weekday } from '../../core/time.mjs';
import { occurrencesOn } from '../../core/agenda.mjs';
import { defineBook, field, option } from '../home/life/book.mjs';
import { CUTS, OCCASIONS, SEASONS, TYPES, cutFrom, cutOf, seasonsFor } from './kinds.mjs';
import { occasionOf } from './pick.mjs';

const names = (l) => l.map((x) => option(x, x));
export const clothes = defineBook({ system: 'wardrobe', part: 'clothes', title: '衣櫃', icon: 'shirt', color: 'taro', home: '#/wardrobe', fields: [
  field('photo', '照片', 'image'), field('type', '分類', 'select', { options: TYPES.map((t) => option(t.v, t.label)) }), field('cut', '款式', 'select', { options: CUTS.map((c) => option(c.id, c.name)) }), field('hex', '顏色', 'text'),
  field('seasons', '季節', 'multi', { options: names(SEASONS) }), field('fits', '適合', 'multi', { options: names(OCCASIONS) }), field('warm', '暖度', 'number'), field('size', '尺寸', 'text'), field('brand', '品牌', 'text'), field('price', '價格', 'currency'), field('bought', '買的日期', 'date'),
  field('worn', '穿過幾次', 'number'), field('lastWorn', '上次穿', 'date'), field('care', '洗滌', 'select', { options: [option('machine', '機洗'), option('hand', '手洗'), option('dry', '送洗')] }), field('state', '現在在', 'select', { options: [option('in', '衣櫃'), option('wash', '洗衣籃'), option('gone', '送走了')] }), field('note', '備註', 'longtext')] });
export const looks = defineBook({ system: 'wardrobe', part: 'look', title: '穿搭', icon: 'swatch-book', color: 'strawberry', home: '#/wardrobe/look', fields: [field('fits', '適合', 'multi', { options: names(OCCASIONS) }), field('note', '備註', 'longtext')] });
export const wears = defineBook({ system: 'wardrobe', part: 'wear', title: '穿搭日曆', icon: 'calendar-heart', color: 'taro', home: '#/wardrobe/diary', fields: [field('date', '日期', 'date'), field('occasion', '場合', 'text'), field('note', '備註', 'longtext'), field('photo', '照片', 'image')] });

export const inCloset = () => clothes.all().filter((g) => g.state !== 'gone');
export const byType = (t) => inCloset().filter((g) => g.type === t);
export const basket = () => clothes.all().filter((g) => g.state === 'wash');
export const wearOn = (date) => wears.all().filter((w) => w.date === date);
export const piecesOf = (w) => (w.pieces || []).map((p) => ({ ...p, g: clothes.get(p.id) })).filter((p) => p.g);
/** 沒寫的欄位照款式補：暖度、季節、適合的場合 */
export function dressUp(d) { const c = d.cut ? cutOf(d.cut) : cutFrom(d.title) || cutOf('tee'); return { hex: '#d8c7ae', state: 'in', worn: 0, ...d, cut: c.id, type: c.type, warm: d.warm ?? c.warm, fits: d.fits?.length ? d.fits : c.fits, seasons: d.seasons?.length ? d.seasons : seasonsFor(c.warm) }; }

/** 今天的場合與最近穿過的組合，給推薦用 */
export function situation(day = today()) {
  let titles = []; try { titles = occurrencesOn(day).map((o) => o.title || o.event?.title || '').filter(Boolean); } catch { /* 日曆還沒準備好就當沒有行程 */ }
  return { day, ...occasionOf(titles, weekday(day)), recent: wears.all().filter((w) => w.date >= addDays(day, -14) && w.date < day).map((w) => (w.pieces || []).map((p) => p.id)) };
}
// 穿過幾次直接記在衣服上，改日期或刪掉紀錄時一起改回來
function count(ids, date, n) { for (const id of ids) { const g = clothes.peek(id); if (!g) continue; const days = wears.all().filter((w) => (w.pieces || []).some((p) => p.id === id)).map((w) => w.date).concat(n > 0 ? [date] : []).sort(); clothes.save(id, { worn: Math.max(0, (g.worn || 0) + n), lastWorn: days.at(-1) || null }); } }
/** 記下今天穿的。同一天已經有一筆就換成新的 */
export function wear(pieces, { date = today(), occasion = '', note = '', id } = {}) {
  const list = pieces.map(({ id: gid, x, y, s, z }) => ({ id: gid, x, y, s, z })), old = id ? wears.peek(id) : wearOn(date)[0];
  return store.tx('記下穿搭', () => { if (old) { wears.drop(old.id, '換穿搭'); count((old.pieces || []).map((p) => p.id), old.date, -1); } count(list.map((p) => p.id), date, 1); return wears.add({ title: `${date} 的穿搭`, date, occasion, note: note || old?.note || '', photo: old?.photo || [], pieces: list }, { label: '記下穿搭' }); });
}
export function unwear(id) { const w = wears.peek(id); if (!w) return; store.tx('刪掉這天的穿搭', () => { wears.drop(id); count((w.pieces || []).map((p) => p.id), w.date, -1); }); }
export const toBasket = (ids) => store.tx('丟進洗衣籃', () => ids.forEach((id) => clothes.save(id, { state: 'wash' })));
export const washed = (ids) => store.tx('洗好了', () => ids.forEach((id) => clothes.save(id, { state: 'in' })));
