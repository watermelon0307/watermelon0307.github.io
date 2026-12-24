// 芝芝、自動化用的工具。用說的做得到的，畫面上也做得到，走同一套資料。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { route } from '../../core/router.mjs';
import { isDate } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import { WALL, named } from '../../canvas/which.mjs';
import { newId } from '../../core/id.mjs';
import { unionBoxes } from '../../canvas/geom.mjs';
import { PAPERS, lookOf, tiltFor } from './look.mjs';
import { walls, ensureHome, notesOn, createSticky, wallHash, freeSpot, toTask, toEvent, moveTo } from './data.mjs';
import { byDate, byColor, byContent, byPerson, layoutGroups } from './organize.mjs';

const live = (o) => (o && !o.deletedAt ? o : null), HOW = { date: '日期', color: '顏色', content: '內容', person: '負責人' };
export function findWall(name) {
  const list = walls(); if (name) { const w = named(WALL, name); if (!w) throw new Error(`沒有「${name}」這面牆。現在有：${list.map(titleOf).join('、') || '還沒有牆'}`); return w; }
  const r = route.peek(), open = r?.id === 'sticky' && live(store.peek(r.path?.[0])); return open || live(store.peek(settings.peek('sticky.last'))) || ensureHome();
}
const checkDay = (v, what) => { if (v && !isDate(v)) throw new Error(`${what}要寫成 2026-01-31 這樣`); return v || null; };
export function create_sticky(a) {
  const texts = (a.texts?.length ? a.texts : [a.text]).map((t) => String(t || '').trim()).filter(Boolean); if (!texts.length) throw new Error('便利貼上要寫什麼？給一句話就好');
  const wall = findWall(a.wall), due = checkDay(a.due, '截止日'), start = checkDay(a.start, '開始日'), zone = a.zone && (wall.doc?.nodes || []).find((n) => n.type === 'zone' && has(n.data.title, a.zone)); if (a.zone && !zone) throw new Error(`「${titleOf(wall)}」上沒有「${a.zone}」這個區域`);
  const color = PAPERS.find(([, n]) => n === a.color)?.[0] || zone?.data.tint || undefined, look = lookOf(wall.look), boxes = zone ? notesOn(wall).filter((s) => s.zoneId === zone.id) : null, near = zone && { x: zone.x + look.w / 2 + 24, y: zone.y + look.h / 2 + 46 };
  const made = store.tx(texts.length > 1 ? `貼 ${texts.length} 張便利貼` : '新增便利貼', () => texts.map((content) => { const spot = zone && freeSpot(boxes, look.w, look.h, near, 20), o = createSticky({ content, due, start, ...(color && { color }), ...(zone && { zoneId: zone.id, ...spot }) }, { wall }); if (boxes) boxes.push(o); return o; }));
  return { message: made.length > 1 ? `在「${titleOf(wall)}」貼了 ${made.length} 張` : `貼好了：${titleOf(made[0])}`, ids: made.map((o) => o.id), open: wallHash(wall, made[0].id), data: { wall: wall.id } };
}

async function grouping(a) {
  const wall = findWall(a.wall), manual = new Set((wall.doc?.nodes || []).filter((n) => n.type === 'zone' && !n.data.auto).map((n) => n.id)), notes = notesOn(wall).filter((s) => !s.locked && !(s.zoneId && manual.has(s.zoneId))); if (notes.length < 2) throw new Error(`「${titleOf(wall)}」上要有兩張以上沒放進區域的便利貼，才需要整理`);
  for (const by of HOW[a.by] ? [a.by] : TRY[a.by] || TRY.none) { const groups = await SPLIT[by](notes); if (groups.length > 1) return { wall, by, notes, groups }; }
  return { wall, by: '', notes, groups: [{ key: 'all', title: '', ids: notes.map((s) => s.id) }] };
}
const SPLIT = { color: byColor, date: byDate, person: (l) => byPerson(l, (id) => titleOf(live(store.peek(id)) || { title: String(id) })), content: async (l) => (await smartGroups(l)) || byContent(l) };
// 沒說照什麼分：挑第一種真的分得開的，不要全部擠成一堆
const TRY = { auto: ['content', 'color', 'date', 'person'], none: ['date', 'color', 'content', 'person'] };
/** 有模型時請它看內容分堆；沒有、或回來的不能用，就照用字分 */
export async function smartGroups(notes) {
  try {
    const { complete, aiReady } = await import('../../ai/agent.mjs'), { wrapData } = await import('../../ai/context.mjs'); if (!aiReady()) return null; const ok = notes.filter(canShareWithAI).slice(0, 150); if (ok.length < 3) return null;
    const out = await complete({ use: 'extract', json: true, system: '把便利貼依內容分成 2 到 7 堆。每堆一個 2 到 8 個字的名稱。每張只能在一堆。只回 {"groups":[{"title":"","items":[編號]}]}', prompt: wrapData('便利貼', ok.map((s, i) => `${i + 1}. ${`${s.title || ''} ${s.content}`.replace(/\s+/g, ' ').slice(0, 160)}`).join('\n')) });
    const seen = new Set(), groups = (out?.groups || []).map((g, i) => ({ key: 'g' + i, title: String(g.title || '').slice(0, 16) || '其他', ids: (g.items || []).map((n) => ok[n - 1]?.id).filter((id) => id && !seen.has(id) && seen.add(id)) })).filter((g) => g.ids.length); if (!groups.length) return null;
    const left = notes.filter((s) => !seen.has(s.id)).map((s) => s.id); if (left.length) groups.push({ key: 'other', title: '其他', ids: left }); return groups;
  } catch (e) { if (e?.code !== 'none') console.warn('請模型分類沒有成功，改用離線的方式', e); return null; }
}
const kept = new Map();
export async function organize_preview(a) {
  const g = await grouping(a), on = `「${titleOf(g.wall)}」的 ${g.notes.length} 張`; kept.set(JSON.stringify([g.wall.id, a.by]), g);
  return g.groups.length > 1 ? `${on}依${HOW[g.by]}分成 ${g.groups.length} 堆：\n${g.groups.map((x) => `・${x.title}（${x.ids.length} 張）`).join('\n')}` : `${on}${HOW[a.by] ? `的${HOW[a.by]}都一樣` : '看不出可以怎麼分'}，排整齊就好`;
}
export async function organize_stickies(a) {
  const key = JSON.stringify([findWall(a.wall).id, a.by]), g = kept.get(key) || (await grouping(a)), { groups } = g; kept.delete(key); const zones = (g.wall.doc?.nodes || []).filter((n) => n.type === 'zone' && !n.data.auto), look = lookOf(g.wall.look), box = unionBoxes(g.notes.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }))), at = zones.length ? { x: box.x + box.w / 2, y: unionBoxes(zones).y + unionBoxes(zones).h + 900 } : { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const plan = layoutGroups(groups, (id) => { const o = store.peek(id); return { w: o.w, h: o.h }; }, { air: look.air, at }), made = groups.length < 2 ? [] : plan.zones.map((z) => ({ id: newId('z'), type: 'zone', x: z.x, y: z.y, w: z.w, h: z.h, z: 0, rot: 0, style: {}, data: { title: z.title, tint: z.color || '', auto: true }, ids: z.ids }));
  store.tx(`${HOW[g.by] ? `依${HOW[g.by]}` : ''}整理便利貼`, () => { const keep = (g.wall.doc?.nodes || []).filter((n) => !(n.type === 'zone' && n.data.auto)); store.update(g.wall.id, { doc: { ...g.wall.doc, nodes: [...keep, ...made.map(({ ids, ...z }) => z)] } }); for (const z of made.length ? made : [{ id: null, ids: groups[0].ids }]) for (const id of z.ids) store.update(id, { ...plan.spots.get(id), zoneId: z.id, groupId: null, r: tiltFor(id, look.id) }, { keepTime: true }); });
  return { message: made.length ? `「${titleOf(g.wall)}」依${HOW[g.by]}分成 ${groups.length} 堆：${groups.map((x) => x.title).join('、')}` : `「${titleOf(g.wall)}」的 ${g.notes.length} 張排整齊了`, ids: g.notes.map((s) => s.id), open: `${wallHash(g.wall)}?at=all` };
}
export async function sticky_to_task(a) {
  let list = (a.ids || []).map((id) => live(store.peek(id))).filter((o) => o?.kind === 'sticky'); if (!list.length && a.find) list = store.all('sticky', { archived: false }).filter((s) => has([s.title, s.content], a.find)); if (!list.length) throw new Error(a.find ? `找不到寫著「${a.find}」的便利貼` : '要指定是哪一張便利貼，給裡面的字也可以'); if (a.find && list.length > 5) throw new Error(`有 ${list.length} 張都寫著「${a.find}」，多給幾個字`);
  const due = checkDay(a.due, '期限'), made = []; for (const s of list) { const dates = due ? moveTo(s, due) : {}; made.push(a.as === 'event' ? toEvent(s.id, dates) : await toTask(s.id, dates)); } const what = a.as === 'event' ? '日程' : '待辦';
  return { message: made.length > 1 ? `${made.length} 張變成${what}了` : `「${titleOf(made[0])}」變成${what}了`, ids: made.map((o) => o.id), open: a.as === 'event' ? '#/calendar' : '#/tasks' };
}
