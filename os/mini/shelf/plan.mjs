// 排進共同日曆。同一件事永遠是同一筆（編號算得出來），改時間就改那一筆，拿掉就拿掉那一筆。
// 日曆那邊只有寫的人和管理者能改（兩個人的聊天，兩個人都可以），所以別人排的可能改不動：回 false，由畫面說清楚。
import { rpc } from '../../social/net.mjs';
import { time } from '../../social/kit.mjs';
import { kin } from './base.mjs';

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
/** toCalendar(app, 'film:'+id, { title, body, day, time, minutes, place, who, repeat, stop, skip 停掉的日子, back 以前停掉、現在恢復的, remind }) → 日曆的 id；改不動別人的回 false */
export async function toCalendar(app, name, o) {
  const id = kin(app.room.id, 'cal', name), all = !o.time, start = all ? time.fromKey(o.day) : time.fromInput(o.day + 'T' + o.time), end = start + (o.minutes || 120) * 6e4, off = {}; for (const k of o.back || []) off['x' + k] = null; for (const k of o.skip || []) off['x' + k] = 1;
  const item = { title: o.title, body: o.body || '', due: new Date(start).toISOString(), state: '', data: { start: all ? o.day : new Date(start).toISOString(), end: all ? o.day : new Date(end).toISOString(), allDay: all || null, tz: all ? null : ZONE, place: o.place || null, who: o.who?.length ? o.who : null, repeat: o.repeat || null, stop: o.stop || null, remind: o.remind ?? (all ? null : [60]), ...off } };
  const put = (ver) => rpc('mini_put', { p_room: app.room.id, p_app: 'calendar', p_kind: 'event', p_id: id, p_item: item, p_ver: ver });
  try {
    let r = await put(null).catch(async (e) => { if (e.code !== 'LINK_GONE') throw e; await rpc('mini_drop', { p_id: id, p_back: true }); return put(null); });
    if (r.again) r = await put(r.item.ver); if (r.conflict) r = await put(r.item.ver); return id;
  } catch (e) { if (e.code === 'LINK_FORBIDDEN') return false; throw e; }
}
export async function offCalendar(app, name) { try { await rpc('mini_drop', { p_id: kin(app.room.id, 'cal', name) }); return true; } catch (e) { if (e.code === 'LINK_FORBIDDEN') return false; throw e; } }
