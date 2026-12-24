// 和外部日曆同步。每一個連結記著「上次兩邊一樣時長什麼樣」，下次只送有變的：離線時改的、刪的，連上網就會補上。
// 兩邊都改過的不自己決定，留在 conflicts 等使用者選。
//
// link = { id, service:'feed'|'gcal'|'caldav', connId, remote:{ id, name }, url, calendarId, twoWay, cursor, at, error, conflicts, hold }
// links()　addLink(…) → link　dropLink(id, { keep })　syncOne(id, { force }) → { added, changed, removed, sent, conflicts }　syncAll({ calendarId })　syncDue()　settleConflict(linkId, rid, 'mine'|'theirs'|'both')
import { settings } from '../../../core/settings.mjs';
import { store } from '../../../core/store.mjs';
import { db } from '../../../core/db.mjs';
import { shortId } from '../../../core/id.mjs';
import { nowISO } from '../../../core/time.mjs';
import { toRRule } from '../../../cal/rule.mjs';
import { uidOf } from '../../../cal/ics.mjs';
import { connection } from '../../../connect/index.mjs';

const KEY = 'cal.links', running = new Set();
const SIDES = { gcal: () => import('./google.mjs'), caldav: () => import('./caldav.mjs'), feed: () => import('./feed.mjs') };
export const links = () => settings.get(KEY, []);
export const linkFor = (calendarId) => links().find((l) => l.calendarId === calendarId) || null;
const patch = (id, p) => settings.set(KEY, (l = []) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
const mapKey = (id) => 'cal.map.' + id, readMap = async (id) => (await db.kvGet(mapKey(id))) || {}, plain = (e) => { const { id, kind, createdAt, updatedAt, version, ...o } = e; return o; };

// 兩邊都看得懂的內容才拿來比：多出來的（分類、追蹤）只存在這裡，不算有改
export function sigOf(e) {
  const at = (x) => (String(x).length === 10 ? x : Date.parse(x)); let rule = ''; try { rule = e.recurrence ? toRRule(e.recurrence) : ''; } catch { rule = JSON.stringify(e.recurrence); }
  const over = Object.entries(e.overrides || {}).map(([d, o]) => [d, o.startAt ? at(o.startAt) : '', o.endAt ? at(o.endAt) : '', o.title || '', o.location || '', o.status === 'cancelled' ? 'x' : '']).filter((x) => x.slice(1).some(Boolean)).sort();
  return JSON.stringify([e.title || '', at(e.startAt), at(e.endAt), !!e.allDay, (e.description || '').trim(), e.location || '', rule, [...(e.exceptionDates || [])].sort(), over]);
}
export const FIELDS = ['title', 'startAt', 'endAt', 'timezone', 'allDay', 'description', 'location', 'url', 'recurrence', 'exceptionDates', 'overrides'];
// 對方沒說是私人的就不要當成「只有我」：改了送回去時，才不會把人家的日程變成私人
const FRESH = { reminders: [], visibility: 'people' };
const fields = (e) => Object.fromEntries(FIELDS.filter((k) => e[k] !== undefined).map((k) => [k, e[k]]));

export function addLink({ service, connId = null, remote, url = null, name, color = '#A9CBE0', twoWay = false }) {
  const cal = store.create('calendar', { title: name, color, readonly: !twoWay, feed: url }, { label: `加入「${name}」` }), link = { id: 'l' + shortId(), service, connId, remote, url, calendarId: cal.id, twoWay, cursor: null, at: null, error: null, conflicts: [] };
  settings.set(KEY, (l = []) => [...l, link]); return link;
}
export async function dropLink(id, { keep = true } = {}) {
  const l = links().find((x) => x.id === id); if (!l) return; settings.set(KEY, (x = []) => x.filter((y) => y.id !== id)); await db.kvSet(mapKey(id), {});
  store.tx(keep ? '中斷同步' : '中斷同步並移除日程', () => { if (keep) { if (store.peek(l.calendarId)) store.update(l.calendarId, { readonly: false, feed: null }); } else { store.remove(store.where('event', (e) => e.calendarId === l.calendarId).map((e) => e.id)); store.remove(l.calendarId); } });
}

// ---------- 同步一次 ----------
export async function syncOne(id, { force = false } = {}) {
  const link = links().find((l) => l.id === id); if (!link) throw new Error('這個同步已經不在了'); if (running.has(id)) return { busy: true }; running.add(id);
  try { const r = await exchange(link, force); patch(id, { at: nowISO(), error: null, cursor: r.cursor ?? link.cursor, conflicts: r.conflicts, hold: r.hold || 0, last: { added: r.added, changed: r.changed, removed: r.removed, sent: r.sent } }); return r; }
  catch (e) { patch(id, { error: { message: e.message, steps: e.steps || [], code: e.code || '' }, tried: nowISO() }); throw e; } finally { running.delete(id); }
}
async function exchange(link, force) {
  const side = await SIDES[link.service](), map = await readMap(link.id), out = { added: 0, changed: 0, removed: 0, sent: 0, conflicts: [], cursor: link.cursor, hold: 0 };
  const got = await side.pull(link, map), byRid = new Map(Object.entries(map)), mine = new Map(store.where('event', (e) => e.calendarId === link.calendarId).map((e) => [e.id, e])), known = new Set([...byRid.values()].map((m) => m.id)); out.cursor = got.cursor ?? null;
  if (got.full) { const seen = new Set(got.items.map((r) => r.rid)), lost = [...byRid.keys()].filter((r) => !seen.has(r)); if (lost.length > 5 && lost.length > byRid.size * 0.6 && !force) throw Object.assign(new Error(`對方少了 ${lost.length} 個日程，先沒有動你的資料。`), { steps: ['確認對方的日曆沒有清空或換帳號', '確定要照對方的，按「照對方的更新」'], code: 'lost' }); lost.forEach((rid) => got.items.push({ rid, deleted: true })); }
  // 1. 對方的變動
  store.tx(`同步「${store.peek(link.calendarId)?.title || '日曆'}」`, () => {
    for (const r of got.items) {
      if (r.keep) continue;
      const m = byRid.get(r.rid), local = m && store.peek(m.id), alive = local && !local.deletedAt, edited = alive && sigOf(local) !== m.sig;
      if (r.deleted) { if (!m) continue; if (edited && link.twoWay) { out.conflicts.push({ rid: r.rid, id: m.id, deleted: true }); continue; } if (alive) { store.remove(m.id); out.removed++; } byRid.delete(r.rid); continue; }
      const sig = sigOf(r.event);
      if (!m) { const twin = [...mine.values()].find((e) => !known.has(e.id) && (uidOf(e) === uidOf(r.event) || sigOf(e) === sig)); if (twin) { known.add(twin.id); byRid.set(r.rid, { id: twin.id, etag: r.etag, sig }); if (sigOf(twin) !== sig) store.update(twin.id, fields(r.event)); continue; } const e = store.create('event', { ...FRESH, ...plain(r.event), calendarId: link.calendarId, source: link.service }); known.add(e.id); byRid.set(r.rid, { id: e.id, etag: r.etag, sig }); out.added++; continue; }
      if (sig === m.sig) { byRid.set(r.rid, { ...m, etag: r.etag }); continue; }
      if (!alive) { if (link.twoWay) { byRid.set(r.rid, { ...m, etag: r.etag }); continue; } const e = store.create('event', { ...FRESH, ...plain(r.event), calendarId: link.calendarId, source: link.service }); byRid.set(r.rid, { id: e.id, etag: r.etag, sig }); out.added++; continue; }
      if (edited && link.twoWay && sigOf(local) !== sig) { out.conflicts.push({ rid: r.rid, id: m.id, etag: r.etag, event: fields(r.event), sig }); continue; }
      store.update(m.id, fields(r.event)); byRid.set(r.rid, { ...m, etag: r.etag, sig }); out.changed++;
    }
  }, { source: 'sync' });
  await db.kvSet(mapKey(link.id), Object.fromEntries(byRid));
  // 上次還沒選的衝突繼續留著
  for (const c of link.conflicts || []) if (byRid.has(c.rid) && !out.conflicts.some((x) => x.rid === c.rid) && store.peek(c.id) && sigOf(store.peek(c.id)) !== byRid.get(c.rid).sig) out.conflicts.push(c);
  if (link.twoWay) await send(link, guarded(side, link), byRid, out, force); return out;
}
// 連線沒有開放的事不偷偷做，說清楚少了哪一項
const NEED = { insert: ['create', '新增'], update: ['update', '修改'], remove: ['delete', '刪除'] };
const guarded = (side, link) => Object.fromEntries(Object.entries(NEED).map(([fn, [act, name]]) => [fn, async (...a) => {
  const allow = connection(link.connId)?.allow; if (allow && !allow.includes(act)) throw Object.assign(new Error(`這個連線沒有開放「${name}」，對方的日曆還沒更新。`), { steps: ['到「應用連接」打開這個連線，把這一項打勾', '或改成只從對方讀取'], code: 'perm' });
  return side[fn](...a);
}]));
// 2. 把這裡的變動送過去；一筆送完就記一筆，中途斷線也不會重送。刪除放最後：權限不夠時，新增和修改照樣送得出去
async function send(link, side, byRid, out, force) {
  const stuck = new Set(out.conflicts.map((c) => c.rid)), has = new Set([...byRid.values()].map((m) => m.id)), keep = () => db.kvSet(mapKey(link.id), Object.fromEntries(byRid));
  const gone = [...byRid].filter(([rid, m]) => { const e = store.peek(m.id); return !stuck.has(rid) && (!e || e.deletedAt || e.calendarId !== link.calendarId); });
  for (const [rid, m] of byRid) { const e = store.peek(m.id); if (!e || stuck.has(rid) || e.deletedAt || e.calendarId !== link.calendarId) continue; const sig = sigOf(e); if (sig === m.sig) continue; const r = await side.update(link, rid, e, m.etag); byRid.set(rid, { ...m, etag: r.etag, sig }); out.sent++; await keep(); }
  for (const e of store.where('event', (x) => x.calendarId === link.calendarId && !has.has(x.id))) { const r = await side.insert(link, e); byRid.set(r.rid, { id: e.id, etag: r.etag, sig: sigOf(e) }); out.sent++; await keep(); }
  if (gone.length > 20 && !force) out.hold = gone.length; else for (const [rid, m] of gone) { await side.remove(link, rid, m.etag); byRid.delete(rid); out.sent++; await keep(); }
}
// 還有幾筆在等網路
export async function waiting(link) { if (!link.twoWay) return 0; const map = await readMap(link.id), by = new Map(Object.values(map).map((m) => [m.id, m.sig])), here = store.where('event', (e) => e.calendarId === link.calendarId); return here.filter((e) => by.get(e.id) !== sigOf(e)).length + [...by.keys()].filter((id) => !here.some((e) => e.id === id)).length; }

export async function settleConflict(linkId, rid, how) {
  const link = links().find((l) => l.id === linkId), c = link?.conflicts?.find((x) => x.rid === rid); if (!c) return; const map = await readMap(linkId), local = store.peek(c.id);
  if (how === 'theirs') { if (c.deleted) { store.remove(c.id, { label: '照對方的刪除' }); delete map[rid]; } else { store.update(c.id, c.event, { label: '改用對方的版本' }); map[rid] = { id: c.id, etag: c.etag, sig: c.sig }; } }
  if (how === 'mine') { if (c.deleted) delete map[rid]; else map[rid] = { id: c.id, etag: c.etag, sig: c.sig }; }   // 記成「對方那版」，下一輪就會把這裡的送過去
  if (how === 'both' && !c.deleted) { store.create('event', { ...plain(local), title: `${local.title}（這裡的版本）`, uid: null }, { label: '兩個版本都留' }); store.update(c.id, c.event); map[rid] = { id: c.id, etag: c.etag, sig: c.sig }; }
  await db.kvSet(mapKey(linkId), map); patch(linkId, { conflicts: link.conflicts.filter((x) => x.rid !== rid) });
}
export async function syncAll({ calendarId, force } = {}) {
  const list = links().filter((l) => !calendarId || l.calendarId === calendarId), sum = { added: 0, changed: 0, removed: 0, sent: 0, conflicts: 0, errors: [] };
  for (const l of list) { try { const r = await syncOne(l.id, { force }); if (r.busy) continue; for (const k of ['added', 'changed', 'removed', 'sent']) sum[k] += r[k]; sum.conflicts += r.conflicts.length; } catch (e) { sum.errors.push({ name: store.peek(l.calendarId)?.title || l.remote?.name || '日曆', message: e.message, steps: e.steps || [] }); } } return { count: list.length, ...sum };
}
// 訂閱一小時一次，雙向的十五分鐘一次；上次失敗的等久一點再試
export async function syncDue() { const now = Date.now(); for (const l of links()) { const last = Date.parse(l.error ? l.tried : l.at) || 0, gap = l.error ? 3600000 : l.twoWay ? 840000 : 3500000; if (now - last > gap) await syncOne(l.id).catch((e) => console.warn('同步沒有完成', e.message)); } }
export const doneText = (r) => [r.added && `新增 ${r.added}`, r.changed && `更新 ${r.changed}`, r.removed && `移除 ${r.removed}`, r.sent && `送出 ${r.sent}`].filter(Boolean).join('、') || '已經是最新的';
