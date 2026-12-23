// 筆記裡的那一行 ↔ 真的日程與待辦：在哪一邊改日期，另一邊都跟著改。
// 日程那一行記著上次寫的時間（stamp）：字和它一樣＝沒人動過，日程變了就更新字；字被改了＝人在筆記裡改時間，寫回日程。
import { effect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { nowISO, dateOf, timeOf, addMinutes, localTz } from '../../../core/time.mjs';
import { eachBlock, excerptOf } from '../data.mjs';

/** 筆記裡寫的時間：10/3 14:00；不是今年就寫出年份 */
export const stampOf = (ev, year = nowISO().slice(0, 4)) => { const [y, m, d] = dateOf(ev.startAt).split('-'); return `${y === year ? '' : y + '/'}${+m}/${+d}${ev.allDay ? '' : ' ' + timeOf(ev.startAt)}`; };
export const hrefOf = (ev) => `#/calendar/${dateOf(ev.startAt)}/${ev.id}`;
const linkRe = (id) => new RegExp(`\\[([^\\]]*)\\]\\(#/calendar/[^)]*${id}\\)`);
/** 一塊該變成什麼 → { block } 改筆記、{ event } 改日程、null 不用動 */
export function reconcile(b, ev, parse) {
  const m = linkRe(b.eventId).exec(b.content || ''), drop = () => { const { eventId, stamp, ...rest } = b; return { block: { ...rest, content: m ? (b.content || '').replace(m[0], m[1]) : b.content } }; };
  if (!m || !ev || ev.deletedAt) return drop();                                        // 連結被刪掉，或日程刪了：變回普通的字
  const now = stampOf(ev), write = (s, e = ev) => ({ ...b, content: b.content.replace(m[0], `[${s}](${hrefOf(e)})`), stamp: s });
  if (m[1] !== b.stamp) { const at = parse(m[1]); if (at?.date) return { when: at }; return { block: write(now) }; }
  return now !== b.stamp ? { block: write(now) } : null;
}
const mapBlocks = (blocks, fn) => blocks.map((b) => (b.cols ? { ...b, cols: b.cols.map((c) => ({ ...c, blocks: mapBlocks(c.blocks, fn) })) } : fn(b)));
async function moveEvent(ev, at) {
  const [{ editEvent, nextOf }, { zonedToISO }] = await Promise.all([import('../../../core/agenda.mjs'), import('../../../cal/index.mjs')]);
  const len = ev.allDay ? null : (Date.parse(ev.endAt) - Date.parse(ev.startAt)) / 60000, start = at.time || (ev.allDay ? null : timeOf(ev.startAt));
  const patch = !start ? { startAt: at.date, endAt: at.date, allDay: true } : (() => { const s = zonedToISO(at.date, start, ev.timezone || localTz()); return { startAt: s, endAt: addMinutes(s, len || 60), allDay: false }; })();
  if (ev.recurrence) editEvent({ ...(nextOf(ev) || ev) }, patch, { scope: 'all', label: '從筆記改日程時間' }); else store.update(ev.id, patch, { label: '從筆記改日程時間' });
}
/** 對一則筆記把日程、待辦對齊一次。回傳改了幾處 */
export async function syncNote(id) {
  const note = store.peek(id); if (!note || note.deletedAt || note.sealed || !note.blocks?.length) return 0;
  const todo = []; eachBlock(note.blocks, (b) => { if (b.eventId || b.taskId) todo.push(b); }); if (!todo.length) return 0;
  const needParse = todo.some((b) => b.eventId && b.content && linkRe(b.eventId).exec(b.content)?.[1] !== b.stamp); let parse = () => null;
  if (needParse) { const [{ parseWhen }, { nlContext }] = await Promise.all([import('../../../nl/index.mjs'), import('../../../ai/rules.mjs')]); parse = (s) => { try { return parseWhen(s, nlContext()); } catch { return null; } }; }
  const next = new Map(), moves = [];
  for (const b of todo) {
    if (b.eventId) { const ev = store.peek(b.eventId), r = reconcile(b, ev, parse); if (r?.block) next.set(b.id, r.block); else if (r?.when) moves.push([ev, r.when]); continue; }
    const t = store.peek(b.taskId); if (!t || t.deletedAt) continue;                   // 待辦丟到垃圾桶時留著原樣，復原回來還接得上
    const done = t.status === 'done'; if (!!b.checked !== done || (b.due || null) !== (t.due || null)) next.set(b.id, { ...b, checked: done, due: t.due || undefined });
  }
  for (const [ev, at] of moves) await moveEvent(ev, at);
  if (next.size) store.update(id, (n) => { const blocks = mapBlocks(n.blocks, (b) => next.get(b.id) || b); return { blocks, excerpt: excerptOf(blocks) }; }, { label: '和日程、待辦對齊', undo: false });
  if (moves.length) return next.size + moves.length + (await syncNote(id));
  return next.size;
}

// ---------- 自己跟著跑 ----------
const seen = new WeakMap(); let timer = 0, started = false;
const linked = () => [...store.all('event'), ...store.all('task')].filter((o) => o.source?.kind === 'note' && o.source.blockId);
async function sweep() {
  const byNote = new Map(); for (const o of linked()) { const n = store.peek(o.source.id); if (!n || n.deletedAt) continue; byNote.set(n.id, [...(byNote.get(n.id) || []), o]); }
  // 筆記和它連到的東西都跟上次看的時候一樣，就不用再比
  for (const [id, list] of byNote) { const n = store.peek(id), was = seen.get(n); if (was && was.length === list.length && list.every((o, i) => o === was[i])) continue; await syncNote(id); seen.set(store.peek(id), list.map((o) => store.peek(o.id))); }
}
export function startSync() {
  if (started) return; started = true;
  effect(() => { linked(); store.all('note'); clearTimeout(timer); timer = setTimeout(() => sweep().catch((e) => console.error(e)), 900); });
}
