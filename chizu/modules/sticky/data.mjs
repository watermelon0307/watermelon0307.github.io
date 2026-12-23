// 牆和便利貼的資料：開一面牆、貼一張、排日期、完成、變成待辦或日程。畫面、芝芝的工具、今日小工具都走這裡。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, atISO, addMinutes, nowISO, ymd, toDate, isDate, isTime, fmtRelDay } from '../../core/time.mjs';
import { inflate, overlaps, unionBoxes } from '../../canvas/geom.mjs';
import { lookFor, lookOf, tiltFor, PAPERS } from './look.mjs';
import { respread } from './organize.mjs';
import { checksOf, linesOf } from './text.mjs';

export const HOME = 'wall_home';                                       // 固定的 id：兩台裝置各自第一次打開，同步後才不會變成兩面
const alive = (o) => (o && !o.deletedAt ? o : null);
export const walls = () => store.all('wall').slice().sort((a, b) => (b.id === HOME) - (a.id === HOME) || (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt));
export const homeWall = () => alive(store.get(HOME)) || walls()[0] || null;
export function ensureHome() { return homeWall() || store.create('wall', { ...(store.peek(HOME) ? {} : { id: HOME }), title: '我的靈感牆', look: 'cream', doc: { nodes: [], edges: [] } }, { undo: false, label: '第一面牆' }); }
export const wallOf = (sticky) => alive(store.peek(sticky?.wallId)) || homeWall();
/** 這面牆上的便利貼。從收件箱、筆記做出來的還沒有牆，都算在第一面牆上 */
export function notesOn(wall) { const home = homeWall()?.id === wall.id; return store.all('sticky', { archived: false }).filter((s) => s.wallId === wall.id || (home && !alive(store.peek(s.wallId)))); }
export const wallHash = (wall, at) => `#/sticky/${wall.id}${at ? '?at=' + at : ''}`;

export function newWall({ title = '', look = 'cream', zones = [], notes = [], projectId = null, spaceId = null, template = '' } = {}) {
  return store.tx('新增一面牆', () => {
    const wall = store.create('wall', { title: title.trim() || '新的牆', look, projectId, spaceId, template, order: walls().length, doc: { nodes: respread([], zones, lookOf('cream'), lookOf(look)).nodes, edges: [] } });     // 模板的區域是照奶油手帳的紙量的
    notes.forEach((n, i) => createSticky({ z: i + 1, ...n }, { wall })); return wall;
  });
}
/** 牆和上面的便利貼一起進垃圾桶；記著是跟哪面牆走的，放回牆的時候才能一起回來 */
export function removeWall(wall) { const ids = notesOn(wall).map((s) => s.id); return store.tx(`刪除「${titleOf(wall)}」`, () => { ids.forEach((id) => store.update(id, { goneWith: wall.id })); store.remove([...ids, wall.id]); }); }

// ── 找空位 ──
/** 從 near 開始一圈一圈往外找，第一個不會壓到別張的位置 */
export function freeSpot(boxes, w, h, near, air = 24) {
  const base = { x: near.x - w / 2, y: near.y - h / 2, w, h }, hit = (b) => boxes.some((o) => overlaps(inflate(b, air / 2 - 1), o)); if (!hit(base)) return { x: base.x, y: base.y };
  for (let ring = 1; ring < 60; ring++) for (let i = 0; i < ring * 8; i++) {
    const side = Math.floor(i / (ring * 2)), k = (i % (ring * 2)) - ring, [cx, cy] = [[k, -ring], [ring, k], [-k, ring], [-ring, -k]][side], b = { ...base, x: base.x + cx * (w + air) * 0.5, y: base.y + cy * (h + air) * 0.5 };
    if (!hit(b)) return { x: b.x, y: b.y };
  }
  return { x: base.x, y: base.y };
}
const boxOf = (s) => ({ x: s.x, y: s.y, w: s.w, h: s.h });
export function centerOfWall(wall) { const box = unionBoxes([...notesOn(wall).filter((s) => s.wallId === wall.id).map(boxOf), ...(wall.doc?.nodes || []).filter((n) => n.type === 'zone')]); return box ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : { x: 0, y: 0 }; }

/** 還沒貼上牆的（從收件箱、筆記來的）：找空位貼好。不算使用者的動作，不進復原 */
export function hangLoose(wall) {
  const loose = notesOn(wall).filter((s) => s.wallId !== wall.id); if (!loose.length) return [];
  const boxes = [...notesOn(wall).filter((s) => s.wallId === wall.id).map(boxOf), ...(wall.doc?.nodes || []).filter((n) => n.type === 'zone').map(boxOf)], mid = centerOfWall(wall);
  return loose.map((s) => { const l = lookFor(s, wall), at = freeSpot(boxes, l.w, l.h, mid, l.air); boxes.push({ ...at, w: l.w, h: l.h }); store.update(s.id, { wallId: wall.id, ...at, w: l.w, h: l.h, r: tiltFor(s.id, l.id) }, { undo: false, keepTime: true }); return s.id; });
}

// ── 貼一張 ──
/** at：世界座標的中心點；沒給就在牆的中間附近找空位 */
export function createSticky(data = {}, { wall = ensureHome(), at, label = '新增便利貼', merge } = {}) {
  const l = lookFor(data, wall), w = data.w || l.w, h = data.h || l.h, pos = Number.isFinite(data.x) ? { x: data.x, y: data.y } : at ? { x: at.x - w / 2, y: at.y - h / 2 } : freeSpot([...notesOn(wall).map(boxOf), ...(wall.doc?.nodes || []).filter((n) => n.type === 'zone')], w, h, centerOfWall(wall), l.air);
  const color = data.color || settings.peek('sticky.color', PAPERS[0][0]), o = store.create('sticky', { content: '', ...data, color, wallId: wall.id, ...pos, w, h }, { label, merge });
  return data.r === undefined ? store.update(o.id, { r: tiltFor(o.id, l.id) }, { undo: false, keepTime: true }) : o;
}

// ── 日期、完成 ──
export const isDone = (s) => !!s.done;
export const isLate = (s, day = today()) => !s.done && !!s.due && s.due < day;
export function progressOf(s) { const c = checksOf(s.content); return s.done ? 100 : c.all ? Math.round((c.done / c.all) * 100) : s.progress ?? null; }
export const dayText = (s) => { const d = s.due || s.start; return d ? fmtRelDay(d) + (s.dueTime && s.due ? ' ' + s.dueTime : !s.due && s.startTime ? ' ' + s.startTime : '') : ''; };
/** 排到某一天：原本有開始和截止的，整段一起搬 */
export function moveTo(s, date) { if (!isDate(date)) return {}; if (s.start && s.due) { const gap = Math.round((toDate(date) - toDate(s.start)) / 864e5); return { start: date, due: addDays(s.due, gap) }; } return s.start && !s.due ? { start: date } : { due: date }; }
export function setDone(ids, on = true) { const list = [].concat(ids); return store.tx(on ? (list.length > 1 ? `完成 ${list.length} 張便利貼` : '完成便利貼') : '取消完成', () => list.forEach((id) => store.update(id, { done: on, doneAt: on ? nowISO() : null }))); }

// ── 變成待辦、日程 ──
export const taskOf = (s) => alive(store.get(s?.taskId));
export const eventOf = (s) => alive(store.get(s?.eventId));
export async function toTask(id, extra = {}) {
  const { taskFrom } = await import('../tasks/logic.mjs'), s = store.peek(id); if (!s) return null; const old = alive(store.peek(s.taskId));
  return store.tx(`把「${titleOf(s).slice(0, 20)}」變成待辦`, () => {
    if (Object.keys(extra).length) store.update(id, extra); const now = store.peek(id); if (old) return store.peek(old.id);
    const checks = linesOf(s.content).filter((l) => l.check !== null).map((l) => ({ title: l.text, completed: l.check })), t = taskFrom(id, { reminders: now.reminders || [], dueTime: now.dueTime || null, ...(checks.length && { checklist: checks }), ...(wallOf(s)?.projectId && { projectId: wallOf(s).projectId }) });
    if (t.source?.id === id && s.done) store.update(t.id, { status: 'done', doneAt: s.doneAt || nowISO() }); return t;
  });
}
/** 便利貼的日期 ⇄ 日程的開始結束 */
export function spanOf(s) {
  const from = s.start || s.due, to = s.due || s.start; if (!from) return null;
  if (!isTime(s.startTime)) return { allDay: true, startAt: from, endAt: to < from ? from : to };
  const startAt = atISO(from, s.startTime), end = isTime(s.dueTime) ? atISO(to, s.dueTime) : null; return { allDay: false, startAt, endAt: end && toDate(end) > toDate(startAt) ? end : addMinutes(startAt, 60) };
}
const hhmm = (iso) => { const d = toDate(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const datesFrom = (ev) => (ev.allDay ? { start: ev.startAt.slice(0, 10), due: (ev.endAt || ev.startAt).slice(0, 10), startTime: null, dueTime: null } : { start: ymd(toDate(ev.startAt)), due: ymd(toDate(ev.endAt)), startTime: hhmm(ev.startAt), dueTime: hhmm(ev.endAt) });
export function toEvent(id, dates = {}) {
  const s = store.peek(id), old = alive(store.peek(s?.eventId)); if (!s) return null;
  return store.tx(`把「${titleOf(s).slice(0, 20)}」排進日曆`, () => {
    const now = store.update(id, { ...(!s.due && !s.start && !dates.due && !dates.start ? { due: today() } : {}), ...dates }), span = spanOf(now); if (old) return store.update(old.id, span);
    const wall = wallOf(s), ev = store.create('event', { title: titleOf(s), description: s.title ? s.content : s.content.split('\n').slice(1).join('\n').trim(), ...span, busy: span.allDay ? 'free' : 'busy', category: 'other', priority: s.priority || 'normal', reminders: s.reminders || [], tags: s.tags || [], source: { kind: 'sticky', id }, links: [{ to: id, rel: '來自' }], ...(wall?.projectId && { linkedProjects: [wall.projectId] }) });
    store.update(id, { eventId: ev.id }); return ev;
  });
}
