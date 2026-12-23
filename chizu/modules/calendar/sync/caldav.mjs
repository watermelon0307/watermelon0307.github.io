// CalDAV（iCloud、Nextcloud、群暉、Fastmail）的雙向同步：先比 etag，只抓有變的那幾筆；寫回去時帶 If-Match，不會蓋掉別人剛改的。
import { connection, handle } from '../../../connect/index.mjs';
import { calendars as list } from '../../../connect/services/caldav.mjs';
import { dav, propfind, parseMulti, textIn } from '../../../connect/dav.mjs';
import { calTz } from '../../../core/agenda.mjs';
import { shortId } from '../../../core/id.mjs';
import { parseICS, toICS } from '../../../cal/ics.mjs';

const conn = (l) => handle(connection(l.connId)), NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"', xml = (s) => `<?xml version="1.0" encoding="utf-8"?>${s}`, esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const calendars = async (connId) => (await list(handle(connection(connId)))).map((c) => ({ id: c.url, name: c.name, write: !c.readOnly }));
export async function pull(link, map) {
  const c = conn(link), base = link.remote.id, rows = (await propfind(c, base, { depth: 1, body: xml(`<d:propfind ${NS}><d:prop><d:getetag/><d:getcontenttype/></d:prop></d:propfind>`) })).map((r) => ({ rid: new URL(r.href, base).href, etag: textIn(r.props, 'getetag') })).filter((r) => r.etag && !r.rid.endsWith('/'));
  const fresh = rows.filter((r) => map[r.rid]?.etag !== r.etag), items = rows.filter((r) => map[r.rid]?.etag === r.etag).map((r) => ({ ...r, same: true }));
  for (let i = 0; i < fresh.length; i += 40) { const part = fresh.slice(i, i + 40), body = xml(`<c:calendar-multiget ${NS}><d:prop><d:getetag/><c:calendar-data/></d:prop>${part.map((r) => `<d:href>${esc(new URL(r.rid).pathname)}</d:href>`).join('')}</c:calendar-multiget>`); for (const r of parseMulti((await dav(c, 'REPORT', base, { depth: 1, body })).data || '')) { const text = textIn(r.props, 'calendar-data'), event = text && parseICS(text, { tz: calTz() }).events[0]; if (event) items.push({ rid: new URL(r.href, base).href, etag: textIn(r.props, 'getetag'), event }); } }
  // 沒變的不用重抓內容，但要讓「對方少了哪些」算得對
  return { full: true, items: items.map((r) => (r.same ? { rid: r.rid, etag: r.etag, event: null } : r)).filter((r) => r.event || map[r.rid]).map((r) => (r.event ? r : { ...r, keep: true })) };
}
const put = async (link, url, e, headers) => { const r = await dav(conn(link), 'PUT', url, { body: new Blob([toICS([e], { tz: calTz() })]), headers: { 'Content-Type': 'text/calendar; charset=utf-8', ...headers } }), tag = r.headers?.get?.('etag') || r.etag; if (tag) return tag; const [p] = await propfind(conn(link), url, { depth: 0, body: xml(`<d:propfind ${NS}><d:prop><d:getetag/></d:prop></d:propfind>`) }); return textIn(p?.props, 'getetag'); };
export async function insert(link, e) { const url = link.remote.id.replace(/\/*$/, '/') + encodeURIComponent((e.uid || e.id || shortId(16)).replace(/[^\w@.-]/g, '-')) + '.ics'; return { rid: url, etag: await put(link, url, e, { 'If-None-Match': '*' }) }; }
export const update = async (link, rid, e, etag) => ({ etag: await put(link, rid, e, etag ? { 'If-Match': etag } : {}) });
export async function remove(link, rid, etag) { try { await dav(conn(link), 'DELETE', rid, { headers: etag ? { 'If-Match': etag } : {} }); } catch (e) { if (e.code !== 'notfound') throw e; } }
