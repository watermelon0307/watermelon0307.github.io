// 生成時需要知道的現況：現在幾點、有哪些資料夾與專案、連了哪些服務、住哪裡。只拿名稱與編號，不拿內容。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO, localTz } from '../../core/time.mjs';

const names = (kind, max = 300) => { try { return store.all(kind, { archived: false }).slice(0, max).map((o) => ({ id: o.id, title: o.title || '' })).filter((o) => o.title); } catch { return []; } };
async function linked() {
  try {
    const { connections, connectionsFor } = await import('../../connect/index.mjs'), can = (x) => new Set(connectionsFor({ can: x }).map((c) => c.id)), mail = can('mail'), files = can('files');
    return connections.value.map((c) => ({ id: c.id, service: c.service, name: c.name, mail: mail.has(c.id), files: files.has(c.id), account: /@/.test(c.status?.who || '') ? c.status.who : '' }));
  } catch (e) { console.warn('連線清單讀不到，先當作沒有', e.message); return []; }
}
export async function context(over = {}) {
  const home = String(settings.peek('weather.place', '') || settings.peek('places.home', '') || '').trim();
  return { now: nowISO(), tz: localTz(), place: home, flows: names('flow'), notes: names('note'), projects: names('project', 50), collections: names('collection', 50), folders: names('folder', 100), connections: await linked(), ...over };
}
