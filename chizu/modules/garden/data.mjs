// 花園的資料與動作。一盆一筆，照顧紀錄（澆水、施肥、換盆、照片、不對勁）都在同一筆的 log 裡。
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { signal } from '../../core/lib.mjs';
import { addDays, today } from '../../core/time.mjs';
import { defineBook, field, option } from '../home/life/book.mjs';
import { alsoDue, every, lastOf, nextWater, thirsty } from './care.mjs';
import { POTS } from './draw.mjs';
import { SHAPES, careOf } from './species.mjs';

export const plants = defineBook({ system: 'garden', part: 'plant', title: '花園', icon: 'sprout', color: 'matcha', home: '#/garden', fields: [
  field('species', '種類', 'text'), field('place', '放在哪', 'text'), field('since', '哪天來的', 'date'), field('watered', '上次澆水', 'date'), field('photo', '照片', 'image'), field('fixed', '固定幾天澆一次', 'number'), field('note', '備註', 'longtext'),
  field('pot', '盆子', 'select', { options: POTS.map((p) => option(p.v, p.label)) }), field('shape', '樣子', 'select', { options: SHAPES.map((s) => option(s.v, s.label)) })] });
export const KINDS = { water: ['澆水', 'droplet'], wet: ['土還濕', 'hand'], feed: ['施肥', 'flask-conical'], repot: ['換盆', 'shovel'], prune: ['修剪', 'scissors'], photo: ['拍照', 'camera'], sick: ['不對勁', 'stethoscope'], well: ['好起來了', 'smile'], note: ['隨手記', 'pencil'] };
export const PLACES = ['客廳窗邊', '陽台', '書桌', '臥室', '廚房', '玄關'];

const south = () => (settings.get('weather.spot', null)?.lat ?? 23) < 0;
export const rhythm = (p, day = today()) => ({ days: every(p, day, south()), next: nextWater(p, day, south()), dry: thirsty(p, day, south()), also: alsoDue(p, day, south()), south: south() });
export const dryNow = (day = today()) => plants.all().filter((p) => thirsty(p, day, south()));
export const upNext = (day = today()) => plants.all().map((p) => ({ p, date: nextWater(p, day, south()) })).sort((a, b) => (a.date < b.date ? -1 : 1));
/** 一個地方一排窗台，照第一盆放進來的順序 */
export function sills() { const m = new Map(); for (const p of [...plants.all()].sort((a, b) => (a.order - b.order) || (a.createdAt < b.createdAt ? -1 : 1))) { const k = p.place || '窗台'; if (!m.has(k)) m.set(k, []); m.get(k).push(p); } return [...m].map(([name, list]) => ({ name, list })); }

export const wet = signal(new Set());                        // 剛剛澆的，畫面上會有水滴下來
function splash(ids) { wet.value = new Set([...wet.peek(), ...ids]); setTimeout(() => { const n = new Set(wet.peek()); ids.forEach((x) => n.delete(x)); wet.value = n; }, 1900); }
const newId = () => Math.random().toString(36).slice(2, 9);
/** 記一筆照顧。同一天重複澆水只算一次 */
export function care(id, kind, { at = today(), note = '', photo, trouble } = {}) {
  const p = plants.peek(id); if (!p) throw new Error('找不到這盆植物。'); const log = p.log || [];
  if (kind === 'water' && log.some((x) => x.kind === 'water' && x.at === at) && !note) return p;
  const next = [...log, { id: newId(), kind, at, ...(note && { note }), ...(photo?.length && { photo }), ...(trouble?.length && { trouble }) }].sort((a, b) => (a.at < b.at ? -1 : 1));
  const patch = { log: next }; if (kind === 'water') { patch.watered = [...next].reverse().find((x) => x.kind === 'water').at; patch.hold = null; } if (kind === 'wet') patch.hold = addDays(at, careOf(p).winter > 20 ? 4 : 2); if (kind === 'photo' && photo?.length && !p.photo?.length) patch.photo = photo; if (kind === 'sick') patch.sick = at; if (kind === 'well') patch.sick = null;
  return plants.save(id, patch, { label: `${p.title}：${KINDS[kind][0]}` });
}
export function waterAll(ids, at = today()) { const list = ids || dryNow().map((p) => p.id); store.tx(list.length === 1 ? `澆了「${plants.peek(list[0])?.title}」` : `澆了 ${list.length} 盆`, () => list.forEach((id) => care(id, 'water', { at }))); if (at === today()) splash(list); return list.length; }
export const editLog = (id, logId, patch) => { const p = plants.peek(id), log = (patch ? p.log.map((x) => (x.id === logId ? { ...x, ...patch } : x)) : p.log.filter((x) => x.id !== logId)).sort((a, b) => (a.at < b.at ? -1 : 1)), next = { ...p, log }; return plants.save(id, { log, watered: lastOf(next, 'water') }, { label: patch ? '修改紀錄' : '刪掉一筆紀錄' }); };
export const photosIn = (p) => [...(p.photo?.[0] ? [{ at: p.since || p.createdAt.slice(0, 10), blobId: p.photo[0].blobId, main: true }] : []), ...(p.log || []).flatMap((x) => (x.photo || []).map((f) => ({ at: x.at, blobId: f.blobId, id: x.id })))].filter((x, i, l) => l.findIndex((y) => y.blobId === x.blobId) === i).sort((a, b) => (a.at < b.at ? -1 : 1));

/** 家裡有貓或狗的話是誰（寵物模組的資料） */
export function furry() { const book = store.all('collection').find((c) => c.system === 'pets' && c.part === 'pet'); return book ? store.all('record', { archived: false }).filter((r) => r.collectionId === book.id && ['cat', 'dog'].includes(r.props?.kind)).map((r) => r.title) : []; }
export const onePlant = (name) => { const q = String(name || '').trim(), all = plants.all(); return all.find((p) => p.title === q) || all.find((p) => p.title.includes(q) || (p.title.length > 1 && q.includes(p.title))) || all.find((p) => p.species && (p.species.includes(q) || q.includes(p.species))) || null; };
