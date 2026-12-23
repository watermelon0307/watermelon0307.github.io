// 花園的工具：加一盆、澆水、記照顧、今天要澆誰。
import { go } from '../../core/router.mjs';
import { addDays, isDate, today } from '../../core/time.mjs';
import { daysTo, shortDate } from '../home/life/kit.mjs';
import { KINDS, care, dryNow, onePlant, plants, rhythm, upNext, waterAll } from './data.mjs';
import { careOf, speciesOf } from './species.mjs';

const names = (l, n = 6) => l.slice(0, n).map((p) => p.title).join('、') + (l.length > n ? ` 等 ${l.length} 盆` : '');
const need = (name) => { const p = onePlant(name); if (!p) throw new Error(plants.all().length ? `花園裡沒有「${name}」。` : '花園還沒有植物，先加一盆。'); return p; };
const plain = (p) => { const r = rhythm(p); return { name: p.title, species: p.species || '', place: p.place || '', last_watered: p.watered || null, next_water: r.next, every_days: r.days }; };

export function addPlant({ name, species, place, since }) {
  const kind = speciesOf(species || name), p = plants.add({ title: name || species, species: kind?.name || species || '', place: place || '', since: isDate(since) ? since : today(), pot: 'cup', color: '#d98f5f', log: [], order: plants.all().length }), s = careOf(p);
  return { message: `「${p.title}」加進花園了。${kind ? `現在這個季節大約 ${rhythm(p).days} 天澆一次，${s.light}。` : '沒收過這一種，先照一般觀葉植物算。'}`, ids: [p.id], open: '#/garden/' + p.id, undo: true };
}
export function water({ name, date } = {}) {
  const at = isDate(date) ? date : today(), list = name ? [need(name)] : dryNow(); if (!list.length) return { message: '今天沒有要澆水的，都還喝得飽。', open: '#/garden' };
  waterAll(list.map((p) => p.id), at); const next = list.length === 1 && rhythm(plants.peek(list[0].id)).next;
  return { message: `${names(list)}${at === today() ? '' : `在 ${shortDate(at)} `}澆好了${next ? `，下次大約 ${shortDate(next)}` : ''}。`, ids: list.map((p) => p.id), open: '#/garden', undo: true };
}
export function log({ name, kind, note, date }) { const p = need(name); care(p.id, KINDS[kind] ? kind : 'note', { at: isDate(date) ? date : today(), note }); return { message: `「${p.title}」${KINDS[kind]?.[0] || '的紀錄'}記好了。`, ids: [p.id], open: '#/garden/' + p.id, undo: true }; }
export function todayPlants({ name } = {}) {
  if (name) { const p = need(name), r = rhythm(p); return { message: `「${p.title}」${r.dry ? '今天可以澆了' : `下次大約 ${shortDate(r.next)} 澆`}，現在大約 ${r.days} 天一次。`, data: [plain(p)], ids: [p.id], open: '#/garden/' + p.id }; }
  const dry = dryNow(), next = upNext().find((x) => daysTo(x.date) > 0); return { message: dry.length ? `今天有 ${dry.length} 盆要喝水：${names(dry)}。` : plants.all().length ? `今天都不用澆${next ? `，下一盆是${next.p.title}，${shortDate(next.date)}` : ''}。` : '花園還沒有植物。', data: (dry.length ? dry : plants.all()).map(plain), ids: dry.map((p) => p.id), open: '#/garden' };
}
/** 每天最多說一次，輕輕的 */
export function reminders({ from, to }, { on, at }) {
  if (!on) return []; const out = [], day = (ms) => new Date(ms).toLocaleDateString('sv');
  for (let d = day(from); d <= day(to); d = addDays(d, 1)) {
    const t = new Date(`${d}T${at}`).getTime(); if (t < from || t > to) continue; const l = plants.all().filter((p) => { const next = rhythm(p).next; return d === today() ? next <= d : next === d; }); if (!l.length) continue;
    out.push({ key: `garden.water.${d}`, at: t, icon: 'droplet', title: l.length === 1 ? `${l[0].title}今天可以喝水了` : `今天有 ${l.length} 盆要喝水`, body: l.length === 1 ? '先摸摸土，乾了再澆' : names(l), open: '#/garden', actions: [{ id: 'done', label: '都澆好了', run: () => waterAll(l.map((p) => p.id)) }, { id: 'open', label: '看花園', run: () => go('#/garden') }] });
  }
  return out;
}

/** 改之前先讓人看到會變成什麼樣子 */
export function seeWater({ name, date } = {}) { const at = isDate(date) ? date : today(), list = name ? [need(name)] : dryNow(at); return list.length ? list.slice(0, 20).map((p) => ({ title: p.title, before: `下次 ${shortDate(rhythm(p, at).next)}`, after: `${shortDate(at)} 澆水，下次大約 ${shortDate(addDays(at, rhythm(p, at).days))}` })) : '今天沒有要澆的。'; }
